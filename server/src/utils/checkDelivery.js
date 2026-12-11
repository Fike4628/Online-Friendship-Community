/**
 * Checks the real SMS and email providers with your .env credentials.
 *
 *   npm run check:sms -- 0911234567          SMSHub test endpoint: checks key, account and number; sends nothing, costs nothing
 *   npm run check:sms -- 0911234567 --send   sends one real SMS with a sample code (costs 1-2 credits)
 *   npm run check:email -- you@example.com   logs in to the SMTP server and sends the real verification email
 *
 * The sample code is printed here so you can compare it with what arrives. Nothing is saved.
 */
import { randomInt } from 'node:crypto';
import { env } from '../config/env.js';
import { parseContact } from './contact.js';
import { createSmshubProvider } from '../services/delivery/smshubProvider.js';
import { createSmtpProvider } from '../services/delivery/smtpProvider.js';
import { otpEmail, otpSms } from '../services/delivery/templates.js';

const [kind, target, flag] = process.argv.slice(2);
const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
const fail = (message) => {
  console.error(`✗ ${message}`);
  process.exit(1);
};

async function checkSms() {
  if (!env.sms.apiKey) fail('SMS_API_KEY is not set in server/.env.');
  const phone = parseContact(target ?? '');
  if (phone?.channel !== 'phone') fail('Give an Ethiopian mobile number, e.g. npm run check:sms -- 0911234567');
  const live = flag === '--send';
  // SMSHub's /api/test runs every check of /api/sms without sending or charging.
  const apiUrl = live ? env.sms.apiUrl : env.sms.apiUrl.replace(/\/sms\/?$/, '/test');
  const provider = createSmshubProvider({ ...env.sms, apiUrl, log: (line) => console.error(line) });
  const text = otpSms({ code, minutes: env.otp.expiryMinutes, senderId: env.sms.senderId });
  console.log(`${live ? 'Sending a real SMS' : 'Dry run (no SMS is sent)'} to ${phone.value} via ${apiUrl}`);
  console.log(`Text (${text.length} characters + SMSHub signature): ${text}`);
  try {
    const { messageId } = await provider.send({ to: phone.value, text });
    console.log(`✓ SMSHub accepted the request${messageId ? ` (message id ${messageId})` : ''}.`);
    console.log(live ? '  Check the phone: the SMS should arrive within a minute.' : '  Run again with --send to deliver a real SMS.');
  } catch (err) {
    fail(`${err.message} (${err.code}). The line above shows SMSHub's error_type.`);
  }
}

async function checkEmail() {
  if (!env.email.host || !env.email.from) fail('SMTP_HOST and EMAIL_FROM must be set in server/.env.');
  const email = parseContact(target ?? '');
  if (email?.channel !== 'email') fail('Give an email address, e.g. npm run check:email -- you@example.com');
  const provider = createSmtpProvider({ ...env.email, log: (line) => console.error(line) });
  console.log(`Connecting to ${env.email.host}:${env.email.port} (${env.email.secure ? 'TLS' : 'STARTTLS'}) as ${env.email.user || '(no login)'}…`);
  try {
    await provider.transport.verify();
    console.log('✓ Connected and signed in.');
  } catch (err) {
    fail(`Could not connect or sign in: ${err.message}`);
  }
  try {
    await provider.send({ to: email.value, ...otpEmail({ code, minutes: env.otp.expiryMinutes }) });
    console.log(`✓ The server accepted the email for ${email.value}. Sample code in it: ${code}`);
    console.log('  Check the inbox (and the spam folder).');
  } catch (err) {
    fail(`${err.message} (${err.code})`);
  }
}

if (kind === 'sms') await checkSms();
else if (kind === 'email') await checkEmail();
else fail('Usage: node src/utils/checkDelivery.js sms <phone> [--send] | email <address>');
