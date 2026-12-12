package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const secret = "a-random-secret-that-is-at-least-32-characters"

func lookup(m map[string]string) func(string) string { return func(k string) string { return m[k] } }

func TestDefaults(t *testing.T) {
	c, err := FromLookup(lookup(map[string]string{"DATABASE_URL": "postgres://x@localhost/db", "JWT_SECRET": secret}))
	if err != nil {
		t.Fatal(err)
	}
	if c.Port != 4001 || c.Env != "development" || c.ClientURL != "http://localhost:5173" || c.MigrationsDir != "../database/migrations" {
		t.Fatalf("%+v", c)
	}
}

func TestTestEnvUsesTestDatabase(t *testing.T) {
	c, err := FromLookup(lookup(map[string]string{"APP_ENV": "test", "DATABASE_URL": "postgres://real", "TEST_DATABASE_URL": "postgres://test", "JWT_SECRET": secret}))
	if err != nil || c.DatabaseURL != "postgres://test" {
		t.Fatalf("%+v %v", c, err)
	}
}

func TestRefusesBadSettings(t *testing.T) {
	base := map[string]string{"DATABASE_URL": "postgres://x", "JWT_SECRET": secret}
	cases := map[string]map[string]string{
		"short secret":   {"JWT_SECRET": "short"},
		"default secret": {"JWT_SECRET": "change-me-change-me-change-me-change-me"},
		"no secret":      {"JWT_SECRET": ""},
		"no database":    {"DATABASE_URL": ""},
		"bad port":       {"GO_PORT": "http"},
		"bad env":        {"APP_ENV": "staging"},
	}
	for name, override := range cases {
		m := map[string]string{}
		for k, v := range base {
			m[k] = v
		}
		for k, v := range override {
			m[k] = v
		}
		if _, err := FromLookup(lookup(m)); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

func TestEnvFileAndOverride(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, ".env")
	content := "# comment\nGO_PORT=4555\nDATABASE_URL=\"postgres://file\"\nJWT_SECRET='" + secret + "'\n"
	if err := os.WriteFile(file, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("GO_PORT", "4666") // the real environment wins over the file
	c, err := Load(file)
	if err != nil {
		t.Fatal(err)
	}
	if c.Port != 4666 || c.DatabaseURL != "postgres://file" || c.JWTSecret != secret {
		t.Fatalf("%+v", c)
	}

	// A missing file is not an error by itself; the missing settings are.
	t.Setenv("DATABASE_URL", "")
	t.Setenv("JWT_SECRET", "")
	_, err = Load(filepath.Join(dir, "missing.env"))
	if err == nil || strings.Contains(err.Error(), "reading") {
		t.Fatalf("missing file: err = %v", err)
	}
}
