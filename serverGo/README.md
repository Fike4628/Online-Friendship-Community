# Online Friendship Community: Go API (`serverGo/`)

A second backend that runs **next to** the Node API in `server/` (which it does not replace or
change). Go, Gin, PostgreSQL with pgx, JWT, bcrypt. It uses the same PostgreSQL database and accepts
the same sign-in tokens as the Node API. Which backend owns which endpoint and which database
operation is listed in [OWNERSHIP.md](OWNERSHIP.md).

| | Node API (`server/`) | Go API (`serverGo/`) |
| - | - | - |
| Port | 4000 (`PORT`) | **4001** (`GO_PORT`) |
| Paths | `/api/...` | `/api/go/...` only |
| Configuration | `server/.env` | `serverGo/.env` (its own file) |
| Schema migrations | Applies them | Checks they are applied, never changes the schema |
| Issues sign-in tokens | Yes | No: verifies Node's tokens |

## What it does now (foundation)

- `GET /api/go/health`: public; `200 {"status":"ok","database":"ok"}`, or `503` when the database is unreachable.
- `GET /api/go/me`: needs `Authorization: Bearer <token from the Node API>`; returns the account
  (id, name, username, role, status, onboarded). Never the password hash.
- Access rules identical to the Node API (`internal/middleware/auth.go`): `RequireAuth`, `OptionalAuth`,
  `RequireRole(...)`, `RequireStatus(...)`, with the same status codes, error codes and messages.
- Start-up checks: settings are valid (same `JWT_SECRET` rules as Node), the database answers, and
  every migration in `database/migrations` has been applied. Otherwise it exits with a clear message.
- Security: HS256 only (no `alg: none`, no other algorithms), issuer and audience checked, expiry
  required; responses `Cache-Control: no-store` and other security headers; CORS only for `CLIENT_URL`;
  1 MB body limit; panics and database errors return a generic 500 (details only in the log);
  the log never contains tokens or the database password.

## Setup

1. Install Go 1.23 or newer: <https://go.dev/dl/> (or `winget install GoLang.Go`), then open a new terminal.
2. Download the libraries (creates `go.sum`):

   ```bash
   cd serverGo
   go mod tidy
   ```

3. Create the configuration:

   ```bash
   cp .env.example .env
   ```

   Fill in `DATABASE_URL` and `TEST_DATABASE_URL` (the same databases as in `server/.env`) and set
   `JWT_SECRET` to **exactly the same value as in `server/.env`**. `.env` is git-ignored: never commit it.
4. Make sure the schema is current (done by the Node API): `cd ../server && npm run db:migrate`.
5. Run it:

   ```bash
   go run ./cmd/server          # http://localhost:4001/api/go/health
   go build -o bin/ofc-go-api ./cmd/server   # or build a binary
   ```

Run it from the `serverGo/` folder (it reads `.env` and `../database/migrations` relative to it),
or set `MIGRATIONS_DIR` and real environment variables instead of `.env`.

## Tests

```bash
cd serverGo
go vet ./...
go test ./...                                         # unit tests, no database needed
TEST_DATABASE_URL=postgres://... go test ./internal/db  # also checks the shared TEST database (read-only)
```

The token and password tests use `internal/auth/testdata/node_fixtures.json`: tokens and a bcrypt hash
made with the Node API's own libraries (`jsonwebtoken`, `bcryptjs`) and the Node **test** secret. They
prove the Go API accepts exactly what the Node API issues and refuses the rest (expired, wrong secret,
issuer or audience, other algorithms, `alg: none`).

## Recommended: its own database role

The Go API currently only reads `users` and `schema_migrations`. A separate role limits it to that.
Run as the PostgreSQL admin (it changes permissions only, not the schema), then use `ofc_go` in
`serverGo/.env`:

```sql
CREATE ROLE ofc_go LOGIN PASSWORD '<a strong password>';
GRANT CONNECT ON DATABASE online_friendship_community TO ofc_go;
GRANT USAGE ON SCHEMA public TO ofc_go;
GRANT SELECT ON schema_migrations TO ofc_go;
GRANT SELECT (id, full_name, username, role, status, token_version, onboarded_at, created_at) ON users TO ofc_go;
```

Repeat for `online_friendship_community_test`. Grant more only when OWNERSHIP.md gives the Go API more.

## Calling it from the web app

The Vite dev server proxies `/api` to the Node API only, so the browser cannot reach `/api/go` yet.
When the web app should use the Go API, add a proxy rule for `/api/go` → `http://localhost:4001`
**before** the `/api` rule in `client/vite.config.js`, and route `/api/go` to port 4001 in production
(reverse proxy). That is a client change and is not made here.

## Adding an endpoint

1. Add it to [OWNERSHIP.md](OWNERSHIP.md) with owner Go, under `/api/go/`, and check Node has no such endpoint.
2. Queries go in `internal/store` (only tables OWNERSHIP.md allows); schema changes go in a new file in
   `database/migrations`, applied by the Node API, then add the file name to `RequiredMigrations` in `internal/db`.
3. Protect it with `RequireAuth` and, as needed, `RequireStatus("active")` and `RequireRole(...)`, the same
   way Node protects comparable routes.
4. Add tests in the same package.

## Layout

```
cmd/server/          main: config → database → schema check → HTTP server (graceful shutdown)
internal/config/     serverGo/.env + environment variables, validation
internal/db/         pgx pool, schema check (read-only)
internal/auth/       token verification (Node-compatible), bcrypt
internal/middleware/ RequireAuth, OptionalAuth, RequireRole, RequireStatus, security headers, CORS
internal/store/      database queries (read-only today)
internal/httpapi/    routes under /api/go
internal/apierr/     error JSON in the Node API's shape
```
