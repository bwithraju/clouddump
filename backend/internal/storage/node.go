package storage

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/providers"
)

var (
	ErrNodeNotFound     = errors.New("storage node not found")
	ErrNodeUnavailable  = errors.New("storage node is offline or unavailable")
	ErrNodeFull         = errors.New("storage node has insufficient available capacity")
	ErrDuplicateNodeID          = errors.New("storage node with this ID already registered")
	ErrNoAvailableNodes         = errors.New("no online storage nodes available with sufficient capacity")
	ErrInsufficientNodeCapacity = ErrNoAvailableNodes
)

// NodeStatus defines the operational state of a storage node.
type NodeStatus string

const (
	NodeStatusOnline   NodeStatus = "ONLINE"
	NodeStatusOffline  NodeStatus = "OFFLINE"
	NodeStatusDegraded NodeStatus = "DEGRADED"
)

// NodeStats snapshot of node metrics.
type NodeStats struct {
	ID                string     `json:"id"`
	UserID            string     `json:"user_id,omitempty"`
	Name              string     `json:"name"`
	AccountEmail      string     `json:"account_email,omitempty"`
	ProviderType      string     `json:"provider_type"`
	TotalCapacity     int64      `json:"total_capacity"`
	UsedCapacity      int64      `json:"used_capacity"`
	AvailableCapacity int64      `json:"available_capacity"`
	Status            NodeStatus `json:"status"`
	LastHealthCheck   time.Time  `json:"last_health_check"`
	CreatedAt         time.Time  `json:"created_at,omitempty"`
	ChunksCount       int64      `json:"chunks_count"`
	PoolUsedBytes     int64      `json:"pool_used_bytes"`
	DriveLimitBytes   int64      `json:"drive_limit_bytes"`
	DriveUsedBytes    int64      `json:"drive_used_bytes"`
	PersonalUsedBytes int64      `json:"personal_used_bytes"`
	DriveTrashBytes   int64      `json:"drive_trash_bytes"`
	DriveOtherBytes   int64      `json:"drive_other_bytes"`
	DriveFreeBytes    int64      `json:"drive_free_bytes"`
}

// StorageNode encapsulates a StorageProvider with node-level metadata, capacity tracking, and status.
type StorageNode struct {
	ID                string
	UserID            string
	Name              string
	AccountEmail      string
	Provider          providers.StorageProvider
	TotalCapacity     int64
	UsedCapacity      int64
	AvailableCapacity int64
	Status            NodeStatus
	LastHealthCheck   time.Time
	CreatedAt         time.Time
	ChunksCount       int64
	mu                sync.RWMutex
}

// NewStorageNode constructs a new StorageNode wrapping a provider.
func NewStorageNode(id, name string, provider providers.StorageProvider) (*StorageNode, error) {
	if id == "" {
		return nil, errors.New("node ID cannot be empty")
	}
	if name == "" {
		return nil, errors.New("node name cannot be empty")
	}
	if provider == nil {
		return nil, errors.New("provider cannot be nil")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	total, err := provider.GetTotalCapacity(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get provider total capacity: %w", err)
	}

	avail, err := provider.GetAvailableCapacity(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get provider available capacity: %w", err)
	}

	used := total - avail
	if used < 0 {
		used = 0
	}

	now := time.Now().UTC()
	return &StorageNode{
		ID:                id,
		Name:              name,
		Provider:          provider,
		TotalCapacity:     total,
		UsedCapacity:      used,
		AvailableCapacity: avail,
		Status:            NodeStatusOnline,
		LastHealthCheck:   now,
		CreatedAt:         now,
	}, nil
}

// RefreshCapacity queries the underlying provider to sync capacity numbers.
func (n *StorageNode) RefreshCapacity(ctx context.Context) error {
	n.mu.Lock()
	defer n.mu.Unlock()

	total, err := n.Provider.GetTotalCapacity(ctx)
	if err != nil {
		return err
	}
	avail, err := n.Provider.GetAvailableCapacity(ctx)
	if err != nil {
		return err
	}

	n.TotalCapacity = total
	n.AvailableCapacity = avail
	n.UsedCapacity = total - avail
	if n.UsedCapacity < 0 {
		n.UsedCapacity = 0
	}
	return nil
}

// SimulatedOfflineProvider defines optional provider capability to simulate outages.
type SimulatedOfflineProvider interface {
	SetSimulatedOffline(offline bool)
}

// SetSimulatedOffline toggles simulated outage state and updates node status accordingly.
func (n *StorageNode) SetSimulatedOffline(offline bool) {
	n.mu.Lock()
	defer n.mu.Unlock()

	if sp, ok := n.Provider.(SimulatedOfflineProvider); ok {
		sp.SetSimulatedOffline(offline)
	}

	if offline {
		n.Status = NodeStatusOffline
	} else {
		n.Status = NodeStatusOnline
	}
	n.LastHealthCheck = time.Now().UTC()
}

// CheckHealth probes the provider and updates status and timestamp.
func (n *StorageNode) CheckHealth(ctx context.Context) (bool, error) {
	n.mu.Lock()
	defer n.mu.Unlock()

	n.LastHealthCheck = time.Now().UTC()
	healthy, err := n.Provider.HealthCheck(ctx)
	if err != nil || !healthy {
		n.Status = NodeStatusOffline
		return false, err
	}

	n.Status = NodeStatusOnline
	return true, nil
}

// ReserveCapacity attempts to reserve bytes on the node for an upcoming chunk write.
func (n *StorageNode) ReserveCapacity(bytes int64) bool {
	n.mu.Lock()
	defer n.mu.Unlock()

	if n.Status != NodeStatusOnline {
		return false
	}
	if n.AvailableCapacity < bytes {
		return false
	}

	n.AvailableCapacity -= bytes
	n.UsedCapacity += bytes
	return true
}

// ReleaseCapacity reverts a capacity reservation if write aborted.
func (n *StorageNode) ReleaseCapacity(bytes int64) {
	n.mu.Lock()
	defer n.mu.Unlock()

	n.AvailableCapacity += bytes
	if n.UsedCapacity >= bytes {
		n.UsedCapacity -= bytes
	} else {
		n.UsedCapacity = 0
	}
}

// IsOnline returns whether the node is currently in Online status.
func (n *StorageNode) IsOnline() bool {
	n.mu.RLock()
	defer n.mu.RUnlock()
	return n.Status == NodeStatusOnline
}

// SetUserID updates the owner user ID of the storage node.
func (n *StorageNode) SetUserID(userID string) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.UserID = userID
}

// SetAccountEmail updates the connected Google account email.
func (n *StorageNode) SetAccountEmail(email string) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.AccountEmail = email
}

// SetChunksCount updates the cached count of chunks stored on this node.
func (n *StorageNode) SetChunksCount(count int64) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.ChunksCount = count
}

// SetStatus updates the operational status of the storage node.
func (n *StorageNode) SetStatus(status NodeStatus) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.Status = status
}

// SetProvider dynamically updates the storage provider (e.g. on client refresh).
func (n *StorageNode) SetProvider(p providers.StorageProvider) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.Provider = p
}

// GetStats returns a thread-safe copy of node metrics.
func (n *StorageNode) GetStats() NodeStats {
	n.mu.RLock()
	defer n.mu.RUnlock()

	provType := "google_drive"
	if n.Provider != nil {
		provType = n.Provider.ProviderType()
	}

	return NodeStats{
		ID:                n.ID,
		UserID:            n.UserID,
		Name:              n.Name,
		AccountEmail:      n.AccountEmail,
		ProviderType:      provType,
		TotalCapacity:     n.TotalCapacity,
		UsedCapacity:      n.UsedCapacity,
		AvailableCapacity: n.AvailableCapacity,
		Status:            n.Status,
		LastHealthCheck:   n.LastHealthCheck,
		CreatedAt:         n.CreatedAt,
		ChunksCount:       n.ChunksCount,
	}
}
