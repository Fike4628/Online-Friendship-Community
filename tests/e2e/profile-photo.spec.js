import { test, expect } from '@playwright/test';
import { memberViaApi, signInWithToken } from './api.js';
import { tagged } from './helpers.js';

// A tiny valid PNG; the server crops and re-encodes it to a 400×400 WebP.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const avatarImg = /\/api\/uploads\/avatars\/[0-9a-f-]+\.webp$/;

test('a member adds a profile photo from Edit profile and it shows on their posts', async ({ page }) => {
  const m = await memberViaApi('ph', 'Photo Tester');
  const text = tagged('Post with my new photo');
  await m.call('POST', '/posts', { body: text, visibility: 'public' });
  await signInWithToken(page, m.token);

  await page.goto('/app/profile');
  await page.getByRole('button', { name: 'Edit profile' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=file]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  await expect(dialog.getByRole('img', { name: 'Photo Tester' })).toHaveAttribute('src', avatarImg);
  await expect(dialog.getByRole('button', { name: 'Remove' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // Profile header and the post's author avatar both use the photo.
  await expect(page.getByRole('img', { name: 'Photo Tester' }).first()).toHaveAttribute('src', avatarImg);
  await page.goto('/app');
  const post = page.locator('article').filter({ hasText: text });
  await expect(post.getByRole('img', { name: 'Photo Tester' })).toHaveAttribute('src', avatarImg);
  // The image itself loads.
  const src = await post.getByRole('img', { name: 'Photo Tester' }).getAttribute('src');
  expect((await page.request.get(src)).status()).toBe(200);
});

test('legal pages are published', async ({ page }) => {
  for (const [path, title] of [['/terms', 'Terms of Service'], ['/privacy', 'Privacy Policy'], ['/refund-policy', 'Refund Policy']]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByText('being prepared')).toHaveCount(0);
  }
  await expect(page.getByText(/one-time payment of 100 ETB/)).toBeVisible();
});
