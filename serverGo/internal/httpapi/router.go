// Package httpapi defines the Go API's routes. Every route lives under /api/go/ so it can never
// clash with a Node API route; see OWNERSHIP.md for who owns what.
package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"ofc/servergo/internal/apierr"
	"ofc/servergo/internal/auth"
	"ofc/servergo/internal/middleware"
	"ofc/servergo/internal/store"
)

const Prefix = "/api/go"

// Pinger is the database health check (a *pgxpool.Pool in production, a fake in tests).
type Pinger interface {
	Ping(ctx context.Context) error
}

type Deps struct {
	DB        Pinger
	Users     store.UserStore
	Verifier  *auth.Verifier
	ClientURL string
	Logging   bool
}

func NewRouter(d Deps) *gin.Engine {
	r := gin.New()
	if d.Logging {
		// Logs method, path, status and time only: never headers, so tokens stay out of the log.
		r.Use(gin.Logger())
	}
	r.Use(middleware.Recover(), middleware.SecurityHeaders(), middleware.CORS(d.ClientURL), middleware.LimitBody())

	requireAuth := middleware.RequireAuth(d.Verifier, d.Users)

	api := r.Group(Prefix)
	api.GET("/health", health(d.DB))
	api.GET("/me", requireAuth, me)

	r.NoRoute(func(c *gin.Context) {
		apierr.Abort(c, http.StatusNotFound, "NOT_FOUND", "Route "+c.Request.Method+" "+c.Request.URL.Path+" not found")
	})
	return r
}

// GET /api/go/health: public. 200 when the API and its database connection work, otherwise 503.
func health(db Pinger) gin.HandlerFunc {
	return func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
		defer cancel()
		if err := db.Ping(ctx); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "unavailable", "service": "ofc-go-api", "database": "unreachable"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ok", "service": "ofc-go-api", "database": "ok"})
	}
}

// GET /api/go/me: any signed-in account (same token as the Node API). Shows who the Go API
// sees, including role and status, so clients and tools can check access before calling it.
func me(c *gin.Context) {
	u := middleware.CurrentUser(c)
	c.JSON(http.StatusOK, gin.H{"user": gin.H{
		"id":        u.ID,
		"fullName":  u.FullName,
		"username":  u.Username,
		"role":      u.Role,
		"status":    u.Status,
		"onboarded": u.OnboardedAt != nil,
		"createdAt": u.CreatedAt.UTC(), // UTC, like the Node API
	}})
}
