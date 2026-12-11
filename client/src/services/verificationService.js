import { request } from './api';

/** Phone and email verification (REST API only). */
export const verificationService = {
  status: (token) => request('/auth/verification-status', { token }),
  send: (token, type, value) =>
    request(`/auth/${type}/send-otp`, {
      method: 'POST',
      token,
      body: type === 'phone' ? { phone: value, countryCode: '+251' } : { email: value },
    }),
  resend: (token, type) => request(`/auth/${type}/resend-otp`, { method: 'POST', token }),
  verify: (token, type, code) => request(`/auth/${type}/verify-otp`, { method: 'POST', token, body: { code } }),
};
