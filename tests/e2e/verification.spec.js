import { test, expect } from '@playwright/test';
import { signUpThroughUi, uniqueMember } from './helpers.js';

// The e2e API runs with mock delivery and DEV_FIXED_OTP=123456 (see playwright.config.js).
const phoneNumber = () => `09${String(Date.now()).slice(-8)}`;

test('a member verifies a phone number; the sign-up email is already verified', async ({ page }) => {
  await signUpThroughUi(page, uniqueMember());
  await expect(page.getByRole('link', { name: /Verify your phone number/ })).toBeVisible();
  await page.getByRole('link', { name: /Verify your phone number/ }).click();
  await expect(page).toHaveURL(/\/app\/verification$/);

  const email = page.getByRole('region', { name: 'Email address' });
  const phone = page.getByRole('region', { name: 'Phone number' });
  await expect(email.getByText('Verified', { exact: true })).toBeVisible();
  await expect(phone.getByText('Not verified', { exact: true })).toBeVisible();

  // Invalid number: field error, nothing sent.
  await phone.getByLabel('Phone number', { exact: true }).fill('0811 223 344');
  await phone.getByRole('button', { name: 'Send SMS code' }).click();
  await expect(phone.getByText(/Enter an Ethiopian mobile number/)).toBeVisible();

  const number = phoneNumber();
  await phone.getByLabel('Phone number', { exact: true }).fill(number);
  await phone.getByRole('button', { name: 'Send SMS code' }).click();
  await expect(phone.getByText('Waiting for code', { exact: true })).toBeVisible();
  await expect(phone.getByText(`+251 ${number.slice(1, 4)} ${number.slice(4, 7)} ${number.slice(7)}`)).toBeVisible();
  await expect(phone.getByRole('button', { name: /Resend code in 0:5\d/ })).toBeDisabled();

  // A wrong code is rejected (submitted automatically once six digits are in).
  await phone.getByLabel('Phone number code, digit 1').fill('000000');
  await expect(phone.getByText('That code is incorrect. 4 attempts left.')).toBeVisible();

  await phone.getByLabel('Phone number code, digit 1').fill('123456');
  await expect(phone.getByText('Verified', { exact: true })).toBeVisible();

  // Stored on the server: still verified after a reload, and the home reminder is gone.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Phone number' }).getByText('Verified', { exact: true })).toBeVisible();
  await page.goto('/app');
  await expect(page.getByText('Your support balance')).toBeVisible();
  await expect(page.getByRole('link', { name: /Verify your/ })).toHaveCount(0);
});

test('mobile: verification cards stack without horizontal overflow @mobile', async ({ page }) => {
  await signUpThroughUi(page, uniqueMember());
  await page.goto('/app/verification');
  await expect(page.getByRole('region', { name: 'Phone number' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
