// Package store holds the Go API's database queries. They only read tables created by the
// shared migrations (database/migrations); the Go API never creates or alters schema.
package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// User is the account fields the Go API needs. It never includes the password hash.
type User struct {
	ID           string
	FullName     string
	Username     string
	Role         string // member | moderator | admin
	Status       string // unverified | awaiting_payment | payment_pending | active | suspended
	TokenVersion int
	OnboardedAt  *time.Time
	CreatedAt    time.Time
}

// UserStore is what the auth middleware needs; tests use a fake.
type UserStore interface {
	// FindByID returns nil, nil when there is no such account.
	FindByID(ctx context.Context, id string) (*User, error)
}

type Users struct{ Pool *pgxpool.Pool }

func (s Users) FindByID(ctx context.Context, id string) (*User, error) {
	// Enum and citext columns are cast to text so pgx scans them into Go strings.
	const q = `SELECT id::text, full_name, username::text, role::text, status::text, token_version, onboarded_at, created_at
	           FROM users WHERE id = $1::uuid`
	u := &User{}
	err := s.Pool.QueryRow(ctx, q, id).Scan(&u.ID, &u.FullName, &u.Username, &u.Role, &u.Status, &u.TokenVersion, &u.OnboardedAt, &u.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}
