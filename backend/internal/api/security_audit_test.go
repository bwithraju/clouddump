package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/auth"
	"github.com/bwithraju/clouddump/backend/internal/database"
)

func TestPersistentSession_SurvivesStoreRestart(t *testing.T) {
	ctx := context.Background()
	repo := database.NewMemoryRepository()

	// 1. Create a user and log in on Store A
	storeA := auth.NewSessionStore(24*time.Hour, repo.Sessions())
	authA := auth.NewAuthService(repo.Users(), storeA)

	user, sess, err := authA.Register(ctx, "persist@example.com", "password123", "Persist User")
	if err != nil {
		t.Fatalf("register failed: %v", err)
	}

	// 2. Simulate server restart by constructing Store B with empty memory cache backed by same repo.Sessions()
	storeB := auth.NewSessionStore(24*time.Hour, repo.Sessions())
	authB := auth.NewAuthService(repo.Users(), storeB)

	validatedUser, err := authB.ValidateSession(ctx, sess.Token)
	if err != nil {
		t.Fatalf("expected session to survive restart via repo, got err: %v", err)
	}
	if validatedUser.ID != user.ID {
		t.Errorf("expected user ID %s, got %s", user.ID, validatedUser.ID)
	}

	// 3. Logout / Revoke removes from both cache and DB
	storeB.RevokeSession(sess.Token)
	storeC := auth.NewSessionStore(24*time.Hour, repo.Sessions())
	if _, err := storeC.GetSession(sess.Token); err == nil {
		t.Errorf("expected revoked session to be removed from persistent store")
	}
}

func TestOAuthState_RejectsForgedAndUnsignedState(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	// 1. Unsigned victim state injection attempt
	req1 := httptest.NewRequest(http.MethodGet, "/api/oauth/google/callback?code=mock_code&state=usr_victim_123:9999", nil)
	rec1 := httptest.NewRecorder()
	env.router.ServeHTTP(rec1, req1)

	if rec1.Code != http.StatusTemporaryRedirect {
		t.Fatalf("expected 307 redirect, got %d", rec1.Code)
	}
	loc1 := rec1.Header().Get("Location")
	if !strings.Contains(loc1, "gdrive_error=invalid_or_expired_oauth_state") {
		t.Errorf("expected invalid_or_expired_oauth_state error for unsigned state, got: %s", loc1)
	}

	// 2. Tampered HMAC signature
	signed := auth.SignOAuthState("usr_legit")
	tampered := signed[:len(signed)-4] + "0000"
	req2 := httptest.NewRequest(http.MethodGet, "/api/oauth/google/callback?code=mock_code&state="+tampered, nil)
	rec2 := httptest.NewRecorder()
	env.router.ServeHTTP(rec2, req2)

	loc2 := rec2.Header().Get("Location")
	if !strings.Contains(loc2, "gdrive_error=invalid_or_expired_oauth_state") {
		t.Errorf("expected invalid_or_expired_oauth_state error for tampered state, got: %s", loc2)
	}

	// 3. Valid signed state verifies cleanly
	uid, ok := auth.VerifyOAuthState(signed)
	if !ok || uid != "usr_legit" {
		t.Errorf("expected valid signed state to verify usr_legit, got ok=%v uid=%s", ok, uid)
	}
}
