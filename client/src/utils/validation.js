const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Ethiopian mobile numbers: +2519XXXXXXXX / +2517XXXXXXXX or 09XXXXXXXX / 07XXXXXXXX
const PHONE = /^(\+251|0)[79]\d{8}$/;
const USERNAME = /^[a-zA-Z0-9_]{3,20}$/;

export const isEmail = (v) => EMAIL.test(v.trim());
export const isPhone = (v) => PHONE.test(v.replace(/[\s-]/g, ''));

export function validateRegistration(values) {
  const errors = {};
  if (!values.fullName.trim() || values.fullName.trim().length < 2) {
    errors.fullName = 'Please enter your full name.';
  }
  if (!USERNAME.test(values.username)) {
    errors.username = 'Use 3–20 letters, numbers or underscores.';
  }
  if (!isEmail(values.contact) && !isPhone(values.contact)) {
    errors.contact = 'Enter a valid email address or Ethiopian phone number.';
  }
  const pw = passwordStrength(values.password);
  if (pw.score < 3) {
    errors.password = 'Use at least 8 characters with letters and numbers.';
  }
  if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  if (!values.acceptTerms) {
    errors.acceptTerms = 'You need to accept the terms and privacy policy.';
  }
  return errors;
}

export function validateLogin(values) {
  const errors = {};
  if (!values.contact.trim()) errors.contact = 'Enter your email or phone number.';
  if (!values.password) errors.password = 'Enter your password.';
  return errors;
}

/** 0–4 score with a label, used by the password strength meter. */
export function passwordStrength(password = '') {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password) || password.length >= 12) score++;
  if (password.length < 8) score = Math.min(score, 1);
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];
  return { score, label: labels[score] };
}
