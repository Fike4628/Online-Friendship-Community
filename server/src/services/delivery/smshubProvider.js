import { AppError } from '../../utils/AppError.js';

/*
 * SMSHub Ethiopia (https://smshub.et/docs).
 *   POST https://api.smshub.et/api/sms
 *   Authorization: Bearer sk_live_...
 *   { "msisdn": "+2519XXXXXXXX", "text": "..." }
 * Success: HTTP 200 { status: "success", data: { message_id, message_status: "queued", ... } }
 * Error:   { status: "error", error_type, message, request_id }
 * "queued" means SMSHub accepted and paid for the message, not that the phone received it.
 */

// Errors that mean the number itself cannot receive the SMS: the user can fix them.
const NUMBER_ERRORS = new Set(['invalid_msisdn', 'fake_number', 'carrier_rejected']);
// Temporary provider-side failures. SMSHub refunds these, so one retry cannot double-charge.
const RETRYABLE_STATUS = new Set([502, 503]);

const unavailable = () =>
  new AppError(503, "We couldn't send the SMS right now. Please try again in a few minutes.", { code: 'SMS_UNAVAILABLE' });

/** Logs what an operator needs (error type, SMSHub request id), never the number, text or key. */
function logFailure(log, details) {
  log(`[sms] SMSHub send failed: ${JSON.stringify(details)}`);
}

export function createSmshubProvider({ apiUrl, apiKey, timeoutMs = 10_000, retryDelayMs = 1000, fetchImpl = fetch, log = console.error }) {
  async function attempt(msisdn, text) {
    let res;
    try {
      res = await fetchImpl(apiUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ msisdn, text }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      // Not retried: after a timeout the message may already have been accepted.
      return { failure: { reason: err.name === 'TimeoutError' ? 'timeout' : 'network_error' } };
    }
    let body = null;
    try {
      body = await res.json();
    } catch {
      // Non-JSON reply (e.g. a proxy error page).
    }
    if (res.ok && body?.status === 'success') return { messageId: body.data?.message_id ?? null };
    return { failure: { httpStatus: res.status, errorType: body?.error_type ?? null, requestId: body?.request_id ?? null }, retry: RETRYABLE_STATUS.has(res.status) };
  }

  return {
    name: 'smshub',
    async send({ to, text }) {
      let result = await attempt(to, text);
      if (result.retry) {
        await new Promise((r) => setTimeout(r, retryDelayMs));
        result = await attempt(to, text);
      }
      if (!result.failure) return { messageId: result.messageId };

      logFailure(log, result.failure);
      if (NUMBER_ERRORS.has(result.failure.errorType)) {
        throw new AppError(422, "We couldn't send an SMS to this number. Check that it is an active Ethiopian mobile number.", {
          code: 'PHONE_REJECTED',
          errors: { phone: 'This number cannot receive SMS.' },
        });
      }
      // Account problems (no credits, key, KYC, daily limit), rate limits and outages all look the same to the user.
      throw unavailable();
    },
  };
}
