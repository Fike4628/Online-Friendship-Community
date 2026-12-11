import { env } from '../../config/env.js';
import { sandboxProvider } from './sandboxProvider.js';
import { manualProvider } from './manualProvider.js';

// Each provider implements initialize() and verify(). "manual" = bank/telebirr transfer approved by an admin.
const providers = { sandbox: sandboxProvider, manual: manualProvider };

export function getPaymentProvider() {
  const provider = providers[env.paymentProvider];
  if (!provider) throw new Error(`Unknown PAYMENT_PROVIDER "${env.paymentProvider}"`);
  return provider;
}
