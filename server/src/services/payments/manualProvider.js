/**
 * Manual payments: the member transfers the fee to the community's CBE account or telebirr number
 * (shown on the payment page) and submits the transaction ID. Nothing is confirmed automatically:
 * an administrator checks the bank/telebirr record and approves or rejects the payment
 * (adminService.approvePayment / rejectPayment).
 */
export const manualProvider = {
  name: 'manual',
  manual: true,

  async initialize(payment) {
    return { providerReference: payment.provider_reference, checkoutUrl: null };
  },

  /** Always pending: only an administrator's review settles a manual payment. */
  async verify() {
    return { status: 'pending' };
  },
};
