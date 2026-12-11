import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';

// Real random codes in this file (not DEV_FIXED_OTP), read back from the mock outbox.
// Set before the app is imported so env.js sees it.
process.env.DEV_FIXED_OTP = '';
const { startApi, newMember } = await import('./helpers.js');
const { pool } = await import('../src/config/db.js');
const { outbox, failNext } = await import('../src/services/delivery/index.js');
const { AppError } = await import('../src/utils/AppError.js');

let api;
before(async () => (api = await startApi()));
after(async () => api.stop());
beforeEach(() => {
  outbox.length = 0;
  failNext.sms = null;
  failNext.email = null;
});

const lastCode = (channel) => {
  const msg = outbox.filter((m) => m.channel === channel).at(-1);
  return msg.text.match(/\b(\d{6})\b/)[1];
};
const wrongCode = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

/** A member past the sign-up verification step (registered with an email address). */
async function member(overrides) {
  const m = newMember(overrides);
  const { body } = await api.call('POST', '/auth/register', { body: m });
  const ok = await api.call('POST', '/auth/verify', { token: body.token, body: { code: lastCode(m.contact.includes('@') ? 'email' : 'sms') } });
  assert.equal(ok.status, 200);
  outbox.length = 0;
  // The sign-up code counts towards the email cooldown; move past it.
  await ageCodes(body.user.id, 61);
  return { token: body.token, id: body.user.id, contact: m.contact };
}

/** Pretend the newest code was sent `seconds` ago (cooldown and expiry tests). */
async function ageCodes(userId, seconds) {
  await pool.query(
    `UPDATE verifications SET created_at = created_at - make_interval(secs => $2), expires_at = expires_at - make_interval(secs => $2)
     WHERE user_id = $1`,
    [userId, seconds],
  );
}

let phoneSeq = 0;
const freshPhone = () => `09${String(10_000_000 + (Date.now() % 9_000_000) + ++phoneSeq).slice(-8)}`;

describe('phone verification (SMS)', () => {
  test('accepts Ethiopian numbers in every common form and sends one SMS', async () => {
    const forms = (n) => [n, `+251${n.slice(1)}`, `251 ${n.slice(1, 4)} ${n.slice(4)}`, `+251-${n.slice(1)}`];
    for (const [i, raw] of forms(freshPhone()).entries()) {
      const { token } = await member();
      const res = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: raw } });
      assert.equal(res.status, 200, `form ${i}: ${raw}`);
      assert.match(res.body.verification.pending.destination, /^\+2519\d{8}$/);
    }
    const sms = outbox.at(-1);
    assert.equal(sms.channel, 'sms');
    assert.match(sms.text, /verification code is \d{6}\. It expires in 5 minutes/);
    assert.ok(sms.text.length <= 130, 'leaves room in one SMS for the provider signature');
  });

  test('accepts Safaricom (07) numbers', async () => {
    const { token } = await member();
    const res = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: '0711223344' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.verification.pending.destination, '+251711223344');
  });

  test('rejects invalid and non-Ethiopian numbers without sending anything', async () => {
    const { token } = await member();
    for (const phone of ['0811223344', '091122334', '+12025550123', 'hello', '', '0911 22 33 44 55']) {
      const res = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone } });
      assert.equal(res.status, 422, phone);
      assert.ok(res.body.errors.phone);
    }
    const res = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: '0911223344', countryCode: '+1' } });
    assert.equal(res.status, 422);
    assert.equal(outbox.length, 0);
  });

  test('stores only a hash of the code', async () => {
    const { token, id } = await member();
    await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: freshPhone() } });
    const code = lastCode('sms');
    const { rows } = await pool.query('SELECT * FROM verifications WHERE user_id = $1 AND verification_type = $2', [id, 'phone']);
    assert.equal(rows.length, 1);
    assert.match(rows[0].otp_hash, /^[a-f0-9]{64}$/);
    assert.ok(!JSON.stringify(rows[0]).includes(code));
  });

  test('a wrong code is rejected and counted; after five the correct code is refused', async () => {
    const { token } = await member();
    await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: freshPhone() } });
    const code = lastCode('sms');
    for (let left = 4; left >= 0; left--) {
      const res = await api.call('POST', '/auth/phone/verify-otp', { token, body: { code: wrongCode(code) } });
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'CODE_INCORRECT');
      if (left > 0) assert.match(res.body.message, new RegExp(`${left} attempts? left`));
    }
    const locked = await api.call('POST', '/auth/phone/verify-otp', { token, body: { code } });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.code, 'TOO_MANY_ATTEMPTS');
  });

  test('an expired code is refused', async () => {
    const { token, id } = await member();
    await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: freshPhone() } });
    await ageCodes(id, 5 * 60 + 1);
    const res = await api.call('POST', '/auth/phone/verify-otp', { token, body: { code: lastCode('sms') } });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'CODE_EXPIRED');
    const status = await api.call('GET', '/auth/verification-status', { token });
    assert.equal(status.body.phone.pending.expired, true);
    assert.equal(status.body.phone.verified, false);
  });

  test('resend waits 60 seconds, then sends a new code that replaces the old one', async () => {
    const { token, id } = await member();
    await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: freshPhone() } });
    const first = lastCode('sms');
    const early = await api.call('POST', '/auth/phone/resend-otp', { token });
    assert.equal(early.status, 429);
    assert.equal(early.body.code, 'RESEND_COOLDOWN');

    await ageCodes(id, 61);
    const again = await api.call('POST', '/auth/phone/resend-otp', { token });
    assert.equal(again.status, 200);
    const second = lastCode('sms');
    if (first !== second) {
      const old = await api.call('POST', '/auth/phone/verify-otp', { token, body: { code: first } });
      assert.equal(old.body.code, 'CODE_INCORRECT');
    }
    const ok = await api.call('POST', '/auth/phone/verify-otp', { token, body: { code: second } });
    assert.equal(ok.status, 200);
  });

  test('resend without a pending code asks for a number first', async () => {
    const { token } = await member();
    const res = await api.call('POST', '/auth/phone/resend-otp', { token });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'NO_PENDING_CODE');
  });

  test('an SMS provider failure is reported, leaves nothing behind and can be retried at once', async () => {
    const { token, id } = await member();
    const phone = freshPhone();
    failNext.sms = new AppError(503, "We couldn't send the SMS right now. Please try again in a few minutes.", { code: 'SMS_UNAVAILABLE' });
    const res = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone } });
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'SMS_UNAVAILABLE');
    assert.match(res.body.message, /couldn't send the SMS/);
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM verifications WHERE user_id = $1 AND verification_type = 'phone'", [id]);
    assert.equal(rows[0].n, 0);
    const retry = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone } });
    assert.equal(retry.status, 200);
  });

  test('a number the provider rejects is reported on the phone field', async () => {
    const { token } = await member();
    failNext.sms = new AppError(422, "We couldn't send an SMS to this number.", { code: 'PHONE_REJECTED', errors: { phone: 'This number cannot receive SMS.' } });
    const res = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: freshPhone() } });
    assert.equal(res.status, 422);
    assert.equal(res.body.code, 'PHONE_REJECTED');
  });

  test('simultaneous requests send only one code', async () => {
    const { token } = await member();
    const phone = freshPhone();
    const results = await Promise.all([1, 2, 3, 4].map(() => api.call('POST', '/auth/phone/send-otp', { token, body: { phone } })));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 429, 429, 429]);
    assert.equal(outbox.length, 1);
  });

  test('repeated requests stop after five codes in an hour', async () => {
    const { token, id } = await member();
    const phone = freshPhone();
    for (let i = 0; i < 5; i++) {
      const res = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone } });
      assert.equal(res.status, 200, `send ${i + 1}`);
      await ageCodes(id, 61);
    }
    const sixth = await api.call('POST', '/auth/phone/send-otp', { token, body: { phone } });
    assert.equal(sixth.status, 429);
    assert.equal(sixth.body.code, 'SEND_LIMIT');
  });

  test('a code works only once', async () => {
    const { token } = await member();
    await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: freshPhone() } });
    const code = lastCode('sms');
    assert.equal((await api.call('POST', '/auth/phone/verify-otp', { token, body: { code } })).status, 200);
    const again = await api.call('POST', '/auth/phone/verify-otp', { token, body: { code } });
    assert.equal(again.status, 409);
  });

  test("another account's verified number cannot be claimed", async () => {
    const a = await member();
    const phone = freshPhone();
    await api.call('POST', '/auth/phone/send-otp', { token: a.token, body: { phone } });
    await api.call('POST', '/auth/phone/verify-otp', { token: a.token, body: { code: lastCode('sms') } });

    const b = await member();
    const res = await api.call('POST', '/auth/phone/send-otp', { token: b.token, body: { phone } });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'DESTINATION_TAKEN');
  });

  test('requires sign-in', async () => {
    const res = await api.call('POST', '/auth/phone/send-otp', { body: { phone: '0911223344' } });
    assert.equal(res.status, 401);
  });
});

describe('email verification', () => {
  test('sends the HTML and plain-text email with the code', async () => {
    const { token } = await member();
    const res = await api.call('POST', '/auth/email/send-otp', { token, body: { email: '  New.Address@Example.COM ' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.verification.pending.destination, 'new.address@example.com');
    const mail = outbox.at(-1);
    assert.equal(mail.channel, 'email');
    assert.equal(mail.to, 'new.address@example.com');
    assert.equal(mail.subject, 'Verify Your Online Friendship Community Account');
    const code = lastCode('email');
    assert.match(mail.text, new RegExp(`Your verification code: ${code}`));
    assert.match(mail.text, /This code expires in 5 minutes\./);
    assert.match(mail.text, /If you did not request this verification, please ignore this email\./);
    assert.ok(mail.html.includes(code) && mail.html.startsWith('<!DOCTYPE html>'));
  });

  test('rejects invalid email addresses', async () => {
    const { token } = await member();
    for (const email of ['plainaddress', 'a@b', '@example.com', 'two@@example.com', '', 'x'.repeat(250) + '@example.com']) {
      const res = await api.call('POST', '/auth/email/send-otp', { token, body: { email } });
      assert.equal(res.status, 422, email);
      assert.ok(res.body.errors.email);
    }
    assert.equal(outbox.length, 0);
  });

  test('incorrect, expired and resent codes behave like SMS codes', async () => {
    const { token, id } = await member();
    await api.call('POST', '/auth/email/send-otp', { token, body: { email: `change.${Date.now()}@example.com` } });
    const code = lastCode('email');
    const wrong = await api.call('POST', '/auth/email/verify-otp', { token, body: { code: wrongCode(code) } });
    assert.equal(wrong.body.code, 'CODE_INCORRECT');

    await ageCodes(id, 5 * 60 + 1);
    const expired = await api.call('POST', '/auth/email/verify-otp', { token, body: { code } });
    assert.equal(expired.body.code, 'CODE_EXPIRED');

    const resent = await api.call('POST', '/auth/email/resend-otp', { token });
    assert.equal(resent.status, 200);
    const ok = await api.call('POST', '/auth/email/verify-otp', { token, body: { code: lastCode('email') } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.emailVerified, true);
  });

  test('a delivery failure is reported and nothing is marked verified', async () => {
    const { token, id } = await member();
    const email = `fail.${Date.now()}@example.com`;
    failNext.email = new AppError(503, "We couldn't send the email right now. Please try again in a few minutes.", { code: 'EMAIL_UNAVAILABLE' });
    const res = await api.call('POST', '/auth/email/send-otp', { token, body: { email } });
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'EMAIL_UNAVAILABLE');
    const { rows } = await pool.query('SELECT email FROM users WHERE id = $1', [id]);
    assert.notEqual(rows[0].email, email);
  });

  test('sending a code does not verify the address; only the code does', async () => {
    const { token, id } = await member();
    const email = `pending.${Date.now()}@example.com`;
    await api.call('POST', '/auth/email/send-otp', { token, body: { email } });
    const before = await pool.query('SELECT email, email_verified FROM users WHERE id = $1', [id]);
    assert.notEqual(before.rows[0].email, email);
    await api.call('POST', '/auth/email/verify-otp', { token, body: { code: lastCode('email') } });
    const afterRow = await pool.query('SELECT email, email_verified, email_verified_at FROM users WHERE id = $1', [id]);
    assert.equal(afterRow.rows[0].email, email);
    assert.equal(afterRow.rows[0].email_verified, true);
    assert.ok(afterRow.rows[0].email_verified_at);
  });

  test('repeated requests are limited (cooldown, then hourly cap)', async () => {
    const { token, id } = await member();
    const email = `repeat.${Date.now()}@example.com`;
    assert.equal((await api.call('POST', '/auth/email/send-otp', { token, body: { email } })).status, 200);
    const second = await api.call('POST', '/auth/email/send-otp', { token, body: { email } });
    assert.equal(second.body.code, 'RESEND_COOLDOWN');
    // The sign-up code was email code 1 this hour and the send above was 2; three more reach the cap of 5.
    for (let i = 0; i < 3; i++) {
      await ageCodes(id, 61);
      assert.equal((await api.call('POST', '/auth/email/resend-otp', { token })).status, 200);
    }
    await ageCodes(id, 61);
    const capped = await api.call('POST', '/auth/email/resend-otp', { token });
    assert.equal(capped.body.code, 'SEND_LIMIT');
  });

  test('re-verifying an address that is already verified is refused', async () => {
    const { token, contact } = await member();
    const res = await api.call('POST', '/auth/email/send-otp', { token, body: { email: contact } });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'ALREADY_VERIFIED');
  });
});

describe('phone and email together', () => {
  const statusOf = async (token) => (await api.call('GET', '/auth/verification-status', { token })).body;
  const verifyPhone = async (token) => {
    await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: freshPhone() } });
    return api.call('POST', '/auth/phone/verify-otp', { token, body: { code: lastCode('sms') } });
  };

  test('phone verified, email not (account registered with a phone number)', async () => {
    const phone = freshPhone();
    const { body } = await api.call('POST', '/auth/register', { body: newMember({ contact: phone }) });
    assert.equal(outbox.at(-1).channel, 'sms', 'the sign-up code goes by SMS');
    const ok = await api.call('POST', '/auth/verify', { token: body.token, body: { code: lastCode('sms') } });
    assert.equal(ok.body.user.status, 'awaiting_payment');
    const s = await statusOf(body.token);
    assert.equal(s.phone.verified, true);
    assert.equal(s.email.verified, false);
    assert.equal(s.email.value, null);
    const { rows } = await pool.query('SELECT phone_verified, email_verified, contact_verified_at FROM users WHERE id = $1', [body.user.id]);
    assert.deepEqual([rows[0].phone_verified, rows[0].email_verified, Boolean(rows[0].contact_verified_at)], [true, false, true]);
  });

  test('email verified, phone not', async () => {
    const { token, id } = await member();
    const s = await statusOf(token);
    assert.equal(s.email.verified, true);
    assert.equal(s.phone.verified, false);
    assert.deepEqual(s.settings, { expiryMinutes: 5, resendSeconds: 60, maxAttempts: 5 });
    const { rows } = await pool.query('SELECT phone_verified, email_verified FROM users WHERE id = $1', [id]);
    assert.deepEqual([rows[0].phone_verified, rows[0].email_verified], [false, true]);
  });

  test('both verified, stored independently in PostgreSQL', async () => {
    const { token, id } = await member();
    const res = await verifyPhone(token);
    assert.equal(res.status, 200);
    assert.equal(res.body.user.phoneVerified, true);
    assert.equal(res.body.user.emailVerified, true);
    const s = await statusOf(token);
    assert.equal(s.phone.verified && s.email.verified, true);
    assert.equal(s.phone.pending, null);
    const { rows } = await pool.query('SELECT phone_verified_at, email_verified_at FROM users WHERE id = $1', [id]);
    assert.ok(rows[0].phone_verified_at && rows[0].email_verified_at);
    const audit = await pool.query("SELECT action FROM audit_logs WHERE actor_id = $1 AND action LIKE 'account.%verified' ORDER BY id", [id]);
    assert.deepEqual(audit.rows.map((r) => r.action), ['account.email_verified', 'account.contact_verified', 'account.phone_verified']);
  });

  test('the phone and email challenges are separate', async () => {
    const { token } = await member();
    await api.call('POST', '/auth/phone/send-otp', { token, body: { phone: freshPhone() } });
    const smsCode = lastCode('sms');
    await api.call('POST', '/auth/email/send-otp', { token, body: { email: `sep.${Date.now()}@example.com` } });
    const emailCode = lastCode('email');
    if (smsCode !== emailCode) {
      const cross = await api.call('POST', '/auth/email/verify-otp', { token, body: { code: smsCode } });
      assert.equal(cross.body.code, 'CODE_INCORRECT');
    }
    assert.equal((await api.call('POST', '/auth/phone/verify-otp', { token, body: { code: smsCode } })).status, 200);
    const s = await statusOf(token);
    assert.equal(s.phone.verified, true);
    assert.ok(s.email.pending, 'the email code is still pending');
  });

  test('if the sign-up code cannot be delivered, no account is created', async () => {
    const m = newMember({ contact: freshPhone() });
    failNext.sms = new AppError(503, "We couldn't send the SMS right now.", { code: 'SMS_UNAVAILABLE' });
    const res = await api.call('POST', '/auth/register', { body: m });
    assert.equal(res.status, 503);
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM users WHERE username = $1', [m.username]);
    assert.equal(rows[0].n, 0);
    assert.equal((await api.call('POST', '/auth/register', { body: m })).status, 201, 'the same details work on retry');
  });
});
