package workers

import (
	"context"
	"errors"
	"fmt"
	"log"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/chunks"
	"github.com/bwithraju/clouddump/backend/internal/database"
	"github.com/bwithraju/clouddump/backend/internal/providers"
	"github.com/bwithraju/clouddump/backend/internal/storage"
)

// DeletionWorker manages asynchronous, retryable deletion of files and their distributed chunks.
type DeletionWorker struct {
	mgr                *storage.StorageManager
	repo               database.Repository
	concurrency        int
	deleteChunkTimeout time.Duration
	maxRetries         int
	progressMu         sync.RWMutex
	progress           map[string]*database.DeletionProgress
}

// NewDeletionWorker constructs a new DeletionWorker.
func NewDeletionWorker(mgr *storage.StorageManager, repo database.Repository, concurrency int) *DeletionWorker {
	if concurrency <= 0 {
		concurrency = 6
	}
	return &DeletionWorker{
		mgr:                mgr,
		repo:               repo,
		concurrency:        concurrency,
		deleteChunkTimeout: 15 * time.Second,
		maxRetries:         3,
		progress:           make(map[string]*database.DeletionProgress),
	}
}

func (w *DeletionWorker) setProgress(fileID string, deleted, total int) {
	if w == nil || fileID == "" {
		return
	}
	pct := 0
	if total > 0 {
		pct = int(float64(deleted) / float64(total) * 100.0)
		if pct > 100 {
			pct = 100
		}
	}
	w.progressMu.Lock()
	if w.progress == nil {
		w.progress = make(map[string]*database.DeletionProgress)
	}
	w.progress[fileID] = &database.DeletionProgress{
		DeletedChunks: deleted,
		TotalChunks:   total,
		Percent:       pct,
	}
	w.progressMu.Unlock()
}

func (w *DeletionWorker) clearProgress(fileID string) {
	if w == nil || fileID == "" {
		return
	}
	w.progressMu.Lock()
	delete(w.progress, fileID)
	w.progressMu.Unlock()
}

// GetDeletionProgress returns a snapshot of active deletion progress for a file, if tracked.
func (w *DeletionWorker) GetDeletionProgress(fileID string) *database.DeletionProgress {
	if w == nil || fileID == "" {
		return nil
	}
	w.progressMu.RLock()
	defer w.progressMu.RUnlock()
	p, ok := w.progress[fileID]
	if !ok || p == nil {
		return nil
	}
	cp := *p
	return &cp
}

type chunkDeleteItem struct {
	nodeID    string
	objectID  string
	chunkID   string
	isReplica bool
}

// DeleteFile removes all distributed chunks for a file from storage nodes (with concurrency and retry),
// cleans up chunk records from the database, and moves the file status to DELETED.
// If any chunk cannot be deleted after all retries, the file is marked DELETION_FAILED with the error surfaced.
func (w *DeletionWorker) DeleteFile(ctx context.Context, fileID string) error {
	file, err := w.repo.Files().GetFile(ctx, fileID)
	if err != nil {
		if errors.Is(err, database.ErrNotFound) {
			return nil
		}
		return fmt.Errorf("failed fetching file record %s: %w", fileID, err)
	}

	// Idempotency: if already deleted, nothing to do
	if file.Status == string(chunks.FileStatusDeleted) {
		return nil
	}

	// Ensure file is marked as DELETING while worker proceeds
	if file.Status != string(chunks.FileStatusDeleting) {
		if err := w.repo.Files().UpdateFileStatus(ctx, fileID, string(chunks.FileStatusDeleting)); err != nil {
			return fmt.Errorf("failed updating file status to DELETING: %w", err)
		}
	}

	chunkRecords, err := w.repo.Chunks().ListChunksByFile(ctx, fileID)
	if err != nil {
		errMsg := fmt.Sprintf("failed listing chunks: %v", err)
		_ = w.repo.Files().UpdateFileError(ctx, fileID, string(chunks.FileStatusDeletionFailed), errMsg)
		return errors.New(errMsg)
	}

	// If no chunks exist in DB, immediately finalize to DELETED
	if len(chunkRecords) == 0 {
		_ = w.repo.Chunks().DeleteChunksByFile(ctx, fileID)
		_ = w.repo.Files().UpdateFileStatus(ctx, fileID, string(chunks.FileStatusDeleted))
		return nil
	}

	// Build queue of chunk deletion targets (primary + replicas)
	var targets []chunkDeleteItem
	for _, c := range chunkRecords {
		if c.StorageNodeID != "" && c.ProviderObjectID != "" {
			targets = append(targets, chunkDeleteItem{
				nodeID:    c.StorageNodeID,
				objectID:  c.ProviderObjectID,
				chunkID:   c.ID,
				isReplica: false,
			})
		}
		for _, rep := range c.Replicas {
			if rep.StorageNodeID != "" && rep.ProviderObjectID != "" {
				targets = append(targets, chunkDeleteItem{
					nodeID:    rep.StorageNodeID,
					objectID:  rep.ProviderObjectID,
					chunkID:   c.ID,
					isReplica: true,
				})
			}
		}
	}

	// Delete chunks concurrently across nodes with worker pool
	w.setProgress(fileID, 0, len(targets))
	var (
		itemChan     = make(chan chunkDeleteItem, len(targets))
		errMu        sync.Mutex
		errs         []error
		wg           sync.WaitGroup
		deletedCount atomic.Int64
	)

	for _, item := range targets {
		itemChan <- item
	}
	close(itemChan)

	workerCount := w.concurrency
	if workerCount > len(targets) {
		workerCount = len(targets)
	}
	if workerCount <= 0 {
		workerCount = 1
	}

	for i := 0; i < workerCount; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for item := range itemChan {
				if dErr := w.deleteItemWithRetry(ctx, item); dErr != nil {
					errMu.Lock()
					errs = append(errs, fmt.Errorf("chunk %s on node %s: %w", item.chunkID, item.nodeID, dErr))
					errMu.Unlock()
				} else {
					done := int(deletedCount.Add(1))
					w.setProgress(fileID, done, len(targets))
				}
			}
		}()
	}

	wg.Wait()

	// If any chunk deletions failed after all retry attempts, surface the error and mark DELETION_FAILED
	if len(errs) > 0 {
		w.clearProgress(fileID)
		errMsg := fmt.Sprintf("failed deleting %d/%d chunk target(s) from storage: %v", len(errs), len(targets), errs[0])
		_ = w.repo.Files().UpdateFileError(ctx, fileID, string(chunks.FileStatusDeletionFailed), errMsg)
		log.Printf("[DeletionWorker] File %s deletion failed: %s", fileID, errMsg)
		return errors.New(errMsg)
	}

	// All chunks successfully removed from storage providers; remove chunk records from database
	if err := w.repo.Chunks().DeleteChunksByFile(ctx, fileID); err != nil {
		w.clearProgress(fileID)
		errMsg := fmt.Sprintf("failed deleting chunk records from database: %v", err)
		_ = w.repo.Files().UpdateFileError(ctx, fileID, string(chunks.FileStatusDeletionFailed), errMsg)
		return errors.New(errMsg)
	}

	// Move file status to DELETED
	if err := w.repo.Files().UpdateFileStatus(ctx, fileID, string(chunks.FileStatusDeleted)); err != nil {
		w.clearProgress(fileID)
		return fmt.Errorf("failed moving file status to DELETED: %w", err)
	}
	w.clearProgress(fileID)

	log.Printf("[DeletionWorker] File %s (%s, %d bytes) successfully deleted: %d chunks removed from storage nodes, moved to DELETED",
		fileID, file.Filename, file.Size, len(chunkRecords))
	return nil
}

func (w *DeletionWorker) deleteItemWithRetry(ctx context.Context, item chunkDeleteItem) error {
	var lastErr error

	for attempt := 1; attempt <= w.maxRetries; attempt++ {
		attemptCtx, cancel := context.WithTimeout(ctx, w.deleteChunkTimeout)
		err := w.mgr.DeleteChunk(attemptCtx, item.nodeID, item.objectID)
		cancel()

		if err == nil {
			return nil
		}

		// If error indicates chunk was already deleted or doesn't exist (404), treat as idempotent success
		if isNotFoundError(err) {
			return nil
		}

		lastErr = err

		if attempt < w.maxRetries {
			backoff := time.Duration(200*(1<<attempt)) * time.Millisecond
			select {
			case <-time.After(backoff):
			case <-ctx.Done():
				return ctx.Err()
			}
		}
	}

	return lastErr
}

func isNotFoundError(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, providers.ErrChunkNotFound) {
		return true
	}
	lower := strings.ToLower(err.Error())
	return strings.Contains(lower, "not found") ||
		strings.Contains(lower, "404") ||
		strings.Contains(lower, "filenotfound") ||
		strings.Contains(lower, "nosuchkey")
}

// StuckDeletionSweeper scans for files stuck in DELETING status for longer than stuckAge
// and completes or fails their deletion, deleting chunks from Drive and moving files to DELETED.
type StuckDeletionSweeper struct {
	worker   *DeletionWorker
	repo     database.Repository
	interval time.Duration
	stuckAge time.Duration
	stopChan chan struct{}
	wg       sync.WaitGroup
	mu       sync.Mutex
	running  bool
}

// NewStuckDeletionSweeper constructs a new StuckDeletionSweeper.
func NewStuckDeletionSweeper(worker *DeletionWorker, repo database.Repository, interval time.Duration, stuckAge time.Duration) *StuckDeletionSweeper {
	if interval <= 0 {
		interval = 1 * time.Minute
	}
	if stuckAge <= 0 {
		stuckAge = 1 * time.Hour
	}
	return &StuckDeletionSweeper{
		worker:   worker,
		repo:     repo,
		interval: interval,
		stuckAge: stuckAge,
		stopChan: make(chan struct{}),
	}
}

// Start launches the background sweeper loop and immediately triggers an initial sweep pass.
func (s *StuckDeletionSweeper) Start(ctx context.Context) {
	s.mu.Lock()
	if s.running {
		s.mu.Unlock()
		return
	}
	s.running = true
	s.stopChan = make(chan struct{})
	s.mu.Unlock()

	s.wg.Add(1)
	go func() {
		defer s.wg.Done()

		// Immediate initial sweep to clear legacy stuck files right at startup
		initialCtx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
		if swept, err := s.Sweep(initialCtx); err == nil && swept > 0 {
			log.Printf("[StuckDeletionSweeper] Initial startup sweep finished: resolved %d stuck file(s).", swept)
		}
		cancel()

		ticker := time.NewTicker(s.interval)
		defer ticker.Stop()

		for {
			select {
			case <-s.stopChan:
				return
			case <-ctx.Done():
				return
			case <-ticker.C:
				sweepCtx, cancelSweep := context.WithTimeout(context.Background(), 10*time.Minute)
				if swept, err := s.Sweep(sweepCtx); err != nil {
					log.Printf("[StuckDeletionSweeper] Periodic sweep error: %v", err)
				} else if swept > 0 {
					log.Printf("[StuckDeletionSweeper] Periodic sweep finished: resolved %d stuck file(s).", swept)
				}
				cancelSweep()
			}
		}
	}()
}

// Stop halts the background sweeper loop and waits for active sweeps to exit.
func (s *StuckDeletionSweeper) Stop() {
	s.mu.Lock()
	if !s.running {
		s.mu.Unlock()
		return
	}
	s.running = false
	close(s.stopChan)
	s.mu.Unlock()

	s.wg.Wait()
}

// Sweep checks for files stuck in DELETING status older than stuckAge and executes deletion.
func (s *StuckDeletionSweeper) Sweep(ctx context.Context) (int, error) {
	stuckFiles, err := s.repo.Files().ListStuckDeletingFiles(ctx, s.stuckAge)
	if err != nil {
		return 0, fmt.Errorf("failed querying stuck deleting files: %w", err)
	}

	if len(stuckFiles) == 0 {
		return 0, nil
	}

	log.Printf("[StuckDeletionSweeper] Detected %d file(s) stuck in DELETING > %v. Processing cleanup...", len(stuckFiles), s.stuckAge)
	resolvedCount := 0

	for _, file := range stuckFiles {
		select {
		case <-ctx.Done():
			return resolvedCount, ctx.Err()
		default:
		}

		log.Printf("[StuckDeletionSweeper] Sweeping stuck file %s (%q, %d bytes, %d chunks, created: %s, updated: %s)...",
			file.ID, file.Filename, file.Size, file.TotalChunks, file.CreatedAt.Format(time.RFC3339), file.UpdatedAt.Format(time.RFC3339))

		// Execute deletion with timeout
		delCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
		err := s.worker.DeleteFile(delCtx, file.ID)
		cancel()

		if err != nil {
			log.Printf("[StuckDeletionSweeper] Failed resolving stuck file %s: %v (marked DELETION_FAILED)", file.ID, err)
		} else {
			log.Printf("[StuckDeletionSweeper] Successfully cleaned up stuck file %s -> moved to DELETED", file.ID)
			resolvedCount++
		}
	}

	return resolvedCount, nil
}
