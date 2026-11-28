package api

import (
	"bytes"
	"context"
	"encoding/json"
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

func TestQuickAccess_PinUnpinDoesNotDeleteFile(t *testing.T) {
	env := setupAuthTestEnv(t)
	defer cleanupAuthTestEnv(env)

	cookie := helperRegisterAndLogin(t, env.router, "qa@example.com", "password123", "QA User")

	// 1. Upload a file
	payload := []byte("hello quick access world")
	upReq := httptest.NewRequest(http.MethodPost, "/api/files/upload", bytes.NewReader(payload))
	upReq.Header.Set("X-Filename", "important_notes.txt")
	upReq.Header.Set("X-File-Size", "24")
	upReq.AddCookie(cookie)
	upRec := httptest.NewRecorder()
	env.router.ServeHTTP(upRec, upReq)
	if upRec.Code != http.StatusCreated {
		t.Fatalf("upload failed: %d - %s", upRec.Code, upRec.Body.String())
	}

	var uploaded struct {
		ID string `json:"id"`
	}
	_ = json.NewDecoder(upRec.Body).Decode(&uploaded)

	// 2. Verify Quick Access is empty by default (does NOT auto-add last uploaded file)
	listReq1 := httptest.NewRequest(http.MethodGet, "/api/quick-access", nil)
	listReq1.AddCookie(cookie)
	listRec1 := httptest.NewRecorder()
	env.router.ServeHTTP(listRec1, listReq1)
	if listRec1.Code != http.StatusOK {
		t.Fatalf("list quick access failed: %d", listRec1.Code)
	}
	var qaResp1 struct {
		FileIDs []string `json:"file_ids"`
	}
	_ = json.NewDecoder(listRec1.Body).Decode(&qaResp1)
	if len(qaResp1.FileIDs) != 0 {
		t.Fatalf("expected quick access to be empty by default, got %v", qaResp1.FileIDs)
	}

	// 3. Pin the file to Quick Access
	pinReq := httptest.NewRequest(http.MethodPost, "/api/quick-access/"+uploaded.ID, nil)
	pinReq.AddCookie(cookie)
	pinRec := httptest.NewRecorder()
	env.router.ServeHTTP(pinRec, pinReq)
	if pinRec.Code != http.StatusOK {
		t.Fatalf("pin failed: %d - %s", pinRec.Code, pinRec.Body.String())
	}

	// 4. Unpin from Quick Access
	unpinReq := httptest.NewRequest(http.MethodDelete, "/api/quick-access/"+uploaded.ID, nil)
	unpinReq.AddCookie(cookie)
	unpinRec := httptest.NewRecorder()
	env.router.ServeHTTP(unpinRec, unpinReq)
	if unpinRec.Code != http.StatusOK {
		t.Fatalf("unpin failed: %d - %s", unpinRec.Code, unpinRec.Body.String())
	}

	// 5. Verify Quick Access is empty again
	listReq2 := httptest.NewRequest(http.MethodGet, "/api/quick-access", nil)
	listReq2.AddCookie(cookie)
	listRec2 := httptest.NewRecorder()
	env.router.ServeHTTP(listRec2, listReq2)
	var qaResp2 struct {
		FileIDs []string `json:"file_ids"`
	}
	_ = json.NewDecoder(listRec2.Body).Decode(&qaResp2)
	if len(qaResp2.FileIDs) != 0 {
		t.Fatalf("expected quick access empty after unpin, got %v", qaResp2.FileIDs)
	}

	// 6. Verify actual file is STILL present and downloadable in /api/files
	dlReq := httptest.NewRequest(http.MethodGet, "/api/files/"+uploaded.ID+"/download", nil)
	dlReq.AddCookie(cookie)
	dlRec := httptest.NewRecorder()
	env.router.ServeHTTP(dlRec, dlReq)
	if dlRec.Code != http.StatusOK || dlRec.Body.String() != "hello quick access world" {
		t.Fatalf("expected file to remain intact and downloadable, got code=%d body=%q", dlRec.Code, dlRec.Body.String())
	}
}
