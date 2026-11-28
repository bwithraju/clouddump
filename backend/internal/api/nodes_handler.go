package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sort"

	"github.com/bwithraju/clouddump/backend/internal/auth"
	"github.com/bwithraju/clouddump/backend/internal/database"
	"github.com/bwithraju/clouddump/backend/internal/providers"
	"github.com/bwithraju/clouddump/backend/internal/storage"
)

// NodesHandler serves endpoints for querying storage node metrics, pool status, and failure simulations.
type NodesHandler struct {
	storageManager *storage.StorageManager
	repo           database.Repository
}

// NewNodesHandler constructs a NodesHandler.
func NewNodesHandler(mgr *storage.StorageManager, repo database.Repository) *NodesHandler {
	return &NodesHandler{
		storageManager: mgr,
		repo:           repo,
	}
}

// List handles GET /api/nodes - returns all registered storage nodes with their metrics.
func (h *NodesHandler) List(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID := auth.GetEffectiveUserID(r)
	stats := h.storageManager.GetPoolStatsForUser(r.Context(), userID)
	h.enrichPoolStats(r.Context(), userID, &stats)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(stats.Nodes)
}

// Stats handles GET /api/nodes/stats - returns aggregated pool metrics (total, used, free, online).
func (h *NodesHandler) Stats(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID := auth.GetEffectiveUserID(r)
	stats := h.storageManager.GetPoolStatsForUser(r.Context(), userID)
	h.enrichPoolStats(r.Context(), userID, &stats)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(stats)
}

// enrichPoolStats populates separated CloudDump Pool usage, orphaned chunks, per-file breakdown,
// and Personal Google Drive quota breakdown without merging pool and personal usage into a single figure.
func (h *NodesHandler) enrichPoolStats(ctx context.Context, userID string, stats *storage.PoolStats) {
	if stats == nil {
		return
	}

	fileMap := make(map[string]*database.FileRecord)
	fileUsageMap := make(map[string]*storage.FilePoolUsage)
	if h.repo != nil && h.repo.Files() != nil {
		if userFiles, err := h.repo.Files().ListFilesByUser(ctx, userID); err == nil {
			for _, f := range userFiles {
				if f.Status != "DELETED" {
					fileMap[f.ID] = f
				}
			}
		}
	}

	var (
		totalPoolBytes     int64
		orphanedCount      int64
		orphanedBytes      int64
		driveLimitTotal    int64
		driveUsedTotal     int64
		personalDriveTotal int64
		driveTrashTotal    int64
		driveOtherTotal    int64
		driveFreeTotal     int64
	)

	for i := range stats.Nodes {
		nodeStat := &stats.Nodes[i]
		var nodePoolBytes int64

		if h.repo != nil {
			if h.repo.Chunks() != nil {
				chkList, err := h.repo.Chunks().ListChunksByNode(ctx, nodeStat.ID)
				if err == nil {
					nodeStat.ChunksCount = int64(len(chkList))
					for _, chk := range chkList {
						nodePoolBytes += chk.Size
						parentFile, isActiveFile := fileMap[chk.FileID]
						if !isActiveFile || parentFile.Status == "FAILED" || parentFile.Status == "DELETION_FAILED" {
							orphanedCount++
							orphanedBytes += chk.Size
						} else {
							fu, exists := fileUsageMap[chk.FileID]
							if !exists {
								fu = &storage.FilePoolUsage{
									FileID:   parentFile.ID,
									Filename: parentFile.Filename,
									Status:   parentFile.Status,
									FileSize: parentFile.Size,
								}
								fileUsageMap[chk.FileID] = fu
							}
							fu.ChunkBytes += chk.Size
							fu.ChunkCount++
						}
					}
				}
			}
			if nodeStat.AccountEmail == "" && h.repo.Nodes() != nil {
				if dbNode, err := h.repo.Nodes().GetNode(ctx, nodeStat.ID); err == nil && dbNode != nil {
					nodeStat.AccountEmail = dbNode.AccountEmail
				}
			}
		}

		nodeStat.PoolUsedBytes = nodePoolBytes
		totalPoolBytes += nodePoolBytes

		// Query detailed Google Drive quota breakdown (limit, usage, usageInDrive, usageInDriveTrash)
		var q providers.DriveQuotaDetails
		gotQuota := false
		if liveNode, err := h.storageManager.GetNode(nodeStat.ID); err == nil && liveNode != nil {
			if gProv, ok := liveNode.Provider.(*providers.GoogleDriveProvider); ok && liveNode.IsOnline() {
				if details, err := gProv.GetQuotaDetails(ctx); err == nil {
					q = details
					gotQuota = true
				}
			}
		}

		if !gotQuota {
			q = providers.DriveQuotaDetails{
				Limit:        nodeStat.TotalCapacity,
				Usage:        nodeStat.UsedCapacity,
				UsageInDrive: nodeStat.UsedCapacity,
			}
		}

		// Google Drive storageQuota fields:
		// - usage: total across Google Account (Drive + Gmail + Google Photos)
		// - usageInDrive: total in Google Drive (includes active Drive files, Pool chunks, and Drive Trash)
		// - usageInDriveTrash: trashed files in Google Drive (subset of usageInDrive)
		inDrive := q.UsageInDrive
		if inDrive == 0 && q.Usage > 0 {
			inDrive = q.Usage
		}

		trashBytes := q.UsageInDriveTrash
		if trashBytes > inDrive {
			trashBytes = inDrive
		}

		activeInDrive := inDrive - trashBytes
		if activeInDrive < 0 {
			activeInDrive = 0
		}

		poolInDrive := nodePoolBytes
		if poolInDrive > activeInDrive {
			poolInDrive = activeInDrive
		}

		personalBytes := activeInDrive - poolInDrive
		if personalBytes < 0 {
			personalBytes = 0
		}

		otherBytes := q.Usage - inDrive
		if otherBytes < 0 {
			otherBytes = 0
		}

		freeBytes := q.Limit - q.Usage
		if freeBytes < 0 {
			freeBytes = 0
		}

		nodeStat.DriveLimitBytes = q.Limit
		nodeStat.DriveUsedBytes = q.Usage
		nodeStat.PersonalUsedBytes = personalBytes
		nodeStat.DriveTrashBytes = trashBytes
		nodeStat.DriveOtherBytes = otherBytes
		nodeStat.DriveFreeBytes = freeBytes

		driveLimitTotal += q.Limit
		driveUsedTotal += q.Usage
		personalDriveTotal += personalBytes
		driveTrashTotal += trashBytes
		driveOtherTotal += otherBytes
		driveFreeTotal += freeBytes
	}

	breakdown := make([]storage.FilePoolUsage, 0, len(fileUsageMap))
	for _, fu := range fileUsageMap {
		breakdown = append(breakdown, *fu)
	}
	sort.Slice(breakdown, func(i, j int) bool {
		return breakdown[i].ChunkBytes > breakdown[j].ChunkBytes
	})

	stats.PoolUsedBytes = totalPoolBytes
	stats.OrphanedChunksCount = orphanedCount
	stats.OrphanedBytes = orphanedBytes
	stats.FileBreakdown = breakdown
	stats.DriveLimitBytes = driveLimitTotal
	stats.DriveTotalUsedBytes = driveUsedTotal
	stats.PersonalDriveBytes = personalDriveTotal
	stats.DriveTrashBytes = driveTrashTotal
	stats.DriveOtherBytes = driveOtherTotal
	stats.DriveFreeBytes = driveFreeTotal

	if driveLimitTotal > 0 {
		stats.PoolPercent = float64(totalPoolBytes) / float64(driveLimitTotal) * 100.0
	}
}

// DisconnectNode handles DELETE /api/nodes/{id} or POST /api/nodes/{id}/disconnect.
// Unregisters node from StorageManager, purges token, and removes database record.
func (h *NodesHandler) DisconnectNode(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodDelete && r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	nodeID := r.PathValue("id")
	if nodeID == "" {
		http.Error(w, "missing node id", http.StatusBadRequest)
		return
	}

	userID := auth.GetEffectiveUserID(r)
	ctx := r.Context()

	// Verify ownership if node exists in memory
	if node, err := h.storageManager.GetNode(nodeID); err == nil && node != nil {
		if userID != "" && node.UserID != "" && node.UserID != userID {
			http.Error(w, "forbidden: access denied to storage node", http.StatusForbidden)
			return
		}
	} else if h.repo != nil && h.repo.Nodes() != nil {
		if dbNode, err := h.repo.Nodes().GetNode(ctx, nodeID); err == nil && dbNode != nil {
			if userID != "" && dbNode.UserID != "" && dbNode.UserID != userID {
				http.Error(w, "forbidden: access denied to storage node", http.StatusForbidden)
				return
			}
		}
	}

	// 1. Unregister from storage manager
	_ = h.storageManager.UnregisterNode(nodeID)

	// 2. Delete database record
	if h.repo != nil && h.repo.Nodes() != nil {
		_ = h.repo.Nodes().DeleteNode(ctx, nodeID)
	}

	// 3. Delete OAuth token for this node
	if h.repo != nil && h.repo.OAuthTokens() != nil && userID != "" {
		tokKey := fmt.Sprintf("google_drive:%s", nodeID)
		_ = h.repo.OAuthTokens().DeleteToken(ctx, userID, tokKey)
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "DISCONNECTED",
		"node_id": nodeID,
		"message": "Storage node disconnected and removed successfully",
	})
}

// CheckNodeHealth handles POST /api/nodes/{id}/check or POST /api/nodes/{id}/health.
// Verifies connection to Google Drive and refreshes capacity.
func (h *NodesHandler) CheckNodeHealth(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	nodeID := r.PathValue("id")
	if nodeID == "" {
		http.Error(w, "missing node id", http.StatusBadRequest)
		return
	}

	node, err := h.storageManager.GetNode(nodeID)
	if err != nil {
		http.Error(w, fmt.Sprintf("node not found: %v", err), http.StatusNotFound)
		return
	}

	userID := auth.GetEffectiveUserID(r)
	if userID != "" && node.UserID != "" && node.UserID != userID {
		http.Error(w, "forbidden: access denied to storage node", http.StatusForbidden)
		return
	}

	ctx := r.Context()
	healthy, checkErr := node.CheckHealth(ctx)
	_ = node.RefreshCapacity(ctx)

	// Persist updated capacity to database
	if h.repo != nil && h.repo.Nodes() != nil {
		nodeStats := node.GetStats()
		_ = h.repo.Nodes().UpdateNodeCapacity(ctx, nodeID, nodeStats.UsedCapacity, nodeStats.AvailableCapacity)
		_ = h.repo.Nodes().UpdateNodeStatus(ctx, nodeID, string(nodeStats.Status))
	}

	nodeStats := node.GetStats()
	if h.repo != nil && h.repo.Chunks() != nil {
		chkList, _ := h.repo.Chunks().ListChunksByNode(ctx, nodeID)
		nodeStats.ChunksCount = int64(len(chkList))
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"healthy": healthy,
		"error":   fmt.Sprintf("%v", checkErr),
		"node":    nodeStats,
	})
}

// SimulateFailureRequest payload for toggling simulated offline status on a storage node.
type SimulateFailureRequest struct {
	Offline bool `json:"offline"`
}

// SimulateFailure handles POST /api/nodes/{id}/simulate-failure.
func (h *NodesHandler) SimulateFailure(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	nodeID := r.PathValue("id")
	if nodeID == "" {
		http.Error(w, "missing node id", http.StatusBadRequest)
		return
	}

	node, err := h.storageManager.GetNode(nodeID)
	if err != nil {
		http.Error(w, fmt.Sprintf("failed to find node: %v", err), http.StatusNotFound)
		return
	}

	userID := auth.GetEffectiveUserID(r)
	if userID != "" && node.UserID != "" && node.UserID != userID {
		http.Error(w, "forbidden: access denied to storage node", http.StatusForbidden)
		return
	}

	var req SimulateFailureRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, fmt.Sprintf("invalid payload: %v", err), http.StatusBadRequest)
		return
	}

	if err := h.storageManager.SetNodeSimulatedOffline(nodeID, req.Offline); err != nil {
		http.Error(w, fmt.Sprintf("failed to update node status: %v", err), http.StatusNotFound)
		return
	}

	// Reconcile affected files and chunks
	reconcileResult, _ := h.storageManager.ReconcileNodeFailures(r.Context(), h.repo)

	node, _ = h.storageManager.GetNode(nodeID)
	nodeStats := node.GetStats()

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"node":            nodeStats,
		"offline":         req.Offline,
		"degraded_files":  reconcileResult.DegradedFiles,
		"recovered_files": reconcileResult.RecoveredFiles,
	})
}

// Reconcile handles POST /api/nodes/reconcile - triggers a full health check and file status reconciliation.
func (h *NodesHandler) Reconcile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	result, err := h.storageManager.ReconcileNodeFailures(r.Context(), h.repo)
	if err != nil {
		http.Error(w, fmt.Sprintf("reconciliation failed: %v", err), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(result)
}
