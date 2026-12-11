/**
 * Development stand-in for a real payment provider. It never moves money.
 * A payment stays pending for a few seconds, then succeeds or fails
 * according to the `simulate` option chosen on the payment screen.
 * env.js refuses to start in production with this provider.
 */
const SETTLE_AFTER_MS = Number(process.env.SANDBOX_SETTLE_MS ?? 4000);

export const sandboxProvider = {
  name: 'sandbox',

  async initialize(payment, { simulate = 'success' } = {}) {
    return { providerReference: `sandbox_${simulate === 'failure' ? 'fail' : 'ok'}_${payment.reference}`, checkoutUrl: null };
  },

  /** Ask the provider for the real outcome. Returns 'pending' | 'confirmed' | 'failed'. */
  async verify(payment) {
    if (Date.now() - payment.created_at.getTime() < SETTLE_AFTER_MS) return { status: 'pending' };
    return payment.provider_reference?.startsWith('sandbox_fail')
      ? { status: 'failed', reason: 'Simulated failure' }
      : { status: 'confirmed', amount: payment.amount, currency: payment.currency.trim() };
  },
};
