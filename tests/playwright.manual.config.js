import base from './playwright.config.js';

// Bank / telebirr transfers approved by an administrator. Same ports and TEST database as the
// main suite (run them one after the other), but the API uses the manual payment provider.
// The accounts here are test values; the real ones live only in server/.env.
export default {
  ...base,
  testIgnore: undefined,
  testMatch: /manual-payment\.spec\.js/,
  webServer: [
    {
      ...base.webServer[0],
      env: {
        ...base.webServer[0].env,
        PAYMENT_PROVIDER: 'manual',
        PAYMENT_ACCOUNT_NAME: 'Test Account Holder',
        PAYMENT_CBE_ACCOUNT: '1000000000001',
        PAYMENT_TELEBIRR_NUMBER: '0900000001',
      },
    },
    base.webServer[1],
  ],
};
