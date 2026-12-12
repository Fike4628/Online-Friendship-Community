// Command server runs the Online Friendship Community Go API.
//
//	cd serverGo && go run ./cmd/server
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"

	"ofc/servergo/internal/auth"
	"ofc/servergo/internal/config"
	"ofc/servergo/internal/db"
	"ofc/servergo/internal/httpapi"
	"ofc/servergo/internal/store"
)

func main() {
	if err := run(); err != nil {
		log.Fatalf("ofc-go-api: %v", err)
	}
}

func run() error {
	cfg, err := config.Load(".env")
	if err != nil {
		return err
	}
	if cfg.IsProduction() {
		gin.SetMode(gin.ReleaseMode)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := db.CheckSchema(ctx, pool, cfg.MigrationsDir); err != nil {
		return err
	}

	router := httpapi.NewRouter(httpapi.Deps{
		DB:        pool,
		Users:     store.Users{Pool: pool},
		Verifier:  auth.NewVerifier(cfg.JWTSecret),
		ClientURL: cfg.ClientURL,
		Logging:   !cfg.IsTest(),
	})
	srv := &http.Server{
		Addr:              fmt.Sprintf(":%d", cfg.Port),
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	errc := make(chan error, 1)
	go func() {
		log.Printf("ofc-go-api (%s) listening on http://localhost:%d%s", cfg.Env, cfg.Port, httpapi.Prefix)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errc <- err
		}
		close(errc)
	}()

	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}
	log.Print("ofc-go-api: shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}
