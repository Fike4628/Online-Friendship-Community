import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, newMember, wait } from './helpers.js';
import { pool } from '../src/config/db.js';

let api;
before(async () => (api = await startApi()));
after(async () => api.stop());

describe('registration', () => {
  test('rejects invalid input with field errors', async () => {
    const res = await api.call('POST', '/auth/register', { body: { fullName: 'A', username: 'x', contact: 'nope', password: 'short', acceptTerms: false } });
    assert.equal(res.status, 422);
    assert.deepEqual(Object.keys(res.body.errors).sort(), ['acceptTerms', 'contact', 'fullName', 'password', 'username']);
  });

  test('creates an unverified account and never returns the password hash', async () => {
    const res = await api.call('POST', '/auth/register', { body: newMember() });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.status, 'unverified');
    assert.equal(res.body.user.role, 'member');
    assert.equal(JSON.stringify(res.body).includes('password'), false);
  });

  test('normalises Ethiopian phone numbers and blocks duplicates in any format', async () => {
    const first = await api.call('POST', '/auth/register', { body: newMember({ contact: '0911 223 344' }) });
    assert.equal(first.body.user.contact, '+251911223344');
    const dup = await api.call('POST', '/auth/register', { body: newMember({ contact: '+251911223344' }) });
    assert.equal(dup.status, 409);
    assert.ok(dup.body.errors.contact);
  });

  test('reports username availability, case-insensitively, and reserves staff names', async () => {
    const m = newMember();
    await api.call('POST', '/auth/register', { body: m });
    assert.equal((await api.call('GET', `/auth/username-available?u=${m.username.toUpperCase()}`)).body.available, false);
    assert.equal((await api.call('GET', '/auth/username-available?u=Admin')).body.available, false);
    assert.equal((await api.call('GET', '/auth/username-available?u=free_name_123')).body.available, true);
  });
});

describe('login', () => {
  test('accepts the right password and rejects a wrong one with the same message as an unknown account', async () => {
    const m = newMember();
    await api.call('POST', '/auth/register', { body: m });
    const ok = await api.call('POST', '/auth/login', { body: { contact: m.contact.toUpperCase(), password: m.password } });
    assert.equal(ok.status, 200);
    const wrong = await api.call('POST', '/auth/login', { body: { contact: m.contact, password: 'Wrong12345' } });
    const unknown = await api.call('POST', '/auth/login', { body: { contact: 'nobody@example.com', password: 'Wrong12345' } });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.message, unknown.body.message);
  });

  test('rejects missing and forged tokens', async () => {
    assert.equal((await api.call('GET', '/auth/me')).status, 401);
    assert.equal((await api.call('GET', '/auth/me', { token: 'abc.def.ghi' })).status, 401);
  });
});

describe('contact verification', () => {
  test('blocks payment before verification', async () => {
    const { body } = await api.call('POST', '/auth/register', { body: newMember() });
    const res = await api.call('POST', '/payments/membership', { token: body.token, body: { method: 'card' } });
    assert.equal(res.status, 403);
  });

  test('rejects wrong codes and locks after five attempts', async () => {
    const { body } = await api.call('POST', '/auth/register', { body: newMember() });
    for (let i = 0; i < 5; i++) {
      const res = await api.call('POST', '/auth/verify', { token: body.token, body: { code: '000000' } });
      assert.equal(res.body.code, 'CODE_INCORRECT');
    }
    const locked = await api.call('POST', '/auth/verify', { token: body.token, body: { code: '123456' } });
    assert.equal(locked.status, 429);
  });

  test('enforces the resend cooldown', async () => {
    const { body } = await api.call('POST', '/auth/register', { body: newMember() });
    const res = await api.call('POST', '/auth/verify/resend', { token: body.token });
    assert.equal(res.status, 429);
    assert.equal(res.body.code, 'RESEND_COOLDOWN');
  });

  test('the correct code moves the account to awaiting_payment, once', async () => {
    const { body } = await api.call('POST', '/auth/register', { body: newMember() });
    const ok = await api.call('POST', '/auth/verify', { token: body.token, body: { code: '123456' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.status, 'awaiting_payment');
    const again = await api.call('POST', '/auth/verify', { token: body.token, body: { code: '123456' } });
    assert.equal(again.status, 409);
  });
});

async function verifiedMember() {
  const { body } = await api.call('POST', '/auth/register', { body: newMember() });
  await api.call('POST', '/auth/verify', { token: body.token, body: { code: '123456' } });
  return body.token;
}

describe('membership payment', () => {
  test('charges the configured 100 ETB whatever the client sends, and confirms after provider verification', async () => {
    const token = await verifiedMember();
    const start = await api.call('POST', '/payments/membership', { token, body: { method: 'mobile_money', amount: 1 } });
    assert.equal(start.status, 201);
    assert.equal(start.body.payment.amount, 100);
    assert.equal(start.body.payment.currency, 'ETB');
    assert.equal(start.body.payment.status, 'pending');

    // Starting again while pending returns the same payment instead of a second charge.
    const again = await api.call('POST', '/payments/membership', { token, body: { method: 'card' } });
    assert.equal(again.body.payment.reference, start.body.payment.reference);

    const ref = start.body.payment.reference;
    assert.equal((await api.call('GET', `/payments/${ref}`, { token })).body.payment.status, 'pending');
    await wait(400);
    const done = await api.call('GET', `/payments/${ref}`, { token });
    assert.equal(done.body.payment.status, 'confirmed');
    assert.equal(done.body.user.status, 'active');
    assert.ok(done.body.payment.confirmedAt);

    // Paying again after activation is refused.
    assert.equal((await api.call('POST', '/payments/membership', { token, body: { method: 'card' } })).status, 403);
  });

  test("members can't see each other's payments", async () => {
    const owner = await verifiedMember();
    const other = await verifiedMember();
    const { body } = await api.call('POST', '/payments/membership', { token: owner, body: { method: 'bank' } });
    const res = await api.call('GET', `/payments/${body.payment.reference}`, { token: other });
    assert.equal(res.status, 404);
  });

  test('a failed payment returns the account to awaiting_payment so the member can retry', async () => {
    const token = await verifiedMember();
    const { body } = await api.call('POST', '/payments/membership', { token, body: { method: 'card', simulate: 'failure' } });
    await wait(400);
    const res = await api.call('GET', `/payments/${body.payment.reference}`, { token });
    assert.equal(res.body.payment.status, 'failed');
    assert.equal(res.body.user.status, 'awaiting_payment');
    const retry = await api.call('POST', '/payments/membership', { token, body: { method: 'card' } });
    assert.equal(retry.status, 201);
    assert.notEqual(retry.body.payment.reference, body.payment.reference);
  });
});

describe('onboarding', () => {
  test('is only available to active members and saves the profile', async () => {
    const token = await verifiedMember();
    const early = await api.call('POST', '/profile/onboarding', { token, body: { bio: 'Hi' } });
    assert.equal(early.status, 403);

    const { body } = await api.call('POST', '/payments/membership', { token, body: { method: 'card' } });
    await wait(400);
    await api.call('GET', `/payments/${body.payment.reference}`, { token });

    const res = await api.call('POST', '/profile/onboarding', { token, body: { bio: 'Hiking and books', interests: ['Reading', 'Travel'], privacy: 'community' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.onboarded, true);
    const { rows } = await pool.query('SELECT bio, interests, visibility FROM profiles p JOIN users u ON u.id = p.user_id WHERE u.id = $1', [res.body.user.id]);
    assert.deepEqual(rows[0], { bio: 'Hiking and books', interests: ['Reading', 'Travel'], visibility: 'community' });
  });
});

describe('database safeguards', () => {
  test('a confirmed payment cannot be edited or un-confirmed', async () => {
    const { rows } = await pool.query("SELECT id FROM membership_payments WHERE status = 'confirmed' LIMIT 1");
    assert.ok(rows[0], 'expected a confirmed payment from earlier tests');
    await assert.rejects(pool.query('UPDATE membership_payments SET amount = 1 WHERE id = $1', [rows[0].id]), /audited correction/);
    await assert.rejects(pool.query("UPDATE membership_payments SET status = 'failed' WHERE id = $1", [rows[0].id]), /audited correction/);
  });

  test('the audit log is append-only and records the flow', async () => {
    const { rows } = await pool.query('SELECT action, count(*)::int AS n FROM audit_logs GROUP BY action');
    const actions = Object.fromEntries(rows.map((r) => [r.action, r.n]));
    for (const a of ['account.registered', 'account.contact_verified', 'payment.started', 'payment.confirmed', 'payment.failed']) {
      assert.ok(actions[a] > 0, `missing audit entries for ${a}`);
    }
    await assert.rejects(pool.query('DELETE FROM audit_logs'), /append-only/);
    await assert.rejects(pool.query("UPDATE audit_logs SET action = 'x'"), /append-only/);
  });
});
