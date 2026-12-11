export const MEMBERSHIP_FEE = 100;
export const CURRENCY = 'ETB';

export function formatMoney(amount, currency = CURRENCY) {
  return `${amount.toLocaleString('en-US')} ${currency}`;
}

export function formatDateTime(value) {
  return new Date(value).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/** Partially mask an email or phone number for display (Screen 06). */
export function maskContact(contact = '') {
  if (contact.includes('@')) {
    const [name, domain] = contact.split('@');
    const visible = name.slice(0, 2);
    return `${visible}${'•'.repeat(Math.max(name.length - 2, 3))}@${domain}`;
  }
  const digits = contact.replace(/\s/g, '');
  return `${digits.slice(0, 4)}${'•'.repeat(Math.max(digits.length - 6, 3))}${digits.slice(-2)}`;
}
