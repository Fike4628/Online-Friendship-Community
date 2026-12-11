import nodemailer from 'nodemailer';
import { AppError } from '../../utils/AppError.js';

/**
 * Email over SMTP (Gmail with an app password, or a transactional provider's SMTP relay).
 * A successful send means the mail server accepted the message, not that it reached the inbox.
 */
export function createSmtpProvider({ host, port, secure, user, password, from, fromName, tls, log = console.error }) {
  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    // Without TLS from the start, insist on STARTTLS: credentials and codes never travel in plain text.
    requireTLS: !secure,
    auth: user ? { user, pass: password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    tls,
  });

  return {
    name: 'smtp',
    transport,
    async send({ to, subject, text, html }) {
      try {
        const info = await transport.sendMail({ from: { name: fromName, address: from }, to, subject, text, html });
        if (info.rejected?.length) throw Object.assign(new Error('recipient rejected'), { responseCode: 550 });
        return { messageId: info.messageId ?? null };
      } catch (err) {
        // Log the SMTP failure type, never the recipient, the message or the credentials.
        log(`[email] SMTP send failed: ${JSON.stringify({ code: err.code ?? null, responseCode: err.responseCode ?? null, command: err.command ?? null })}`);
        if (err.responseCode >= 550 && err.responseCode <= 553 && err.command !== 'AUTH') {
          throw new AppError(422, "We couldn't send an email to this address. Check it and try again.", {
            code: 'EMAIL_REJECTED',
            errors: { email: 'This address cannot receive email.' },
          });
        }
        throw new AppError(503, "We couldn't send the email right now. Please try again in a few minutes.", { code: 'EMAIL_UNAVAILABLE' });
      }
    },
  };
}
