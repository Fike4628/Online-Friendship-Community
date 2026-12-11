# Phone and email verification: setup and testing

Members verify their phone number (code by SMS) and their email address (code by email)
separately. Codes are six random digits; only an HMAC of each code is stored. A code expires
after 5 minutes, allows 5 wrong tries, works once, and a new one can be requested every
60 seconds (at most 5 per hour per account and per number/address). A contact becomes verified
only when its code is entered, never because a message was sent.

Without credentials nothing is delivered: in development the code is printed in the API
console, and in production sending is refused with "temporarily unavailable" until the
provider is configured.

## 1. SMS: SMSHub Ethiopia

SMSHub (https://smshub.et) sends to Ethio Telecom (09…) and Safaricom (07…) numbers.
Only Ethiopian numbers are supported, which is why the phone form offers +251 only.

### Account (one time)

1. Sign up at https://smshub.et and verify your phone.
2. Submit ID for KYC (Fayda, passport or driver's license). An administrator approves it,
   usually within a business day; approval adds 10 free credits. **Sending fails before approval.**
3. Buy credits. Per SMSHub's docs, one SMS costs 1 credit to Ethio Telecom and 2 to Safaricom.
4. Dashboard → **API access** → create a key (`sk_live_…`). Optionally restrict it to your
   server's IP address.

Limits from SMSHub's documentation: 60 requests/minute per account; new accounts may send
500 SMS/day for the first 7 days, 5,000/day until day 30, then unlimited.

### Sender name

SMSHub has **no sender-ID field** in its API. Every SMS ends with a signature appended by
SMSHub: by default your ID-verified legal name. A custom signature (up to 11 characters, e.g.
`OFC`) can be requested under Dashboard → Custom signature (admin approval, monthly fee).
Alphanumeric sender IDs need carrier registration through SMSHub support. `SMS_SENDER_ID` in
`.env` is therefore written at the start of the message text instead:

```
Online Friendship Community: your verification code is 483921. It expires in 5 minutes. Never share this code.
```

### Configuration (`server/.env`)

```
SMS_API_URL=https://api.smshub.et/api/sms
SMS_API_KEY=sk_live_your_key_here
SMS_SENDER_ID=Online Friendship Community
```

With `SMS_API_KEY` set, SMSHub is used automatically. Restart the API after editing `.env`.

### How failures are handled

| SMSHub answer | What the member sees |
| ------------- | -------------------- |
| `invalid_msisdn`, `fake_number`, `carrier_rejected` | "We couldn't send an SMS to this number…" (on the phone field) |
| No credits, bad key, KYC not approved, daily limit, rate limit, outage, timeout | "We couldn't send the SMS right now. Please try again in a few minutes." |

The server log gets SMSHub's `error_type` and `request_id` (never the number, text or key).
Temporary errors (502/503) are retried once; timeouts are not, because the SMS may already be
on its way. A code that could not be sent is discarded, so the member can try again at once.

## 2. Email: SMTP

Any SMTP server works. Connections must use TLS: port 465 (TLS) or 587 (STARTTLS, enforced).

### Gmail (development and small-scale testing)

1. Turn on 2-Step Verification for the Google account.
2. Create an App Password: Google Account → Security → App passwords (16 characters).
3. In `server/.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=yourname@gmail.com
SMTP_PASSWORD=your16charapppassword
EMAIL_FROM=yourname@gmail.com
EMAIL_FROM_NAME=Online Friendship Community
```

Gmail limits sending (about 500 messages a day for a personal account) and mail from a
personal address is more likely to land in spam. Use it for development only.

### Production

Use a transactional email provider's SMTP relay (for example Brevo, Mailgun, Amazon SES,
SendGrid or Postmark), sending from your own domain. Set up the domain's SPF and DKIM records
(and DMARC) as the provider describes, so codes reach the inbox. Then set `SMTP_HOST`,
`SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `EMAIL_FROM` (e.g. `no-reply@yourdomain.com`)
from the provider's SMTP settings.

"Sent" means the mail server accepted the message. Bounces after that are not tracked yet.

## 3. Testing with a real phone and a real email address

Credentials are read from `server/.env`. Run from `server/`:

```bash
# 1. SMSHub dry run: checks key, account and number. Sends nothing, costs nothing.
npm run check:sms -- 09XXXXXXXX

# 2. One real SMS to your phone (1–2 credits). The sample code is printed so you can compare.
npm run check:sms -- 09XXXXXXXX --send

# 3. SMTP login and one real verification email.
npm run check:email -- you@example.com
```

Then the full flow in the app:

1. `npm run dev` in `server/` and in `client/`, open http://localhost:5173 and sign in as an
   active member.
2. Account menu → **Phone & email verification** (or the "Verify your …" link on Home).
3. Phone card: enter your number, **Send SMS code**, type the code from the SMS → **Verified**.
4. Email card: **Change email** (or enter an address), **Send email code**, type the code from
   the email → **Verified**.
5. Optional checks: type a wrong code (attempts left goes down); wait 5 minutes (code expired);
   **Resend code** before and after 60 seconds.
6. Confirm in PostgreSQL:

```sql
SELECT username, phone, phone_verified, phone_verified_at, email, email_verified, email_verified_at
FROM users ORDER BY created_at DESC LIMIT 5;
```

Remove `DEV_FIXED_OTP` from `.env` when testing real delivery: it is ignored for real SMS and
email anyway, but leaving it empty makes development behave like production.

## 4. Automated tests

`npm test` (from `server/`) covers both flows with mock providers, plus the SMSHub adapter
against a local stand-in for SMSHub's API and the SMTP adapter against a local SMTP server.
They do not send real messages; use section 3 for that.
