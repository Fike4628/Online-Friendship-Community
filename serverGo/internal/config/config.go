// Package config reads the Go API's own settings: serverGo/.env, overridden by real
// environment variables. It never reads server/.env.
package config

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	Env           string // development | test | production
	Port          int
	DatabaseURL   string
	JWTSecret     string
	ClientURL     string
	MigrationsDir string
}

func (c Config) IsProduction() bool { return c.Env == "production" }
func (c Config) IsTest() bool       { return c.Env == "test" }

// Load reads envFile (if it exists) and then the process environment, which wins.
func Load(envFile string) (Config, error) {
	fileVals, err := readEnvFile(envFile)
	if err != nil {
		return Config{}, err
	}
	return FromLookup(func(key string) string {
		if v, ok := os.LookupEnv(key); ok {
			return v
		}
		return fileVals[key]
	})
}

// FromLookup builds and validates a Config from any key lookup (used by tests).
func FromLookup(get func(string) string) (Config, error) {
	c := Config{
		Env:           orDefault(get("APP_ENV"), "development"),
		ClientURL:     orDefault(get("CLIENT_URL"), "http://localhost:5173"),
		MigrationsDir: orDefault(get("MIGRATIONS_DIR"), "../database/migrations"),
		JWTSecret:     get("JWT_SECRET"),
	}
	switch c.Env {
	case "development", "test", "production":
	default:
		return Config{}, fmt.Errorf("APP_ENV must be development, test or production, not %q", c.Env)
	}

	port, err := strconv.Atoi(orDefault(get("GO_PORT"), "4001"))
	if err != nil || port < 1 || port > 65535 {
		return Config{}, errors.New("GO_PORT must be a whole number between 1 and 65535")
	}
	c.Port = port

	dbKey := "DATABASE_URL"
	if c.IsTest() {
		dbKey = "TEST_DATABASE_URL"
	}
	c.DatabaseURL = get(dbKey)
	if c.DatabaseURL == "" {
		return Config{}, fmt.Errorf("missing required setting %s", dbKey)
	}

	// Same rule as the Node API: the secret is shared, so both must accept it.
	if c.JWTSecret == "" {
		return Config{}, errors.New("missing required setting JWT_SECRET (it must equal JWT_SECRET in server/.env)")
	}
	if len(c.JWTSecret) < 32 || strings.HasPrefix(c.JWTSecret, "change-me") {
		return Config{}, errors.New("JWT_SECRET must be a random value of at least 32 characters")
	}
	return c, nil
}

func orDefault(v, fallback string) string {
	if strings.TrimSpace(v) == "" {
		return fallback
	}
	return strings.TrimSpace(v)
}

// readEnvFile parses KEY=VALUE lines; # comments, blank lines and optional quotes are allowed.
// A missing file is not an error (production usually sets real environment variables).
func readEnvFile(path string) (map[string]string, error) {
	vals := map[string]string{}
	f, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return vals, nil
	}
	if err != nil {
		return nil, fmt.Errorf("reading %s: %w", path, err)
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for n := 1; sc.Scan(); n++ {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, val, ok := strings.Cut(line, "=")
		if !ok {
			return nil, fmt.Errorf("%s line %d: expected KEY=VALUE", path, n)
		}
		val = strings.TrimSpace(val)
		if len(val) >= 2 && (val[0] == '"' && val[len(val)-1] == '"' || val[0] == '\'' && val[len(val)-1] == '\'') {
			val = val[1 : len(val)-1]
		}
		vals[strings.TrimSpace(key)] = val
	}
	return vals, sc.Err()
}
