# API Documentation

Base URL: `/api`. Requests and responses are JSON. Authenticated routes need
`Authorization: Bearer <token>` (JWT, HS256, 7-day expiry by default).

Errors always look like:

```json
{ "message": "Human-readable text", "code": "MACHINE_CODE", "errors": { "field": "Per-field message" } }
```

`code` and `errors` are present only when relevant. Server faults return `500` with a generic message.

## Account object

```json
{ "id": "uuid", "fullName": "Abebe Kebede", "username": "abebe_k", "contact": "abebe@example.com",
  "email": "abebe@example.com", "phone": null, "emailVerified": true, "phoneVerified": false,
  "role": "member", "status": "unverified", "onboarded": false, "createdAt": "2026-12-10T08:00:00Z" }
```

`status`: `unverified` → `awaiting_payment` → `payment_pending` → `active` (or `suspended`).

## Auth

| Method | Path | Auth | Body / query | Result |
| ------ | ---- | ---- | ------------ | ------ |
| GET  | `/auth/username-available?u=name` | – | – | `{ available }` |
| POST | `/auth/register` | – | `fullName, username, contact, password, acceptTerms` | `201 { token, user }` and sends a verification code |
| POST | `/auth/login` | – | `contact, password` | `{ token, user }` · `401 INVALID_CREDENTIALS` · `403 ACCOUNT_SUSPENDED` |
| GET  | `/auth/me` | ✓ | – | `{ user }` |
| POST | `/auth/verify` | ✓ | `code` (6 digits) | `{ user }` · `400 CODE_INCORRECT / CODE_EXPIRED` · `429 TOO_MANY_ATTEMPTS` |
| POST | `/auth/verify/resend` | ✓ | – | `{ sent: true }` · `429 RESEND_COOLDOWN` |

`contact` is an email address or an Ethiopian mobile number (`09…`, `07…`, `+2519…`, `+2517…`),
stored as `+251XXXXXXXXX`. `/auth/verify` is the sign-up step: it checks the code sent to the
registered contact and moves the account to `awaiting_payment`.

Rate limits per IP: login 10 / 15 min, register 10 / hour, verification 20 / 15 min.

## Phone and email verification

Any signed-in account. Setup and real-delivery testing: [verification-setup.md](verification-setup.md).

| Method | Path | Body | Result |
| ------ | ---- | ---- | ------ |
| GET  | `/auth/verification-status` | – | `{ phone, email, settings }` (below) |
| POST | `/auth/phone/send-otp` | `phone` (`09…`, `07…`, `2519…`, `+2519…`), optional `countryCode: "+251"` | `{ sent: true, verification, settings }` |
| POST | `/auth/phone/resend-otp` | – | same; new code to the pending number |
| POST | `/auth/phone/verify-otp` | `code` (6 digits) | `{ verified: true, user, verification }` |
| POST | `/auth/email/send-otp` | `email` | `{ sent: true, verification, settings }` |
| POST | `/auth/email/resend-otp` | – | same; new code to the pending address |
| POST | `/auth/email/verify-otp` | `code` (6 digits) | `{ verified: true, user, verification }` |

`verification` (one per type):

```json
{ "value": "+251911234567", "verified": false, "verifiedAt": null,
  "pending": { "destination": "+251922334455", "expiresAt": "…", "expired": false,
               "attemptsLeft": 5, "resendAvailableAt": "…" } }
```

`value` is the number/address on the account; `pending` is the newest unused code, if any.
Verifying a new number or address replaces the old one on the account.
`settings`: `{ expiryMinutes: 5, resendSeconds: 60, maxAttempts: 5 }`.

| Error | Status | Meaning |
| ----- | ------ | ------- |
| `VALIDATION_FAILED` | 422 | Invalid number/address/code (`errors.phone`, `errors.email`, `errors.code`) |
| `PHONE_REJECTED` / `EMAIL_REJECTED` | 422 | The provider refused this number/address |
| `DESTINATION_TAKEN` | 409 | Another account uses this number/address |
| `ALREADY_VERIFIED` | 409 | Already verified, or the code was already used |
| `NO_PENDING_CODE` | 400 | Resend/verify before any code was sent |
| `CODE_INCORRECT` | 400 | Wrong code; the message says how many attempts are left |
| `CODE_EXPIRED` | 400 | Older than 5 minutes |
| `TOO_MANY_ATTEMPTS` | 429 | 5 wrong codes; request a new one |
| `RESEND_COOLDOWN` | 429 | Less than 60 s since the last code |
| `SEND_LIMIT` | 429 | 5 codes this hour for this account (per type) or for this number/address |
| `RATE_LIMITED` | 429 | Too many requests from this network or account |
| `SMS_UNAVAILABLE` / `EMAIL_UNAVAILABLE` / `DELIVERY_UNAVAILABLE` | 503 | Could not send now / provider not configured |

Request limits: sending 10 per 15 min per IP and 10 per hour per account; checking codes 30 per
15 min per IP and 15 per 15 min per account.

## Membership payment

| Method | Path | Auth | Body | Result |
| ------ | ---- | ---- | ---- | ------ |
| POST | `/payments/membership` | ✓ `awaiting_payment` or `payment_pending` | `method`: `mobile_money` \| `bank` \| `card` (provider), `cbe` \| `telebirr` (manual); manual also `transactionId`, `payerName`, optional `payerAccount` | `201 { payment, checkoutUrl }` |
| GET  | `/payments/membership/latest` | ✓ | – | `{ payment, user }` of the member's latest payment, `404` if none |
| GET  | `/payments/:reference` | ✓ owner only | – | `{ payment, user }` |

- The amount is always `MEMBERSHIP_FEE_ETB` from server config; any amount sent by the client is ignored.
- Starting a payment while one is pending returns the pending one.
- While pending, `GET` asks the provider for the result. Only the server's provider check can confirm a
  payment; on confirmation the account becomes `active`, on failure it returns to `awaiting_payment`.
- Another member's reference returns `404`.

Payment object: `{ reference, amount, currency, method, status, createdAt, confirmedAt }`,
`status`: `pending | confirmed | failed | refunded`. Manual payments also carry
`{ manual: true, transactionId, payerName, payerAccount, reviewedAt, failureReason }`.

### Manual payments (CBE / telebirr), `PAYMENT_PROVIDER=manual`

- `GET /membership/plan` adds `accountName` and `accounts: [{ method, label, number }]`, read from
  `PAYMENT_ACCOUNT_NAME`, `PAYMENT_CBE_ACCOUNT` and `PAYMENT_TELEBIRR_NUMBER` in server/.env.
- The member transfers the fee, then submits the method, transaction ID and sender name. Missing fields
  give `422`; a transaction ID that is already pending or confirmed gives `409 TRANSACTION_USED`.
- The payment stays `pending` and the account `payment_pending` (no community access) until an
  administrator acts: `POST /admin/payments/:reference/approve` confirms it and makes the account
  `active`; `POST /admin/payments/:reference/reject` `{ reason }` marks it `failed` with the reason
  and returns the account to `awaiting_payment`, so the member can submit again. Reviewing a payment
  that is not pending gives `409`. Both actions are written to the audit log
  (`payment.approved` / `payment.rejected`).

## Profile

| Method | Path | Auth | Body | Result |
| ------ | ---- | ---- | ---- | ------ |
| POST | `/profile/onboarding` | ✓ `active` | `bio` (≤160), `interests` (≤20), `privacy`: `community` \| `friends` \| `private` | `{ user }` |
| POST | `/profile/avatar` | ✓ `active` | multipart, one file in field `photo` (JPG, PNG or WebP, ≤ 5 MB) | `{ user }` |
| DELETE | `/profile/avatar` | ✓ `active` | – | `{ user }` |

Profile photos are checked, cropped to a centred 400×400 square and re-encoded as WebP (metadata such
as GPS location is dropped), stored under a random name and served from `/api/uploads/avatars/<name>`.
Replacing or removing a photo deletes the old file. Not an image, a missing file or another field name
gives `422`; too large gives `413`. 20 changes per member per hour.

Every member object in the API (`user`, post and comment `author`, member cards, group `owner`, event
`organizer`, conversation `member`, notification `actor`, admin member lists) has `avatarUrl`:
the photo path, or `null`. Name and photo are shown to all members whatever the profile privacy.

## Misc

| Method | Path | Result |
| ------ | ---- | ------ |
| GET | `/health` | `{ status: "ok" }` |
| GET | `/membership/plan` | `{ name, amount, currency, recurring: false, provider }`, plus `accountName` and `accounts` for manual payments |

## Feed (active members only)

Every route below needs a valid token **and** an `active` account (`403 WRONG_ACCOUNT_STATUS` otherwise).

### Post object

```json
{ "id": "uuid", "author": { "id": "uuid", "fullName": "…", "username": "…" },
  "body": "text", "visibility": "public", "media": [{ "id": "uuid", "url": "/api/uploads/posts/<uuid>.webp", "width": 1200, "height": 800 }],
  "reactionCounts": { "like": 1, "love": 0, "laugh": 0, "wow": 0, "support": 0 }, "totalReactions": 1,
  "myReaction": "like", "commentCount": 2, "isOwner": true, "createdAt": "…", "editedAt": null }
```

### Visibility

| `visibility` | Who can see it (until friendships ship in priority 4) |
| ------------ | ------------------------------------------------------ |
| `public`     | All active members |
| `friends`    | The author only |
| `private`    | The author only |

A post you cannot see answers `404`, exactly like one that does not exist.

### Routes

| Method | Path | Body / query | Result |
| ------ | ---- | ------------ | ------ |
| GET    | `/posts/feed` | `?limit=1–50 (10)&cursor=` | `{ posts, nextCursor }` newest first; `nextCursor` is `null` on the last page |
| POST   | `/posts` | JSON `{ body, visibility }` or multipart with `body`, `visibility`, `images` (≤ 4) | `201 { post }` · `422 EMPTY_POST / INVALID_IMAGE / UNSUPPORTED_FILE / UPLOAD_REJECTED` · `413` file > 5 MB |
| GET    | `/posts/:postId` | – | `{ post }` |
| PATCH  | `/posts/:postId` | `{ body?, visibility? }` | `{ post }` · `403 NOT_POST_OWNER` |
| DELETE | `/posts/:postId` | – | `204` (soft delete, kept for moderation) · `403 NOT_POST_OWNER` |
| PUT    | `/posts/:postId/reaction` | `{ type: like \| love \| laugh \| wow \| support }` | `{ reactionCounts, totalReactions, myReaction }` |
| DELETE | `/posts/:postId/reaction` | – | same as above |
| GET    | `/posts/:postId/comments` | `?limit&cursor` | `{ comments, nextCursor }` oldest first |
| POST   | `/posts/:postId/comments` | `{ body }` (1–1000 chars) | `201 { comment }` |
| DELETE | `/comments/:commentId` | – | `204` · comment author or post author only (`403 NOT_COMMENT_OWNER`) |
| GET    | `/members/suggested` | – | `{ members }` newest active members (feed sidebar) |

Comment object: `{ id, postId, author, body, createdAt, canDelete }`.

Text is stored as plain text (the client never renders it as HTML). Control characters other than newline
and tab are removed. Posts: max 5000 characters; a post needs text or at least one image.

Per-member rate limits: 20 posts / 10 min, 60 comments / 10 min.

### Images

- Accepted: JPG, PNG, WebP; max 4 per post, 5 MB each. Files are held in memory, never written as sent.
- Each file is decoded to confirm it really is an image, then auto-rotated, scaled to fit 2048 × 2048
  and **re-encoded as WebP**. Re-encoding removes all metadata (EXIF, GPS location) and anything hidden in the file.
- Stored under `server/uploads/posts/<random-uuid>.webp` (or `UPLOAD_DIR`) and served from
  `/api/uploads/posts/…` with `Content-Type: image/webp`, `X-Content-Type-Options: nosniff` and
  `Cache-Control: private` (never stored by shared caches).
- Image URLs are unguessable but not access-checked: anyone given the exact URL can load that image.
  Access-checked media URLs are planned with friendships, when "friends" posts become visible to others.
- Photos cannot be changed by editing; deleting a post keeps its images for moderation review.

## Community (active members only)

All routes need `Authorization: Bearer <token>` and an **active** account (verified and paid), unless noted.
Every service also checks the member's rights on the item itself (friendship, group membership,
organiser, owner). Validation errors are `422 { message, code: 'VALIDATION_FAILED', errors: { field: message } }`.
Paged lists take `?page=&pageSize=` and return `{ …, page, hasMore }` (admin lists: `{ items, page, pageSize, total, totalPages }`).

### Profiles
| Method | Path | Notes |
|---|---|---|
| GET | `/profile` | Your own profile |
| PATCH | `/profile` | `{ fullName?, bio?, location?, occupation?, interests? }` |
| GET | `/members/:username` | `{ member }`. Details are hidden (`profileVisible: false`) when the member's visibility does not include you |
| GET | `/members/:username/posts` | Cursor-paged posts you are allowed to see |
| GET | `/members/:username/friends` | |

### Friends
| Method | Path | Notes |
|---|---|---|
| GET | `/friends` | `{ friends, incoming, outgoing, suggestions }` |
| POST | `/friends/requests` | `{ userId }`. If they already asked you, you become friends. `409 ALREADY_FRIENDS / REQUEST_ALREADY_SENT`, `403 REQUESTS_CLOSED` |
| POST | `/friends/requests/:userId/accept` · `/decline` | |
| DELETE | `/friends/requests/:userId` | Cancel your request |
| DELETE | `/friends/:userId` | Unfriend |

### Messages (friends only)
| Method | Path | Notes |
|---|---|---|
| GET | `/conversations` | With last message and unread count |
| POST | `/conversations` | `{ userId }` → find or start. `403 NOT_FRIENDS` |
| GET | `/conversations/:id` · `/conversations/:id/messages?cursor=` | Participants only (404 otherwise) |
| POST | `/conversations/:id/messages` | `{ body }` (≤ 2000). `403 NOT_FRIENDS / MESSAGES_CLOSED`. Rate limited |
| POST | `/conversations/:id/read` | |

The web app refreshes an open conversation every 4 s and the counters every 30 s (polling; no WebSocket server is needed).

### Notifications
`GET /notifications`, `GET /notifications/counters` → `{ notifications, messages, friendRequests }`,
`POST /notifications/:id/read`, `POST /notifications/read-all`. Types: `friend_request`, `friend_accepted`,
`post_reaction`, `post_comment`, `group_join_request`, `group_join_approved`, `event_attendee`,
`event_cancelled`, `report_resolved`, `support_reply`, `warning`, `content_removed`, `membership_approved`
(sent when an administrator approves a bank or telebirr payment). The first eight respect the
member's notification settings.

### Groups
`GET /groups?q=&category=&mine=true`, `POST /groups` `{ name, description, category, privacy: public|private }`,
`GET|PATCH|DELETE /groups/:id` (edit: owner and admins; delete: owner), `POST /groups/:id/join` (private → pending),
`POST /groups/:id/leave`, `GET /groups/:id/members?status=active|pending` (pending: managers only),
`POST /groups/:id/members/:userId/approve`, `DELETE /groups/:id/members/:userId`, `PUT /groups/:id/members/:userId/role` `{ role: admin|member }` (owner only),
`GET|POST /groups/:id/posts` (members only; multipart like `/posts`). Group posts never appear in the home feed.

### Events
`GET /events?scope=upcoming|going|mine|past&q=`, `POST /events` `{ title, description?, startsAt, endsAt?, location?, onlineUrl? (https), capacity? }`,
`GET|PATCH|DELETE /events/:id` (organiser), `POST /events/:id/cancel` (notifies attendees), `POST|DELETE /events/:id/join`
(`409 EVENT_FULL / EVENT_CANCELLED / EVENT_ENDED`), `GET /events/:id/attendees`. `onlineUrl` is only returned to attendees and the organiser.

### Saved posts, reports, discovery
`GET /saved`, `PUT|DELETE /saved/:postId`; `POST /reports` `{ targetType: post|comment|user|group|event|message, targetId, reason, details? }`
(`409 ALREADY_REPORTED`, `422 OWN_CONTENT`; messages only from your own conversations);
`GET /search?q=&type=all|members|posts|groups|events` (q ≥ 2 characters), `GET /explore`, `GET /announcements`.

### Settings (any signed-in account)
`GET /settings`, `PATCH /settings/account` `{ fullName?, username? }`, `PATCH /settings/privacy`
`{ profileVisibility?, friendRequestsFrom: everyone|nobody, messagesFrom: friends|nobody }`, `PATCH /settings/notifications`
`{ friendRequests?, reactions?, comments?, groups?, events? }`, `POST /settings/password` `{ currentPassword, newPassword }` → `{ token }`
(all other sessions end), `POST /settings/sign-out-everywhere`.

### Help and support
`GET /rules` (public), `POST /support/tickets` (public, optional sign-in, 5 per hour per network)
`{ name, contact, category, subject, message }`, `GET /support/tickets` (your own, with replies).

## Administration

`/api/admin/*`. The role is re-read from the database on every request; the browser only hides what a role cannot use.

| Who | Routes |
|---|---|
| Moderators and admins | `GET /admin/overview`, `GET /admin/users?q=&status=&role=&verified=email\|phone\|none`, `GET /admin/users/:id`, `POST /admin/users/:id/warn` `{ message }`, `POST /admin/users/:id/remove-photo` `{ reason }` (the member is notified), `GET /admin/posts?status=active\|removed`, `POST /admin/posts/:id/remove` `{ reason }`, `POST /admin/posts/:id/restore`, `POST /admin/comments/:id/remove`, `GET /admin/groups`, `POST /admin/groups/:id/remove`, `GET /admin/events`, `POST /admin/events/:id/remove`, `GET /admin/reports?status=&type=`, `POST /admin/reports/:id/resolve` `{ action: dismiss\|remove_content\|warn_user, note? }`, `GET /admin/tickets`, `POST /admin/tickets/:id/reply` `{ reply }`, `POST /admin/tickets/:id/close` |
| Admins only | `POST /admin/users/:id/suspend` `{ reason }`, `POST /admin/users/:id/activate`, `PUT /admin/users/:id/role` `{ role }`, report action `suspend_user`, `GET /admin/payments`, `POST /admin/payments/:reference/approve`, `POST /admin/payments/:reference/reject` `{ reason }`, `GET /admin/audit?q=&actor=`, `POST\|PATCH\|DELETE /admin/rules[/:id]`, `GET\|POST\|PATCH\|DELETE /admin/announcements[/:id]` |

Members get `403 FORBIDDEN`; signed-out requests `401`. Staff cannot act on their own account (`422 SELF_ACTION`),
admins cannot be suspended, and the last administrator cannot be demoted. Suspending signs the member out
everywhere at once. Every change is written to `audit_logs`.

The first administrator is created on the server: `cd server && npm run make-admin -- <username or email> [admin|moderator|member]`.
