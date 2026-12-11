import { expect } from '@playwright/test';

// The test database keeps posts between runs; tagging texts per run keeps lookups unambiguous.
export const RUN = Date.now().toString(36);
export const tagged = (text) => `${text} #${RUN}`;

let n = 0;
export function uniqueMember(prefix = 'e2e') {
  n += 1;
  const tag = `${Date.now().toString(36)}${n}`;
  return { fullName: `${prefix === 'e2e' ? 'Eden' : 'Selam'} Tester`, username: `${prefix}_${tag}`.slice(0, 20), email: `${prefix}.${tag}@example.com`, password: 'Friends2026!' };
}

/** Sign up through the real UI: register → verify → sandbox payment → onboarding → feed. */
export async function signUpThroughUi(page, member) {
  await page.goto('/register');
  await page.getByLabel('Full name').fill(member.fullName);
  await page.getByLabel('Username').fill(member.username);
  await page.getByLabel('Email or phone number').fill(member.email);
  await page.getByLabel('Password', { exact: true }).fill(member.password);
  await page.getByLabel('Confirm password').fill(member.password);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create Account' }).click();

  await expect(page).toHaveURL(/\/verify$/);
  await page.getByLabel('Digit 1').fill('123456'); // the inputs accept a pasted code
  await page.getByRole('button', { name: 'Verify' }).click();

  await expect(page).toHaveURL(/\/membership\/payment$/);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Continue to payment/ }).click();

  await expect(page.getByRole('heading', { name: 'Membership activated!' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Set up my profile' }).click();
  await page.getByRole('button', { name: "Let's go" }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('button', { name: 'Enter the community' }).click();
  await expect(page).toHaveURL(/\/app$/);
}

export async function createPost(page, text, { audience, photo } = {}) {
  await page.getByRole('button', { name: /What's happening/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Create post' });
  await dialog.getByLabel('Post text').fill(tagged(text));
  if (audience) await dialog.getByLabel('Who can see this post').selectOption({ label: audience });
  if (photo) await dialog.locator('input[type=file]').setInputFiles(photo);
  await dialog.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });
}

export const postCard = (page, text) => page.getByRole('article').filter({ hasText: tagged(text) });
