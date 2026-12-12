package db

import (
	"context"
	"os"
	"slices"
	"strings"
	"testing"

	"ofc/servergo/internal/store"
)

func TestPending(t *testing.T) {
	got := Pending([]string{"001.sql", "002.sql", "003.sql"}, []string{"001.sql", "003.sql"})
	if !slices.Equal(got, []string{"002.sql"}) {
		t.Fatalf("%v", got)
	}
}

// Runs against the TEST database when TEST_DATABASE_URL is set (the same one the Node tests use):
//
//	TEST_DATABASE_URL=postgres://... go test ./...
//
// It only reads; it creates no tables and changes no rows.
func TestSharedDatabase(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := CheckSchema(ctx, pool, "../../../database/migrations"); err != nil {
		t.Fatal(err)
	}
	u, err := store.Users{Pool: pool}.FindByID(ctx, "00000000-0000-0000-0000-000000000000")
	if err != nil || u != nil {
		t.Fatalf("unknown id: %v %v", u, err)
	}
	var id string
	if err := pool.QueryRow(ctx, "SELECT id::text FROM users LIMIT 1").Scan(&id); err == nil {
		u, err := store.Users{Pool: pool}.FindByID(ctx, id)
		if err != nil || u == nil || u.ID != id || u.Role == "" || u.Status == "" {
			t.Fatalf("existing user: %+v %v", u, err)
		}
	}
}

func TestConnectHidesPassword(t *testing.T) {
	_, err := Connect(context.Background(), "postgres://user:SECRETPASS@[bad")
	if err == nil || strings.Contains(err.Error(), "SECRETPASS") {
		t.Fatalf("err = %v", err)
	}
}
