import { test, expect } from '@playwright/test';
import { call, promote, signInWithToken } from './api.js';
import { uniqueMember } from './helpers.js';

// Runs with playwright.manual.config.js (PAYMENT_PROVIDER=manual).

/** Registered and verified through the API; the next step is paying. */
async function verifiedMember(prefix) {
  const m = uniqueMember(prefix);
  const reg = await call('POST', '/auth/register', { body: { fullName: m.fullName, username: m.username, contact: m.email, password: m.password, acceptTerms: true } });
  expect(reg.status).toBe(201);
  await call('POST', '/auth/verify', { token: reg.body.token, body: { code: '123456' } });
  return { ...m, token: reg.body.token };
}

async function adminToken() {
  const a = await verifiedMember('pa');
  promote(a.username, 'admin');
  const { body } = await call('POST', '/auth/login', { body: { contact: a.email, password: a.password } });
  return body.token;
}

async function payByTransfer(page, member, transactionId) {
  await signInWithToken(page, member.token);
  await page.goto('/membership/payment');
  await expect(page.getByText('Test Account Holder').first()).toBeVisible();
  await expect(page.getByTestId('pay-to-number')).toHaveText('1000000000001');
  await page.getByLabel('telebirr').check();
  await expect(page.getByTestId('pay-to-number')).toHaveText('0900000001');
  await page.getByLabel('Transaction ID').fill(transactionId);
  await page.getByLabel('Sender name').fill('Selam Sender');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting for admin approval' })).toBeVisible();
  await expect(page.getByText(transactionId)).toBeVisible();
}

test('a transfer is approved by an administrator before the member enters the community', async ({ page, browser }) => {
  const member = await verifiedMember('pm');
  const txn = `CHK${Date.now()}`;
  await payByTransfer(page, member, txn);

  // Waiting for approval: the community stays closed.
  await page.goto('/app');
  await expect(page).toHaveURL(/\/membership\/status/);
  await expect(page.getByRole('heading', { name: 'Waiting for admin approval' })).toBeVisible();

  const adminPage = await (await browser.newContext()).newPage();
  await signInWithToken(adminPage, await adminToken());
  await adminPage.goto('/admin/payments?status=pending');
  await adminPage.getByRole('button', { name: `Approve payment ${txn}` }).click();
  await adminPage.getByRole('button', { name: 'Approve and activate' }).click();
  await expect(adminPage.getByText(/can now enter the community/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Membership activated!' })).toBeVisible();
  await page.getByRole('button', { name: 'Set up my profile' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
});

test('a rejected transfer shows the reason and can be submitted again', async ({ page, browser }) => {
  const member = await verifiedMember('pr');
  const txn = `FT${Date.now()}`;
  await payByTransfer(page, member, txn);

  const adminPage = await (await browser.newContext()).newPage();
  await signInWithToken(adminPage, await adminToken());
  await adminPage.goto('/admin/payments?status=pending');
  await adminPage.getByRole('button', { name: `Reject payment ${txn}` }).click();
  await adminPage.getByLabel('Reason').fill('No transfer with this ID arrived.');
  await adminPage.getByRole('button', { name: 'Reject payment', exact: true }).click();
  await expect(adminPage.getByText('Payment rejected.', { exact: false })).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Payment was not approved' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('No transfer with this ID arrived.')).toBeVisible();
  await page.getByRole('link', { name: 'Submit again' }).click();
  await expect(page).toHaveURL(/\/membership\/payment$/);
  await expect(page.getByText('Your last payment was not approved')).toBeVisible();
});
