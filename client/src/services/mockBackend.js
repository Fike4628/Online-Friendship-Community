/**
 * In-browser stand-in for the auth & payment API, used while
 * VITE_USE_MOCK_API=true. Development only: it keeps accounts in
 * localStorage and must never ship to production.
 */
import { ApiError } from './api';
import { MEMBERSHIP_FEE, CURRENCY } from '../utils/format';

const KEY = 'ofc.mock.db';
export const MOCK_OTP = '123456';
const delay = (ms = 500) => new Promise((r) => setTimeout(r, ms));

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? { users: [], payments: [] };
  } catch {
    return { users: [], payments: [] };
  }
}
const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));

async function hash(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const publicUser = ({ passwordHash, ...user }) => user;
const tokenFor = (user) => `mock.${user.id}`;
function userFromToken(db, token) {
  const user = db.users.find((u) => tokenFor(u) === token);
  if (!user) throw new ApiError('Your session has expired. Please sign in again.', 401);
  return user;
}
const normalize = (contact) => contact.trim().toLowerCase().replace(/[\s-]/g, '');

export const mockBackend = {
  async checkUsername(username) {
    await delay(300);
    const taken = ['admin', 'moderator', 'support'].includes(username.toLowerCase()) ||
      load().users.some((u) => u.username.toLowerCase() === username.toLowerCase());
    return { available: !taken };
  },

  async register({ fullName, username, contact, password }) {
    await delay();
    const db = load();
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      throw new ApiError('Please fix the highlighted fields.', 409, { username: 'This username is already taken.' });
    }
    if (db.users.some((u) => u.contact === normalize(contact))) {
      throw new ApiError('Please fix the highlighted fields.', 409, { contact: 'An account with this contact already exists.' });
    }
    const user = {
      id: crypto.randomUUID(),
      fullName: fullName.trim(),
      username,
      contact: normalize(contact),
      role: 'member',
      status: 'unverified',
      onboarded: false,
      createdAt: new Date().toISOString(),
      passwordHash: await hash(password),
    };
    db.users.push(user);
    save(db);
    return { token: tokenFor(user), user: publicUser(user) };
  },

  async login({ contact, password }) {
    await delay();
    const db = load();
    const user = db.users.find((u) => u.contact === normalize(contact));
    if (!user || user.passwordHash !== (await hash(password))) {
      throw new ApiError('Incorrect email/phone or password.', 401);
    }
    return { token: tokenFor(user), user: publicUser(user) };
  },

  async me(token) {
    await delay(150);
    return { user: publicUser(userFromToken(load(), token)) };
  },

  async verifyContact(token, code) {
    await delay();
    const db = load();
    const user = userFromToken(db, token);
    if (code !== MOCK_OTP) throw new ApiError('That code is incorrect. Check it and try again.', 400);
    user.status = 'awaiting_payment';
    save(db);
    return { user: publicUser(user) };
  },

  async resendCode() {
    await delay();
    return { sent: true };
  },

  async startPayment(token, { method, simulate = 'success' }) {
    await delay(700);
    const db = load();
    const user = userFromToken(db, token);
    if (user.status === 'active') throw new ApiError('Your membership is already active.', 409);
    const payment = {
      reference: `TXN${Date.now().toString().slice(-8)}`,
      userId: user.id,
      amount: MEMBERSHIP_FEE,
      currency: CURRENCY,
      method,
      status: 'pending',
      simulate,
      createdAt: new Date().toISOString(),
    };
    db.payments.push(payment);
    user.status = 'payment_pending';
    save(db);
    return { payment: { ...payment, simulate: undefined } };
  },

  /** Pending for a few seconds, then resolves the way the developer asked. */
  async getPayment(token, reference) {
    await delay(400);
    const db = load();
    const user = userFromToken(db, token);
    const payment = db.payments.find((p) => p.reference === reference && p.userId === user.id);
    if (!payment) throw new ApiError('We could not find that payment.', 404);
    if (payment.status === 'pending' && Date.now() - Date.parse(payment.createdAt) > 4000) {
      payment.status = payment.simulate === 'failure' ? 'failed' : 'confirmed';
      payment.confirmedAt = new Date().toISOString();
      user.status = payment.status === 'confirmed' ? 'active' : 'awaiting_payment';
      save(db);
    }
    const { simulate, ...rest } = payment;
    return { payment: rest, user: publicUser(user) };
  },

  async completeOnboarding(token, profile) {
    await delay();
    const db = load();
    const user = userFromToken(db, token);
    Object.assign(user, { profile, onboarded: true });
    save(db);
    return { user: publicUser(user) };
  },
};
