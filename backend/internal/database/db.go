package database

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

// Config holds PostgreSQL connection parameters.
type Config struct {
	Host     string
	Port     int
	User     string
	Password string
	DBName   string
	SSLMode  string
}

// ConnectionString formats the PostgreSQL connection string.
func (c *Config) ConnectionString() string {
	ssl := c.SSLMode
	if ssl == "" {
		ssl = "disable"
	}
	return fmt.Sprintf("host=%s port=%d user=%s password=%s dbname=%s sslmode=%s",
		c.Host, c.Port, c.User, c.Password, c.DBName, ssl)
}


// withSimpleProtocol forces pgx to use the simple query protocol instead of
// prepared statements. Managed Postgres poolers (PgBouncer in transaction
// mode, e.g. Neon/Supabase poolers) route Parse and Bind to different server
// connections, which breaks unnamed prepared statements with errors like
// "bind message supplies 2 parameters, but prepared statement \"\" requires 1"
// (SQLSTATE 08P01). Simple protocol avoids prepared statements entirely.
func withSimpleProtocol(connStr string) string {
	if strings.Contains(connStr, "prefer_simple_protocol") {
		return connStr
	}
	if strings.Contains(connStr, "://") {
		if strings.Contains(connStr, "?") {
			return connStr + "&prefer_simple_protocol=true"
		}
		return connStr + "?prefer_simple_protocol=true"
	}
	return connStr + " prefer_simple_protocol=true"
}

// ConnectURL initializes a pooled PostgreSQL database connection from a connection string or URL.
func ConnectURL(connStr string) (*sql.DB, error) {
	db, err := sql.Open("pgx", withSimpleProtocol(connStr))
	if err != nil {
		return nil, fmt.Errorf("failed to open postgres connection: %w", err)
	}

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := db.PingContext(ctx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("failed to ping postgres: %w", err)
	}

	return db, nil
}

// Connect initializes and returns a pooled PostgreSQL database connection.
func Connect(cfg Config) (*sql.DB, error) {
	return ConnectURL(cfg.ConnectionString())
}

// SchemaDDL defines the core schema creation script for PostgreSQL.
const SchemaDDL = `
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS storage_nodes (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(64) NOT NULL,
    name VARCHAR(255) NOT NULL,
    account_email VARCHAR(255) DEFAULT '',
    total_capacity BIGINT NOT NULL CHECK (total_capacity >= 0),
    used_capacity BIGINT NOT NULL DEFAULT 0 CHECK (used_capacity >= 0),
    available_capacity BIGINT NOT NULL CHECK (available_capacity >= 0),
    status VARCHAR(32) NOT NULL DEFAULT 'ONLINE',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_storage_nodes_user_id ON storage_nodes(user_id);
CREATE INDEX IF NOT EXISTS idx_storage_nodes_status ON storage_nodes(status);

CREATE TABLE IF NOT EXISTS files (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) REFERENCES users(id) ON DELETE CASCADE,
    filename VARCHAR(255) NOT NULL,
    size BIGINT NOT NULL CHECK (size >= 0),
    mime_type VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
    chunk_size BIGINT NOT NULL CHECK (chunk_size > 0),
    total_chunks INT NOT NULL CHECK (total_chunks >= 0),
    status VARCHAR(32) NOT NULL DEFAULT 'UPLOADING',
    error_message TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_files_user_id ON files(user_id);
CREATE INDEX IF NOT EXISTS idx_files_status ON files(status);
CREATE INDEX IF NOT EXISTS idx_files_created_at ON files(created_at DESC);

CREATE TABLE IF NOT EXISTS chunks (
    id VARCHAR(128) PRIMARY KEY,
    file_id VARCHAR(64) NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL CHECK (chunk_index >= 0),
    size BIGINT NOT NULL CHECK (size >= 0),
    checksum VARCHAR(64) NOT NULL,
    storage_node_id VARCHAR(64) NOT NULL REFERENCES storage_nodes(id) ON DELETE RESTRICT,
    provider_object_id VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_file_chunk_index UNIQUE (file_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_chunks_file_id ON chunks(file_id);
CREATE INDEX IF NOT EXISTS idx_chunks_storage_node_id ON chunks(storage_node_id);
CREATE INDEX IF NOT EXISTS idx_chunks_status ON chunks(status);

CREATE TABLE IF NOT EXISTS chunk_replicas (
    id VARCHAR(128) PRIMARY KEY,
    chunk_id VARCHAR(128) NOT NULL REFERENCES chunks(id) ON DELETE CASCADE,
    storage_node_id VARCHAR(64) NOT NULL REFERENCES storage_nodes(id) ON DELETE RESTRICT,
    provider_object_id VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'STORED',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chunk_replicas_chunk_id ON chunk_replicas(chunk_id);
CREATE INDEX IF NOT EXISTS idx_chunk_replicas_storage_node_id ON chunk_replicas(storage_node_id);

CREATE TABLE IF NOT EXISTS oauth_tokens (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(64) NOT NULL,
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    token_type VARCHAR(64) NOT NULL DEFAULT 'Bearer',
    expiry TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_provider UNIQUE (user_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_oauth_tokens_user_id ON oauth_tokens(user_id);

CREATE TABLE IF NOT EXISTS upload_sessions (
    id VARCHAR(128) PRIMARY KEY,
    file_id VARCHAR(64) NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    user_id VARCHAR(64) NOT NULL,
    filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    total_size BIGINT NOT NULL,
    chunk_size BIGINT NOT NULL,
    total_chunks INT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'INITIALIZED',
    expected_hash VARCHAR(64) DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_upload_sessions_user_id ON upload_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_upload_sessions_status ON upload_sessions(status);

CREATE TABLE IF NOT EXISTS sessions (
    token VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS quick_access_items (
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_id VARCHAR(64) NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    pinned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, file_id)
);

CREATE INDEX IF NOT EXISTS idx_quick_access_user_id ON quick_access_items(user_id);
`

// Migrate runs the initial database schema DDL inside a transaction.
func Migrate(ctx context.Context, db *sql.DB) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin migration transaction: %w", err)
	}
	defer func() {
		_ = tx.Rollback()
	}()

	if _, err := tx.ExecContext(ctx, SchemaDDL); err != nil {
		return fmt.Errorf("failed to execute migration DDL: %w", err)
	}

	// Schema Evolutions: Ensure account_email exists on storage_nodes
	_, _ = tx.ExecContext(ctx, "ALTER TABLE storage_nodes ADD COLUMN IF NOT EXISTS account_email VARCHAR(255) DEFAULT '';")
	// Schema Evolutions: Ensure checksum column exists on files table
	_, _ = tx.ExecContext(ctx, "ALTER TABLE files ADD COLUMN IF NOT EXISTS checksum VARCHAR(64) DEFAULT '';")
	// Schema Evolutions: Ensure error_message column exists on files table
	_, _ = tx.ExecContext(ctx, "ALTER TABLE files ADD COLUMN IF NOT EXISTS error_message TEXT DEFAULT '';")

	return tx.Commit()
}
