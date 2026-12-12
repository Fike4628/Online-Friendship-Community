// Package middleware has the same access rules as server/src/middleware/auth.js, so a request
// is allowed or refused the same way by either API.
package middleware

import (
	"log"
	"net/http"
	"regexp"
	"slices"
	"strings"

	"github.com/gin-gonic/gin"

	"ofc/servergo/internal/apierr"
	"ofc/servergo/internal/auth"
	"ofc/servergo/internal/store"
)

const userKey = "ofc.user"

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// RequireAuth needs a valid bearer token from the Node API and loads the account on every request,
// because role, status and token version can change at any time:
//   - no token, bad or expired token, unknown account, or older token version → 401 UNAUTHENTICATED
//   - suspended account → 403 ACCOUNT_SUSPENDED
func RequireAuth(v *auth.Verifier, users store.UserStore) gin.HandlerFunc {
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		token, ok := strings.CutPrefix(header, "Bearer ")
		if !ok || token == "" {
			apierr.Abort(c, http.StatusUnauthorized, "UNAUTHENTICATED", apierr.MsgUnauthenticated)
			return
		}
		claims, err := v.Verify(token)
		if err != nil || !uuidPattern.MatchString(claims.Subject) {
			apierr.Abort(c, http.StatusUnauthorized, "UNAUTHENTICATED", apierr.MsgUnauthenticated)
			return
		}
		user, err := users.FindByID(c.Request.Context(), claims.Subject)
		if err != nil {
			log.Printf("auth: loading account: %v", err)
			apierr.Abort(c, http.StatusInternalServerError, "", apierr.MsgInternal)
			return
		}
		if user == nil || claims.Ver != user.TokenVersion {
			apierr.Abort(c, http.StatusUnauthorized, "UNAUTHENTICATED", apierr.MsgUnauthenticated)
			return
		}
		if user.Status == "suspended" {
			apierr.Abort(c, http.StatusForbidden, "ACCOUNT_SUSPENDED", apierr.MsgSuspended)
			return
		}
		c.Set(userKey, user)
		c.Next()
	}
}

// OptionalAuth loads the account when an Authorization header is sent, and lets anonymous requests through.
func OptionalAuth(v *auth.Verifier, users store.UserStore) gin.HandlerFunc {
	required := RequireAuth(v, users)
	return func(c *gin.Context) {
		if c.GetHeader("Authorization") == "" {
			c.Next()
			return
		}
		required(c)
	}
}

// RequireRole lets only the given roles through (after RequireAuth). Otherwise 403 FORBIDDEN.
func RequireRole(roles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		u := CurrentUser(c)
		if u == nil || !slices.Contains(roles, u.Role) {
			apierr.Abort(c, http.StatusForbidden, "FORBIDDEN", apierr.MsgForbidden)
			return
		}
		c.Next()
	}
}

// RequireStatus lets only accounts in the given statuses through (after RequireAuth).
// Otherwise 403 WRONG_ACCOUNT_STATUS. Community features use RequireStatus("active").
func RequireStatus(statuses ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		u := CurrentUser(c)
		if u == nil || !slices.Contains(statuses, u.Status) {
			apierr.Abort(c, http.StatusForbidden, "WRONG_ACCOUNT_STATUS", apierr.MsgWrongStatus)
			return
		}
		c.Next()
	}
}

// CurrentUser is the signed-in account, or nil.
func CurrentUser(c *gin.Context) *store.User {
	if v, ok := c.Get(userKey); ok {
		if u, ok := v.(*store.User); ok {
			return u
		}
	}
	return nil
}
