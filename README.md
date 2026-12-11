# Online Friendship Community

A social networking PWA where people join with a one-time 100 ETB membership, make friends,
communicate, share experiences and take part in community activities.

## Structure

```
client/     React + Vite + Tailwind CSS + PWA
server/     Node.js + Express REST API (Socket.IO in Phase 7)
database/   PostgreSQL schema, migrations, seeds
docs/       Project documentation
tests/      Cross-cutting unit, integration and e2e tests
android/    Future Android application
```

## Getting started

Requires Node.js 20+ and PostgreSQL 14+.

```bash
# 1. Database (once). Creates the app role and databases; see docs/database-documentation.md
psql -U postgres -h localhost -f database/local-setup.sql

# 2. API (http://localhost:4000)
cd server
cp .env.example .env      # then set DATABASE_URL, TEST_DATABASE_URL and JWT_SECRET
npm install
npm run db:migrate
npm run dev

# 3. Web app (http://localhost:5173)
cd client
cp .env.example .env
npm install
npm run dev
```

In development the API uses a **sandbox payment provider** (no real money; the payment screen lets you
choose success or failure) and, with `DEV_FIXED_OTP=123456`, every verification code is `123456`
and is also printed in the API console. Neither is allowed in production.

**Bank and telebirr payments.** With `PAYMENT_PROVIDER=manual` members pay the fee to the CBE account or
telebirr number set in `server/.env` (`PAYMENT_ACCOUNT_NAME`, `PAYMENT_CBE_ACCOUNT`,
`PAYMENT_TELEBIRR_NUMBER`), then submit the transaction ID. The membership stays pending until an
administrator finds the transfer in the bank or telebirr record and approves it in **Admin → Payments**;
rejecting it shows the member the reason and lets them submit again. End-to-end tests for this flow:
`npm run test:e2e:manual` in `tests/`.

**Legal pages.** The Terms of Service, Privacy Policy and Refund Policy texts are in
`client/src/content/legal.js`. Have them reviewed by a lawyer before launch, and update them (and
`LAST_UPDATED`) whenever features or policies change.

To try the screens without the API or database, set `VITE_USE_MOCK_API=true` in `client/.env`.

### Tests

```bash
# API integration tests (use TEST_DATABASE_URL and empty it)
cd server && npm test

# Browser end-to-end tests (Playwright + installed Microsoft Edge; start their own API on :4100
# against the TEST database and their own web server on :5174)
cd tests
npm install            # set PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 to skip the browser download
npm run test:e2e
```

## Current progress

- Phase 1 — project setup: done.
- Phase 2 — database: accounts, profiles, verification codes, membership payments, audit log.
- Phases 3 and 5 (part) — API for registration, login, contact verification, membership payment
  (sandbox provider) and onboarding, with integration tests.
- Frontend priorities 1–2 (public site, register, login, verification, payment, payment status,
  onboarding) and the shared component library, connected to the API.
- Payments: manual CBE / telebirr transfers approved by an administrator (`PAYMENT_PROVIDER=manual`). An automatic payment provider (checkout + webhook) is still to be chosen.
- Phone and email verification: SMS through SMSHub Ethiopia, email through SMTP (Gmail for
  development, a transactional provider in production), with a verification page for members.
  Real delivery needs credentials in `server/.env`; see [docs/verification-setup.md](docs/verification-setup.md).
- Priority 3 — member feed: three-column layout (bottom navigation on mobile), posts with up to 4
  images, edit/delete own posts, reactions, comments, infinite scroll. Friends-only posts stay
  visible to their author until friendships ship.
- Community: profiles (view/edit), friends (requests, accept, decline, cancel, remove; friends-only
  posts now work), private messages between friends, notifications with badges, groups (public/private,
  approvals, group admins, group posts), events (join, capacity, online link for attendees, cancel),
  saved posts, reports, search, explore, settings (account, privacy, notifications, password,
  sign out everywhere) and Help & support with a contact form. Real-time parts use polling.
- Administration at `/admin`: overview, members (warn, suspend, activate, roles), posts, groups,
  events, reports, support requests, and for administrators payments, rules, announcements and the
  audit log. Permissions are enforced by the API. Create the first administrator with
  `cd server && npm run make-admin -- <username or email>`.
- Optional footer/help contact links: set `VITE_TELEGRAM_URL` and `VITE_SUPPORT_EMAIL` in `client/.env`.
