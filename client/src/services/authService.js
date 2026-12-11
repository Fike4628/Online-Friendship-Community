import { request } from './api';
import { mockBackend } from './mockBackend';

const useMock = import.meta.env.VITE_USE_MOCK_API === 'true';

/**
 * Auth, verification, payment and onboarding calls.
 * Each call has the same shape whether it hits the mock or the REST API.
 */
export const authService = {
  checkUsername: (username) =>
    useMock ? mockBackend.checkUsername(username) : request(`/auth/username-available?u=${encodeURIComponent(username)}`),
  register: (data) => (useMock ? mockBackend.register(data) : request('/auth/register', { method: 'POST', body: data })),
  login: (data) => (useMock ? mockBackend.login(data) : request('/auth/login', { method: 'POST', body: data })),
  me: (token) => (useMock ? mockBackend.me(token) : request('/auth/me', { token })),
  verifyContact: (token, code) =>
    useMock ? mockBackend.verifyContact(token, code) : request('/auth/verify', { method: 'POST', token, body: { code } }),
  resendCode: (token) =>
    useMock ? mockBackend.resendCode(token) : request('/auth/verify/resend', { method: 'POST', token }),
  startPayment: (token, data) =>
    useMock ? mockBackend.startPayment(token, data) : request('/payments/membership', { method: 'POST', token, body: data }),
  // Fee and, for bank / telebirr transfers, the accounts to pay to. Comes from the server, never hard-coded here.
  plan: () => (useMock ? Promise.resolve({ amount: 100, currency: 'ETB', provider: 'sandbox' }) : request('/membership/plan')),
  latestPayment: (token) =>
    useMock ? Promise.reject(new Error('No payment found.')) : request('/payments/membership/latest', { token }),
  getPayment: (token, reference) =>
    useMock ? mockBackend.getPayment(token, reference) : request(`/payments/${encodeURIComponent(reference)}`, { token }),
  completeOnboarding: (token, profile) =>
    useMock ? mockBackend.completeOnboarding(token, profile) : request('/profile/onboarding', { method: 'POST', token, body: profile }),
};

export const isMockApi = useMock;
