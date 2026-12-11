import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createPost, postCard, signUpThroughUi, tagged, uniqueMember } from './helpers.js';

const photo = fileURLToPath(new URL('./fixtures/photo.jpg', import.meta.url));

test.describe.configure({ mode: 'serial' });

test('a new member signs up, posts, reacts, comments, edits and deletes', async ({ page }) => {
  await signUpThroughUi(page, uniqueMember());

  // Three-column layout on desktop.
  await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Community' })).toBeVisible();

  // Text post appears at the top with a success toast.
  await createPost(page, 'Hello from the end-to-end test!');
  await expect(page.getByText('Your post is live.')).toBeVisible();
  const post = postCard(page, 'Hello from the end-to-end test!');
  await expect(post).toBeVisible();
  await expect(page.getByRole('article').first()).toContainText(tagged('Hello from the end-to-end test!'));

  // Photo post: the image is uploaded, re-encoded and displayed.
  await createPost(page, 'A photo post', { photo });
  const photoPost = postCard(page, 'A photo post');
  const img = photoPost.getByRole('img', { name: /Photo 1 of 1/ });
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute('src', /\/api\/uploads\/posts\/[0-9a-f-]{36}\.webp$/);
  expect(await img.evaluate((el) => el.naturalWidth)).toBe(1200);

  // React: like, then switch to love via the picker.
  await post.getByRole('button', { name: 'Like', exact: true }).click();
  await expect(post.getByText('1 reaction')).toBeVisible();
  // Centre the post first: a scroll during the click would move it away from the mouse and close the picker.
  await post.getByRole('button', { name: 'Like', exact: true }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await post.getByRole('button', { name: 'Like', exact: true }).hover(); // opens the reaction picker
  await post.getByRole('button', { name: 'React with Love' }).click();
  await expect(post.getByRole('button', { name: 'Love', exact: true, pressed: true })).toBeVisible();
  await expect(post.getByRole('button', { name: 'React with Love', pressed: true })).toHaveCount(1);
  await expect(post.getByText('1 reaction')).toBeVisible();

  // Comment.
  await post.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(post.getByText('No comments yet')).toBeVisible();
  await post.getByLabel('Write a comment').fill('Nice to meet everyone');
  await post.getByLabel('Write a comment').press('Enter');
  await expect(post.getByText('Nice to meet everyone')).toBeVisible();
  await expect(post.getByRole('button', { name: '1 comment' })).toBeVisible();

  // Edit.
  await post.getByRole('button', { name: 'Post options' }).click();
  await page.getByRole('menuitem', { name: 'Edit post' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit post' });
  await editor.getByLabel('Post text').fill(tagged('Hello again — edited!'));
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Post updated.')).toBeVisible();
  const edited = postCard(page, 'Hello again — edited!');
  await expect(edited.getByText('· Edited', { exact: true })).toBeVisible();

  // Edits survive a reload (they were saved on the server).
  await page.reload();
  await expect(postCard(page, 'Hello again — edited!')).toBeVisible();

  // Delete with confirmation.
  await postCard(page, 'Hello again — edited!').getByRole('button', { name: 'Post options' }).click();
  await page.getByRole('menuitem', { name: 'Delete post' }).click();
  await page.getByRole('dialog', { name: 'Delete post?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Post deleted.')).toBeVisible();
  await expect(postCard(page, 'Hello again — edited!')).toHaveCount(0);
});

test('client-side upload checks reject unsupported files before sending', async ({ page }) => {
  await signUpThroughUi(page, uniqueMember());
  await page.getByRole('button', { name: /What's happening/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Create post' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(dialog.getByText(/only JPG, PNG or WebP images/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
});

test('infinite scroll loads older posts until the end, and private posts stay private', async ({ page, browser }) => {
  await signUpThroughUi(page, uniqueMember());
  const token = await page.evaluate(() => localStorage.getItem('ofc.token'));

  // 14 posts through the API, oldest first.
  for (let i = 1; i <= 14; i++) {
    const res = await page.request.post('/api/posts', { headers: { Authorization: `Bearer ${token}` }, data: { body: tagged(`Scroll post ${i}`), visibility: 'public' } });
    expect(res.status()).toBe(201);
  }
  await createPost(page, 'Only for my eyes', { audience: 'Only me' });

  await page.reload();
  await expect(postCard(page, 'Scroll post 14')).toBeVisible();
  // Keep scrolling until the end of the feed is reached.
  for (let i = 0; i < 20 && !(await page.getByText("You're all caught up!").isVisible()); i++) {
    await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(400);
  }
  await expect(page.getByText("You're all caught up!")).toBeVisible();
  await expect(postCard(page, 'Scroll post 1').first()).toBeVisible();
  const texts = await page.getByRole('article').allInnerTexts();
  const mine = texts.filter((t) => t.includes('Scroll post') && t.includes(tagged('')));
  expect(new Set(mine).size).toBe(mine.length); // no duplicates

  // Another member sees the public posts but not the private one.
  const other = await browser.newContext({ channel: 'msedge' });
  const otherPage = await other.newPage();
  await signUpThroughUi(otherPage, uniqueMember('other'));
  await expect(postCard(otherPage, 'Scroll post 14')).toBeVisible();
  await expect(postCard(otherPage, 'Only for my eyes')).toHaveCount(0);
  await other.close();
});

test('mobile: bottom navigation, single column, no horizontal overflow @mobile', async ({ page }) => {
  await signUpThroughUi(page, uniqueMember());
  await createPost(page, 'Posted from my phone');
  await expect(postCard(page, 'Posted from my phone')).toBeVisible();

  const bottomNav = page.getByRole('navigation', { name: 'Main' }).last();
  await expect(bottomNav).toBeVisible();
  await expect(bottomNav.getByRole('link')).toHaveText(['Home', 'Explore', 'Friends', 'Messages', 'Profile']);
  await expect(page.getByRole('complementary', { name: 'Community' })).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // The editor opens as a bottom sheet.
  await page.getByRole('button', { name: /What's happening/ }).click();
  const box = await page.getByRole('dialog', { name: 'Create post' }).boundingBox();
  expect(Math.round(box.y + box.height)).toBe(844);
});
