const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^(?:\+251|251|0)([79]\d{8})$/;

/** Classify and normalise an email or Ethiopian mobile number. Returns null if neither. */
export function parseContact(raw = '') {
  const value = String(raw).trim();
  if (EMAIL.test(value)) return { channel: 'email', value: value.toLowerCase() };
  const phone = value.replace(/[\s-]/g, '').match(PHONE);
  if (phone) return { channel: 'phone', value: `+251${phone[1]}` };
  return null;
}

export function maskContact(channel, value) {
  if (channel === 'email') {
    const [name, domain] = value.split('@');
    return `${name.slice(0, 2)}•••@${domain}`;
  }
  return `${value.slice(0, 5)}•••${value.slice(-2)}`;
}
