import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { activeMember, newMember, startApi } from './helpers.js';
import { makeAdmin } from '../src/utils/makeAdmin.js';
import { env } from '../src/config/env.js';

// Bank / telebirr transfers: the member submits the transaction ID, an administrator approves it.
let api;
let admin;
let activeOther;
const saved = {};
const ACCOUNTS = [
  { method: 'cbe', label: 'Commercial Bank of Ethiopia (CBE)', number: '1000000000001' },
  { method: 'telebirr', label: 'telebirr', number: '0900000001' },
];

/** Registered and verified, so the next step is paying. */
async function payingMember() {
  const m = newMember();
  const { body } = await api.call('POST', '/auth/register', { body: m });
  await api.call('POST', '/auth/verify', { token: body.token, body: { code: '123456' } });
  return { ...m, token: body.token };
}

const submit = (m, body) => api.call('POST', '/payments/membership', { token: m.token, body });
const me = async (m) => (await api.call('GET', '/auth/me', { token: m.token })).body.user;
const transfer = (overrides = {}) => ({ method: 'cbe', transactionId: `FT${Date.now()}${Math.floor(Math.random() * 1000)}`, payerName: 'Test Sender', ...overrides });

before(async () => {
  api = await startApi();
  // Activate the admin with the sandbox provider, then switch to manual for the rest of the file.
  const contact = `payadmin.${Date.now()}@example.com`;
  const a = await activeMember(api, { contact });
  await makeAdmin(a.user.username, 'admin');
  const { body } = await api.call('POST', '/auth/login', { body: { contact, password: 'Friends2026' } });
  admin = { token: body.token };
  activeOther = await activeMember(api);
  for (const k of ['paymentProvider', 'paymentAccounts', 'paymentAccountName']) saved[k] = env[k];
  Object.assign(env, { paymentProvider: 'manual', paymentAccounts: ACCOUNTS, paymentAccountName: 'Account Holder' });
});

after(async () => {
  Object.assign(env, saved);
  await api.stop();
});

describe('manual membership payments', () => {
  test('the plan lists the accounts to pay to', async () => {
    const { status, body } = await api.call('GET', '/membership/plan');
    assert.equal(status, 200);
    assert.equal(body.provider, 'manual');
    assert.equal(body.accountName, 'Account Holder');
    assert.deepEqual(body.accounts.map((a) => a.number), ['1000000000001', '0900000001']);
  });

  test('transaction ID and sender name are required, and the method must be a configured account', async () => {
    const m = await payingMember();
    let res = await submit(m, { method: 'cbe' });
    assert.equal(res.status, 422);
    assert.ok(res.body.errors.transactionId);
    assert.ok(res.body.errors.payerName);
    res = await submit(m, transfer({ method: 'card' }));
    assert.equal(res.status, 422);
    assert.equal((await me(m)).status, 'awaiting_payment');
  });

  test('a submitted transfer stays pending and does not open the community', async () => {
    const m = await payingMember();
    const tx = transfer({ method: 'telebirr', transactionId: `chk${Date.now()}` });
    const { status, body } = await submit(m, tx);
    assert.equal(status, 201);
    assert.equal(body.payment.status, 'pending');
    assert.equal(body.payment.manual, true);
    assert.equal(body.payment.transactionId, tx.transactionId.toUpperCase());

    // Polling does not confirm it: only an administrator can.
    const poll = await api.call('GET', `/payments/${body.payment.reference}`, { token: m.token });
    assert.equal(poll.body.payment.status, 'pending');
    assert.equal((await me(m)).status, 'payment_pending');
    assert.equal((await api.call('GET', '/posts/feed', { token: m.token })).status, 403);

    const latest = await api.call('GET', '/payments/membership/latest', { token: m.token });
    assert.equal(latest.body.payment.reference, body.payment.reference);
  });

  test('the same transaction ID cannot be used twice', async () => {
    const tx = transfer();
    assert.equal((await submit(await payingMember(), tx)).status, 201);
    const again = await submit(await payingMember(), { ...tx, transactionId: tx.transactionId.toLowerCase() });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'TRANSACTION_USED');
  });

  test('approval by an administrator activates the membership', async () => {
    const m = await payingMember();
    const { body } = await submit(m, transfer());
    const ref = body.payment.reference;

    const list = await api.call('GET', '/admin/payments?status=pending', { token: admin.token });
    const row = list.body.items.find((p) => p.reference === ref);
    assert.equal(row.payerName, 'Test Sender');
    assert.equal(row.member.status, 'payment_pending');

    const ok = await api.call('POST', `/admin/payments/${ref}/approve`, { token: admin.token });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.payment.status, 'confirmed');
    assert.equal((await me(m)).status, 'active');
    const notes = await api.call('GET', '/notifications', { token: m.token });
    assert.equal(notes.body.notifications[0].type, 'membership_approved');
    assert.equal(notes.body.notifications[0].read, false);
    const poll = await api.call('GET', `/payments/${ref}`, { token: m.token });
    assert.equal(poll.body.payment.status, 'confirmed');
    assert.equal(poll.body.user.status, 'active');

    const twice = await api.call('POST', `/admin/payments/${ref}/approve`, { token: admin.token });
    assert.equal(twice.status, 409);
    const audit = await api.call('GET', '/admin/audit?q=payment.approved', { token: admin.token });
    assert.ok(audit.body.items.some((a) => a.resourceId === ref));
  });

  test('rejection returns the member to payment with the reason, and they can submit again', async () => {
    const m = await payingMember();
    const { body } = await submit(m, transfer());
    const ref = body.payment.reference;
    assert.equal((await api.call('POST', `/admin/payments/${ref}/reject`, { token: admin.token, body: {} })).status, 422);
    const res = await api.call('POST', `/admin/payments/${ref}/reject`, { token: admin.token, body: { reason: 'No transfer with this ID was received.' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.payment.status, 'failed');

    assert.equal((await me(m)).status, 'awaiting_payment');
    const latest = await api.call('GET', '/payments/membership/latest', { token: m.token });
    assert.equal(latest.body.payment.failureReason, 'No transfer with this ID was received.');
    // The rejected transaction ID is free again, e.g. if the member mistyped the sender.
    assert.equal((await submit(m, { ...transfer(), transactionId: body.payment.transactionId })).status, 201);
  });

  test('only administrators can approve payments', async () => {
    const m = await payingMember();
    const { body } = await submit(m, transfer());
    const ref = body.payment.reference;
    assert.equal((await api.call('POST', `/admin/payments/${ref}/approve`, { token: activeOther.token })).status, 403);
    assert.equal((await api.call('POST', `/admin/payments/${ref}/approve`, { token: m.token })).status, 403);
    assert.equal((await me(m)).status, 'payment_pending');
  });
});
