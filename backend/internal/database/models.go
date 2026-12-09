package database

import (
	"time"
)

// User represents a CloudDump account owner.
type User struct {
	ID           string    `json:"id" db:"id"`
	Email        string    `json:"email" db:"email"`
	PasswordHash string    `json:"-" db:"password_hash"`
	Name         string    `json:"name" db:"name"`
	CreatedAt    time.Time `json:"created_at" db:"created_at"`
	UpdatedAt    time.Time `json:"updated_at" db:"updated_at"`
}

// StorageNodeRecord represents a storage node persisted in PostgreSQL.
type StorageNodeRecord struct {
	ID                string    `json:"id" db:"id"`
	UserID            string    `json:"user_id" db:"user_id"`
	Provider          string    `json:"provider" db:"provider"`
	Name              string    `json:"name" db:"name"`
	AccountEmail      string    `json:"account_email" db:"account_email"`
	TotalCapacity     int64     `json:"total_capacity" db:"total_capacity"`
	UsedCapacity      int64     `json:"used_capacity" db:"used_capacity"`
	AvailableCapacity int64     `json:"available_capacity" db:"available_capacity"`
	Status            string    `json:"status" db:"status"`
	CreatedAt         time.Time `json:"created_at" db:"created_at"`
	UpdatedAt         time.Time `json:"updated_at" db:"updated_at"`
}

// DeletionProgress tracks real-time chunk purge progress for a file being deleted.
type DeletionProgress struct {
	DeletedChunks int `json:"deleted_chunks"`
	TotalChunks   int `json:"total_chunks"`
	Percent       int `json:"percent"`
}

// FileRecord represents a file metadata entry persisted in PostgreSQL.
type FileRecord struct {
	ID           string    `json:"id" db:"id"`
	UserID       string    `json:"user_id" db:"user_id"`
	Filename     string    `json:"filename" db:"filename"`
	Size         int64     `json:"size" db:"size"`
	MimeType     string    `json:"mime_type" db:"mime_type"`
	ChunkSize    int64     `json:"chunk_size" db:"chunk_size"`
	TotalChunks  int       `json:"total_chunks" db:"total_chunks"`
	Status       string    `json:"status" db:"status"`
	Checksum     string    `json:"checksum,omitempty" db:"checksum"`
	ErrorMessage      string            `json:"error_message,omitempty" db:"error_message"`
	ReplicaCount      int               `json:"replica_count" db:"-"`
	ReplicationStatus string            `json:"replication_status,omitempty" db:"-"`
	DeletionProgress  *DeletionProgress `json:"deletion_progress,omitempty" db:"-"`
	CreatedAt         time.Time `json:"created_at" db:"created_at"`
	UpdatedAt         time.Time `json:"updated_at" db:"updated_at"`
}

// UploadSessionRecord represents a persistent upload session in PostgreSQL.
type UploadSessionRecord struct {
	ID           string    `json:"id" db:"id"`
	FileID       string    `json:"file_id" db:"file_id"`
	UserID       string    `json:"user_id" db:"user_id"`
	Filename     string    `json:"filename" db:"filename"`
	MimeType     string    `json:"mime_type" db:"mime_type"`
	TotalSize    int64     `json:"total_size" db:"total_size"`
	ChunkSize    int64     `json:"chunk_size" db:"chunk_size"`
	TotalChunks  int       `json:"total_chunks" db:"total_chunks"`
	Status       string    `json:"status" db:"status"`
	ExpectedHash string    `json:"expected_hash" db:"expected_hash"`
	CreatedAt    time.Time `json:"created_at" db:"created_at"`
	UpdatedAt    time.Time `json:"updated_at" db:"updated_at"`
}

// ChunkReplicaRecord represents replica metadata for a chunk on a secondary node.
type ChunkReplicaRecord struct {
	StorageNodeID    string `json:"storage_node_id"`
	ProviderObjectID string `json:"provider_object_id"`
	Status           string `json:"status"`
}

// ChunkRecord represents a chunk metadata entry persisted in PostgreSQL.
type ChunkRecord struct {
	ID               string               `json:"id" db:"id"`
	FileID           string               `json:"file_id" db:"file_id"`
	ChunkIndex       int                  `json:"chunk_index" db:"chunk_index"`
	Size             int64                `json:"size" db:"size"`
	Checksum         string               `json:"checksum" db:"checksum"`
	StorageNodeID    string               `json:"storage_node_id" db:"storage_node_id"`
	ProviderObjectID string               `json:"provider_object_id" db:"provider_object_id"`
	Status           string               `json:"status" db:"status"`
	Replicas         []ChunkReplicaRecord `json:"replicas,omitempty"`
	CreatedAt        time.Time            `json:"created_at" db:"created_at"`
}

// OAuthTokenRecord represents a stored OAuth credential for a user and external provider.
type OAuthTokenRecord struct {
	ID           string    `json:"id" db:"id"`
	UserID       string    `json:"user_id" db:"user_id"`
	Provider     string    `json:"provider" db:"provider"`
	AccessToken  string    `json:"-" db:"access_token"`
	RefreshToken string    `json:"-" db:"refresh_token"`
	TokenType    string    `json:"token_type" db:"token_type"`
	Expiry       time.Time `json:"expiry" db:"expiry"`
	CreatedAt    time.Time `json:"created_at" db:"created_at"`
	UpdatedAt    time.Time `json:"updated_at" db:"updated_at"`
}

// SessionRecord represents a persistent user authentication session in PostgreSQL.
type SessionRecord struct {
	Token     string    `json:"token" db:"token"`
	UserID    string    `json:"user_id" db:"user_id"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
	ExpiresAt time.Time `json:"expires_at" db:"expires_at"`
}
