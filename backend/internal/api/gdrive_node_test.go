package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/auth"
	"github.com/bwithraju/clouddump/backend/internal/chunks"
	"github.com/bwithraju/clouddump/backend/internal/database"
	"github.com/bwithraju/clouddump/backend/internal/providers"
	"github.com/bwithraju/clouddump/backend/internal/storage"
	"github.com/bwithraju/clouddump/backend/internal/uploads"
	"github.com/bwithraju/clouddump/backend/internal/workers"
	"golang.org/x/oauth2"
)

type gdriveTestEnvironment struct {
	router         http.Handler
	storageManager *storage.StorageManager
	repo           database.Repository
	authService    *auth.AuthService
	oauthService   *auth.OAuthService
	gdriveServer   *httptest.Server
	storedChunks   map[string][]byte
	chunksMu       *sync.RWMutex
}

func (e *gdriveTestEnvironment) getStoredChunksCount() int {
	if e.chunksMu != nil {
		e.chunksMu.RLock()
		defer e.chunksMu.RUnlock()
	}
	return len(e.storedChunks)
}

func setupGDriveTestEnvironment(t *testing.T) *gdriveTestEnvironment {
	storedChunks := make(map[string][]byte)
	var chunksMu sync.RWMutex
	var uploadCounter int64

	// Mock Google Drive and OAuth Server
	mockServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Mock OAuth token exchange: POST /oauth2/v4/token
		if r.Method == http.MethodPost && (strings.Contains(r.URL.Path, "/token") || strings.Contains(r.URL.Path, "/oauth")) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"access_token":  "mock_drive_access_token_12345",
				"refresh_token": "mock_drive_refresh_token_67890",
				"token_type":    "Bearer",
				"expires_in":    3600,
			})
			return
		}

		// Mock Userinfo: GET /userinfo
		if r.Method == http.MethodGet && strings.Contains(r.URL.Path, "/userinfo") {
			w.Header().Set("Content-Type", "application/json")
			userEmail := r.URL.Query().Get("email")
			if userEmail == "" {
				userEmail = r.Header.Get("X-Mock-Email")
			}
			if userEmail == "fail" {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			if userEmail == "" {
				userEmail = "mock_gdrive_user@example.com"
			}
			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"id":    "google_sub_987654321",
				"email": userEmail,
				"name":  "Mock Google User",
			})
			return
		}

		// Mock Drive Quota: GET /about
		if r.Method == http.MethodGet && strings.HasPrefix(r.URL.Path, "/about") {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"storageQuota": map[string]string{
					"limit": "100000000", // ~100 MB
					"usage": "10000000",  // ~10 MB
				},
			})
			return
		}

		// Mock Resumable Upload Initiation: POST /upload/drive/v3/files?uploadType=resumable
		if r.Method == http.MethodPost && strings.Contains(r.URL.RawQuery, "uploadType=resumable") {
			id := atomic.AddInt64(&uploadCounter, 1)
			location := fmt.Sprintf("http://%s/upload-session/%d", r.Host, id)
			w.Header().Set("Location", location)
			w.WriteHeader(http.StatusOK)
			return
		}

		// Mock Put Chunk: PUT /upload-session/:id
		if r.Method == http.MethodPut && strings.HasPrefix(r.URL.Path, "/upload-session/") {
			idStr := strings.TrimPrefix(r.URL.Path, "/upload-session/")
			data, err := io.ReadAll(r.Body)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			objID := "gdrive_obj_" + idStr
			chunksMu.Lock()
			storedChunks[objID] = data
			chunksMu.Unlock()

			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(map[string]string{
				"id":   objID,
				"name": "chunk_" + idStr,
				"size": fmt.Sprintf("%d", len(data)),
			})
			return
		}

		// Mock List Files: GET /files (without file ID)
		if r.Method == http.MethodGet && r.URL.Path == "/files" {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"files": []map[string]interface{}{
					{
						"id":           "drive_sample_doc",
						"name":         "imported_contract.pdf",
						"mimeType":     "application/pdf",
						"size":         "131072",
						"modifiedTime": "2026-11-13T10:00:00Z",
					},
					{
						"id":           "drive_sample_img",
						"name":         "architecture_diagram.png",
						"mimeType":     "image/png",
						"size":         "65536",
						"modifiedTime": "2026-11-13T11:00:00Z",
					},
				},
			})
			return
		}

		// Mock File Metadata or Download Content
		if r.Method == http.MethodGet && strings.HasPrefix(r.URL.Path, "/files/") {
			objID := strings.TrimPrefix(r.URL.Path, "/files/")
			if r.URL.Query().Get("alt") == "media" {
				if objID == "drive_sample_doc" {
					w.Header().Set("Content-Type", "application/pdf")
					w.WriteHeader(http.StatusOK)
					_, _ = w.Write(bytes.Repeat([]byte("GDriveFileData123!"), 7281)) // 131058 bytes ~128KB
					return
				}
				chunksMu.RLock()
				data, exists := storedChunks[objID]
				chunksMu.RUnlock()
				if !exists {
					http.Error(w, "File not found", http.StatusNotFound)
					return
				}
				w.Header().Set("Content-Type", "application/octet-stream")
				w.WriteHeader(http.StatusOK)
				_, _ = w.Write(data)
				return
			}

			// Metadata request
			if objID == "drive_sample_doc" {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusOK)
				_ = json.NewEncoder(w).Encode(map[string]string{
					"id":       "drive_sample_doc",
					"name":     "imported_contract.pdf",
					"mimeType": "application/pdf",
					"size":     "131058",
				})
				return
			}
		}

		// Mock Download Chunk: GET /files/:id?alt=media
		if r.Method == http.MethodGet && strings.HasPrefix(r.URL.Path, "/files/") {
			objID := strings.TrimPrefix(r.URL.Path, "/files/")
			chunksMu.RLock()
			data, exists := storedChunks[objID]
			chunksMu.RUnlock()
			if !exists {
				http.Error(w, "File not found", http.StatusNotFound)
				return
			}
			w.Header().Set("Content-Type", "application/octet-stream")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write(data)
			return
		}

		// Mock Delete Chunk: DELETE /files/:id
		if r.Method == http.MethodDelete && strings.HasPrefix(r.URL.Path, "/files/") {
			objID := strings.TrimPrefix(r.URL.Path, "/files/")
			chunksMu.Lock()
			delete(storedChunks, objID)
			chunksMu.Unlock()
			w.WriteHeader(http.StatusNoContent)
			return
		}

		http.NotFound(w, r)
	}))

	chunkSize := int64(64 * 1024) // 64 KB
	mgr := storage.NewStorageManager(storage.NewMaxAvailableStrategy())
	repo := database.NewMemoryRepository()
	sessionStore := auth.NewSessionStore(24 * time.Hour)
	authService := auth.NewAuthService(repo.Users(), sessionStore)
	authHandler := NewAuthHandler(authService)

	// Configure OAuth pointing to mock endpoints
	customOAuthConf := auth.NewCustomGoogleOAuthConfig(
		"test-client-id",
		"test-client-secret",
		"http://localhost:8080/api/oauth/google/callback",
		[]string{auth.GoogleDriveFileScope},
		oauth2.Endpoint{
			AuthURL:  mockServer.URL + "/oauth/auth",
			TokenURL: mockServer.URL + "/token",
		},
	)

	distributor, _ := workers.NewParallelUploader(mgr, chunkSize, 2)
	reconstructor, _ := chunks.NewFileReconstructor(mgr)
	oauthService := auth.NewOAuthService(customOAuthConf, repo.OAuthTokens())
	oauthHandler := NewOAuthHandler(oauthService, mgr, repo, distributor)
	oauthHandler.SetAuthService(authService)
	SetDriveAPIBaseURLForTest(mockServer.URL)
	SetUserInfoEndpointForTest(mockServer.URL + "/userinfo")
	fileHandler := NewFileHandler(mgr, distributor, reconstructor, repo, chunkSize)
	nodesHandler := NewNodesHandler(mgr, repo)
	uploadManager := uploads.NewUploadManager(mgr, repo, chunkSize)
	uploadsHandler := NewUploadsHandler(uploadManager)

	router := NewRouter(RouterConfig{
		FileHandler:    fileHandler,
		NodesHandler:   nodesHandler,
		UploadsHandler: uploadsHandler,
		AuthHandler:    authHandler,
		AuthService:    authService,
		OAuthHandler:   oauthHandler,
	})

	return &gdriveTestEnvironment{
		router:         router,
		storageManager: mgr,
		repo:           repo,
		authService:    authService,
		oauthService:   oauthService,
		gdriveServer:   mockServer,
		storedChunks:   storedChunks,
		chunksMu:       &chunksMu,
	}
}

// 1. Test OAuth Flow & Google Drive Node Creation
func TestGDrive_OAuthAndNodeCreation(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	ctx := context.Background()
	_, session, err := env.authService.Register(ctx, "drivetester@example.com", "password123", "Drive Tester")
	if err != nil {
		t.Fatalf("failed registering user: %v", err)
	}

	// 1. Check Auth URL
	authURLReq := httptest.NewRequest(http.MethodGet, "/api/oauth/google/auth-url", nil)
	authURLRec := httptest.NewRecorder()
	env.router.ServeHTTP(authURLRec, authURLReq)

	if authURLRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for auth-url, got %d", authURLRec.Code)
	}
	var urlResp AuthURLResponse
	_ = json.NewDecoder(authURLRec.Body).Decode(&urlResp)
	if !urlResp.Configured || !strings.Contains(urlResp.AuthURL, "test-client-id") {
		t.Errorf("unexpected auth URL response: %+v", urlResp)
	}

	// 2. Exchange code via callback
	cbPayload, _ := json.Marshal(map[string]string{
		"code": "test_auth_code_xyz",
	})
	cbReq := httptest.NewRequest(http.MethodPost, "/api/oauth/google/callback", bytes.NewReader(cbPayload))
	cbReq.Header.Set("Content-Type", "application/json")
	cbReq.Header.Set("Authorization", "Bearer "+session.Token)
	cbRec := httptest.NewRecorder()
	env.router.ServeHTTP(cbRec, cbReq)

	if cbRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for callback, got %d: %s", cbRec.Code, cbRec.Body.String())
	}

	// 3. Verify OAuth Status
	statusReq := httptest.NewRequest(http.MethodGet, "/api/oauth/google/status", nil)
	statusReq.Header.Set("Authorization", "Bearer "+session.Token)
	statusRec := httptest.NewRecorder()
	env.router.ServeHTTP(statusRec, statusReq)

	if statusRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for status, got %d", statusRec.Code)
	}
	var statusResp map[string]interface{}
	_ = json.NewDecoder(statusRec.Body).Decode(&statusResp)
	if connected, ok := statusResp["connected"].(bool); !ok || !connected {
		t.Errorf("expected connected: true, got %+v", statusResp)
	}

	// 4. Create Google Drive Storage Node using customized provider pointing to mock server
	gdriveProvider, err := providers.NewGoogleDriveProvider(providers.GoogleDriveConfig{
		Client:        env.gdriveServer.Client(),
		APIBaseURL:    env.gdriveServer.URL,
		UploadBaseURL: env.gdriveServer.URL,
	})
	if err != nil {
		t.Fatalf("failed creating drive provider: %v", err)
	}

	gdriveNode, err := storage.NewStorageNode("gdrive_node_primary", "User Primary Google Drive", gdriveProvider)
	if err != nil {
		t.Fatalf("failed creating storage node: %v", err)
	}
	gdriveNode.SetUserID(session.UserID)
	if err := env.storageManager.RegisterNode(gdriveNode); err != nil {
		t.Fatalf("failed registering node: %v", err)
	}

	// Query nodes API
	nodesReq := httptest.NewRequest(http.MethodGet, "/api/nodes", nil)
	nodesReq.Header.Set("Authorization", "Bearer "+session.Token)
	nodesRec := httptest.NewRecorder()
	env.router.ServeHTTP(nodesRec, nodesReq)

	if nodesRec.Code != http.StatusOK {
		t.Fatalf("listing nodes failed: %d", nodesRec.Code)
	}

	var nodes []storage.NodeStats
	_ = json.NewDecoder(nodesRec.Body).Decode(&nodes)
	found := false
	for _, n := range nodes {
		if n.ID == "gdrive_node_primary" && n.ProviderType == "google_drive" {
			found = true
			if n.Status != storage.NodeStatusOnline {
				t.Errorf("expected node ONLINE, got %s", n.Status)
			}
			break
		}
	}
	if !found {
		t.Errorf("expected gdrive_node_primary in nodes response, got: %+v", nodes)
	}
}

// 2. Test End-to-End File Upload, Download, and Delete on Google Drive Storage Provider
func TestGDrive_EndToEndFileLifecycle(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	ctx := context.Background()
	_, session, err := env.authService.Register(ctx, "e2e_tester@example.com", "password123", "E2E Tester")
	if err != nil {
		t.Fatalf("failed registering user: %v", err)
	}

	// Register Google Drive Storage Node in the pool
	driveProvider, err := providers.NewGoogleDriveProvider(providers.GoogleDriveConfig{
		Client:        env.gdriveServer.Client(),
		APIBaseURL:    env.gdriveServer.URL,
		UploadBaseURL: env.gdriveServer.URL,
	})
	if err != nil {
		t.Fatalf("failed creating drive provider: %v", err)
	}

	driveNode, err := storage.NewStorageNode("gdrive_node_e2e", "E2E Google Drive", driveProvider)
	if err != nil {
		t.Fatalf("failed creating storage node: %v", err)
	}
	driveNode.SetUserID(session.UserID)
	if err := env.storageManager.RegisterNode(driveNode); err != nil {
		t.Fatalf("failed registering node: %v", err)
	}

	// 1. Upload File (150 KB = 3 chunks: 64KB, 64KB, 22KB)
	fileContent := bytes.Repeat([]byte("CloudDump Google Drive integration test payload! "), 3000)
	bodyBuf := &bytes.Buffer{}
	mpWriter := multipart.NewWriter(bodyBuf)
	part, _ := mpWriter.CreateFormFile("file", "gdrive_test.txt")
	_, _ = part.Write(fileContent)
	_ = mpWriter.Close()

	uploadReq := httptest.NewRequest(http.MethodPost, "/api/files/upload", bodyBuf)
	uploadReq.Header.Set("Content-Type", mpWriter.FormDataContentType())
	uploadReq.Header.Set("X-File-Size", fmt.Sprintf("%d", len(fileContent)))
	uploadReq.Header.Set("Authorization", "Bearer "+session.Token)
	uploadRec := httptest.NewRecorder()
	env.router.ServeHTTP(uploadRec, uploadReq)

	if uploadRec.Code != http.StatusCreated {
		t.Fatalf("upload failed: %d - %s", uploadRec.Code, uploadRec.Body.String())
	}

	var uploadResp struct {
		ID          string `json:"id"`
		TotalChunks int    `json:"total_chunks"`
		Status      string `json:"status"`
	}
	if err := json.NewDecoder(uploadRec.Body).Decode(&uploadResp); err != nil {
		t.Fatalf("failed decoding upload response: %v", err)
	}

	if uploadResp.Status != "COMPLETED" {
		t.Errorf("expected file status COMPLETED, got %s", uploadResp.Status)
	}
	if uploadResp.TotalChunks != 3 {
		t.Errorf("expected 3 total chunks, got %d", uploadResp.TotalChunks)
	}

	// Verify chunks were stored on the mock Google Drive server
	if env.getStoredChunksCount() < 3 {
		t.Errorf("expected at least 3 chunks stored in Drive, got %d", env.getStoredChunksCount())
	}

	// 2. Download File and Verify Reconstruction
	dlReq := httptest.NewRequest(http.MethodGet, "/api/files/"+uploadResp.ID+"/download", nil)
	dlReq.Header.Set("Authorization", "Bearer "+session.Token)
	dlRec := httptest.NewRecorder()
	env.router.ServeHTTP(dlRec, dlReq)

	if dlRec.Code != http.StatusOK {
		t.Fatalf("download failed: %d - %s", dlRec.Code, dlRec.Body.String())
	}

	downloadedBytes := dlRec.Body.Bytes()
	if !bytes.Equal(fileContent, downloadedBytes) {
		t.Errorf("reconstructed file content does not match original (len %d vs %d)", len(fileContent), len(downloadedBytes))
	}

	// 3. Delete File and Verify Chunks are deleted from Google Drive
	delReq := httptest.NewRequest(http.MethodDelete, "/api/files/"+uploadResp.ID, nil)
	delReq.Header.Set("Authorization", "Bearer "+session.Token)
	delRec := httptest.NewRecorder()
	env.router.ServeHTTP(delRec, delReq)

	if delRec.Code != http.StatusOK && delRec.Code != http.StatusAccepted {
		t.Fatalf("delete failed: %d - %s", delRec.Code, delRec.Body.String())
	}

	var remaining int
	for i := 0; i < 30; i++ {
		remaining = env.getStoredChunksCount()
		if remaining == 0 {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if remaining != 0 {
		t.Errorf("expected all chunks deleted from Drive, remaining: %d", remaining)
	}
}

// 3. Test Failure Handling and Replication with Google Drive Node
func TestGDrive_FailureHandlingAndReplication(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	ctx := context.Background()
	_, session, _ := env.authService.Register(ctx, "rep_tester@example.com", "password123", "Rep Tester")

	// Create Google Drive Node (Primary)
	driveProvider, _ := providers.NewGoogleDriveProvider(providers.GoogleDriveConfig{
		Client:        env.gdriveServer.Client(),
		APIBaseURL:    env.gdriveServer.URL,
		UploadBaseURL: env.gdriveServer.URL,
	})
	driveNode, _ := storage.NewStorageNode("gdrive_rep_node", "Google Drive Replica Node", driveProvider)
	driveNode.SetUserID(session.UserID)
	_ = env.storageManager.RegisterNode(driveNode)

	// Create Local Node (Secondary for replication)
	localDir, _ := os.MkdirTemp("", "local_rep_*")
	defer os.RemoveAll(localDir)
	localProv, _ := providers.NewLocalStorageProvider(localDir, 50*1024*1024)
	localNode, _ := storage.NewStorageNode("local_rep_node", "Local Replica Node", localProv)
	localNode.SetUserID(session.UserID)
	_ = env.storageManager.RegisterNode(localNode)

	// Upload file with replication factor = 2 (each chunk stored on Drive + Local)
	filePayload := bytes.Repeat([]byte("High availability replicated across Google Drive! "), 1000)
	bodyBuf := &bytes.Buffer{}
	mpWriter := multipart.NewWriter(bodyBuf)
	part, _ := mpWriter.CreateFormFile("file", "replicated_doc.txt")
	_, _ = part.Write(filePayload)
	_ = mpWriter.Close()

	uploadReq := httptest.NewRequest(http.MethodPost, "/api/files/upload", bodyBuf)
	uploadReq.Header.Set("Content-Type", mpWriter.FormDataContentType())
	uploadReq.Header.Set("X-File-Size", fmt.Sprintf("%d", len(filePayload)))
	uploadReq.Header.Set("X-Replication-Factor", "2")
	uploadReq.Header.Set("Authorization", "Bearer "+session.Token)
	uploadRec := httptest.NewRecorder()
	env.router.ServeHTTP(uploadRec, uploadReq)

	if uploadRec.Code != http.StatusCreated {
		t.Fatalf("replicated upload failed: %d - %s", uploadRec.Code, uploadRec.Body.String())
	}

	var uploadResp struct {
		ID string `json:"id"`
	}
	_ = json.NewDecoder(uploadRec.Body).Decode(&uploadResp)

	// Take Google Drive node OFFLINE (simulate cloud provider outage)
	driveProvider.SetSimulatedOffline(true)
	_, _ = driveNode.CheckHealth(ctx)

	// File download MUST still succeed seamlessly by reading from local replica!
	dlReq := httptest.NewRequest(http.MethodGet, "/api/files/"+uploadResp.ID+"/download", nil)
	dlReq.Header.Set("Authorization", "Bearer "+session.Token)
	dlRec := httptest.NewRecorder()
	env.router.ServeHTTP(dlRec, dlReq)

	if dlRec.Code != http.StatusOK {
		t.Fatalf("failover download from replica failed: %d - %s", dlRec.Code, dlRec.Body.String())
	}

	if !bytes.Equal(filePayload, dlRec.Body.Bytes()) {
		t.Errorf("failover reconstructed payload mismatch")
	}

	// Bring Google Drive node back ONLINE
	driveProvider.SetSimulatedOffline(false)
	_, _ = driveNode.CheckHealth(ctx)
}

// 4. Test Browser GET OAuth Callback Redirect
func TestGDrive_BrowserCallbackRedirect(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	ctx := context.Background()
	user, session, err := env.authService.Register(ctx, "redirect_user@example.com", "password123", "Redirect User")
	if err != nil {
		t.Fatalf("failed registering user: %v", err)
	}

	state := auth.SignOAuthState(user.ID)
	req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/oauth/google/callback?code=mock_oauth_code&state=%s", state), nil)
	req.AddCookie(&http.Cookie{
		Name:  "session_token",
		Value: session.Token,
	})
	rec := httptest.NewRecorder()
	env.router.ServeHTTP(rec, req)

	// Must redirect to frontend with gdrive=connected
	if rec.Code != http.StatusTemporaryRedirect {
		t.Fatalf("expected redirect (307), got %d (body: %s)", rec.Code, rec.Body.String())
	}
	loc := rec.Header().Get("Location")
	if !strings.Contains(loc, "gdrive=connected") {
		t.Errorf("expected location to contain gdrive=connected, got %s", loc)
	}

	// Verify token is saved in token store
	tok, err := env.oauthService.GetUserToken(ctx, user.ID, auth.ProviderGoogleDrive)
	if err != nil || tok == nil {
		t.Errorf("expected token to be saved for user %s: %v", user.ID, err)
	}
}

// 5. Test Google Drive File Browsing and Importing into Distributed Storage Pool
func TestGDrive_FileBrowsingAndImport(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	ctx := context.Background()
	user, session, err := env.authService.Register(ctx, "importer@example.com", "password123", "Importer")
	if err != nil {
		t.Fatalf("failed registering user: %v", err)
	}

	// Link user to Google Drive
	mockToken := &oauth2.Token{
		AccessToken:  "mock_drive_access_token_12345",
		RefreshToken: "mock_drive_refresh_token_67890",
		TokenType:    "Bearer",
		Expiry:       time.Now().Add(1 * time.Hour),
	}
	if err := env.oauthService.SaveUserToken(ctx, user.ID, auth.ProviderGoogleDrive, mockToken); err != nil {
		t.Fatalf("failed saving token: %v", err)
	}

	// Register a storage node in the pool to receive chunks
	tempDir, _ := os.MkdirTemp("", "import_node_*")
	defer os.RemoveAll(tempDir)
	localProv, _ := providers.NewLocalStorageProvider(tempDir, 10*1024*1024)
	storageNode, _ := storage.NewStorageNode("local_import_node", "Local Import Node", localProv)
	_ = env.storageManager.RegisterNode(storageNode)

	// Step 1: Browse files from Google Drive (GET /api/oauth/google/files)
	listReq := httptest.NewRequest(http.MethodGet, "/api/oauth/google/files", nil)
	listReq.Header.Set("Authorization", "Bearer "+session.Token)
	listRec := httptest.NewRecorder()
	env.router.ServeHTTP(listRec, listReq)

	if listRec.Code != http.StatusOK {
		t.Fatalf("List Google Drive files failed: %d - %s", listRec.Code, listRec.Body.String())
	}

	var listResp ListDriveFilesResponse
	if err := json.NewDecoder(listRec.Body).Decode(&listResp); err != nil {
		t.Fatalf("failed decoding drive list response: %v", err)
	}

	if len(listResp.Files) != 2 {
		t.Fatalf("expected 2 drive files, got %d", len(listResp.Files))
	}
	if listResp.Files[0].ID != "drive_sample_doc" {
		t.Errorf("expected first file ID drive_sample_doc, got %s", listResp.Files[0].ID)
	}

	// Step 2: Import selected file into CloudDump distributed storage pool (POST /api/oauth/google/import)
	importPayload := `{"file_id":"drive_sample_doc","filename":"custom_contract_import.pdf","replication_factor":1}`
	importReq := httptest.NewRequest(http.MethodPost, "/api/oauth/google/import", strings.NewReader(importPayload))
	importReq.Header.Set("Content-Type", "application/json")
	importReq.Header.Set("Authorization", "Bearer "+session.Token)
	importRec := httptest.NewRecorder()
	env.router.ServeHTTP(importRec, importReq)

	if importRec.Code != http.StatusCreated {
		t.Fatalf("Import file failed: %d - %s", importRec.Code, importRec.Body.String())
	}

	var importResp map[string]interface{}
	if err := json.NewDecoder(importRec.Body).Decode(&importResp); err != nil {
		t.Fatalf("failed decoding import response: %v", err)
	}

	importedFileID, ok := importResp["id"].(string)
	if !ok || importedFileID == "" {
		t.Fatalf("missing or invalid imported file id: %+v", importResp)
	}
	if importResp["status"] != "COMPLETED" {
		t.Errorf("expected imported file status COMPLETED, got %v", importResp["status"])
	}
	if importResp["filename"] != "custom_contract_import.pdf" {
		t.Errorf("expected filename custom_contract_import.pdf, got %v", importResp["filename"])
	}

	// Step 3: Verify imported file is in CloudDump repository and download succeeds byte-for-byte!
	dlReq := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/files/%s/download", importedFileID), nil)
	dlReq.Header.Set("Authorization", "Bearer "+session.Token)
	dlRec := httptest.NewRecorder()
	env.router.ServeHTTP(dlRec, dlReq)

	if dlRec.Code != http.StatusOK {
		t.Fatalf("downloading imported file failed: %d - %s", dlRec.Code, dlRec.Body.String())
	}

	expectedPayload := bytes.Repeat([]byte("GDriveFileData123!"), 7281)
	if !bytes.Equal(expectedPayload, dlRec.Body.Bytes()) {
		t.Errorf("imported downloaded payload is not identical to Google Drive original stream")
	}
}

// 6. Test Account Linking: Unauthenticated callback with existing email links to existing CloudDump user
func TestGDrive_OAuthUserResolution_AccountLinking(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	ctx := context.Background()
	// Existing user registered in CloudDump
	existingUser, _, err := env.authService.Register(ctx, "mock_gdrive_user@example.com", "securePass123!", "Linked Account User")
	if err != nil {
		t.Fatalf("failed registering existing user: %v", err)
	}

	// Browser GET redirect arrives from Google with signed anon state (user initiated while not logged in)
	req := httptest.NewRequest(http.MethodGet, "/api/oauth/google/callback?code=mock_oauth_code&state="+auth.SignOAuthState("anon"), nil)
	rec := httptest.NewRecorder()
	env.router.ServeHTTP(rec, req)

	if rec.Code != http.StatusTemporaryRedirect {
		t.Fatalf("expected 307 redirect, got %d", rec.Code)
	}

	redirectLocation := rec.Header().Get("Location")
	if !strings.Contains(redirectLocation, "gdrive=connected") {
		t.Fatalf("expected redirect with gdrive=connected, got: %s", redirectLocation)
	}

	// Verify token was saved under the EXISTING user's ID (not "default_user", not Google ID)
	tok, err := env.oauthService.GetUserToken(ctx, existingUser.ID, auth.ProviderGoogleDrive)
	if err != nil {
		t.Fatalf("expected token saved for existing user %s: %v", existingUser.ID, err)
	}
	if tok == nil || tok.AccessToken == "" {
		t.Errorf("invalid token retrieved: %+v", tok)
	}

	// Verify session cookie was set for this user
	cookies := rec.Result().Cookies()
	var sessionCookie *http.Cookie
	for _, c := range cookies {
		if c.Name == auth.SessionCookieName {
			sessionCookie = c
			break
		}
	}
	if sessionCookie == nil || sessionCookie.Value == "" {
		t.Fatalf("expected session cookie %s to be set in response", auth.SessionCookieName)
	}

	// Validate session belongs to existingUser
	userFromSession, err := env.authService.ValidateSession(ctx, sessionCookie.Value)
	if err != nil {
		t.Fatalf("failed validating session from cookie: %v", err)
	}
	if userFromSession.ID != existingUser.ID {
		t.Errorf("expected session user ID %s, got %s", existingUser.ID, userFromSession.ID)
	}
}

// 7. Test New User Creation: Unauthenticated callback creates new CloudDump user from Google profile
func TestGDrive_OAuthUserResolution_NewUserCreation(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	ctx := context.Background()
	newEmail := "brand_new_google_user@example.com"

	// Verify user does not exist beforehand
	_, err := env.repo.Users().GetUserByEmail(ctx, newEmail)
	if !errors.Is(err, database.ErrNotFound) && err == nil {
		t.Fatalf("user %s should not exist prior to test", newEmail)
	}

	// Browser GET callback with query param instructing mock userinfo to return newEmail
	SetUserInfoEndpointForTest(fmt.Sprintf("%s/userinfo?email=%s", env.gdriveServer.URL, newEmail))

	req := httptest.NewRequest(http.MethodGet, "/api/oauth/google/callback?code=mock_oauth_code&state="+auth.SignOAuthState("anon"), nil)
	rec := httptest.NewRecorder()
	env.router.ServeHTTP(rec, req)

	if rec.Code != http.StatusTemporaryRedirect {
		t.Fatalf("expected 307 redirect, got %d", rec.Code)
	}

	redirectLocation := rec.Header().Get("Location")
	if !strings.Contains(redirectLocation, "gdrive=connected") {
		t.Fatalf("expected redirect with gdrive=connected, got: %s", redirectLocation)
	}

	// Verify user was automatically created in database
	createdUser, err := env.repo.Users().GetUserByEmail(ctx, newEmail)
	if err != nil || createdUser == nil {
		t.Fatalf("expected user to be created in users table for %s: %v", newEmail, err)
	}
	if !strings.HasPrefix(createdUser.ID, "usr_") {
		t.Errorf("expected user ID with usr_ prefix, got %s", createdUser.ID)
	}

	// Verify OAuth token was associated with the new user's ID
	tok, err := env.oauthService.GetUserToken(ctx, createdUser.ID, auth.ProviderGoogleDrive)
	if err != nil || tok == nil {
		t.Fatalf("expected oauth token saved for new user %s: %v", createdUser.ID, err)
	}

	// Verify user exists in users table and foreign key integrity holds
	dbUser, err := env.repo.Users().GetUserByID(ctx, createdUser.ID)
	if err != nil || dbUser == nil {
		t.Fatalf("user record must exist in users table: %v", err)
	}
}

// 8. Test Graceful Unauthenticated Callback Rejection when profile cannot be determined
func TestGDrive_OAuthUserResolution_UnauthenticatedGraceful(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	// Direct mock userinfo to fail
	SetUserInfoEndpointForTest(fmt.Sprintf("%s/userinfo?email=fail", env.gdriveServer.URL))

	req := httptest.NewRequest(http.MethodGet, "/api/oauth/google/callback?code=mock_oauth_code&state="+auth.SignOAuthState("anon"), nil)
	rec := httptest.NewRecorder()
	env.router.ServeHTTP(rec, req)

	if rec.Code != http.StatusTemporaryRedirect {
		t.Fatalf("expected 307 redirect, got %d", rec.Code)
	}

	loc := rec.Header().Get("Location")
	if !strings.Contains(loc, "gdrive_error=") || !strings.Contains(loc, "authentication_required") {
		t.Fatalf("expected gdrive_error with authentication_required, got: %s", loc)
	}
}

// 9. Test Multi-Account Google Drive Node Registration & Management
func TestGDrive_MultiAccount_IndependentNodes(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()
	SetDriveAPIBaseURLForTest(env.gdriveServer.URL)
	ctx := context.Background()

	// 1. Create authenticated user
	owner := &database.User{
		ID:        "usr_multi_owner_101",
		Email:     "owner@example.com",
		Name:      "Owner",
		CreatedAt: time.Now().UTC(),
		UpdatedAt: time.Now().UTC(),
	}
	_ = env.repo.Users().CreateUser(ctx, owner)
	session, _ := env.authService.CreateSessionForUser(owner.ID)

	// 2. Connect First Google Drive Account (drive1@example.com)
	SetUserInfoEndpointForTest(fmt.Sprintf("%s/userinfo?email=drive1@example.com", env.gdriveServer.URL))
	req1 := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/oauth/google/callback?code=mock_code_1&state=%s", auth.SignOAuthState(owner.ID)), nil)
	req1.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
	rec1 := httptest.NewRecorder()
	env.router.ServeHTTP(rec1, req1)

	if rec1.Code != http.StatusTemporaryRedirect {
		t.Fatalf("account 1: expected 307 redirect, got %d", rec1.Code)
	}
	loc1 := rec1.Header().Get("Location")
	if !strings.Contains(loc1, "gdrive_node=connected") || !strings.Contains(loc1, "drive1%40example.com") {
		t.Fatalf("account 1: unexpected redirect URL: %s", loc1)
	}

	// 3. Connect Second Google Drive Account (drive2@example.com)
	SetUserInfoEndpointForTest(fmt.Sprintf("%s/userinfo?email=drive2@example.com", env.gdriveServer.URL))
	req2 := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/oauth/google/callback?code=mock_code_2&state=%s", auth.SignOAuthState(owner.ID)), nil)
	req2.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
	rec2 := httptest.NewRecorder()
	env.router.ServeHTTP(rec2, req2)

	if rec2.Code != http.StatusTemporaryRedirect {
		t.Fatalf("account 2: expected 307 redirect, got %d", rec2.Code)
	}
	loc2 := rec2.Header().Get("Location")
	if !strings.Contains(loc2, "gdrive_node=connected") || !strings.Contains(loc2, "drive2%40example.com") {
		t.Fatalf("account 2: unexpected redirect URL: %s", loc2)
	}

	// 4. Verify both nodes appear independently in GET /api/nodes
	listReq := httptest.NewRequest(http.MethodGet, "/api/nodes", nil)
	listReq.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
	listRec := httptest.NewRecorder()
	env.router.ServeHTTP(listRec, listReq)

	if listRec.Code != http.StatusOK {
		t.Fatalf("expected 200 from GET /api/nodes, got %d: %s", listRec.Code, listRec.Body.String())
	}

	var nodes []storage.NodeStats
	if err := json.NewDecoder(listRec.Body).Decode(&nodes); err != nil {
		t.Fatalf("failed decoding nodes: %v", err)
	}

	if len(nodes) < 2 {
		t.Fatalf("expected at least 2 independent Google Drive nodes, got %d", len(nodes))
	}

	found1 := false
	found2 := false
	var node1ID, node2ID string
	for _, n := range nodes {
		if strings.Contains(n.AccountEmail, "drive1@example.com") || strings.Contains(n.Name, "drive1@example.com") {
			found1 = true
			node1ID = n.ID
		}
		if strings.Contains(n.AccountEmail, "drive2@example.com") || strings.Contains(n.Name, "drive2@example.com") {
			found2 = true
			node2ID = n.ID
		}
	}

	if !found1 || !found2 {
		t.Fatalf("expected both drive1@example.com and drive2@example.com to be registered as independent nodes. Found1: %v, Found2: %v", found1, found2)
	}
	if node1ID == node2ID {
		t.Fatalf("node IDs must be unique! Node1: %s, Node2: %s", node1ID, node2ID)
	}

	// 5. Verify Check Health Endpoint on Node 1: POST /api/nodes/{id}/health
	healthReq := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/nodes/%s/health", node1ID), nil)
	healthReq.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
	healthRec := httptest.NewRecorder()
	env.router.ServeHTTP(healthRec, healthReq)
	if healthRec.Code != http.StatusOK {
		t.Fatalf("expected 200 from node health check, got %d: %s", healthRec.Code, healthRec.Body.String())
	}

	// 6. Verify Disconnecting Node 1 removes it while keeping Node 2: DELETE /api/nodes/{id}
	delReq := httptest.NewRequest(http.MethodDelete, fmt.Sprintf("/api/nodes/%s", node1ID), nil)
	delReq.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
	delRec := httptest.NewRecorder()
	env.router.ServeHTTP(delRec, delReq)
	if delRec.Code != http.StatusOK {
		t.Fatalf("expected 200 from delete node, got %d: %s", delRec.Code, delRec.Body.String())
	}

	// Verify Node 1 is gone from storage manager and Node 2 remains
	_, err := env.storageManager.GetNode(node1ID)
	if err == nil {
		t.Fatalf("expected node 1 to be removed from storage manager")
	}
	node2, err := env.storageManager.GetNode(node2ID)
	if err != nil || node2 == nil {
		t.Fatalf("expected node 2 to remain active in storage manager: %v", err)
	}
}

// 8. Test OAuth Redirect URL Resolution (Production vs Development)
func TestOAuth_RedirectURLs_ProductionVsDevelopment(t *testing.T) {
	env := setupGDriveTestEnvironment(t)
	defer env.gdriveServer.Close()

	ctx := context.Background()
	user, session, err := env.authService.Register(ctx, "redirect_tester@example.com", "password123", "Tester")
	if err != nil {
		t.Fatalf("failed registering user: %v", err)
	}

	t.Run("Production Defaults to Antideploy and Never Localhost", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "production")
		t.Setenv("FRONTEND_URL", "")
		t.Setenv("APP_URL", "")
		t.Setenv("GOOGLE_REDIRECT_URI", "")

		SetUserInfoEndpointForTest(fmt.Sprintf("%s/userinfo?email=prod_user@example.com", env.gdriveServer.URL))
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/oauth/google/callback?code=mock_code&state=%s", auth.SignOAuthState(user.ID)), nil)
		req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
		rec := httptest.NewRecorder()
		env.router.ServeHTTP(rec, req)

		if rec.Code != http.StatusTemporaryRedirect {
			t.Fatalf("expected 307 redirect, got %d", rec.Code)
		}
		loc := rec.Header().Get("Location")
		if strings.Contains(loc, "localhost") {
			t.Fatalf("production redirect must NEVER contain localhost, got: %s", loc)
		}
		if !strings.HasPrefix(loc, "https://clouddump.antideploy.app/nodes") {
			t.Fatalf("expected redirect starting with https://clouddump.antideploy.app/nodes, got: %s", loc)
		}
		if !strings.Contains(loc, "gdrive=connected") {
			t.Fatalf("expected redirect to include gdrive=connected, got: %s", loc)
		}
	})

	t.Run("Production Overrides Accidental Localhost In FrontEnd URL", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "production")
		t.Setenv("FRONTEND_URL", "http://localhost:3000") // Accidental dev setting in prod
		t.Setenv("GOOGLE_REDIRECT_URI", "https://clouddump.antideploy.app/api/oauth/google/callback")

		SetUserInfoEndpointForTest(fmt.Sprintf("%s/userinfo?email=override_user@example.com", env.gdriveServer.URL))
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/oauth/google/callback?code=mock_code&state=%s", auth.SignOAuthState(user.ID)), nil)
		req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
		rec := httptest.NewRecorder()
		env.router.ServeHTTP(rec, req)

		loc := rec.Header().Get("Location")
		if strings.Contains(loc, "localhost") {
			t.Fatalf("production redirect must guard against localhost, got: %s", loc)
		}
		if !strings.HasPrefix(loc, "https://clouddump.antideploy.app/nodes") {
			t.Fatalf("expected redirect to https://clouddump.antideploy.app/nodes, got: %s", loc)
		}
	})

	t.Run("Development Defaults to Localhost 3000", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "development")
		t.Setenv("FRONTEND_URL", "")
		t.Setenv("APP_URL", "")
		t.Setenv("GOOGLE_REDIRECT_URI", "http://localhost:8080/api/oauth/google/callback")

		SetUserInfoEndpointForTest(fmt.Sprintf("%s/userinfo?email=dev_user@example.com", env.gdriveServer.URL))
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/oauth/google/callback?code=mock_code&state=%s", auth.SignOAuthState(user.ID)), nil)
		req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
		rec := httptest.NewRecorder()
		env.router.ServeHTTP(rec, req)

		loc := rec.Header().Get("Location")
		if !strings.HasPrefix(loc, "http://localhost:3000/nodes") {
			t.Fatalf("development redirect must default to http://localhost:3000/nodes, got: %s", loc)
		}
	})

	t.Run("Custom Domain Precedence", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "production")
		t.Setenv("FRONTEND_URL", "https://custom.clouddump.com")

		SetUserInfoEndpointForTest(fmt.Sprintf("%s/userinfo?email=custom_user@example.com", env.gdriveServer.URL))
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/oauth/google/callback?code=mock_code&state=%s", auth.SignOAuthState(user.ID)), nil)
		req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session.Token})
		rec := httptest.NewRecorder()
		env.router.ServeHTTP(rec, req)

		loc := rec.Header().Get("Location")
		if !strings.HasPrefix(loc, "https://custom.clouddump.com/nodes") {
			t.Fatalf("expected custom domain redirect, got: %s", loc)
		}
	})

	t.Run("Production Error Redirect Never Localhost", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "production")
		t.Setenv("FRONTEND_URL", "")

		// Call without code (missing authorization code error)
		req := httptest.NewRequest(http.MethodGet, "/api/oauth/google/callback", nil)
		rec := httptest.NewRecorder()
		env.router.ServeHTTP(rec, req)

		if rec.Code != http.StatusTemporaryRedirect {
			t.Fatalf("expected 307 redirect, got %d", rec.Code)
		}
		loc := rec.Header().Get("Location")
		if strings.Contains(loc, "localhost") {
			t.Fatalf("production error redirect must NEVER contain localhost, got: %s", loc)
		}
		if !strings.HasPrefix(loc, "https://clouddump.antideploy.app/nodes?gdrive_error=missing_authorization_code") {
			t.Fatalf("expected error redirect to https://clouddump.antideploy.app/nodes?gdrive_error=..., got: %s", loc)
		}
	})
}
