package auth

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/database"
)

var (
	ErrSessionNotFound = errors.New("session not found")
	ErrSessionExpired  = errors.New("session has expired")
)

const (
	DefaultSessionTTL = 24 * time.Hour
	SessionCookieName = "clouddump_session"
)

// Session represents an active authenticated session for a user account.
type Session struct {
	Token     string    `json:"token"`
	UserID    string    `json:"user_id"`
	CreatedAt time.Time `json:"created_at"`
	ExpiresAt time.Time `json:"expires_at"`
}

// IsExpired checks whether the session TTL has elapsed.
func (s *Session) IsExpired() bool {
	return time.Now().UTC().After(s.ExpiresAt)
}

// SessionStore maintains authenticated sessions with in-memory caching and optional database persistence.
type SessionStore struct {
	sessions map[string]*Session
	repo     database.SessionRepository
	ttl      time.Duration
	mu       sync.RWMutex
}

// NewSessionStore creates a thread-safe SessionStore, optionally backed by a persistent SessionRepository.
func NewSessionStore(ttl time.Duration, repos ...database.SessionRepository) *SessionStore {
	if ttl <= 0 {
		ttl = DefaultSessionTTL
	}
	var repo database.SessionRepository
	if len(repos) > 0 {
		repo = repos[0]
	}
	return &SessionStore{
		sessions: make(map[string]*Session),
		repo:     repo,
		ttl:      ttl,
	}
}

// SetSessionRepository attaches a persistent SessionRepository to an existing SessionStore.
func (s *SessionStore) SetSessionRepository(repo database.SessionRepository) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.repo = repo
}

// CreateSession generates a high-entropy cryptographically random session token.
func (s *SessionStore) CreateSession(userID string) (*Session, error) {
	if userID == "" {
		return nil, errors.New("user ID cannot be empty")
	}

	rawBytes := make([]byte, 32) // 256-bit cryptographically secure random token
	if _, err := rand.Read(rawBytes); err != nil {
		return nil, fmt.Errorf("failed generating session token: %w", err)
	}

	token := hex.EncodeToString(rawBytes)
	now := time.Now().UTC()
	sess := &Session{
		Token:     token,
		UserID:    userID,
		CreatedAt: now,
		ExpiresAt: now.Add(s.ttl),
	}

	s.mu.Lock()
	s.sessions[token] = sess
	repo := s.repo
	s.mu.Unlock()

	if repo != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := repo.CreateSession(ctx, &database.SessionRecord{
			Token:     sess.Token,
			UserID:    sess.UserID,
			CreatedAt: sess.CreatedAt,
			ExpiresAt: sess.ExpiresAt,
		}); err != nil {
			return nil, fmt.Errorf("failed persisting session: %w", err)
		}
	}

	return sess, nil
}

// GetSession retrieves and validates an active session by token.
func (s *SessionStore) GetSession(token string) (*Session, error) {
	if token == "" {
		return nil, ErrSessionNotFound
	}

	s.mu.RLock()
	sess, ok := s.sessions[token]
	repo := s.repo
	s.mu.RUnlock()

	if !ok && repo != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		rec, err := repo.GetSession(ctx, token)
		if err == nil && rec != nil {
			sess = &Session{
				Token:     rec.Token,
				UserID:    rec.UserID,
				CreatedAt: rec.CreatedAt,
				ExpiresAt: rec.ExpiresAt,
			}
			ok = true
			if !sess.IsExpired() {
				s.mu.Lock()
				s.sessions[token] = sess
				s.mu.Unlock()
			}
		}
	}

	if !ok {
		return nil, ErrSessionNotFound
	}

	if sess.IsExpired() {
		s.RevokeSession(token)
		return nil, ErrSessionExpired
	}

	return sess, nil
}

// RevokeSession destroys a session upon logout.
func (s *SessionStore) RevokeSession(token string) {
	s.mu.Lock()
	delete(s.sessions, token)
	repo := s.repo
	s.mu.Unlock()

	if repo != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = repo.DeleteSession(ctx, token)
	}
}

// RevokeAllForUser terminates all active sessions for a user ID.
func (s *SessionStore) RevokeAllForUser(userID string) {
	s.mu.Lock()
	for token, sess := range s.sessions {
		if sess.UserID == userID {
			delete(s.sessions, token)
		}
	}
	repo := s.repo
	s.mu.Unlock()

	if repo != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = repo.DeleteSessionsByUser(ctx, userID)
	}
}
