package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"ofc/servergo/internal/auth"
	"ofc/servergo/internal/middleware"
	"ofc/servergo/internal/store"
)

// Same tokens as internal/auth: signed by the Node API's jsonwebtoken library.
type fixtures struct{ Secret, Sub, Valid, NoVer, Expired string }

func load(t *testing.T) fixtures {
	t.Helper()
	raw, err := os.ReadFile("../auth/testdata/node_fixtures.json")
	if err != nil {
		t.Fatal(err)
	}
	var f fixtures
	if err := json.Unmarshal(raw, &f); err != nil {
		t.Fatal(err)
	}
	return f
}

type fakeUsers map[string]*store.User

func (f fakeUsers) FindByID(_ context.Context, id string) (*store.User, error) {
	if id == "boom" {
		return nil, errors.New("db down")
	}
	return f[id], nil
}

type fakeDB struct{ err error }

func (d fakeDB) Ping(context.Context) error { return d.err }

func init() { gin.SetMode(gin.TestMode) }

func do(r http.Handler, method, path, token string, header ...string) (*httptest.ResponseRecorder, map[string]any) {
	req := httptest.NewRequest(method, path, nil)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for i := 0; i+1 < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	var body map[string]any
	_ = json.Unmarshal(w.Body.Bytes(), &body)
	return w, body
}

func newRouter(t *testing.T, user *store.User) (*gin.Engine, fixtures) {
	f := load(t)
	users := fakeUsers{}
	if user != nil {
		users[f.Sub] = user
	}
	return NewRouter(Deps{DB: fakeDB{}, Users: users, Verifier: auth.NewVerifier(f.Secret), ClientURL: "http://localhost:5173"}), f
}

func admin() *store.User {
	return &store.User{FullName: "Amen Tester", Username: "amen", Role: "admin", Status: "active", TokenVersion: 3, CreatedAt: time.Now()}
}

func TestHealth(t *testing.T) {
	r, _ := newRouter(t, nil)
	w, body := do(r, "GET", "/api/go/health", "")
	if w.Code != 200 || body["database"] != "ok" {
		t.Fatalf("%d %v", w.Code, body)
	}
	if w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("headers %v", w.Header())
	}
	down := NewRouter(Deps{DB: fakeDB{err: errors.New("down")}, Users: fakeUsers{}, Verifier: auth.NewVerifier(load(t).Secret)})
	if w, _ := do(down, "GET", "/api/go/health", ""); w.Code != 503 {
		t.Fatalf("db down: %d", w.Code)
	}
}

func TestMeWithNodeToken(t *testing.T) {
	u := admin()
	r, f := newRouter(t, u)
	u.ID = f.Sub
	w, body := do(r, "GET", "/api/go/me", f.Valid)
	if w.Code != 200 {
		t.Fatalf("%d %v", w.Code, body)
	}
	got := body["user"].(map[string]any)
	if got["username"] != "amen" || got["role"] != "admin" || got["id"] != f.Sub {
		t.Fatalf("%v", got)
	}
	if strings.Contains(w.Body.String(), "password") {
		t.Fatal("password field in response")
	}
}

// The same outcomes as server/src/middleware/auth.js.
func TestAuthRulesMatchNode(t *testing.T) {
	f := load(t)
	cases := []struct {
		name   string
		user   *store.User
		token  string
		status int
		code   string
	}{
		{"no token", admin(), "", 401, "UNAUTHENTICATED"},
		{"expired token", admin(), f.Expired, 401, "UNAUTHENTICATED"},
		{"garbage token", admin(), "abc", 401, "UNAUTHENTICATED"},
		{"unknown account", nil, f.Valid, 401, "UNAUTHENTICATED"},
		{"signed out everywhere (older token version)", &store.User{Role: "admin", Status: "active", TokenVersion: 4}, f.Valid, 401, "UNAUTHENTICATED"},
		{"token without ver vs version 0", &store.User{Role: "member", Status: "active", TokenVersion: 0}, f.NoVer, 200, ""},
		{"suspended", &store.User{Role: "admin", Status: "suspended", TokenVersion: 3}, f.Valid, 403, "ACCOUNT_SUSPENDED"},
	}
	for _, tc := range cases {
		r, _ := newRouter(t, tc.user)
		w, body := do(r, "GET", "/api/go/me", tc.token)
		if w.Code != tc.status || (tc.code != "" && body["code"] != tc.code) {
			t.Errorf("%s: got %d %v, want %d %s", tc.name, w.Code, body, tc.status, tc.code)
		}
		if tc.code != "" && body["message"] == "" {
			t.Errorf("%s: no message", tc.name)
		}
	}
}

func TestDatabaseErrorIsHidden(t *testing.T) {
	f := load(t)
	// A token whose subject makes the fake store fail is not possible (subjects must be UUIDs),
	// so call the middleware directly.
	r := gin.New()
	r.GET("/x", middleware.RequireAuth(auth.NewVerifier(f.Secret), failingUsers{}), func(c *gin.Context) { c.Status(200) })
	w, body := do(r, "GET", "/x", f.Valid)
	if w.Code != 500 || strings.Contains(w.Body.String(), "db down") || body["message"] == "" {
		t.Fatalf("%d %s", w.Code, w.Body.String())
	}
}

type failingUsers struct{}

func (failingUsers) FindByID(context.Context, string) (*store.User, error) {
	return nil, errors.New("db down")
}

func TestRoleAndStatusGuards(t *testing.T) {
	f := load(t)
	for _, tc := range []struct {
		name         string
		role, status string
		want         int
		code         string
	}{
		{"admin, active", "admin", "active", 200, ""},
		{"member", "member", "active", 403, "FORBIDDEN"},
		{"moderator", "moderator", "active", 200, ""},
		{"payment pending", "admin", "payment_pending", 403, "WRONG_ACCOUNT_STATUS"},
	} {
		users := fakeUsers{f.Sub: {ID: f.Sub, Role: tc.role, Status: tc.status, TokenVersion: 3}}
		r := gin.New()
		r.GET("/staff", middleware.RequireAuth(auth.NewVerifier(f.Secret), users), middleware.RequireRole("admin", "moderator"), middleware.RequireStatus("active"),
			func(c *gin.Context) { c.Status(200) })
		w, body := do(r, "GET", "/staff", f.Valid)
		if w.Code != tc.want || (tc.code != "" && body["code"] != tc.code) {
			t.Errorf("%s: %d %v", tc.name, w.Code, body)
		}
	}
}

func TestOptionalAuth(t *testing.T) {
	f := load(t)
	r := gin.New()
	r.GET("/o", middleware.OptionalAuth(auth.NewVerifier(f.Secret), fakeUsers{}), func(c *gin.Context) {
		c.JSON(200, gin.H{"signedIn": middleware.CurrentUser(c) != nil})
	})
	if w, body := do(r, "GET", "/o", ""); w.Code != 200 || body["signedIn"] != false {
		t.Fatalf("anonymous: %d %v", w.Code, body)
	}
	if w, _ := do(r, "GET", "/o", "bad"); w.Code != 401 {
		t.Fatalf("bad token must still be refused: %d", w.Code)
	}
}

func TestNotFoundAndCORS(t *testing.T) {
	r, _ := newRouter(t, nil)
	w, body := do(r, "GET", "/api/posts", "")
	if w.Code != 404 || body["code"] != "NOT_FOUND" {
		t.Fatalf("%d %v", w.Code, body)
	}
	w, _ = do(r, "OPTIONS", "/api/go/me", "", "Origin", "http://localhost:5173", "Access-Control-Request-Method", "GET")
	if w.Code != 204 || w.Header().Get("Access-Control-Allow-Origin") != "http://localhost:5173" {
		t.Fatalf("preflight %d %v", w.Code, w.Header())
	}
	w, _ = do(r, "GET", "/api/go/health", "", "Origin", "https://evil.example")
	if w.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatal("foreign origin allowed")
	}
}
