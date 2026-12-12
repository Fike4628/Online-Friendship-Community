// Package db connects to the PostgreSQL database shared with the Node API.
// The schema belongs to the shared migrations in database/migrations, which only the Node API
// applies (npm run db:migrate). The Go API checks the schema is up to date and never changes it.
package db

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// RequiredMigrations are the migrations whose tables and columns the Go API's queries use
// (users, and users.token_version from 004). Add to this list when a Go query needs a newer one.
var RequiredMigrations = []string{"001_initial_schema.sql", "004_community.sql"}

// Connect opens a small pool; the Node API keeps its own pool to the same database.
func Connect(ctx context.Context, url string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		// The URL holds a password: never include it in the error.
		return nil, errors.New("DATABASE_URL is not a valid PostgreSQL connection string")
	}
	cfg.MaxConns = 10
	cfg.MaxConnIdleTime = 5 * time.Minute
	cfg.ConnConfig.RuntimeParams["application_name"] = "ofc-go-api"
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("connecting to PostgreSQL: %w", err)
	}
	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("connecting to PostgreSQL at %s:%d/%s: %w", cfg.ConnConfig.Host, cfg.ConnConfig.Port, cfg.ConnConfig.Database, err)
	}
	return pool, nil
}

// CheckSchema refuses to start when the shared schema is behind: a required migration has not
// been applied, or (when the migrations folder is available) any migration file is still pending.
func CheckSchema(ctx context.Context, pool *pgxpool.Pool, migrationsDir string) error {
	var exists bool
	if err := pool.QueryRow(ctx, `SELECT to_regclass('public.schema_migrations') IS NOT NULL`).Scan(&exists); err != nil {
		return fmt.Errorf("checking schema: %w", err)
	}
	if !exists {
		return errors.New("the database has no schema yet: run the migrations with the Node API first (cd server && npm run db:migrate)")
	}
	rows, err := pool.Query(ctx, `SELECT filename FROM schema_migrations`)
	if err != nil {
		return fmt.Errorf("reading schema_migrations: %w", err)
	}
	var applied []string
	for rows.Next() {
		var f string
		if err := rows.Scan(&f); err != nil {
			rows.Close()
			return err
		}
		applied = append(applied, f)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}

	missing := Pending(RequiredMigrations, applied)
	if files, err := migrationFiles(migrationsDir); err == nil {
		missing = append(missing, Pending(files, applied)...)
	}
	slices.Sort(missing)
	missing = slices.Compact(missing)
	if len(missing) > 0 {
		return fmt.Errorf("the database schema is behind (not applied: %s): run cd server && npm run db:migrate", strings.Join(missing, ", "))
	}
	return nil
}

// Pending returns the wanted migrations that are not in applied.
func Pending(wanted, applied []string) []string {
	var out []string
	for _, w := range wanted {
		if !slices.Contains(applied, w) {
			out = append(out, w)
		}
	}
	return out
}

func migrationFiles(dir string) ([]string, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var files []string
	for _, e := range entries {
		if !e.IsDir() && filepath.Ext(e.Name()) == ".sql" {
			files = append(files, e.Name())
		}
	}
	return files, nil
}
