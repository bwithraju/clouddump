package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"sort"
	"sync"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/database"
)

// FilePoolUsage summarizes CloudDump pool chunk usage for a single stored file.
type FilePoolUsage struct {
	FileID     string `json:"file_id"`
	Filename   string `json:"filename"`
	Status     string `json:"status"`
	FileSize   int64  `json:"file_size"`
	ChunkBytes int64  `json:"chunk_bytes"`
	ChunkCount int    `json:"chunk_count"`
}

// PoolStats provides aggregated metrics across all registered storage nodes,
// strictly separating CloudDump Pool usage from Personal Google Drive usage.
type PoolStats struct {
	TotalCapacity       int64           `json:"total_capacity"`
	UsedCapacity        int64           `json:"used_capacity"`
	AvailableCapacity   int64           `json:"available_capacity"`
	NodeCount           int             `json:"node_count"`
	OnlineNodes         int             `json:"online_nodes"`
	OfflineNodes        int             `json:"offline_nodes"`
	Nodes               []NodeStats     `json:"nodes"`
	PoolUsedBytes       int64           `json:"pool_used_bytes"`
	PoolPercent         float64         `json:"pool_percent"`
	OrphanedChunksCount int64           `json:"orphaned_chunks_count"`
	OrphanedBytes       int64           `json:"orphaned_bytes"`
	FileBreakdown       []FilePoolUsage `json:"file_breakdown,omitempty"`
	DriveLimitBytes     int64           `json:"drive_limit_bytes"`
	DriveTotalUsedBytes int64           `json:"drive_total_used_bytes"`
	PersonalDriveBytes  int64           `json:"personal_drive_bytes"`
	DriveTrashBytes     int64           `json:"drive_trash_bytes"`
	DriveOtherBytes     int64           `json:"drive_other_bytes"`
	DriveFreeBytes      int64           `json:"drive_free_bytes"`
}

// StorageManager manages the logical storage pool, nodes, and capacity-aware chunk operations.
type StorageManager struct {
	nodes    map[string]*StorageNode
	strategy AllocationStrategy
	mu       sync.RWMutex
}

// NewStorageManager instantiates a StorageManager with the specified allocation strategy.
func NewStorageManager(strategy AllocationStrategy) *StorageManager {
	if strategy == nil {
		strategy = NewMaxAvailableStrategy()
	}
	return &StorageManager{
		nodes:    make(map[string]*StorageNode),
		strategy: strategy,
	}
}

// SetAllocationStrategy dynamically updates the chunk placement algorithm.
func (m *StorageManager) SetAllocationStrategy(strategy AllocationStrategy) {
	if strategy == nil {
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.strategy = strategy
}

// RegisterNode adds a new storage node to the logical pool.
func (m *StorageManager) RegisterNode(node *StorageNode) error {
	if node == nil {
		return errors.New("cannot register nil node")
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	if _, exists := m.nodes[node.ID]; exists {
		return fmt.Errorf("%w: %s", ErrDuplicateNodeID, node.ID)
	}

	m.nodes[node.ID] = node
	return nil
}

// UnregisterNode removes a storage node by ID from the pool.
func (m *StorageManager) UnregisterNode(nodeID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	if _, exists := m.nodes[nodeID]; !exists {
		return fmt.Errorf("%w: %s", ErrNodeNotFound, nodeID)
	}

	delete(m.nodes, nodeID)
	return nil
}

// GetNode retrieves a registered node by ID.
func (m *StorageManager) GetNode(nodeID string) (*StorageNode, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	node, exists := m.nodes[nodeID]
	if !exists {
		return nil, fmt.Errorf("%w: %s", ErrNodeNotFound, nodeID)
	}
	return node, nil
}

// ListNodes returns a deterministically ordered slice of all registered storage nodes.
func (m *StorageManager) ListNodes() []*StorageNode {
	m.mu.RLock()
	defer m.mu.RUnlock()

	nodes := make([]*StorageNode, 0, len(m.nodes))
	for _, n := range m.nodes {
		nodes = append(nodes, n)
	}
	sort.Slice(nodes, func(i, j int) bool {
		if !nodes[i].CreatedAt.Equal(nodes[j].CreatedAt) {
			if nodes[i].CreatedAt.IsZero() {
				return false
			}
			if nodes[j].CreatedAt.IsZero() {
				return true
			}
			return nodes[i].CreatedAt.Before(nodes[j].CreatedAt)
		}
		return nodes[i].ID < nodes[j].ID
	})
	return nodes
}

// GetPoolStats computes the total, used, and available capacity across all online nodes.
func (m *StorageManager) GetPoolStats(ctx context.Context) PoolStats {
	return m.GetPoolStatsForUser(ctx, "")
}

// GetPoolStatsForUser computes pool metrics, filtering nodes accessible by the given user.
// Nodes with an empty UserID are considered system/shared nodes accessible to all users.
func (m *StorageManager) GetPoolStatsForUser(ctx context.Context, userID string) PoolStats {
	m.mu.RLock()
	defer m.mu.RUnlock()

	stats := PoolStats{
		Nodes: make([]NodeStats, 0, len(m.nodes)),
	}

	for _, n := range m.nodes {
		// Filter out nodes belonging to another user
		if userID != "" && n.UserID != "" && n.UserID != userID {
			continue
		}
		nodeStats := n.GetStats()
		stats.Nodes = append(stats.Nodes, nodeStats)
		stats.NodeCount++

		stats.TotalCapacity += nodeStats.TotalCapacity
		stats.UsedCapacity += nodeStats.UsedCapacity
		stats.AvailableCapacity += nodeStats.AvailableCapacity

		if nodeStats.Status == NodeStatusOnline {
			stats.OnlineNodes++
		} else {
			stats.OfflineNodes++
		}
	}

	sort.Slice(stats.Nodes, func(i, j int) bool {
		if !stats.Nodes[i].CreatedAt.Equal(stats.Nodes[j].CreatedAt) {
			if stats.Nodes[i].CreatedAt.IsZero() {
				return false
			}
			if stats.Nodes[j].CreatedAt.IsZero() {
				return true
			}
			return stats.Nodes[i].CreatedAt.Before(stats.Nodes[j].CreatedAt)
		}
		return stats.Nodes[i].ID < stats.Nodes[j].ID
	})

	return stats
}

// SelectNodeForChunk selects a suitable storage node based on current capacity and allocation strategy.
func (m *StorageManager) SelectNodeForChunk(chunkSize int64, excludedNodeIDs ...string) (*StorageNode, error) {
	return m.SelectNodeForChunkForUser("", chunkSize, excludedNodeIDs...)
}

// SelectNodeForChunkForUser selects a suitable storage node accessible by a specific user.
func (m *StorageManager) SelectNodeForChunkForUser(userID string, chunkSize int64, excludedNodeIDs ...string) (*StorageNode, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	excluded := make(map[string]bool, len(excludedNodeIDs))
	for _, id := range excludedNodeIDs {
		excluded[id] = true
	}

	var userNodes []*StorageNode
	var allNodes []*StorageNode
	for _, n := range m.nodes {
		allNodes = append(allNodes, n)
		if userID != "" && (n.UserID == userID || n.UserID == "") {
			userNodes = append(userNodes, n)
		}
	}

	candidateNodes := allNodes
	if userID != "" && len(userNodes) > 0 {
		candidateNodes = userNodes
	} else if userID != "" && len(userNodes) == 0 {
		// User has no connected storage nodes
		return nil, ErrNoAvailableNodes
	}

	return m.strategy.SelectNode(candidateNodes, chunkSize, excluded)
}

// AllocateAndReserveNode atomically selects a node and reserves the chunk capacity.
func (m *StorageManager) AllocateAndReserveNode(chunkSize int64, excludedNodeIDs ...string) (*StorageNode, error) {
	return m.AllocateAndReserveNodeForUser("", chunkSize, excludedNodeIDs...)
}

// AllocateAndReserveNodeForUser atomically selects a node for the user and reserves chunk capacity.
func (m *StorageManager) AllocateAndReserveNodeForUser(userID string, chunkSize int64, excludedNodeIDs ...string) (*StorageNode, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	excluded := make(map[string]bool, len(excludedNodeIDs))
	for _, id := range excludedNodeIDs {
		excluded[id] = true
	}

	var userNodes []*StorageNode
	var allNodes []*StorageNode
	for _, n := range m.nodes {
		allNodes = append(allNodes, n)
		if userID != "" && (n.UserID == userID || n.UserID == "") {
			userNodes = append(userNodes, n)
		}
	}

	candidateNodes := allNodes
	if userID != "" && len(userNodes) > 0 {
		candidateNodes = userNodes
	} else if userID != "" && len(userNodes) == 0 {
		return nil, ErrNoAvailableNodes
	}

	selected, err := m.strategy.SelectNode(candidateNodes, chunkSize, excluded)
	if err != nil {
		return nil, err
	}

	if !selected.ReserveCapacity(chunkSize) {
		return nil, fmt.Errorf("%w: failed to reserve %d bytes on node %s", ErrInsufficientNodeCapacity, chunkSize, selected.ID)
	}

	return selected, nil
}

// AllocateBatch plans node allocations for a series of chunks.
func (m *StorageManager) AllocateBatch(chunkSizes []int64) ([]*StorageNode, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	allocated := make([]*StorageNode, 0, len(chunkSizes))
	for _, size := range chunkSizes {
		nodes := make([]*StorageNode, 0, len(m.nodes))
		for _, n := range m.nodes {
			nodes = append(nodes, n)
		}

		selected, err := m.strategy.SelectNode(nodes, size, nil)
		if err != nil {
			// Rollback reservations
			for idx, n := range allocated {
				n.ReleaseCapacity(chunkSizes[idx])
			}
			return nil, err
		}

		if !selected.ReserveCapacity(size) {
			for idx, n := range allocated {
				n.ReleaseCapacity(chunkSizes[idx])
			}
			return nil, fmt.Errorf("%w: failed to reserve %d bytes on node %s", ErrInsufficientNodeCapacity, size, selected.ID)
		}

		allocated = append(allocated, selected)
	}

	return allocated, nil
}

// StoreChunk stores a chunk on a specific node with capacity reservation and release safeguards.
func (m *StorageManager) StoreChunk(ctx context.Context, nodeID string, chunkID string, r io.Reader, size int64) (string, int64, error) {
	node, err := m.GetNode(nodeID)
	if err != nil {
		return "", 0, err
	}

	if !node.IsOnline() {
		return "", 0, fmt.Errorf("%w: node %s", ErrNodeUnavailable, nodeID)
	}

	// Store on provider
	objectID, written, err := node.Provider.StoreChunk(ctx, chunkID, r, size)
	if err != nil {
		return "", 0, fmt.Errorf("failed to store chunk on node %s: %w", nodeID, err)
	}

	// Refresh node metrics to reflect newly written chunk
	_ = node.RefreshCapacity(ctx)

	return objectID, written, nil
}

// GetChunk opens a streaming read handle to a chunk from the designated node.
func (m *StorageManager) GetChunk(ctx context.Context, nodeID string, objectID string) (io.ReadCloser, error) {
	node, err := m.GetNode(nodeID)
	if err != nil {
		return nil, err
	}

	if !node.IsOnline() {
		return nil, fmt.Errorf("%w: node %s", ErrNodeUnavailable, nodeID)
	}

	rc, err := node.Provider.GetChunk(ctx, objectID)
	if err != nil {
		return nil, fmt.Errorf("failed to get chunk from node %s: %w", nodeID, err)
	}

	return rc, nil
}

// DeleteChunk permanently removes a chunk from the designated node.
func (m *StorageManager) DeleteChunk(ctx context.Context, nodeID string, objectID string) error {
	node, err := m.GetNode(nodeID)
	if err != nil {
		return err
	}

	if err := node.Provider.DeleteChunk(ctx, objectID); err != nil {
		return fmt.Errorf("failed to delete chunk from node %s: %w", nodeID, err)
	}

	_ = node.RefreshCapacity(ctx)
	return nil
}

// RunHealthChecks evaluates all nodes and updates their statuses concurrently.
func (m *StorageManager) RunHealthChecks(ctx context.Context) map[string]bool {
	m.mu.RLock()
	nodes := make([]*StorageNode, 0, len(m.nodes))
	for _, n := range m.nodes {
		nodes = append(nodes, n)
	}
	m.mu.RUnlock()

	results := make(map[string]bool)
	var wg sync.WaitGroup
	var mu sync.Mutex

	for _, n := range nodes {
		wg.Add(1)
		go func(target *StorageNode) {
			defer wg.Done()
			checkCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
			defer cancel()

			healthy, _ := target.CheckHealth(checkCtx)
			mu.Lock()
			results[target.ID] = healthy
			mu.Unlock()
		}(n)
	}

	wg.Wait()
	return results
}

// SetNodeSimulatedOffline toggles simulated offline status for a specific node.
func (m *StorageManager) SetNodeSimulatedOffline(nodeID string, offline bool) error {
	node, err := m.GetNode(nodeID)
	if err != nil {
		return err
	}
	node.SetSimulatedOffline(offline)
	return nil
}

// ReconcileResult details the impact of node health check evaluation on stored files.
type ReconcileResult struct {
	OfflineNodes   []string `json:"offline_nodes"`
	OnlineNodes    []string `json:"online_nodes"`
	DegradedFiles  []string `json:"degraded_files"`
	RecoveredFiles []string `json:"recovered_files"`
}

// ReconcileNodeFailures probes all nodes and updates affected files' statuses in the database.
func (m *StorageManager) ReconcileNodeFailures(ctx context.Context, repo database.Repository) (*ReconcileResult, error) {
	healthResults := m.RunHealthChecks(ctx)

	result := &ReconcileResult{
		OfflineNodes:   make([]string, 0),
		OnlineNodes:    make([]string, 0),
		DegradedFiles:  make([]string, 0),
		RecoveredFiles: make([]string, 0),
	}

	for nodeID, healthy := range healthResults {
		if !healthy {
			result.OfflineNodes = append(result.OfflineNodes, nodeID)
		} else {
			result.OnlineNodes = append(result.OnlineNodes, nodeID)
		}
	}

	if repo == nil {
		return result, nil
	}

	// 1. Identify files affected by offline nodes
	degradedSet := make(map[string]bool)
	for _, offlineNodeID := range result.OfflineNodes {
		chunksOnNode, err := repo.Chunks().ListChunksByNode(ctx, offlineNodeID)
		if err != nil {
			continue
		}
		for _, c := range chunksOnNode {
			degradedSet[c.FileID] = true
		}
	}

	// Mark affected files as DEGRADED if currently COMPLETED
	for fileID := range degradedSet {
		file, err := repo.Files().GetFile(ctx, fileID)
		if err == nil && file.Status == "COMPLETED" {
			_ = repo.Files().UpdateFileStatus(ctx, fileID, "DEGRADED")
			result.DegradedFiles = append(result.DegradedFiles, fileID)
		}
	}

	// 2. Check currently DEGRADED files to see if their nodes are all back online
	allFiles, err := repo.Files().ListFilesByUser(ctx, "")
	if err == nil {
		for _, f := range allFiles {
			if f.Status == "DEGRADED" && !degradedSet[f.ID] {
				// Verify all chunks and replicas for this file are on online nodes
				fileChunks, err := repo.Chunks().ListChunksByFile(ctx, f.ID)
				if err == nil && len(fileChunks) > 0 {
					allOnline := true
					for _, c := range fileChunks {
						node, err := m.GetNode(c.StorageNodeID)
						if err != nil || !node.IsOnline() {
							allOnline = false
							break
						}
						for _, rep := range c.Replicas {
							repNode, err := m.GetNode(rep.StorageNodeID)
							if err != nil || !repNode.IsOnline() {
								allOnline = false
								break
							}
						}
					}
					if allOnline {
						_ = repo.Files().UpdateFileStatus(ctx, f.ID, "COMPLETED")
						result.RecoveredFiles = append(result.RecoveredFiles, f.ID)
					}
				}
			}
		}
	}

	return result, nil
}
