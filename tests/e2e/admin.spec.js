import { test, expect } from '@playwright/test';
import { login, memberViaApi, promote, signInWithToken } from './api.js';
import { RUN } from './helpers.js';

test.describe.configure({ mode: 'serial' });

let adminUser;
let mod;
let member;
let spammer;

test.beforeAll(async () => {
  adminUser = await memberViaApi('adm', 'Admin Tester');
  mod = await memberViaApi('mod', 'Moderator Tester');
  member = await memberViaApi('mem', 'Member Tester');
  spammer = await memberViaApi('spam', 'Spammy Account');
  promote(adminUser.username, 'admin');
  promote(mod.username, 'moderator');
  // A reported post for the moderation queue.
  const { body } = await spammer.call('POST', '/posts', { body: `Cheap followers here ${RUN}`, visibility: 'public' });
  await member.call('POST', '/reports', { targetType: 'post', targetId: body.post.id, reason: 'spam', details: 'Selling followers' });
});

test('ordinary members cannot open the admin dashboard', async ({ page }) => {
  await signInWithToken(page, member.token);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/app$/);
  await page.goto('/admin/payments');
  await expect(page).toHaveURL(/\/app$/);
});

test('an administrator signs in, sees the overview and manages members', async ({ page }) => {
  await login(page, adminUser.email, adminUser.password);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Open reports')).toBeVisible();
  await expect(page.getByText('Membership revenue')).toBeVisible();

  await page.getByRole('navigation', { name: 'Administration' }).getByRole('link', { name: 'Members' }).first().click();
  await page.getByRole('searchbox').fill(spammer.username);
  await page.getByRole('searchbox').press('Enter');
  await expect(page).toHaveURL(new RegExp(`q=${spammer.username}`));
  await page.getByRole('link', { name: /Spammy Account/ }).click();
  await expect(page.getByRole('heading', { name: 'Spammy Account' })).toBeVisible();
  await expect(page.getByText('Membership payments')).toBeVisible();
  await expect(page.getByText('confirmed').first()).toBeVisible();

  await page.getByRole('button', { name: 'Suspend' }).click();
  const dialog = page.getByRole('dialog', { name: /Suspend Spammy Account/ });
  await dialog.getByLabel('Reason').fill('Selling followers (rule 4)');
  await dialog.getByRole('button', { name: 'Suspend account' }).click();
  await expect(page.getByText('Account suspended.')).toBeVisible();
  await expect(page.getByText('Selling followers (rule 4)')).toBeVisible();
});

test('the suspended member is signed out at once', async ({ page }) => {
  await signInWithToken(page, spammer.token);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login/);
});

test('a moderator handles a report but cannot see admin-only pages', async ({ page }) => {
  await login(page, mod.email, mod.password);
  await expect(page).toHaveURL(/\/admin$/);
  const nav = page.getByRole('navigation', { name: 'Administration' }).first();
  await expect(nav.getByRole('link', { name: 'Payments' })).toHaveCount(0);
  await page.goto('/admin/audit');
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto('/admin/reports?status=open');
  const card = page.getByRole('listitem').filter({ hasText: `Cheap followers here ${RUN}` });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Review' }).click();
  const dialog = page.getByRole('dialog', { name: /Review report/ });
  await expect(dialog.getByText('Suspend the member')).toHaveCount(0); // admins only
  await dialog.getByLabel(/Remove the content/).check();
  await dialog.getByLabel('Note (optional)').fill('Spam is not allowed.');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Report resolved. The reporter was told.')).toBeVisible();
});

test('rules and announcements published by an admin appear for everyone', async ({ page }) => {
  await login(page, adminUser.email, adminUser.password);
  await page.goto('/admin/rules');
  await page.getByRole('button', { name: 'Add' }).nth(1).click();
  const ruleDialog = page.getByRole('dialog', { name: 'Add a rule' });
  await ruleDialog.getByLabel('Title').fill(`Be kind ${RUN}`);
  await ruleDialog.getByLabel('Text').fill('Kindness first, always.');
  await ruleDialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Rule added.')).toBeVisible();

  await page.goto('/admin/announcements');
  await page.getByRole('button', { name: 'New announcement' }).click();
  const a = page.getByRole('dialog', { name: 'New announcement' });
  await a.getByLabel('Title').fill(`Welcome week ${RUN}`);
  await a.getByLabel('Text').fill('Join our first community events!');
  await a.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Announcement published.')).toBeVisible();

  await page.goto('/admin/audit');
  await expect(page.getByText('rule.created').first()).toBeVisible();
  await expect(page.getByText('user.suspended').first()).toBeVisible();

  const visitor = await page.context().browser().newPage();
  await visitor.goto('/rules');
  await expect(visitor.getByText(`Be kind ${RUN}`)).toBeVisible();
  await signInWithToken(visitor, member.token);
  await visitor.goto('/app');
  await expect(visitor.getByText(`Welcome week ${RUN}`)).toBeVisible();
  await visitor.close();

  // Clean up the test rule so the public page keeps the real rules.
  await page.goto('/admin/rules');
  await page.getByRole('button', { name: `Delete Be kind ${RUN}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Deleted.')).toBeVisible();
});
