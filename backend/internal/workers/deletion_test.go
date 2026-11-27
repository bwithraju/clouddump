package workers

import (
	"bytes"
	"context"
	"errors"
	"io"
	"os"
	"testing"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/chunks"
	"github.com/bwithraju/clouddump/backend/internal/database"
	"github.com/bwithraju/clouddump/backend/internal/providers"
	"github.com/bwithraju/clouddump/backend/internal/storage"
)

func setupTestDeletionEnv(t *testing.T) (*storage.StorageManager, database.Repository, map[string]string) {
	mgr := storage.NewStorageManager(storage.NewMaxAvailableStrategy())

	d1, err := os.MkdirTemp("", "del_test_n1_*")
	if err != nil {
		t.Fatalf("failed creating temp dir: %v", err)
	}
	d2, err := os.MkdirTemp("", "del_test_n2_*")
	if err != nil {
		t.Fatalf("failed creating temp dir: %v", err)
	}

	p1, _ := providers.NewLocalStorageProvider(d1, 50*1024*1024)
	p2, _ := providers.NewLocalStorageProvider(d2, 50*1024*1024)

	n1, _ := storage.NewStorageNode("node1", "Node 1", p1)
	n2, _ := storage.NewStorageNode("node2", "Node 2", p2)

	_ = mgr.RegisterNode(n1)
	_ = mgr.RegisterNode(n2)

	dirs := map[string]string{"node1": d1, "node2": d2}
	repo := database.NewMemoryRepository()
	return mgr, repo, dirs
}

func cleanupTestDeletionDirs(dirs map[string]string) {
	for _, d := range dirs {
		_ = os.RemoveAll(d)
	}
}

func TestDeletionWorker_DeleteFileSuccess(t *testing.T) {
	mgr, repo, dirs := setupTestDeletionEnv(t)
	defer cleanupTestDeletionDirs(dirs)

	ctx := context.Background()

	// 1. Create file record
	file := &database.FileRecord{
		ID:          "file_del_001",
		UserID:      "user_1",
		Filename:    "document.pdf",
		Size:        2048,
		MimeType:    "application/pdf",
		ChunkSize:   1024,
		TotalChunks: 2,
		Status:      string(chunks.FileStatusCompleted),
	}
	if err := repo.Files().CreateFile(ctx, file); err != nil {
		t.Fatalf("CreateFile failed: %v", err)
	}

	// 2. Store 2 chunks on storage nodes
	chunk1Data := bytes.Repeat([]byte("A"), 1024)
	chunk2Data := bytes.Repeat([]byte("B"), 1024)

	obj1, _, err := mgr.StoreChunk(ctx, "node1", "chk_001_0", bytes.NewReader(chunk1Data), 1024)
	if err != nil {
		t.Fatalf("StoreChunk 0 failed: %v", err)
	}
	obj2, _, err := mgr.StoreChunk(ctx, "node2", "chk_001_1", bytes.NewReader(chunk2Data), 1024)
	if err != nil {
		t.Fatalf("StoreChunk 1 failed: %v", err)
	}

	c1 := &database.ChunkRecord{
		ID:               "chk_001_0",
		FileID:           file.ID,
		ChunkIndex:       0,
		Size:             1024,
		Checksum:         "hash1",
		StorageNodeID:    "node1",
		ProviderObjectID: obj1,
		Status:           string(chunks.ChunkStatusStored),
	}
	c2 := &database.ChunkRecord{
		ID:               "chk_001_1",
		FileID:           file.ID,
		ChunkIndex:       1,
		Size:             1024,
		Checksum:         "hash2",
		StorageNodeID:    "node2",
		ProviderObjectID: obj2,
		Status:           string(chunks.ChunkStatusStored),
	}
	_ = repo.Chunks().CreateChunk(ctx, c1)
	_ = repo.Chunks().CreateChunk(ctx, c2)

	// 3. Run DeletionWorker
	worker := NewDeletionWorker(mgr, repo, 4)
	if err := worker.DeleteFile(ctx, file.ID); err != nil {
		t.Fatalf("DeleteFile failed: %v", err)
	}

	// 4. Verify file status moved to DELETED
	updatedFile, err := repo.Files().GetFile(ctx, file.ID)
	if err != nil {
		t.Fatalf("GetFile failed: %v", err)
	}
	if updatedFile.Status != string(chunks.FileStatusDeleted) {
		t.Errorf("expected file status DELETED, got %s", updatedFile.Status)
	}

	// 5. Verify chunk records deleted
	remainingChunks, err := repo.Chunks().ListChunksByFile(ctx, file.ID)
	if err != nil {
		t.Fatalf("ListChunksByFile failed: %v", err)
	}
	if len(remainingChunks) != 0 {
		t.Errorf("expected 0 chunks in DB, got %d", len(remainingChunks))
	}

	// 6. Verify chunks no longer accessible on storage nodes
	if _, err := mgr.GetChunk(ctx, "node1", obj1); err == nil {
		t.Errorf("expected chunk 0 to be deleted from node1, but was still accessible")
	}
	if _, err := mgr.GetChunk(ctx, "node2", obj2); err == nil {
		t.Errorf("expected chunk 1 to be deleted from node2, but was still accessible")
	}
}

func TestDeletionWorker_IdempotentOnAlreadyDeletedChunks(t *testing.T) {
	mgr, repo, dirs := setupTestDeletionEnv(t)
	defer cleanupTestDeletionDirs(dirs)

	ctx := context.Background()

	file := &database.FileRecord{
		ID:          "file_del_002",
		UserID:      "user_1",
		Filename:    "missing_remote.zip",
		Size:        1024,
		MimeType:    "application/zip",
		ChunkSize:   1024,
		TotalChunks: 1,
		Status:      string(chunks.FileStatusDeleting),
	}
	_ = repo.Files().CreateFile(ctx, file)

	// Create chunk record pointing to non-existent provider object
	c := &database.ChunkRecord{
		ID:               "chk_002_0",
		FileID:           file.ID,
		ChunkIndex:       0,
		Size:             1024,
		Checksum:         "hash_nonexistent",
		StorageNodeID:    "node1",
		ProviderObjectID: "non_existent_obj_12345",
		Status:           string(chunks.ChunkStatusStored),
	}
	_ = repo.Chunks().CreateChunk(ctx, c)

	worker := NewDeletionWorker(mgr, repo, 2)
	// Must succeed idempotently even though chunk is already gone on node
	if err := worker.DeleteFile(ctx, file.ID); err != nil {
		t.Fatalf("expected idempotent success for already deleted chunk, got: %v", err)
	}

	updatedFile, _ := repo.Files().GetFile(ctx, file.ID)
	if updatedFile.Status != string(chunks.FileStatusDeleted) {
		t.Errorf("expected file status DELETED, got %s", updatedFile.Status)
	}
}

func TestStuckDeletionSweeper_FinishesStuckFilesOlderThan1Hour(t *testing.T) {
	mgr, repo, dirs := setupTestDeletionEnv(t)
	defer cleanupTestDeletionDirs(dirs)

	ctx := context.Background()

	// 1. Create a file stuck in DELETING for 10 days
	tenDaysAgo := time.Now().UTC().Add(-10 * 24 * time.Hour)
	stuckFile := &database.FileRecord{
		ID:          "file_stuck_10days",
		UserID:      "user_stuck",
		Filename:    "stuck_movie.mp4",
		Size:        227 * 1024 * 1024,
		MimeType:    "video/mp4",
		ChunkSize:   2 * 1024 * 1024,
		TotalChunks: 1,
		Status:      string(chunks.FileStatusDeleting),
		CreatedAt:   tenDaysAgo,
		UpdatedAt:   tenDaysAgo,
	}
	_ = repo.Files().CreateFile(ctx, stuckFile)

	// Store a test chunk
	chunkData := bytes.Repeat([]byte("C"), 1024)
	objID, _, _ := mgr.StoreChunk(ctx, "node1", "chk_stuck_0", bytes.NewReader(chunkData), 1024)
	_ = repo.Chunks().CreateChunk(ctx, &database.ChunkRecord{
		ID:               "chk_stuck_0",
		FileID:           stuckFile.ID,
		ChunkIndex:       0,
		Size:             1024,
		Checksum:         "hash_stuck",
		StorageNodeID:    "node1",
		ProviderObjectID: objID,
		Status:           string(chunks.ChunkStatusStored),
	})

	// Also create a newly deleting file (only 5 minutes ago)
	fiveMinutesAgo := time.Now().UTC().Add(-5 * time.Minute)
	recentFile := &database.FileRecord{
		ID:          "file_recent_deleting",
		UserID:      "user_stuck",
		Filename:    "fresh.txt",
		Size:        100,
		Status:      string(chunks.FileStatusDeleting),
		CreatedAt:   fiveMinutesAgo,
		UpdatedAt:   fiveMinutesAgo,
	}
	_ = repo.Files().CreateFile(ctx, recentFile)

	// 2. Initialize StuckDeletionSweeper with 1 hour threshold
	worker := NewDeletionWorker(mgr, repo, 4)
	sweeper := NewStuckDeletionSweeper(worker, repo, 1*time.Minute, 1*time.Hour)

	// 3. Run Sweep manually
	swept, err := sweeper.Sweep(ctx)
	if err != nil {
		t.Fatalf("Sweep failed: %v", err)
	}

	if swept != 1 {
		t.Fatalf("expected 1 file to be swept, got %d", swept)
	}

	// 4. Verify stuck file is now DELETED
	f1, _ := repo.Files().GetFile(ctx, stuckFile.ID)
	if f1.Status != string(chunks.FileStatusDeleted) {
		t.Errorf("expected stuck file status DELETED, got %s", f1.Status)
	}

	// 5. Verify recent file is NOT touched (still DELETING)
	f2, _ := repo.Files().GetFile(ctx, recentFile.ID)
	if f2.Status != string(chunks.FileStatusDeleting) {
		t.Errorf("expected recent file to still be DELETING, got %s", f2.Status)
	}
}

func TestDeletionWorker_SurfacesErrorOnFailure(t *testing.T) {
	mgr := storage.NewStorageManager(storage.NewMaxAvailableStrategy())
	repo := database.NewMemoryRepository()

	// Storage node that fails deletions
	failProvider := &failingDeleteProvider{}
	failNode, _ := storage.NewStorageNode("fail_node", "Failing Node", failProvider)
	_ = mgr.RegisterNode(failNode)

	ctx := context.Background()

	file := &database.FileRecord{
		ID:          "file_fail_001",
		UserID:      "user_1",
		Filename:    "corrupted_delete.dat",
		Size:        1024,
		TotalChunks: 1,
		Status:      string(chunks.FileStatusDeleting),
	}
	_ = repo.Files().CreateFile(ctx, file)

	_ = repo.Chunks().CreateChunk(ctx, &database.ChunkRecord{
		ID:               "chk_fail_0",
		FileID:           file.ID,
		ChunkIndex:       0,
		Size:             1024,
		StorageNodeID:    "fail_node",
		ProviderObjectID: "fail_obj",
		Status:           string(chunks.ChunkStatusStored),
	})

	worker := NewDeletionWorker(mgr, repo, 2)
	err := worker.DeleteFile(ctx, file.ID)
	if err == nil {
		t.Fatalf("expected error from failing node, got nil")
	}

	// Verify status is DELETION_FAILED and error message is populated
	f, _ := repo.Files().GetFile(ctx, file.ID)
	if f.Status != string(chunks.FileStatusDeletionFailed) {
		t.Errorf("expected file status DELETION_FAILED, got %s", f.Status)
	}
	if f.ErrorMessage == "" {
		t.Errorf("expected error_message to be surfaced on file, got empty string")
	}
}

type failingDeleteProvider struct{}

func (p *failingDeleteProvider) ProviderType() string { return "failing_mock" }
func (p *failingDeleteProvider) DeleteChunk(ctx context.Context, objectID string) error {
	return errors.New("simulated fatal drive quota / connection failure")
}
func (p *failingDeleteProvider) StoreChunk(ctx context.Context, chunkID string, r io.Reader, size int64) (string, int64, error) {
	return "mock", size, nil
}
func (p *failingDeleteProvider) GetChunk(ctx context.Context, objectID string) (io.ReadCloser, error) {
	return nil, nil
}
func (p *failingDeleteProvider) GetTotalCapacity(ctx context.Context) (int64, error) {
	return 100 * 1024 * 1024, nil
}
func (p *failingDeleteProvider) GetAvailableCapacity(ctx context.Context) (int64, error) {
	return 100 * 1024 * 1024, nil
}
func (p *failingDeleteProvider) HealthCheck(ctx context.Context) (bool, error) {
	return true, nil
}
