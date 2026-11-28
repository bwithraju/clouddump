package database

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"
	"sync"
	"time"
)

var (
	ErrNotFound       = errors.New("record not found in database")
	ErrDuplicateKey   = errors.New("duplicate key violation")
	ErrForeignKeyFail = errors.New("foreign key constraint violation")
)

// Repository aggregates all metadata entity operations.
type Repository interface {
	Users() UserRepository
	Nodes() StorageNodeRepository
	Files() FileRepository
	Chunks() ChunkRepository
	OAuthTokens() OAuthTokenRepository
	UploadSessions() UploadSessionRepository
	Sessions() SessionRepository
	QuickAccess() QuickAccessRepository
	Ping(ctx context.Context) error
}

// QuickAccessRepository interface for user-pinned Quick Access files.
type QuickAccessRepository interface {
	PinFile(ctx context.Context, userID, fileID string) error
	UnpinFile(ctx context.Context, userID, fileID string) error
	ListPinnedFileIDs(ctx context.Context, userID string) ([]string, error)
}

// SessionRepository interface for persistent user sessions.
type SessionRepository interface {
	CreateSession(ctx context.Context, session *SessionRecord) error
	GetSession(ctx context.Context, token string) (*SessionRecord, error)
	DeleteSession(ctx context.Context, token string) error
	DeleteSessionsByUser(ctx context.Context, userID string) error
	DeleteExpiredSessions(ctx context.Context) error
}

// UploadSessionRepository interface.
type UploadSessionRepository interface {
	CreateSession(ctx context.Context, session *UploadSessionRecord) error
	GetSession(ctx context.Context, id string) (*UploadSessionRecord, error)
	ListSessionsByUser(ctx context.Context, userID string) ([]*UploadSessionRecord, error)
	UpdateSessionStatus(ctx context.Context, id string, status string) error
	DeleteSession(ctx context.Context, id string) error
}

// OAuthTokenRepository interface.
type OAuthTokenRepository interface {
	SaveToken(ctx context.Context, token *OAuthTokenRecord) error
	GetToken(ctx context.Context, userID, provider string) (*OAuthTokenRecord, error)
	DeleteToken(ctx context.Context, userID, provider string) error
}

// UserRepository interface.
type UserRepository interface {
	CreateUser(ctx context.Context, u *User) error
	GetUserByID(ctx context.Context, id string) (*User, error)
	GetUserByEmail(ctx context.Context, email string) (*User, error)
	UpdatePassword(ctx context.Context, userID, passwordHash string) error
}

// StorageNodeRepository interface.
type StorageNodeRepository interface {
	CreateNode(ctx context.Context, node *StorageNodeRecord) error
	GetNode(ctx context.Context, id string) (*StorageNodeRecord, error)
	ListNodesByUser(ctx context.Context, userID string) ([]*StorageNodeRecord, error)
	ListAllNodes(ctx context.Context) ([]*StorageNodeRecord, error)
	UpdateNodeCapacity(ctx context.Context, id string, used, available int64) error
	UpdateNodeStatus(ctx context.Context, id string, status string) error
	DeleteNode(ctx context.Context, id string) error
}

// FileRepository interface.
type FileRepository interface {
	CreateFile(ctx context.Context, file *FileRecord) error
	GetFile(ctx context.Context, id string) (*FileRecord, error)
	ListFilesByUser(ctx context.Context, userID string) ([]*FileRecord, error)
	ListStuckDeletingFiles(ctx context.Context, olderThan time.Duration) ([]*FileRecord, error)
	UpdateFileStatus(ctx context.Context, id string, status string) error
	UpdateFileChecksum(ctx context.Context, id string, checksum string) error
	UpdateFileError(ctx context.Context, id string, status string, errMsg string) error
	DeleteFile(ctx context.Context, id string) error
}

// ChunkRepository interface.
type ChunkRepository interface {
	CreateChunk(ctx context.Context, chunk *ChunkRecord) error
	CreateChunksBatch(ctx context.Context, chunks []*ChunkRecord) error
	GetChunk(ctx context.Context, id string) (*ChunkRecord, error)
	ListChunksByFile(ctx context.Context, fileID string) ([]*ChunkRecord, error)
	ListChunksByNode(ctx context.Context, nodeID string) ([]*ChunkRecord, error)
	UpdateChunkStatus(ctx context.Context, id string, status string) error
	DeleteChunksByFile(ctx context.Context, fileID string) error
}

// PostgresRepository implements Repository backed by PostgreSQL.
type PostgresRepository struct {
	db *sql.DB
}

// NewPostgresRepository initializes a PostgresRepository.
func NewPostgresRepository(db *sql.DB) *PostgresRepository {
	return &PostgresRepository{db: db}
}

func (r *PostgresRepository) Users() UserRepository {
	return &postgresUserRepo{db: r.db}
}

func (r *PostgresRepository) Nodes() StorageNodeRepository {
	return &postgresNodeRepo{db: r.db}
}

func (r *PostgresRepository) Files() FileRepository {
	return &postgresFileRepo{db: r.db}
}

func (r *PostgresRepository) Chunks() ChunkRepository {
	return &postgresChunkRepo{db: r.db}
}

func (r *PostgresRepository) OAuthTokens() OAuthTokenRepository {
	return &postgresOAuthRepo{db: r.db}
}

func (r *PostgresRepository) UploadSessions() UploadSessionRepository {
	return &postgresUploadSessionRepo{db: r.db}
}

func (r *PostgresRepository) Sessions() SessionRepository {
	return &postgresSessionRepo{db: r.db}
}

func (r *PostgresRepository) QuickAccess() QuickAccessRepository {
	return &postgresQuickAccessRepo{db: r.db}
}

func (r *PostgresRepository) Ping(ctx context.Context) error {
	if r.db == nil {
		return errors.New("database connection is nil")
	}
	return r.db.PingContext(ctx)
}

// --- Postgres Implementations ---

type postgresUserRepo struct{ db *sql.DB }

func (r *postgresUserRepo) CreateUser(ctx context.Context, u *User) error {
	query := `
		INSERT INTO users (id, email, password_hash, name, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`
	now := time.Now().UTC()
	u.CreatedAt = now
	u.UpdatedAt = now
	_, err := r.db.ExecContext(ctx, query, u.ID, u.Email, u.PasswordHash, u.Name, u.CreatedAt, u.UpdatedAt)
	return err
}

func (r *postgresUserRepo) GetUserByID(ctx context.Context, id string) (*User, error) {
	query := `SELECT id, email, password_hash, name, created_at, updated_at FROM users WHERE id = $1`
	row := r.db.QueryRowContext(ctx, query, id)
	var u User
	if err := row.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.Name, &u.CreatedAt, &u.UpdatedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &u, nil
}

func (r *postgresUserRepo) GetUserByEmail(ctx context.Context, email string) (*User, error) {
	query := `SELECT id, email, password_hash, name, created_at, updated_at FROM users WHERE email = $1`
	row := r.db.QueryRowContext(ctx, query, email)
	var u User
	if err := row.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.Name, &u.CreatedAt, &u.UpdatedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &u, nil
}

func (r *postgresUserRepo) UpdatePassword(ctx context.Context, userID, passwordHash string) error {
	query := `UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3`
	res, err := r.db.ExecContext(ctx, query, passwordHash, time.Now().UTC(), userID)
	if err != nil {
		return err
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return ErrNotFound
	}
	return nil
}

type postgresNodeRepo struct{ db *sql.DB }

func (r *postgresNodeRepo) CreateNode(ctx context.Context, node *StorageNodeRecord) error {
	query := `
		INSERT INTO storage_nodes (id, user_id, provider, name, account_email, total_capacity, used_capacity, available_capacity, status, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		ON CONFLICT (id) DO UPDATE SET
			user_id = EXCLUDED.user_id,
			provider = EXCLUDED.provider,
			name = EXCLUDED.name,
			account_email = EXCLUDED.account_email,
			total_capacity = EXCLUDED.total_capacity,
			used_capacity = EXCLUDED.used_capacity,
			available_capacity = EXCLUDED.available_capacity,
			status = EXCLUDED.status,
			updated_at = EXCLUDED.updated_at
	`
	now := time.Now().UTC()
	if node.CreatedAt.IsZero() {
		node.CreatedAt = now
	}
	node.UpdatedAt = now
	_, err := r.db.ExecContext(ctx, query,
		node.ID, node.UserID, node.Provider, node.Name, node.AccountEmail,
		node.TotalCapacity, node.UsedCapacity, node.AvailableCapacity,
		node.Status, node.CreatedAt, node.UpdatedAt)
	return err
}

func (r *postgresNodeRepo) GetNode(ctx context.Context, id string) (*StorageNodeRecord, error) {
	query := `
		SELECT id, user_id, provider, name, COALESCE(account_email, ''), total_capacity, used_capacity, available_capacity, status, created_at, updated_at
		FROM storage_nodes WHERE id = $1
	`
	row := r.db.QueryRowContext(ctx, query, id)
	var n StorageNodeRecord
	if err := row.Scan(&n.ID, &n.UserID, &n.Provider, &n.Name, &n.AccountEmail, &n.TotalCapacity, &n.UsedCapacity, &n.AvailableCapacity, &n.Status, &n.CreatedAt, &n.UpdatedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &n, nil
}

func (r *postgresNodeRepo) ListNodesByUser(ctx context.Context, userID string) ([]*StorageNodeRecord, error) {
	query := `
		SELECT id, user_id, provider, name, COALESCE(account_email, ''), total_capacity, used_capacity, available_capacity, status, created_at, updated_at
		FROM storage_nodes WHERE user_id = $1 ORDER BY created_at ASC, id ASC
	`
	rows, err := r.db.QueryContext(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var nodes []*StorageNodeRecord
	for rows.Next() {
		var n StorageNodeRecord
		if err := rows.Scan(&n.ID, &n.UserID, &n.Provider, &n.Name, &n.AccountEmail, &n.TotalCapacity, &n.UsedCapacity, &n.AvailableCapacity, &n.Status, &n.CreatedAt, &n.UpdatedAt); err != nil {
			return nil, err
		}
		nodes = append(nodes, &n)
	}
	return nodes, rows.Err()
}

func (r *postgresNodeRepo) ListAllNodes(ctx context.Context) ([]*StorageNodeRecord, error) {
	query := `
		SELECT id, user_id, provider, name, COALESCE(account_email, ''), total_capacity, used_capacity, available_capacity, status, created_at, updated_at
		FROM storage_nodes ORDER BY created_at ASC, id ASC
	`
	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var nodes []*StorageNodeRecord
	for rows.Next() {
		var n StorageNodeRecord
		if err := rows.Scan(&n.ID, &n.UserID, &n.Provider, &n.Name, &n.AccountEmail, &n.TotalCapacity, &n.UsedCapacity, &n.AvailableCapacity, &n.Status, &n.CreatedAt, &n.UpdatedAt); err != nil {
			return nil, err
		}
		nodes = append(nodes, &n)
	}
	return nodes, rows.Err()
}

func (r *postgresNodeRepo) UpdateNodeCapacity(ctx context.Context, id string, used, available int64) error {
	query := `
		UPDATE storage_nodes
		SET used_capacity = $1, available_capacity = $2, updated_at = $3
		WHERE id = $4
	`
	_, err := r.db.ExecContext(ctx, query, used, available, time.Now().UTC(), id)
	return err
}

func (r *postgresNodeRepo) UpdateNodeStatus(ctx context.Context, id string, status string) error {
	query := `UPDATE storage_nodes SET status = $1, updated_at = $2 WHERE id = $3`
	_, err := r.db.ExecContext(ctx, query, status, time.Now().UTC(), id)
	return err
}

func (r *postgresNodeRepo) DeleteNode(ctx context.Context, id string) error {
	query := `DELETE FROM storage_nodes WHERE id = $1`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}

type postgresFileRepo struct{ db *sql.DB }

func (r *postgresFileRepo) CreateFile(ctx context.Context, file *FileRecord) error {
	query := `
		INSERT INTO files (id, user_id, filename, size, mime_type, chunk_size, total_chunks, status, checksum, error_message, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
	`
	now := time.Now().UTC()
	if file.CreatedAt.IsZero() {
		file.CreatedAt = now
	}
	if file.UpdatedAt.IsZero() {
		file.UpdatedAt = now
	}
	_, err := r.db.ExecContext(ctx, query,
		file.ID, file.UserID, file.Filename, file.Size, file.MimeType,
		file.ChunkSize, file.TotalChunks, file.Status, file.Checksum, file.ErrorMessage, file.CreatedAt, file.UpdatedAt)
	return err
}

func (r *postgresFileRepo) GetFile(ctx context.Context, id string) (*FileRecord, error) {
	query := `
		SELECT id, user_id, filename, size, mime_type, chunk_size, total_chunks, status,
		       COALESCE(checksum, ''), COALESCE(error_message, ''), created_at, updated_at
		FROM files WHERE id = $1
	`
	row := r.db.QueryRowContext(ctx, query, id)
	var f FileRecord
	if err := row.Scan(&f.ID, &f.UserID, &f.Filename, &f.Size, &f.MimeType, &f.ChunkSize, &f.TotalChunks, &f.Status,
		&f.Checksum, &f.ErrorMessage, &f.CreatedAt, &f.UpdatedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &f, nil
}

func (r *postgresFileRepo) ListFilesByUser(ctx context.Context, userID string) ([]*FileRecord, error) {
	if userID == "" {
		query := `
			SELECT id, user_id, filename, size, mime_type, chunk_size, total_chunks, status,
			       COALESCE(checksum, ''), COALESCE(error_message, ''), created_at, updated_at
			FROM files WHERE status != 'DELETED' ORDER BY created_at DESC
		`
		rows, err := r.db.QueryContext(ctx, query)
		if err != nil {
			return nil, err
		}
		defer rows.Close()

		var files []*FileRecord
		for rows.Next() {
			var f FileRecord
			if err := rows.Scan(&f.ID, &f.UserID, &f.Filename, &f.Size, &f.MimeType, &f.ChunkSize, &f.TotalChunks, &f.Status,
				&f.Checksum, &f.ErrorMessage, &f.CreatedAt, &f.UpdatedAt); err != nil {
				return nil, err
			}
			files = append(files, &f)
		}
		return files, rows.Err()
	}

	query := `
		SELECT id, user_id, filename, size, mime_type, chunk_size, total_chunks, status,
		       COALESCE(checksum, ''), COALESCE(error_message, ''), created_at, updated_at
		FROM files WHERE user_id = $1 AND status != 'DELETED' ORDER BY created_at DESC
	`
	rows, err := r.db.QueryContext(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var files []*FileRecord
	for rows.Next() {
		var f FileRecord
		if err := rows.Scan(&f.ID, &f.UserID, &f.Filename, &f.Size, &f.MimeType, &f.ChunkSize, &f.TotalChunks, &f.Status,
			&f.Checksum, &f.ErrorMessage, &f.CreatedAt, &f.UpdatedAt); err != nil {
			return nil, err
		}
		files = append(files, &f)
	}
	return files, rows.Err()
}

func (r *postgresFileRepo) ListStuckDeletingFiles(ctx context.Context, olderThan time.Duration) ([]*FileRecord, error) {
	threshold := time.Now().UTC().Add(-olderThan)
	query := `
		SELECT id, user_id, filename, size, mime_type, chunk_size, total_chunks, status,
		       COALESCE(checksum, ''), COALESCE(error_message, ''), created_at, updated_at
		FROM files
		WHERE status = 'DELETING'
		  AND (updated_at <= $1 OR created_at <= $1)
		ORDER BY updated_at ASC
	`
	rows, err := r.db.QueryContext(ctx, query, threshold)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var files []*FileRecord
	for rows.Next() {
		var f FileRecord
		if err := rows.Scan(&f.ID, &f.UserID, &f.Filename, &f.Size, &f.MimeType, &f.ChunkSize, &f.TotalChunks, &f.Status,
			&f.Checksum, &f.ErrorMessage, &f.CreatedAt, &f.UpdatedAt); err != nil {
			return nil, err
		}
		files = append(files, &f)
	}
	return files, rows.Err()
}

func (r *postgresFileRepo) UpdateFileStatus(ctx context.Context, id string, status string) error {
	var query string
	if status == "DELETED" {
		query = `UPDATE files SET status = $1, error_message = '', updated_at = $2 WHERE id = $3`
	} else {
		query = `UPDATE files SET status = $1, updated_at = $2 WHERE id = $3`
	}
	_, err := r.db.ExecContext(ctx, query, status, time.Now().UTC(), id)
	return err
}

func (r *postgresFileRepo) UpdateFileError(ctx context.Context, id string, status string, errMsg string) error {
	query := `UPDATE files SET status = $1, error_message = $2, updated_at = $3 WHERE id = $4`
	_, err := r.db.ExecContext(ctx, query, status, errMsg, time.Now().UTC(), id)
	return err
}

func (r *postgresFileRepo) UpdateFileChecksum(ctx context.Context, id string, checksum string) error {
	query := `UPDATE files SET checksum = $1, updated_at = $2 WHERE id = $3`
	_, err := r.db.ExecContext(ctx, query, checksum, time.Now().UTC(), id)
	return err
}

func (r *postgresFileRepo) DeleteFile(ctx context.Context, id string) error {
	query := `DELETE FROM files WHERE id = $1`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}

type postgresChunkRepo struct{ db *sql.DB }

func (r *postgresChunkRepo) CreateChunk(ctx context.Context, chunk *ChunkRecord) error {
	query := `
		INSERT INTO chunks (id, file_id, chunk_index, size, checksum, storage_node_id, provider_object_id, status, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`
	chunk.CreatedAt = time.Now().UTC()
	_, err := r.db.ExecContext(ctx, query,
		chunk.ID, chunk.FileID, chunk.ChunkIndex, chunk.Size, chunk.Checksum,
		chunk.StorageNodeID, chunk.ProviderObjectID, chunk.Status, chunk.CreatedAt)
	if err != nil {
		return err
	}

	for idx, rep := range chunk.Replicas {
		repID := fmt.Sprintf("%s_rep_%d", chunk.ID, idx)
		repQuery := `
			INSERT INTO chunk_replicas (id, chunk_id, storage_node_id, provider_object_id, status, created_at)
			VALUES ($1, $2, $3, $4, $5, $6)
		`
		_, _ = r.db.ExecContext(ctx, repQuery, repID, chunk.ID, rep.StorageNodeID, rep.ProviderObjectID, rep.Status, chunk.CreatedAt)
	}

	return nil
}

func (r *postgresChunkRepo) CreateChunksBatch(ctx context.Context, chunks []*ChunkRecord) error {
	if len(chunks) == 0 {
		return nil
	}

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin batch chunks transaction: %w", err)
	}
	defer func() {
		_ = tx.Rollback()
	}()

	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO chunks (id, file_id, chunk_index, size, checksum, storage_node_id, provider_object_id, status, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`)
	if err != nil {
		return fmt.Errorf("failed to prepare batch chunk statement: %w", err)
	}
	defer stmt.Close()

	repStmt, err := tx.PrepareContext(ctx, `
		INSERT INTO chunk_replicas (id, chunk_id, storage_node_id, provider_object_id, status, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`)
	if err != nil {
		return fmt.Errorf("failed to prepare batch replica statement: %w", err)
	}
	defer repStmt.Close()

	now := time.Now().UTC()
	for _, chk := range chunks {
		chk.CreatedAt = now
		if _, err := stmt.ExecContext(ctx,
			chk.ID, chk.FileID, chk.ChunkIndex, chk.Size, chk.Checksum,
			chk.StorageNodeID, chk.ProviderObjectID, chk.Status, chk.CreatedAt); err != nil {
			return fmt.Errorf("failed inserting chunk %d in batch: %w", chk.ChunkIndex, err)
		}

		for idx, rep := range chk.Replicas {
			repID := fmt.Sprintf("%s_rep_%d", chk.ID, idx)
			if _, err := repStmt.ExecContext(ctx, repID, chk.ID, rep.StorageNodeID, rep.ProviderObjectID, rep.Status, now); err != nil {
				return fmt.Errorf("failed inserting replica %d for chunk %d: %w", idx, chk.ChunkIndex, err)
			}
		}
	}

	return tx.Commit()
}

func (r *postgresChunkRepo) GetChunk(ctx context.Context, id string) (*ChunkRecord, error) {
	query := `
		SELECT id, file_id, chunk_index, size, checksum, storage_node_id, provider_object_id, status, created_at
		FROM chunks WHERE id = $1
	`
	row := r.db.QueryRowContext(ctx, query, id)
	var c ChunkRecord
	if err := row.Scan(&c.ID, &c.FileID, &c.ChunkIndex, &c.Size, &c.Checksum, &c.StorageNodeID, &c.ProviderObjectID, &c.Status, &c.CreatedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	repRows, err := r.db.QueryContext(ctx, `SELECT storage_node_id, provider_object_id, status FROM chunk_replicas WHERE chunk_id = $1`, id)
	if err == nil {
		defer repRows.Close()
		for repRows.Next() {
			var rep ChunkReplicaRecord
			if err := repRows.Scan(&rep.StorageNodeID, &rep.ProviderObjectID, &rep.Status); err == nil {
				c.Replicas = append(c.Replicas, rep)
			}
		}
	}

	return &c, nil
}

func (r *postgresChunkRepo) ListChunksByFile(ctx context.Context, fileID string) ([]*ChunkRecord, error) {
	query := `
		SELECT id, file_id, chunk_index, size, checksum, storage_node_id, provider_object_id, status, created_at
		FROM chunks WHERE file_id = $1 ORDER BY chunk_index ASC
	`
	rows, err := r.db.QueryContext(ctx, query, fileID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var chunks []*ChunkRecord
	for rows.Next() {
		var c ChunkRecord
		if err := rows.Scan(&c.ID, &c.FileID, &c.ChunkIndex, &c.Size, &c.Checksum, &c.StorageNodeID, &c.ProviderObjectID, &c.Status, &c.CreatedAt); err != nil {
			return nil, err
		}
		chunks = append(chunks, &c)
	}

	// Populate replicas
	for _, chk := range chunks {
		repRows, err := r.db.QueryContext(ctx, `SELECT storage_node_id, provider_object_id, status FROM chunk_replicas WHERE chunk_id = $1`, chk.ID)
		if err == nil {
			for repRows.Next() {
				var rep ChunkReplicaRecord
				if err := repRows.Scan(&rep.StorageNodeID, &rep.ProviderObjectID, &rep.Status); err == nil {
					chk.Replicas = append(chk.Replicas, rep)
				}
			}
			repRows.Close()
		}
	}

	return chunks, rows.Err()
}

func (r *postgresChunkRepo) ListChunksByNode(ctx context.Context, nodeID string) ([]*ChunkRecord, error) {
	query := `
		SELECT id, file_id, chunk_index, size, checksum, storage_node_id, provider_object_id, status, created_at
		FROM chunks
		WHERE storage_node_id = $1 OR id IN (SELECT chunk_id FROM chunk_replicas WHERE storage_node_id = $1)
		ORDER BY chunk_index ASC
	`
	rows, err := r.db.QueryContext(ctx, query, nodeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var chunks []*ChunkRecord
	for rows.Next() {
		var c ChunkRecord
		if err := rows.Scan(&c.ID, &c.FileID, &c.ChunkIndex, &c.Size, &c.Checksum, &c.StorageNodeID, &c.ProviderObjectID, &c.Status, &c.CreatedAt); err != nil {
			return nil, err
		}
		chunks = append(chunks, &c)
	}

	for _, chk := range chunks {
		repRows, err := r.db.QueryContext(ctx, `SELECT storage_node_id, provider_object_id, status FROM chunk_replicas WHERE chunk_id = $1`, chk.ID)
		if err == nil {
			for repRows.Next() {
				var rep ChunkReplicaRecord
				if err := repRows.Scan(&rep.StorageNodeID, &rep.ProviderObjectID, &rep.Status); err == nil {
					chk.Replicas = append(chk.Replicas, rep)
				}
			}
			repRows.Close()
		}
	}

	return chunks, rows.Err()
}

func (r *postgresChunkRepo) UpdateChunkStatus(ctx context.Context, id string, status string) error {
	query := `UPDATE chunks SET status = $1 WHERE id = $2`
	_, err := r.db.ExecContext(ctx, query, status, id)
	return err
}

func (r *postgresChunkRepo) DeleteChunksByFile(ctx context.Context, fileID string) error {
	query := `DELETE FROM chunks WHERE file_id = $1`
	_, err := r.db.ExecContext(ctx, query, fileID)
	return err
}

type postgresOAuthRepo struct{ db *sql.DB }

func (r *postgresOAuthRepo) SaveToken(ctx context.Context, token *OAuthTokenRecord) error {
	query := `
		INSERT INTO oauth_tokens (id, user_id, provider, access_token, refresh_token, token_type, expiry, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		ON CONFLICT (user_id, provider) DO UPDATE SET
			access_token = EXCLUDED.access_token,
			refresh_token = CASE WHEN EXCLUDED.refresh_token <> '' THEN EXCLUDED.refresh_token ELSE oauth_tokens.refresh_token END,
			token_type = EXCLUDED.token_type,
			expiry = EXCLUDED.expiry,
			updated_at = EXCLUDED.updated_at
	`
	now := time.Now().UTC()
	if token.CreatedAt.IsZero() {
		token.CreatedAt = now
	}
	token.UpdatedAt = now
	if token.ID == "" {
		token.ID = fmt.Sprintf("tok_%d", now.UnixNano())
	}
	if token.TokenType == "" {
		token.TokenType = "Bearer"
	}

	_, err := r.db.ExecContext(ctx, query,
		token.ID,
		token.UserID,
		token.Provider,
		token.AccessToken,
		token.RefreshToken,
		token.TokenType,
		token.Expiry,
		token.CreatedAt,
		token.UpdatedAt,
	)
	return err
}

func (r *postgresOAuthRepo) GetToken(ctx context.Context, userID, provider string) (*OAuthTokenRecord, error) {
	query := `
		SELECT id, user_id, provider, access_token, refresh_token, token_type, expiry, created_at, updated_at
		FROM oauth_tokens
		WHERE user_id = $1 AND provider = $2
	`
	row := r.db.QueryRowContext(ctx, query, userID, provider)
	tok := &OAuthTokenRecord{}
	err := row.Scan(
		&tok.ID,
		&tok.UserID,
		&tok.Provider,
		&tok.AccessToken,
		&tok.RefreshToken,
		&tok.TokenType,
		&tok.Expiry,
		&tok.CreatedAt,
		&tok.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return tok, nil
}

func (r *postgresOAuthRepo) DeleteToken(ctx context.Context, userID, provider string) error {
	query := `DELETE FROM oauth_tokens WHERE user_id = $1 AND provider = $2`
	_, err := r.db.ExecContext(ctx, query, userID, provider)
	return err
}

type postgresUploadSessionRepo struct{ db *sql.DB }

func (r *postgresUploadSessionRepo) CreateSession(ctx context.Context, s *UploadSessionRecord) error {
	query := `
		INSERT INTO upload_sessions (id, file_id, user_id, filename, mime_type, total_size, chunk_size, total_chunks, status, expected_hash, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		ON CONFLICT (id) DO UPDATE SET
			status = EXCLUDED.status,
			expected_hash = EXCLUDED.expected_hash,
			updated_at = EXCLUDED.updated_at
	`
	now := time.Now().UTC()
	if s.CreatedAt.IsZero() {
		s.CreatedAt = now
	}
	s.UpdatedAt = now
	_, err := r.db.ExecContext(ctx, query,
		s.ID, s.FileID, s.UserID, s.Filename, s.MimeType,
		s.TotalSize, s.ChunkSize, s.TotalChunks, s.Status, s.ExpectedHash,
		s.CreatedAt, s.UpdatedAt,
	)
	return err
}

func (r *postgresUploadSessionRepo) GetSession(ctx context.Context, id string) (*UploadSessionRecord, error) {
	query := `
		SELECT id, file_id, user_id, filename, mime_type, total_size, chunk_size, total_chunks, status, expected_hash, created_at, updated_at
		FROM upload_sessions WHERE id = $1
	`
	row := r.db.QueryRowContext(ctx, query, id)
	var s UploadSessionRecord
	if err := row.Scan(&s.ID, &s.FileID, &s.UserID, &s.Filename, &s.MimeType, &s.TotalSize, &s.ChunkSize, &s.TotalChunks, &s.Status, &s.ExpectedHash, &s.CreatedAt, &s.UpdatedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &s, nil
}

func (r *postgresUploadSessionRepo) ListSessionsByUser(ctx context.Context, userID string) ([]*UploadSessionRecord, error) {
	var rows *sql.Rows
	var err error
	if userID == "" {
		query := `SELECT id, file_id, user_id, filename, mime_type, total_size, chunk_size, total_chunks, status, expected_hash, created_at, updated_at FROM upload_sessions ORDER BY created_at DESC`
		rows, err = r.db.QueryContext(ctx, query)
	} else {
		query := `SELECT id, file_id, user_id, filename, mime_type, total_size, chunk_size, total_chunks, status, expected_hash, created_at, updated_at FROM upload_sessions WHERE user_id = $1 ORDER BY created_at DESC`
		rows, err = r.db.QueryContext(ctx, query, userID)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []*UploadSessionRecord
	for rows.Next() {
		var s UploadSessionRecord
		if err := rows.Scan(&s.ID, &s.FileID, &s.UserID, &s.Filename, &s.MimeType, &s.TotalSize, &s.ChunkSize, &s.TotalChunks, &s.Status, &s.ExpectedHash, &s.CreatedAt, &s.UpdatedAt); err != nil {
			return nil, err
		}
		sessions = append(sessions, &s)
	}
	return sessions, rows.Err()
}

func (r *postgresUploadSessionRepo) UpdateSessionStatus(ctx context.Context, id string, status string) error {
	query := `UPDATE upload_sessions SET status = $1, updated_at = $2 WHERE id = $3`
	_, err := r.db.ExecContext(ctx, query, status, time.Now().UTC(), id)
	return err
}

func (r *postgresUploadSessionRepo) DeleteSession(ctx context.Context, id string) error {
	query := `DELETE FROM upload_sessions WHERE id = $1`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}

// --- Memory Repository for Isolation Testing & Fallback ---

// MemoryRepository provides a thread-safe in-memory implementation of Repository.
type MemoryRepository struct {
	users          map[string]*User
	nodes          map[string]*StorageNodeRecord
	files          map[string]*FileRecord
	chunks         map[string]*ChunkRecord
	oauthTokens    map[string]*OAuthTokenRecord
	uploadSessions map[string]*UploadSessionRecord
	sessions       map[string]*SessionRecord
	quickAccess    map[string]map[string]time.Time
	mu             sync.RWMutex
}

// NewMemoryRepository constructs a new MemoryRepository.
func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{
		users:          make(map[string]*User),
		nodes:          make(map[string]*StorageNodeRecord),
		files:          make(map[string]*FileRecord),
		chunks:         make(map[string]*ChunkRecord),
		oauthTokens:    make(map[string]*OAuthTokenRecord),
		uploadSessions: make(map[string]*UploadSessionRecord),
		sessions:       make(map[string]*SessionRecord),
		quickAccess:    make(map[string]map[string]time.Time),
	}
}

func (m *MemoryRepository) Users() UserRepository {
	return &memUserRepo{repo: m}
}

func (m *MemoryRepository) Nodes() StorageNodeRepository {
	return &memNodeRepo{repo: m}
}

func (m *MemoryRepository) Files() FileRepository {
	return &memFileRepo{repo: m}
}

func (m *MemoryRepository) Chunks() ChunkRepository {
	return &memChunkRepo{repo: m}
}

func (m *MemoryRepository) OAuthTokens() OAuthTokenRepository {
	return &memOAuthRepo{repo: m}
}

func (m *MemoryRepository) UploadSessions() UploadSessionRepository {
	return &memUploadSessionRepo{repo: m}
}

func (m *MemoryRepository) Sessions() SessionRepository {
	return &memSessionRepo{repo: m}
}

func (m *MemoryRepository) QuickAccess() QuickAccessRepository {
	return &memQuickAccessRepo{repo: m}
}

func (m *MemoryRepository) Ping(ctx context.Context) error {
	return nil
}

type memUserRepo struct{ repo *MemoryRepository }

func (r *memUserRepo) CreateUser(ctx context.Context, u *User) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	for _, existing := range r.repo.users {
		if existing.Email == u.Email {
			return ErrDuplicateKey
		}
	}
	now := time.Now().UTC()
	u.CreatedAt = now
	u.UpdatedAt = now
	r.repo.users[u.ID] = u
	return nil
}

func (r *memUserRepo) GetUserByID(ctx context.Context, id string) (*User, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	u, ok := r.repo.users[id]
	if !ok {
		return nil, ErrNotFound
	}
	return u, nil
}

func (r *memUserRepo) GetUserByEmail(ctx context.Context, email string) (*User, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	for _, u := range r.repo.users {
		if u.Email == email {
			return u, nil
		}
	}
	return nil, ErrNotFound
}

func (r *memUserRepo) UpdatePassword(ctx context.Context, userID, passwordHash string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	u, ok := r.repo.users[userID]
	if !ok {
		return ErrNotFound
	}
	u.PasswordHash = passwordHash
	u.UpdatedAt = time.Now().UTC()
	return nil
}

type memNodeRepo struct{ repo *MemoryRepository }

func (r *memNodeRepo) CreateNode(ctx context.Context, node *StorageNodeRecord) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	now := time.Now().UTC()
	if existing, ok := r.repo.nodes[node.ID]; ok {
		existing.Name = node.Name
		existing.AccountEmail = node.AccountEmail
		existing.TotalCapacity = node.TotalCapacity
		existing.UsedCapacity = node.UsedCapacity
		existing.AvailableCapacity = node.AvailableCapacity
		existing.Status = node.Status
		existing.UpdatedAt = now
		return nil
	}
	if node.CreatedAt.IsZero() {
		node.CreatedAt = now
	}
	node.UpdatedAt = now
	r.repo.nodes[node.ID] = node
	return nil
}

func (r *memNodeRepo) GetNode(ctx context.Context, id string) (*StorageNodeRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	n, ok := r.repo.nodes[id]
	if !ok {
		return nil, ErrNotFound
	}
	return n, nil
}

func (r *memNodeRepo) ListNodesByUser(ctx context.Context, userID string) ([]*StorageNodeRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	var list []*StorageNodeRecord
	for _, n := range r.repo.nodes {
		if n.UserID == userID {
			list = append(list, n)
		}
	}
	sort.Slice(list, func(i, j int) bool {
		if !list[i].CreatedAt.Equal(list[j].CreatedAt) {
			return list[i].CreatedAt.Before(list[j].CreatedAt)
		}
		return list[i].ID < list[j].ID
	})
	return list, nil
}

func (r *memNodeRepo) ListAllNodes(ctx context.Context) ([]*StorageNodeRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	var list []*StorageNodeRecord
	for _, n := range r.repo.nodes {
		list = append(list, n)
	}
	sort.Slice(list, func(i, j int) bool {
		if !list[i].CreatedAt.Equal(list[j].CreatedAt) {
			return list[i].CreatedAt.Before(list[j].CreatedAt)
		}
		return list[i].ID < list[j].ID
	})
	return list, nil
}

func (r *memNodeRepo) UpdateNodeCapacity(ctx context.Context, id string, used, available int64) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	n, ok := r.repo.nodes[id]
	if !ok {
		return ErrNotFound
	}
	n.UsedCapacity = used
	n.AvailableCapacity = available
	n.UpdatedAt = time.Now().UTC()
	return nil
}

func (r *memNodeRepo) UpdateNodeStatus(ctx context.Context, id string, status string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	n, ok := r.repo.nodes[id]
	if !ok {
		return ErrNotFound
	}
	n.Status = status
	n.UpdatedAt = time.Now().UTC()
	return nil
}

func (r *memNodeRepo) DeleteNode(ctx context.Context, id string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	if _, ok := r.repo.nodes[id]; !ok {
		return ErrNotFound
	}
	delete(r.repo.nodes, id)
	return nil
}

type memFileRepo struct{ repo *MemoryRepository }

func (r *memFileRepo) CreateFile(ctx context.Context, file *FileRecord) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	if _, ok := r.repo.files[file.ID]; ok {
		return ErrDuplicateKey
	}
	now := time.Now().UTC()
	if file.CreatedAt.IsZero() {
		file.CreatedAt = now
	}
	if file.UpdatedAt.IsZero() {
		file.UpdatedAt = now
	}
	r.repo.files[file.ID] = file
	return nil
}

func (r *memFileRepo) GetFile(ctx context.Context, id string) (*FileRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	f, ok := r.repo.files[id]
	if !ok {
		return nil, ErrNotFound
	}
	return f, nil
}

func (r *memFileRepo) ListFilesByUser(ctx context.Context, userID string) ([]*FileRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	var list []*FileRecord
	for _, f := range r.repo.files {
		if (userID == "" || f.UserID == userID) && f.Status != "DELETED" {
			list = append(list, f)
		}
	}
	return list, nil
}

func (r *memFileRepo) ListStuckDeletingFiles(ctx context.Context, olderThan time.Duration) ([]*FileRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	threshold := time.Now().UTC().Add(-olderThan)
	var list []*FileRecord
	for _, f := range r.repo.files {
		if f.Status == "DELETING" && (f.UpdatedAt.Before(threshold) || f.CreatedAt.Before(threshold) || f.UpdatedAt.Equal(threshold) || f.CreatedAt.Equal(threshold)) {
			list = append(list, f)
		}
	}
	return list, nil
}

func (r *memFileRepo) UpdateFileStatus(ctx context.Context, id string, status string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	f, ok := r.repo.files[id]
	if !ok {
		return ErrNotFound
	}
	f.Status = status
	if status == "DELETED" {
		f.ErrorMessage = ""
	}
	f.UpdatedAt = time.Now().UTC()
	return nil
}

func (r *memFileRepo) UpdateFileError(ctx context.Context, id string, status string, errMsg string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	f, ok := r.repo.files[id]
	if !ok {
		return ErrNotFound
	}
	f.Status = status
	f.ErrorMessage = errMsg
	f.UpdatedAt = time.Now().UTC()
	return nil
}

func (r *memFileRepo) UpdateFileChecksum(ctx context.Context, id string, checksum string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	f, ok := r.repo.files[id]
	if !ok {
		return ErrNotFound
	}
	f.Checksum = checksum
	f.UpdatedAt = time.Now().UTC()
	return nil
}

func (r *memFileRepo) DeleteFile(ctx context.Context, id string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	if _, ok := r.repo.files[id]; !ok {
		return ErrNotFound
	}
	delete(r.repo.files, id)
	return nil
}

type memChunkRepo struct{ repo *MemoryRepository }

func (r *memChunkRepo) CreateChunk(ctx context.Context, chunk *ChunkRecord) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	chunk.CreatedAt = time.Now().UTC()
	r.repo.chunks[chunk.ID] = chunk
	return nil
}

func (r *memChunkRepo) CreateChunksBatch(ctx context.Context, chunks []*ChunkRecord) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	now := time.Now().UTC()
	for _, chk := range chunks {
		chk.CreatedAt = now
		r.repo.chunks[chk.ID] = chk
	}
	return nil
}

func (r *memChunkRepo) GetChunk(ctx context.Context, id string) (*ChunkRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	c, ok := r.repo.chunks[id]
	if !ok {
		return nil, ErrNotFound
	}
	return c, nil
}

func (r *memChunkRepo) ListChunksByFile(ctx context.Context, fileID string) ([]*ChunkRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	var list []*ChunkRecord
	for _, c := range r.repo.chunks {
		if c.FileID == fileID {
			list = append(list, c)
		}
	}
	sort.Slice(list, func(i, j int) bool {
		return list[i].ChunkIndex < list[j].ChunkIndex
	})
	return list, nil
}

func (r *memChunkRepo) ListChunksByNode(ctx context.Context, nodeID string) ([]*ChunkRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	var list []*ChunkRecord
	for _, c := range r.repo.chunks {
		if c.StorageNodeID == nodeID {
			list = append(list, c)
			continue
		}
		for _, rep := range c.Replicas {
			if rep.StorageNodeID == nodeID {
				list = append(list, c)
				break
			}
		}
	}
	return list, nil
}

func (r *memChunkRepo) UpdateChunkStatus(ctx context.Context, id string, status string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	c, ok := r.repo.chunks[id]
	if !ok {
		return ErrNotFound
	}
	c.Status = status
	return nil
}

func (r *memChunkRepo) DeleteChunksByFile(ctx context.Context, fileID string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	for id, c := range r.repo.chunks {
		if c.FileID == fileID {
			delete(r.repo.chunks, id)
		}
	}
	return nil
}

type memOAuthRepo struct{ repo *MemoryRepository }

func (r *memOAuthRepo) SaveToken(ctx context.Context, token *OAuthTokenRecord) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()

	key := token.UserID + ":" + token.Provider
	now := time.Now().UTC()
	if existing, ok := r.repo.oauthTokens[key]; ok {
		if token.RefreshToken == "" {
			token.RefreshToken = existing.RefreshToken
		}
		if token.ID == "" {
			token.ID = existing.ID
		}
		token.CreatedAt = existing.CreatedAt
	} else {
		if token.ID == "" {
			token.ID = fmt.Sprintf("tok_%d", now.UnixNano())
		}
		if token.CreatedAt.IsZero() {
			token.CreatedAt = now
		}
	}
	token.UpdatedAt = now
	copy := *token
	r.repo.oauthTokens[key] = &copy
	return nil
}

func (r *memOAuthRepo) GetToken(ctx context.Context, userID, provider string) (*OAuthTokenRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()

	key := userID + ":" + provider
	tok, ok := r.repo.oauthTokens[key]
	if !ok {
		return nil, ErrNotFound
	}
	copy := *tok
	return &copy, nil
}

func (r *memOAuthRepo) DeleteToken(ctx context.Context, userID, provider string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()

	key := userID + ":" + provider
	delete(r.repo.oauthTokens, key)
	return nil
}

type memUploadSessionRepo struct{ repo *MemoryRepository }

func (r *memUploadSessionRepo) CreateSession(ctx context.Context, s *UploadSessionRecord) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	now := time.Now().UTC()
	if s.CreatedAt.IsZero() {
		s.CreatedAt = now
	}
	s.UpdatedAt = now
	copy := *s
	r.repo.uploadSessions[s.ID] = &copy
	return nil
}

func (r *memUploadSessionRepo) GetSession(ctx context.Context, id string) (*UploadSessionRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	s, exists := r.repo.uploadSessions[id]
	if !exists {
		return nil, ErrNotFound
	}
	copy := *s
	return &copy, nil
}

func (r *memUploadSessionRepo) ListSessionsByUser(ctx context.Context, userID string) ([]*UploadSessionRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	var res []*UploadSessionRecord
	for _, s := range r.repo.uploadSessions {
		if userID == "" || s.UserID == userID {
			copy := *s
			res = append(res, &copy)
		}
	}
	return res, nil
}

func (r *memUploadSessionRepo) UpdateSessionStatus(ctx context.Context, id string, status string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	s, exists := r.repo.uploadSessions[id]
	if !exists {
		return ErrNotFound
	}
	s.Status = status
	s.UpdatedAt = time.Now().UTC()
	return nil
}

func (r *memUploadSessionRepo) DeleteSession(ctx context.Context, id string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	delete(r.repo.uploadSessions, id)
	return nil
}

type postgresSessionRepo struct{ db *sql.DB }

func (r *postgresSessionRepo) CreateSession(ctx context.Context, s *SessionRecord) error {
	query := `
		INSERT INTO sessions (token, user_id, created_at, expires_at)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (token) DO UPDATE SET
			user_id = EXCLUDED.user_id,
			expires_at = EXCLUDED.expires_at
	`
	_, err := r.db.ExecContext(ctx, query, s.Token, s.UserID, s.CreatedAt, s.ExpiresAt)
	return err
}

func (r *postgresSessionRepo) GetSession(ctx context.Context, token string) (*SessionRecord, error) {
	query := `SELECT token, user_id, created_at, expires_at FROM sessions WHERE token = $1`
	var s SessionRecord
	err := r.db.QueryRowContext(ctx, query, token).Scan(&s.Token, &s.UserID, &s.CreatedAt, &s.ExpiresAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &s, nil
}

func (r *postgresSessionRepo) DeleteSession(ctx context.Context, token string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM sessions WHERE token = $1`, token)
	return err
}

func (r *postgresSessionRepo) DeleteSessionsByUser(ctx context.Context, userID string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = $1`, userID)
	return err
}

func (r *postgresSessionRepo) DeleteExpiredSessions(ctx context.Context) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM sessions WHERE expires_at <= $1`, time.Now().UTC())
	return err
}

type memSessionRepo struct{ repo *MemoryRepository }

func (r *memSessionRepo) CreateSession(ctx context.Context, s *SessionRecord) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	copy := *s
	r.repo.sessions[s.Token] = &copy
	return nil
}

func (r *memSessionRepo) GetSession(ctx context.Context, token string) (*SessionRecord, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	s, ok := r.repo.sessions[token]
	if !ok {
		return nil, ErrNotFound
	}
	copy := *s
	return &copy, nil
}

func (r *memSessionRepo) DeleteSession(ctx context.Context, token string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	delete(r.repo.sessions, token)
	return nil
}

func (r *memSessionRepo) DeleteSessionsByUser(ctx context.Context, userID string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	for k, s := range r.repo.sessions {
		if s.UserID == userID {
			delete(r.repo.sessions, k)
		}
	}
	return nil
}

func (r *memSessionRepo) DeleteExpiredSessions(ctx context.Context) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	now := time.Now().UTC()
	for k, s := range r.repo.sessions {
		if now.After(s.ExpiresAt) {
			delete(r.repo.sessions, k)
		}
	}
	return nil
}

type postgresQuickAccessRepo struct{ db *sql.DB }

func (r *postgresQuickAccessRepo) PinFile(ctx context.Context, userID, fileID string) error {
	query := `
		INSERT INTO quick_access_items (user_id, file_id, pinned_at)
		VALUES ($1, $2, $3)
		ON CONFLICT (user_id, file_id) DO UPDATE SET pinned_at = EXCLUDED.pinned_at
	`
	_, err := r.db.ExecContext(ctx, query, userID, fileID, time.Now().UTC())
	return err
}

func (r *postgresQuickAccessRepo) UnpinFile(ctx context.Context, userID, fileID string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM quick_access_items WHERE user_id = $1 AND file_id = $2`, userID, fileID)
	return err
}

func (r *postgresQuickAccessRepo) ListPinnedFileIDs(ctx context.Context, userID string) ([]string, error) {
	query := `
		SELECT q.file_id
		FROM quick_access_items q
		JOIN files f ON f.id = q.file_id
		WHERE q.user_id = $1 AND f.status != 'DELETED'
		ORDER BY q.pinned_at DESC
	`
	rows, err := r.db.QueryContext(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

type memQuickAccessRepo struct{ repo *MemoryRepository }

func (r *memQuickAccessRepo) PinFile(ctx context.Context, userID, fileID string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	if r.repo.quickAccess[userID] == nil {
		r.repo.quickAccess[userID] = make(map[string]time.Time)
	}
	r.repo.quickAccess[userID][fileID] = time.Now().UTC()
	return nil
}

func (r *memQuickAccessRepo) UnpinFile(ctx context.Context, userID, fileID string) error {
	r.repo.mu.Lock()
	defer r.repo.mu.Unlock()
	if r.repo.quickAccess[userID] != nil {
		delete(r.repo.quickAccess[userID], fileID)
	}
	return nil
}

func (r *memQuickAccessRepo) ListPinnedFileIDs(ctx context.Context, userID string) ([]string, error) {
	r.repo.mu.RLock()
	defer r.repo.mu.RUnlock()
	userMap := r.repo.quickAccess[userID]
	if len(userMap) == 0 {
		return nil, nil
	}
	type pair struct {
		id string
		ts time.Time
	}
	var pairs []pair
	for fid, ts := range userMap {
		if f, ok := r.repo.files[fid]; ok && f.Status != "DELETED" {
			pairs = append(pairs, pair{id: fid, ts: ts})
		}
	}
	sort.Slice(pairs, func(i, j int) bool {
		return pairs[i].ts.After(pairs[j].ts)
	})
	ids := make([]string, len(pairs))
	for i, p := range pairs {
		ids[i] = p.id
	}
	return ids, nil
}
