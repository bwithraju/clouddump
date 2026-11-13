package main

import (
	"bufio"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/bwithraju/clouddump/backend/internal/api"
	"github.com/bwithraju/clouddump/backend/internal/auth"
	"github.com/bwithraju/clouddump/backend/internal/chunks"
	"github.com/bwithraju/clouddump/backend/internal/database"
	"github.com/bwithraju/clouddump/backend/internal/jobs"
	"github.com/bwithraju/clouddump/backend/internal/providers"
	"github.com/bwithraju/clouddump/backend/internal/storage"
	"github.com/bwithraju/clouddump/backend/internal/uploads"
	"github.com/bwithraju/clouddump/backend/internal/workers"
)

// loadDotEnv parses key=val pairs from .env files if present into environment variables.
func loadDotEnv(paths ...string) {
	for _, p := range paths {
		f, err := os.Open(p)
		if err != nil {
			continue
		}
		defer f.Close()
		scanner := bufio.NewScanner(f)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			parts := strings.SplitN(line, "=", 2)
			if len(parts) == 2 {
				key := strings.TrimSpace(parts[0])
				val := strings.Trim(strings.TrimSpace(parts[1]), "\"'")
				if os.Getenv(key) == "" {
					_ = os.Setenv(key, val)
				}
			}
		}
		log.Printf("Loaded environment variables from %s", p)
		return
	}
}

func main() {
	loadDotEnv(".env", "../.env")

	// Initialize structured logging (JSON by default, text if requested)
	var logHandler slog.Handler
	if os.Getenv("LOG_FORMAT") == "text" {
		logHandler = slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})
	} else {
		logHandler = slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})
	}
	slog.SetDefault(slog.New(logHandler))

	port := os.Getenv("BACKEND_PORT")
	if port == "" {
		port = os.Getenv("PORT")
	}
	if port == "" {
		port = "8080"
	}

	// 1. Determine storage root
	storageBase := os.Getenv("STORAGE_ROOT")
	if storageBase == "" {
		storageBase = os.Getenv("STORAGE_LOCAL_ROOT")
	}
	if storageBase == "" {
		if _, err := os.Stat("storage"); err == nil {
			storageBase = "storage"
		} else if _, err := os.Stat("../storage"); err == nil {
			storageBase = "../storage"
		} else {
			storageBase = filepath.Join(os.TempDir(), "clouddump_storage")
		}
	}

	// 2. Initialize Storage Manager & Register Nodes
	mgr := storage.NewStorageManager(storage.NewMaxAvailableStrategy())

	nodeConfigs := []struct {
		id       string
		name     string
		subDir   string
		capacity int64
	}{
		{"node1", "Local Storage Node 1", "node1", 500 * 1024 * 1024},
		{"node2", "Local Storage Node 2", "node2", 1024 * 1024 * 1024},
		{"node3", "Local Storage Node 3", "node3", 2048 * 1024 * 1024},
		{"node4", "Local Storage Node 4", "node4", 700 * 1024 * 1024},
	}

	for _, cfg := range nodeConfigs {
		dir := filepath.Join(storageBase, cfg.subDir)
		_ = os.MkdirAll(dir, 0755)
		provider, err := providers.NewLocalStorageProvider(dir, cfg.capacity)
		if err != nil {
			log.Fatalf("Failed to initialize provider for %s: %v", cfg.id, err)
		}
		node, err := storage.NewStorageNode(cfg.id, cfg.name, provider)
		if err != nil {
			log.Fatalf("Failed to create storage node %s: %v", cfg.id, err)
		}
		if err := mgr.RegisterNode(node); err != nil {
			log.Fatalf("Failed to register storage node %s: %v", cfg.id, err)
		}
	}

	// 3. Initialize Database Repository (PostgreSQL if DATABASE_URL or DB_HOST is set, else in-memory)
	var repo database.Repository
	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" && os.Getenv("DB_HOST") != "" {
		host := os.Getenv("DB_HOST")
		port := os.Getenv("DB_PORT")
		if port == "" {
			port = "5432"
		}
		user := os.Getenv("DB_USER")
		if user == "" {
			user = "postgres"
		}
		password := os.Getenv("DB_PASSWORD")
		dbname := os.Getenv("DB_NAME")
		if dbname == "" {
			dbname = "clouddump"
		}
		sslmode := os.Getenv("DB_SSLMODE")
		if sslmode == "" {
			sslmode = "disable"
		}
		dbURL = fmt.Sprintf("postgres://%s:%s@%s:%s/%s?sslmode=%s", user, password, host, port, dbname, sslmode)
	}

	if dbURL != "" {
		// Retry connecting to PostgreSQL with backoff (up to 5 attempts) to accommodate container readiness
		var db *sql.DB
		var err error
		for attempt := 1; attempt <= 5; attempt++ {
			db, err = database.ConnectURL(dbURL)
			if err == nil {
				break
			}
			if attempt < 5 {
				log.Printf("[Info] PostgreSQL connection attempt %d/5 failed (%v), retrying in %ds...", attempt, err, attempt)
				time.Sleep(time.Duration(attempt) * time.Second)
			}
		}

		if err != nil {
			log.Printf("[Warning] Failed to connect to PostgreSQL at %s (%v). Falling back to in-memory metadata repository.", dbURL, err)
			repo = database.NewMemoryRepository()
		} else {
			log.Println("Connected to PostgreSQL metadata repository.")
			_ = database.Migrate(context.Background(), db)
			repo = database.NewPostgresRepository(db)
		}
	} else {
		log.Println("Neither DATABASE_URL nor DB_HOST set; using fast in-memory metadata repository.")
		repo = database.NewMemoryRepository()
	}

	// 4. Initialize Core Pipeline Components with Parallel Upload Worker Pool
	parallelUploader, err := workers.NewParallelUploader(mgr, chunks.DefaultChunkSize, 0)
	if err != nil {
		log.Fatalf("Failed to initialize parallel uploader: %v", err)
	}

	fileReconstructor, err := chunks.NewFileReconstructor(mgr)
	if err != nil {
		log.Fatalf("Failed to initialize file reconstructor: %v", err)
	}

	// 5. Initialize Auth & OAuth Services & Handlers
	sessionStore := auth.NewSessionStore(24 * time.Hour)
	authService := auth.NewAuthService(repo.Users(), sessionStore)
	authHandler := api.NewAuthHandler(authService)

	googleOAuthConfig := auth.NewGoogleOAuthConfig()
	oauthService := auth.NewOAuthService(googleOAuthConfig, repo.OAuthTokens())
	oauthHandler := api.NewOAuthHandler(oauthService, mgr, repo, parallelUploader)
	oauthHandler.SetAuthService(authService)

	// 6. Initialize Redis / Background Job Queue & Workers
	var jobQueue jobs.JobQueue
	redisAddr := os.Getenv("REDIS_ADDR")
	if redisAddr != "" {
		rq, err := jobs.NewRedisJobQueue(redisAddr, os.Getenv("REDIS_PASSWORD"), 0)
		if err != nil {
			log.Printf("[Warning] Failed connecting to Redis at %s (%v). Falling back to in-memory job queue.", redisAddr, err)
			jobQueue = jobs.NewMemoryJobQueue()
		} else {
			log.Printf("Connected to Redis job queue at %s", redisAddr)
			jobQueue = rq
		}
	} else {
		log.Println("REDIS_ADDR not set; using in-memory background job queue.")
		jobQueue = jobs.NewMemoryJobQueue()
	}

	uploadManager := uploads.NewUploadManager(mgr, repo, chunks.DefaultChunkSize)
	workerPool := jobs.NewJobWorkerPool(jobQueue, 4)
	jobs.RegisterDefaultHandlers(workerPool, jobs.WorkerDependencies{
		StorageManager: mgr,
		UploadManager:  uploadManager,
		Repo:           repo,
	})
	workerPool.Start(context.Background())
	defer workerPool.Stop()
	defer jobQueue.Close()

	jobsHandler := api.NewJobsHandler(jobQueue)
	systemHandler := api.NewSystemHandler(time.Now().UTC(), mgr, repo, uploadManager, jobQueue)

	// 7. Construct Handlers and Router
	fileHandler := api.NewFileHandler(mgr, parallelUploader, fileReconstructor, repo, chunks.DefaultChunkSize)
	nodesHandler := api.NewNodesHandler(mgr, repo)
	uploadsHandler := api.NewUploadsHandler(uploadManager)

	allowedOriginsStr := os.Getenv("ALLOWED_ORIGINS")
	var allowedOrigins []string
	if allowedOriginsStr != "" {
		for _, o := range strings.Split(allowedOriginsStr, ",") {
			trimmed := strings.TrimSpace(o)
			if trimmed != "" {
				allowedOrigins = append(allowedOrigins, trimmed)
			}
		}
	}

	routerConfig := api.RouterConfig{
		FileHandler:    fileHandler,
		NodesHandler:   nodesHandler,
		UploadsHandler: uploadsHandler,
		AuthHandler:    authHandler,
		AuthService:    authService,
		OAuthHandler:   oauthHandler,
		JobsHandler:    jobsHandler,
		SystemHandler:  systemHandler,
		Repo:           repo,
		JobQueue:       jobQueue,
		AllowedOrigins: allowedOrigins,
	}

	handler := api.NewRouter(routerConfig)

	addr := fmt.Sprintf(":%s", port)
	srv := &http.Server{
		Addr:         addr,
		Handler:      handler,
		ReadTimeout:  60 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	// Start server in background goroutine
	go func() {
		log.Printf("CloudDump Backend Server starting on http://localhost:%s...", port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Server listen failed: %v\n", err)
		}
	}()

	// Wait for interrupt signal for graceful shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down CloudDump server gracefully...")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		log.Fatalf("Server forced to shutdown: %v\n", err)
	}

	log.Println("CloudDump server exited successfully.")
}
