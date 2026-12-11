# Database Documentation

PostgreSQL. The schema is defined by numbered files in `database/migrations/`, applied in order by
`npm run db:migrate` (from `server/`). Applied files are recorded with a checksum in `schema_migrations`;
editing an applied migration is detected and refused, so changes always go in a new file.

## Tables

| Table | Purpose | Key rules |
| ----- | ------- | --------- |
| `users` | Accounts | `username` and `email` are case-insensitive (`citext`) and unique; phone stored as `+251…`; at least one of email/phone required; `phone_verified_at` / `email_verified_at` with derived `phone_verified` / `email_verified` flags (migration 003) |
| `profiles` | Bio, interests, visibility, photos (1:1 with users) | ≤ 20 interests; visibility `community` / `friends` / `private` |
| `verifications` | One-time phone/email codes (renamed from `verification_codes` in migration 003) | `verification_type` `phone`/`email`, `destination`, `otp_hash` (HMAC only, never the code), `expires_at`, `attempts`, `verified_at`; only the newest per user and type is usable |
| `membership_payments` | One-time 100 ETB payments | Unique reference; **one confirmed payment per member**; a confirmed payment can only change to `refunded`, and its amount, reference and owner can never change |
| `audit_logs` | Sensitive actions (registration, verification, payments) | **Append-only**: updates and deletes raise an error |

## Local setup

1. Once, as the `postgres` superuser: `psql -U postgres -h localhost -f database/local-setup.sql`
   (creates the `ofc_app` role and the development and test databases; the file is gitignored).
2. From `server/`: `npm run db:migrate`.

`npm test` uses `TEST_DATABASE_URL` and empties its tables on every run.

## Feed tables (migration 002)

| Table | Purpose | Key rules |
| ----- | ------- | --------- |
| `posts` | Member posts | Text ≤ 5000 chars; `visibility` `public` / `friends` / `private`; soft delete via `deleted_at` + `deleted_by` (kept for moderation); `edited_at` set on edit |
| `post_media` | Images of a post (≤ 4) | `storage_key` must be `<uuid>.webp`; position 0–3, unique per post; width, height, size recorded |
| `reactions` | One reaction per member per post | Primary key `(post_id, user_id)`; type `like` / `love` / `laugh` / `wow` / `support` |
| `comments` | Comments on posts | 1–1000 chars; soft delete via `deleted_at` + `deleted_by` |

Feed and comment pages use keyset pagination on `(created_at, id)`, backed by partial indexes that skip
deleted rows, so paging stays fast and never repeats or skips posts while new ones are added.

## Contact verification (migration 003)

- `users.phone_verified_at`, `users.email_verified_at`: when each contact was verified.
  `phone_verified` and `email_verified` are generated from them, so flag and time cannot disagree.
  The phone column keeps its existing name, `phone`.
- Existing accounts: `contact_verified_at` was copied to the contact the sign-up code went to
  (the email when there was one, otherwise the phone). `contact_verified_at` still records when
  the sign-up step was completed.
- `verifications`: indexes on `(user_id, verification_type, created_at DESC)` and
  `(destination, created_at DESC)`; checks on attempts (0–20), expiry after creation, destination
  format (`+251…` or a lower-case address) and hash format. The checks are `NOT VALID`: enforced
  for new and changed rows, older rows are left as they were.

## Community (migration 004)

Adds to `users`: `token_version` (raised by password change, sign-out-everywhere, suspension; older tokens stop working),
`suspended_at`, `suspension_reason`. Adds `posts.group_id`.

| Table | Purpose |
|---|---|
| `user_settings` | Privacy (`friend_requests_from`, `messages_from`) and notification preferences; a missing row means the defaults |
| `friendships` | One row per pair (unique on least/greatest id), `pending` or `accepted`. `are_friends(a, b)` SQL function |
| `conversations`, `messages` | One conversation per pair of members (`user_low < user_high`), messages ≤ 2000 characters, `read_at` |
| `notifications` | In-app notifications with actor, entity and `data` (jsonb) |
| `groups`, `group_members` | Public/private groups (unique name among live groups, soft delete); roles owner/admin/member, status active/pending |
| `events`, `event_attendees` | Start/end, location and/or https link, optional capacity, cancel and soft delete |
| `saved_posts` | Bookmarks |
| `reports` | What was reported, a snapshot taken at report time, status and the action taken. One open report per reporter and target |
| `announcements` | Shown in the members' home feed when published |
| `community_rules` | Membership conditions and rules shown on the Rules page (seeded with the original 2 + 10) |
| `support_tickets` | Contact form and Help requests, with the staff reply |

Apply with `cd server && npm run db:migrate`. The migration only adds tables and columns; existing rows are kept.

## Manual payments (migration 005)

`membership_payments` gains `payer_name`, `payer_account`, `reviewed_by` (the administrator, set null
if that account is deleted) and `reviewed_at`. For provider `manual` the member's transaction ID is
stored in `provider_reference`. The partial unique index `membership_payments_manual_txn` on
`(method, upper(provider_reference))` for pending and confirmed manual payments stops the same
transfer being used twice; a rejected (failed) one can be submitted again.

## Profile photos

No migration needed: `profiles.avatar_url` (from 001) holds the stored file name of the member's photo,
or NULL. The file itself is in `UPLOAD_DIR/avatars/`; back that folder up together with `UPLOAD_DIR/posts/`.
