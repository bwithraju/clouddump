package api

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/auth"
	"github.com/bwithraju/clouddump/backend/internal/database"
	"github.com/bwithraju/clouddump/backend/internal/jobs"
)

// HealthResponse represents the health status of the CloudDump server.
type HealthResponse struct {
	Status    string    `json:"status"`
	Service   string    `json:"service"`
	Version   string    `json:"version"`
	Timestamp time.Time `json:"timestamp"`
}

// RouterConfig defines dependency injection parameters for NewRouter.
type RouterConfig struct {
	FileHandler    *FileHandler
	NodesHandler   *NodesHandler
	UploadsHandler *UploadsHandler
	AuthHandler    *AuthHandler
	AuthService    *auth.AuthService
	OAuthHandler   *OAuthHandler
	JobsHandler    *JobsHandler
	SystemHandler  *SystemHandler
	Repo           database.Repository
	JobQueue       jobs.JobQueue
	AllowedOrigins []string
}

// NewRouter sets up and returns the main HTTP handler for the CloudDump API.
func NewRouter(configs ...RouterConfig) http.Handler {
	mux := http.NewServeMux()

	// Liveness Probe: GET /health and GET /api/health
	livenessHandler := func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		resp := HealthResponse{
			Status:    "healthy",
			Service:   "clouddump-backend",
			Version:   "1.0.0-prod",
			Timestamp: time.Now().UTC(),
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(resp)
	}

	mux.HandleFunc("GET /health", livenessHandler)
	mux.HandleFunc("GET /api/health", livenessHandler)

	var authService *auth.AuthService
	var allowedOrigins []string

	if len(configs) > 0 {
		cfg := configs[0]
		authService = cfg.AuthService
		allowedOrigins = cfg.AllowedOrigins

		// Readiness Probe: GET /ready and GET /api/ready
		readinessHandler := func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
				return
			}

			ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
			defer cancel()

			checks := make(map[string]string)
			allReady := true

			if cfg.Repo != nil {
				if err := cfg.Repo.Ping(ctx); err != nil {
					checks["database"] = fmt.Sprintf("unhealthy: %v", err)
					allReady = false
				} else {
					checks["database"] = "ready"
				}
			} else {
				checks["database"] = "ready"
			}

			if cfg.JobQueue != nil {
				if err := cfg.JobQueue.Ping(ctx); err != nil {
					checks["job_queue"] = fmt.Sprintf("unhealthy: %v", err)
					allReady = false
				} else {
					checks["job_queue"] = "ready"
				}
			} else {
				checks["job_queue"] = "ready"
			}

			w.Header().Set("Content-Type", "application/json")
			if !allReady {
				w.WriteHeader(http.StatusServiceUnavailable)
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"status":    "not_ready",
					"checks":    checks,
					"timestamp": time.Now().UTC(),
				})
				return
			}

			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"status":    "ready",
				"checks":    checks,
				"timestamp": time.Now().UTC(),
			})
		}
		mux.HandleFunc("GET /ready", readinessHandler)
		mux.HandleFunc("GET /api/ready", readinessHandler)

		// Auto-instantiate AuthHandler if AuthService provided but AuthHandler omitted
		ah := cfg.AuthHandler
		if ah == nil && authService != nil {
			ah = NewAuthHandler(authService)
		}

		// Register Auth endpoints
		if ah != nil {
			mux.HandleFunc("POST /api/auth/register", ah.Register)
			mux.HandleFunc("POST /api/auth/login", ah.Login)
			mux.HandleFunc("POST /api/auth/logout", ah.Logout)
			if authService != nil {
				mux.HandleFunc("GET /api/auth/me", auth.RequireAuth(authService, ah.Me))
				mux.HandleFunc("POST /api/auth/change-password", auth.RequireAuth(authService, ah.ChangePassword))
			} else {
				mux.HandleFunc("GET /api/auth/me", ah.Me)
				mux.HandleFunc("POST /api/auth/change-password", ah.ChangePassword)
			}
		}

		wrapAuth := func(h http.HandlerFunc) http.HandlerFunc {
			if authService != nil {
				return auth.RequireAuth(authService, h)
			}
			return h
		}

		// Register file endpoints if FileHandler is provided
		if cfg.FileHandler != nil {
			fh := cfg.FileHandler
			mux.HandleFunc("POST /api/files/upload", wrapAuth(fh.Upload))
			mux.HandleFunc("GET /api/files/upload", func(w http.ResponseWriter, r *http.Request) {
				http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			})
			mux.HandleFunc("GET /api/files", wrapAuth(fh.List))
			mux.HandleFunc("GET /api/files/{id}", wrapAuth(fh.GetDetails))
			mux.HandleFunc("GET /api/files/{id}/status", wrapAuth(fh.GetStatus))
			mux.HandleFunc("GET /api/files/{id}/download", wrapAuth(fh.Download))
			mux.HandleFunc("DELETE /api/files/{id}", wrapAuth(fh.Delete))
			mux.HandleFunc("GET /api/quick-access", wrapAuth(fh.ListQuickAccess))
			mux.HandleFunc("POST /api/quick-access/{id}", wrapAuth(fh.PinQuickAccess))
			mux.HandleFunc("DELETE /api/quick-access/{id}", wrapAuth(fh.UnpinQuickAccess))
		}

		// Register node endpoints if NodesHandler is provided
		if cfg.NodesHandler != nil {
			nh := cfg.NodesHandler
			mux.HandleFunc("GET /api/nodes", wrapAuth(nh.List))
			mux.HandleFunc("GET /api/nodes/stats", wrapAuth(nh.Stats))
			mux.HandleFunc("DELETE /api/nodes/{id}", wrapAuth(nh.DisconnectNode))
			mux.HandleFunc("POST /api/nodes/{id}/disconnect", wrapAuth(nh.DisconnectNode))
			mux.HandleFunc("POST /api/nodes/{id}/check", wrapAuth(nh.CheckNodeHealth))
			mux.HandleFunc("POST /api/nodes/{id}/health", wrapAuth(nh.CheckNodeHealth))
			mux.HandleFunc("POST /api/nodes/{id}/simulate-failure", wrapAuth(nh.SimulateFailure))
			mux.HandleFunc("POST /api/nodes/reconcile", wrapAuth(nh.Reconcile))
		}

		// Register resumable upload endpoints if UploadsHandler is provided
		if cfg.UploadsHandler != nil {
			uh := cfg.UploadsHandler
			mux.HandleFunc("POST /api/uploads", wrapAuth(uh.InitSession))
			mux.HandleFunc("GET /api/uploads", wrapAuth(uh.ListSessions))
			mux.HandleFunc("GET /api/uploads/{id}", wrapAuth(uh.GetSession))
			mux.HandleFunc("PUT /api/uploads/{id}/chunks/{index}", wrapAuth(uh.UploadChunk))
			mux.HandleFunc("POST /api/uploads/{id}/chunks/{index}", wrapAuth(uh.UploadChunk))
			mux.HandleFunc("POST /api/uploads/{id}/complete", wrapAuth(uh.CompleteSession))
			mux.HandleFunc("DELETE /api/uploads/{id}", wrapAuth(uh.CancelSession))
			mux.HandleFunc("POST /api/uploads/{id}/cancel", wrapAuth(uh.CancelSession))
		}

		// Register OAuth and Google Drive endpoints if OAuthHandler is provided
		if cfg.OAuthHandler != nil {
			oh := cfg.OAuthHandler
			if authService != nil {
				oh.SetAuthService(authService)
			}
			mux.HandleFunc("GET /api/oauth/google/auth-url", oh.GetAuthURL)
			mux.HandleFunc("GET /api/oauth/google/callback", oh.Callback)
			mux.HandleFunc("POST /api/oauth/google/callback", wrapAuth(oh.Callback))
			mux.HandleFunc("GET /api/oauth/google/status", wrapAuth(oh.Status))
			mux.HandleFunc("POST /api/oauth/google/disconnect", wrapAuth(oh.Disconnect))
			mux.HandleFunc("POST /api/nodes/google-drive", wrapAuth(oh.CreateDriveNode))
			mux.HandleFunc("GET /api/oauth/google/files", wrapAuth(oh.ListDriveFiles))
			mux.HandleFunc("POST /api/oauth/google/import", wrapAuth(oh.ImportDriveFile))
		}

		// Register Background Jobs endpoints if JobsHandler is provided
		if cfg.JobsHandler != nil {
			jh := cfg.JobsHandler
			mux.HandleFunc("GET /api/jobs", wrapAuth(jh.List))
			mux.HandleFunc("GET /api/jobs/{id}", wrapAuth(jh.Get))
			mux.HandleFunc("POST /api/jobs/trigger", wrapAuth(jh.Trigger))
		}

		// Register System Telemetry & Activity endpoint if SystemHandler is provided
		if cfg.SystemHandler != nil {
			sh := cfg.SystemHandler
			mux.HandleFunc("GET /api/system/activity", wrapAuth(sh.GetActivity))
		}
	}

	var handler http.Handler = mux
	if authService != nil {
		handler = auth.AuthenticateMiddleware(authService)(handler)
	}

	return withStructuredLogging(withCORS(handler, allowedOrigins))
}

type loggingResponseWriter struct {
	http.ResponseWriter
	statusCode   int
	bytesWritten int64
}

func (lrw *loggingResponseWriter) WriteHeader(code int) {
	lrw.statusCode = code
	lrw.ResponseWriter.WriteHeader(code)
}

func (lrw *loggingResponseWriter) Write(b []byte) (int, error) {
	n, err := lrw.ResponseWriter.Write(b)
	lrw.bytesWritten += int64(n)
	return n, err
}

// withStructuredLogging logs HTTP requests with structured attributes using slog.
func withStructuredLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		lrw := &loggingResponseWriter{ResponseWriter: w, statusCode: http.StatusOK}
		next.ServeHTTP(lrw, r)
		duration := time.Since(start)

		userID := auth.GetEffectiveUserID(r)
		attrs := []any{
			slog.String("method", r.Method),
			slog.String("path", r.URL.Path),
			slog.Int("status", lrw.statusCode),
			slog.Int64("bytes", lrw.bytesWritten),
			slog.Duration("duration", duration),
			slog.String("remote_ip", r.RemoteAddr),
		}
		if userID != "" {
			attrs = append(attrs, slog.String("user_id", userID))
		}

		if lrw.statusCode >= 500 {
			slog.Error("HTTP request failed", attrs...)
		} else if lrw.statusCode >= 400 {
			slog.Warn("HTTP client error", attrs...)
		} else {
			slog.Info("HTTP request completed", attrs...)
		}
	})
}

// withCORS adds CORS headers for frontend integration with support for credentials and origin validation.
func withCORS(next http.Handler, allowedOrigins []string) http.Handler {
	allowedMap := make(map[string]bool)
	for _, o := range allowedOrigins {
		trimmed := strings.TrimSpace(o)
		if trimmed != "" {
			allowedMap[trimmed] = true
		}
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		allowOrigin := false

		if origin != "" {
			if len(allowedMap) == 0 || allowedMap["*"] || allowedMap[origin] {
				allowOrigin = true
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Access-Control-Allow-Credentials", "true")
			}
		} else {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		}

		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Filename, X-File-Size, X-User-ID, X-Replication-Factor, Cookie")
		w.Header().Set("Access-Control-Expose-Headers", "Content-Disposition, Content-Length, X-Total-Chunks, X-Chunk-Size, Set-Cookie")

		if r.Method == http.MethodOptions {
			if origin != "" && !allowOrigin && len(allowedMap) > 0 && !allowedMap["*"] {
				http.Error(w, "CORS origin not allowed", http.StatusForbidden)
				return
			}
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}
