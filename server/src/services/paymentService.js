import { randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { paymentModel } from '../models/paymentModel.js';
import { userModel } from '../models/userModel.js';
import { recordAudit } from '../models/auditModel.js';
import { getPaymentProvider } from './payments/index.js';
import { AppError } from '../utils/AppError.js';
import { publicPayment, publicUser } from '../utils/serialize.js';

const newReference = () => `OFC-${randomBytes(5).toString('hex').toUpperCase()}`;

/** What the payment page shows: fee, provider, and for manual payments the accounts to pay to. */
export function membershipPlan() {
  const manual = env.paymentProvider === 'manual';
  return {
    name: 'One-time membership',
    amount: env.membershipFee,
    currency: 'ETB',
    recurring: false,
    provider: env.paymentProvider,
    ...(manual ? { accountName: env.paymentAccountName, accounts: env.paymentAccounts } : {}),
  };
}

export async function startMembershipPayment(user, { method, simulate, transactionId, payerName, payerAccount }, ip) {
  if (user.status === 'active') throw new AppError(409, 'Your membership is already active.', { code: 'ALREADY_ACTIVE' });
  if (user.status === 'unverified') throw new AppError(403, 'Verify your contact before paying.', { code: 'NOT_VERIFIED' });

  // Reuse a payment that is still in progress instead of charging twice.
  const existing = await paymentModel.findPendingForUser(user.id);
  if (existing) return { payment: publicPayment(existing) };

  const provider = getPaymentProvider();
  if (provider.manual) {
    if (!env.paymentAccounts.some((a) => a.method === method)) {
      throw new AppError(422, 'Choose CBE or telebirr.', { code: 'VALIDATION_FAILED', errors: { method: 'Choose how you paid.' } });
    }
    if (!transactionId || !payerName) {
      throw new AppError(422, 'Enter the transaction ID and the name of the sender.', {
        code: 'VALIDATION_FAILED',
        errors: { ...(!transactionId ? { transactionId: 'Enter the transaction ID from your receipt or SMS.' } : {}), ...(!payerName ? { payerName: 'Enter the name the money was sent from.' } : {}) },
      });
    }
  }
  const payment = await withTransaction(async (tx) => {
    // The amount always comes from server configuration, never from the client.
    const created = await paymentModel
      .create(
        {
          reference: newReference(), userId: user.id, amount: env.membershipFee, method, provider: provider.name,
          ...(provider.manual ? { providerReference: transactionId, payerName, payerAccount: payerAccount || null } : {}),
        },
        tx,
      )
      .catch((err) => {
        if (err.code === '23505' && err.constraint === 'membership_payments_manual_txn') {
          throw new AppError(409, 'This transaction ID has already been submitted.', { code: 'TRANSACTION_USED', errors: { transactionId: 'Already submitted. Check the ID on your receipt.' } });
        }
        throw err;
      });
    await userModel.setStatus(user.id, 'payment_pending', tx);
    await recordAudit({ actorId: user.id, action: provider.manual ? 'payment.submitted' : 'payment.started', resourceType: 'membership_payment', resourceId: created.reference, details: { amount: created.amount, method, ...(provider.manual ? { transactionId } : {}) }, ip }, tx);
    return created;
  });

  const { providerReference, checkoutUrl } = await provider.initialize(payment, { simulate });
  const updated = await paymentModel.setProviderReference(payment.id, providerReference);
  return { payment: publicPayment(updated), checkoutUrl };
}

/** The member's latest payment, so the status page works after signing in again. */
export async function latestMembershipPayment(user) {
  const payment = await paymentModel.latestForUser(user.id);
  if (!payment) throw new AppError(404, 'You have not started a payment yet.', { code: 'PAYMENT_NOT_FOUND' });
  return getMembershipPayment(user, payment.reference);
}

/**
 * Returns the payment, first asking the provider for the outcome while it is pending.
 * Confirmation is decided by the server's own check with the provider, never by the client.
 */
export async function getMembershipPayment(user, reference) {
  const payment = await paymentModel.findByReferenceForUser(reference, user.id);
  if (!payment) throw new AppError(404, 'We could not find that payment.', { code: 'PAYMENT_NOT_FOUND' });
  if (payment.status !== 'pending') {
    return { payment: publicPayment(payment), user: publicUser(await userModel.findById(user.id)) };
  }

  const result = await getPaymentProvider().verify(payment);
  if (result.status === 'pending') {
    return { payment: publicPayment(payment), user: publicUser(user) };
  }

  return withTransaction(async (tx) => {
    const locked = await paymentModel.lockById(payment.id, tx);
    if (locked.status !== 'pending') {
      return { payment: publicPayment(locked), user: publicUser(await userModel.findById(user.id, tx)) };
    }
    let status = result.status;
    let failureReason = result.reason ?? null;
    if (status === 'confirmed' && (result.amount !== locked.amount || result.currency !== locked.currency.trim())) {
      status = 'failed';
      failureReason = `Provider reported ${result.amount} ${result.currency}, expected ${locked.amount} ${locked.currency.trim()}`;
    }
    const settled = await paymentModel.settle(locked.id, { status, failureReason }, tx);
    const updatedUser = await userModel.setStatus(user.id, status === 'confirmed' ? 'active' : 'awaiting_payment', tx);
    await recordAudit(
      { actorId: null, action: status === 'confirmed' ? 'payment.confirmed' : 'payment.failed', resourceType: 'membership_payment', resourceId: settled.reference, result: status, details: { userId: user.id, amount: settled.amount, reason: failureReason } },
      tx,
    );
    return { payment: publicPayment(settled), user: publicUser(updatedUser) };
  });
}
