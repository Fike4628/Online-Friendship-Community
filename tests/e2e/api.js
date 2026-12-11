import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { uniqueMember } from './helpers.js';

// The end-to-end API (TEST database). Used to prepare a second member quickly; the UI flows are tested separately.
export const API = 'http://localhost:4100/api';

async function call(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** Register → verify → sandbox payment (confirmed by the server) → onboarding, all through the API. */
export async function memberViaApi(prefix = 'api', fullName = 'Bethel Tester') {
  const m = uniqueMember(prefix);
  const reg = await call('POST', '/auth/register', { body: { fullName, username: m.username, contact: m.email, password: m.password, acceptTerms: true } });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  const token = reg.body.token;
  await call('POST', '/auth/verify', { token, body: { code: '123456' } });
  const pay = await call('POST', '/payments/membership', { token, body: { method: 'card' } });
  for (let i = 0; i < 40; i++) {
    const st = await call('GET', `/payments/${pay.body.payment.reference}`, { token });
    if (st.body.payment.status === 'confirmed') break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const ob = await call('POST', '/profile/onboarding', { token, body: { bio: 'Here to make friends', interests: ['Music'], privacy: 'community' } });
  expect(ob.status).toBe(200);
  return { ...m, fullName, token, user: ob.body.user, call: (method, path, body) => call(method, path, { token, body }) };
}

/** Sign a browser page in with an existing token (the app keeps it in localStorage). */
export async function signInWithToken(page, token) {
  await page.goto('/');
  await page.evaluate((t) => localStorage.setItem('ofc.token', t), token);
}

/** Run the server's make-admin command against the TEST database. */
export function promote(login, role = 'admin') {
  execFileSync(process.execPath, ['--env-file=.env', 'src/utils/makeAdmin.js', login, role], {
    cwd: fileURLToPath(new URL('../../server', import.meta.url)),
    env: { ...process.env, NODE_ENV: 'test' },
    stdio: 'pipe',
  });
}

export async function login(page, email, password) {
  await page.goto('/login');
  await page.getByLabel('Email or phone number').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /^Sign in$/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

export { call };
