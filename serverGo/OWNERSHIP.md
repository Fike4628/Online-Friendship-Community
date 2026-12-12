# Who owns what: Node API and Go API

Both backends run side by side, permanently, against the **same PostgreSQL database**.
This file is the single list of which backend owns each endpoint and each database operation.
Update it in the same change whenever an endpoint or a query moves or is added.

## Rules

1. **One owner per endpoint.** An endpoint is implemented in exactly one backend. The Go API
   serves only paths under `/api/go/`; the Node API never uses that prefix. No path exists in both.
2. **Sign-in is owned by the Node API.** Only Node issues tokens (`/api/auth/*`). The Go API accepts
   the same tokens: HS256, issuer `ofc-api`, audience `ofc-client`, claims `sub`, `role`, `ver`,
   signed with the shared `JWT_SECRET`.
3. **Same access rules in both.** On every request the account is re-read from the database:
   unknown account or older `token_version` → 401 `UNAUTHENTICATED`; suspended → 403
   `ACCOUNT_SUSPENDED`; wrong role → 403 `FORBIDDEN`; wrong account status → 403
   `WRONG_ACCOUNT_STATUS`. Errors have the same JSON shape: `{ "message", "code", "errors"? }`.
4. **One schema, one migration runner.** The schema is defined only by `database/migrations/*.sql`
   and applied only by the Node API (`cd server && npm run db:migrate`). The Go API never creates,
   alters or drops anything; at start-up it refuses to run if a migration is not applied.
5. **One writer per table.** A table (or column) is written by one backend only. Before the Go API
   writes to a table, move its ownership here first and make sure Node no longer writes it.
6. **Passwords** are bcrypt with cost 12 in both (`bcryptjs` in Node, `golang.org/x/crypto/bcrypt`
   in Go); hashes from either are accepted by both.

## Endpoints

| Path | Owner | Notes |
| ---- | ----- | ----- |
| `GET /api/health`, `GET /api/membership/plan` | Node | |
| `/api/auth/*` | Node | Register, sign in, verification. Issues tokens. |
| `/api/payments/*` | Node | Membership payments (sandbox / manual CBE and telebirr). |
| `/api/profile/*` | Node | Onboarding, profile, profile photo. |
| `/api/posts/*`, `/api/comments/*` | Node | Feed, posts, comments, reactions. |
| `/api/members/*`, `/api/friends/*`, `/api/conversations/*` | Node | Members, friends, messages. |
| `/api/groups/*`, `/api/events/*`, `/api/explore`, `/api/search` | Node | |
| `/api/notifications/*`, `/api/saved/*`, `/api/reports/*`, `/api/announcements/*` | Node | |
| `/api/settings/*`, `/api/rules`, `/api/support/*` | Node | |
| `/api/admin/*` | Node | Administration and moderation. |
| `/api/uploads/*` | Node | Post images and profile photos (files). |
| `GET /api/go/health` | **Go** | Public. API and database status. |
| `GET /api/go/me` | **Go** | Signed in (any status except suspended). The account as the Go API sees it. |

## Database operations

| Table / object | Node API | Go API |
| -------------- | -------- | ------ |
| Schema and migrations (`schema_migrations`) | Owns: creates and applies | Reads `schema_migrations` to check the schema is current |
| `users` | Reads and writes | Reads `id, full_name, username, role, status, token_version, onboarded_at, created_at` (never `password_hash`) |
| All other tables | Reads and writes | No access |
