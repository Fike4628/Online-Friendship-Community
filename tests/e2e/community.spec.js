import { test, expect } from '@playwright/test';
import { memberViaApi, signInWithToken } from './api.js';
import { RUN } from './helpers.js';

test.describe.configure({ mode: 'serial' });

let alice;
let bob;

test.beforeAll(async () => {
  alice = await memberViaApi('alice', 'Alice Abebe');
  bob = await memberViaApi('bob', 'Bob Bekele');
});

test('friends: find a member, send a request, accept it', async ({ browser }) => {
  const a = await browser.newPage();
  await signInWithToken(a, alice.token);
  // Header search → results → profile.
  await a.goto('/app');
  await a.getByRole('searchbox', { name: /Search members/ }).fill(bob.username);
  await a.getByRole('searchbox', { name: /Search members/ }).press('Enter');
  await expect(a).toHaveURL(/\/app\/search\?q=/);
  await a.getByRole('link', { name: /Bob Bekele/ }).first().click();
  await expect(a.getByRole('heading', { name: 'Bob Bekele' })).toBeVisible();
  await a.getByRole('button', { name: 'Add friend' }).click();
  await expect(a.getByText('Friend request sent.')).toBeVisible();
  await expect(a.getByRole('button', { name: 'Cancel request' })).toBeVisible();

  const b = await browser.newPage();
  await signInWithToken(b, bob.token);
  await b.goto('/app/friends?tab=incoming');
  // The badge on Friends shows the pending request.
  await expect(b.getByRole('tab', { name: /Requests 1/ })).toBeVisible();
  await b.getByRole('button', { name: 'Accept' }).click();
  await expect(b.getByText('You and Alice Abebe are now friends.')).toBeVisible();
  await b.getByRole('tab', { name: /Friends/ }).click();
  await expect(b.getByRole('link', { name: /Alice Abebe/ })).toBeVisible();

  await a.goto('/app/notifications');
  await expect(a.getByText('Bob Bekele accepted your friend request.')).toBeVisible();
  await a.close();
  await b.close();
});

test('messages: friends chat privately; the other side sees it', async ({ browser }) => {
  const b = await browser.newPage();
  await signInWithToken(b, bob.token);
  await b.goto(`/app/members/${alice.username}`);
  await b.getByRole('button', { name: 'Message' }).click();
  await expect(b).toHaveURL(/\/app\/messages\/[0-9a-f-]{36}$/);
  await b.getByLabel('Message', { exact: true }).fill(`Hi Alice! ${RUN}`);
  await b.getByRole('button', { name: 'Send message' }).click();
  await expect(b.getByRole('paragraph').filter({ hasText: `Hi Alice! ${RUN}` })).toBeVisible();

  const a = await browser.newPage();
  await signInWithToken(a, alice.token);
  await a.goto('/app');
  await expect(a.getByRole('link', { name: /Messages, 1 unread/ })).toBeVisible();
  await a.getByRole('link', { name: /Messages, 1 unread/ }).click();
  await a.getByRole('link', { name: /Bob Bekele/ }).click();
  await expect(a.getByRole('paragraph').filter({ hasText: `Hi Alice! ${RUN}` })).toBeVisible();
  await a.getByLabel('Message', { exact: true }).fill('Hello Bob 👋');
  await a.getByLabel('Message', { exact: true }).press('Enter');
  // Bob's open thread picks the reply up by polling.
  await expect(b.getByRole('paragraph').filter({ hasText: 'Hello Bob 👋' })).toBeVisible({ timeout: 15_000 });
  await a.close();
  await b.close();
});

test('groups: create, join, post, manage', async ({ browser }) => {
  const a = await browser.newPage();
  await signInWithToken(a, alice.token);
  await a.goto('/app/groups');
  await a.getByRole('button', { name: 'Create group' }).first().click();
  const dialog = a.getByRole('dialog', { name: 'Create a group' });
  await dialog.getByLabel('Group name').fill(`Readers ${RUN}`);
  await dialog.getByLabel('Description').fill('We share books we love.');
  await dialog.getByLabel('Category').selectOption('Learning');
  await dialog.getByRole('button', { name: 'Create group' }).click();
  await expect(a.getByRole('heading', { name: `Readers ${RUN}` })).toBeVisible();
  await expect(a.getByText('You own this group')).toBeVisible();
  const groupUrl = a.url();

  const b = await browser.newPage();
  await signInWithToken(b, bob.token);
  await b.goto(groupUrl);
  await expect(b.getByText('Join to see the discussion')).toBeVisible();
  await b.getByRole('button', { name: 'Join group' }).click();
  await expect(b.getByText(`Welcome to Readers ${RUN}!`)).toBeVisible();
  await b.getByRole('button', { name: 'Write a post' }).click();
  const editor = b.getByRole('dialog', { name: 'Create post' });
  await expect(editor.getByText(`Posting in Readers ${RUN}`)).toBeVisible();
  await editor.getByLabel('Post text').fill(`My favourite book ${RUN}`);
  await editor.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(b.getByRole('article').filter({ hasText: `My favourite book ${RUN}` })).toBeVisible();

  // The owner sees the post and the new member, and can make them an admin.
  await a.reload();
  await expect(a.getByRole('article').filter({ hasText: `My favourite book ${RUN}` })).toBeVisible();
  await a.getByRole('tab', { name: 'Members' }).click();
  await a.getByRole('button', { name: 'Make admin' }).click();
  await expect(a.getByText('Bob Bekele is now a group admin.')).toBeVisible();
  await a.close();
  await b.close();
});

test('events: create, join, see the link, cancel', async ({ browser }) => {
  const a = await browser.newPage();
  await signInWithToken(a, alice.token);
  await a.goto('/app/events');
  await a.getByRole('button', { name: 'Create event' }).first().click();
  const dialog = a.getByRole('dialog', { name: 'Create an event' });
  await dialog.getByLabel('Title').fill(`Online meetup ${RUN}`);
  const start = new Date(Date.now() + 3 * 86400_000);
  const local = new Date(start.getTime() - start.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  await dialog.getByLabel('Starts').fill(local);
  await dialog.getByLabel('Online link').fill('https://meet.example.com/ofc');
  await dialog.getByRole('button', { name: 'Create event' }).click();
  await expect(a.getByRole('heading', { name: `Online meetup ${RUN}` })).toBeVisible();
  const eventUrl = a.url();

  const b = await browser.newPage();
  await signInWithToken(b, bob.token);
  await b.goto(eventUrl);
  await expect(b.getByText('Online — the link appears when you join.')).toBeVisible();
  await b.getByRole('button', { name: 'Join event' }).click();
  await expect(b.getByRole('link', { name: 'Join online' })).toHaveAttribute('href', 'https://meet.example.com/ofc');
  await expect(b.getByRole('main').getByRole('link', { name: /Bob Bekele @/ })).toBeVisible(); // listed under "Who's going"

  await a.reload();
  await a.getByRole('button', { name: 'Cancel event' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Cancel event' }).click();
  await expect(a.getByText('This event was cancelled by the organiser.')).toBeVisible();
  await b.goto('/app/notifications');
  await expect(b.getByText(`Online meetup ${RUN} was cancelled by the organiser.`)).toBeVisible();
  await a.close();
  await b.close();
});

test('saved posts, reports, settings and explore', async ({ page }) => {
  await bob.call('POST', '/posts', { body: `Worth keeping ${RUN}`, visibility: 'public' });
  await signInWithToken(page, alice.token);
  await page.goto('/app');
  const post = page.getByRole('article').filter({ hasText: `Worth keeping ${RUN}` });
  await post.getByRole('button', { name: 'Post options' }).click();
  await page.getByRole('menuitem', { name: 'Save post' }).click();
  await expect(page.getByText('Saved. Find it under Saved posts.')).toBeVisible();
  await page.goto('/app/saved');
  await expect(page.getByRole('article').filter({ hasText: `Worth keeping ${RUN}` })).toBeVisible();

  // Report it.
  await page.getByRole('button', { name: 'Post options' }).first().click();
  await page.getByRole('menuitem', { name: 'Report post' }).click();
  const report = page.getByRole('dialog', { name: 'Report this post' });
  await report.getByLabel('Spam or advertising').check();
  await report.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Our moderators will review your report.')).toBeVisible();

  // Settings: privacy is saved to the server.
  await page.goto('/app/settings?tab=privacy');
  await page.getByLabel('Friends only').check();
  await expect(page.getByText('Privacy updated.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Friends only')).toBeChecked();

  // Explore shows real sections.
  await page.goto('/app/explore');
  await expect(page.getByRole('heading', { name: 'Upcoming events', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Groups', exact: true })).toBeVisible();
});

test('help: visitors can contact support; members see their requests', async ({ page }) => {
  await page.goto('/contact');
  await page.getByLabel('Your name').fill('Visitor Test');
  await page.getByLabel('Email or phone').fill('visitor@example.com');
  await page.getByLabel('Topic').selectOption('payment');
  await page.getByLabel('Subject').fill(`Payment question ${RUN}`);
  await page.getByRole('textbox', { name: 'Message' }).fill('Can I pay with Telebirr?');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('Message sent')).toBeVisible();

  await signInWithToken(page, bob.token);
  await page.goto('/app/help');
  await page.getByLabel('Subject').fill(`Account help ${RUN}`);
  await page.getByRole('textbox', { name: 'Message' }).fill('How do I change my username?');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('Message sent')).toBeVisible();
  await expect(page.getByText(`Account help ${RUN}`)).toBeVisible();
});

test('all member pages load without errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signInWithToken(page, alice.token);
  for (const [path, heading] of [
    ['/app/explore', 'Explore'], ['/app/friends', 'Friends'], ['/app/messages', 'Messages'], ['/app/groups', 'Groups'],
    ['/app/events', 'Events'], ['/app/saved', 'Saved posts'], ['/app/profile', 'Alice Abebe'], ['/app/notifications', 'Notifications'],
    ['/app/settings', 'Settings'], ['/app/help', 'Help & support'], ['/app/search', 'Search'], ['/app/no-such-page', 'Page not found'],
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, exact: true }).first(), path).toBeVisible();
    await expect(page.getByText('Coming soon')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
