import { app } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { migrate } from '../src/utils/migrate.js';
import { rm } from 'node:fs/promises';
import { env } from '../src/config/env.js';

/** Start the app on a random port and return a small JSON client for it. */
export async function startApi() {
  await migrate({ log: () => {} });
  await pool.query('TRUNCATE users, verifications, membership_payments, profiles, audit_logs RESTART IDENTITY CASCADE');
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  // `body` is sent as JSON, or as multipart when it is a FormData.
  const call = async (method, path, { body, token } = {}) => {
    const form = body instanceof FormData;
    const res = await fetch(base + path, {
      method,
      headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
  };
  return {
    call,
    origin: base.replace(/\/api$/, ''),
    async stop() {
      server.close();
      await pool.end();
      await rm(env.uploadDir, { recursive: true, force: true });
    },
  };
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let n = 0;
export function newMember(overrides = {}) {
  n += 1;
  return {
    fullName: 'Test Member',
    username: `member_${n}_${Date.now() % 100000}`,
    contact: `member${n}.${Date.now()}@example.com`,
    password: 'Friends2026',
    acceptTerms: true,
    ...overrides,
  };
}

/** A member activated through the normal flow: register → verify → sandbox payment confirmed by the server. */
export async function activeMember(api, overrides = {}) {
  const m = newMember(overrides);
  const { body } = await api.call('POST', '/auth/register', { body: m });
  const token = body.token;
  await api.call('POST', '/auth/verify', { token, body: { code: '123456' } });
  const { body: pay } = await api.call('POST', '/payments/membership', { token, body: { method: 'card' } });
  for (let i = 0; i < 20; i++) {
    await wait(100);
    const { body: st } = await api.call('GET', `/payments/${pay.payment.reference}`, { token });
    if (st.payment.status === 'confirmed') return { token, user: st.user };
  }
  throw new Error('payment was not confirmed');
}

/** An active member who has also finished onboarding (so other members can find them). */
export async function onboardedMember(api, overrides = {}, profile = {}) {
  const m = await activeMember(api, overrides);
  const { body } = await api.call('POST', '/profile/onboarding', {
    token: m.token,
    body: { bio: 'Hello there', interests: ['Music'], privacy: 'community', ...profile },
  });
  return { token: m.token, user: body.user };
}
