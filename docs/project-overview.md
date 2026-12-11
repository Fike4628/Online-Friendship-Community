# Project Overview

Online Friendship Community is a social networking platform where people register, pay a one-time
100 ETB membership fee, and then connect, make friends, message, share posts and join groups and events.

- **Platform:** PWA first, Android later.
- **Stack:** React + Vite + Tailwind CSS · Node.js + Express · PostgreSQL · JWT · Socket.IO.
- **Membership:** exactly 100 ETB, paid once. Members cannot use member features until payment is confirmed.

## Account lifecycle

| Status             | Meaning                                    | Lands on              |
| ------------------ | ------------------------------------------ | --------------------- |
| `unverified`       | Registered, contact not yet verified       | `/verify`             |
| `awaiting_payment` | Verified, membership not paid              | `/membership/payment` |
| `payment_pending`  | Payment started, provider not yet confirmed| `/membership/status`  |
| `active`           | Payment confirmed                          | `/onboarding`, then `/app` |

Admins land on `/admin`, moderators on `/moderation`.
