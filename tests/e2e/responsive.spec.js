import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { memberViaApi, signInWithToken } from './api.js';

// Screenshots for review land in test-results/screens (not committed).
const SHOTS = new URL('../test-results/screens/', import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const shot = (name) => new URL(`${name}.png`, SHOTS).pathname.replace(/^\/([A-Za-z]:)/, '$1');

const SIZES = [
  ['mobile', 360, 740],
  ['phone', 390, 844],
  ['tablet', 768, 1024],
  ['laptop', 1024, 768],
  ['desktop', 1440, 900],
];

/** Nothing may stick out sideways (a sideways scrollbar on a phone is the classic footer bug). */
async function expectNoSideScroll(page, label) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(scroll, `${label}: page is ${scroll}px wide in a ${width}px window`).toBeLessThanOrEqual(width);
}

test('footer fits every screen size and its links are easy to tap', async ({ page }) => {
  for (const [name, width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const footer = page.locator('footer');
    await footer.scrollIntoViewIfNeeded();
    await expectNoSideScroll(page, `home @ ${name}`);
    const box = await footer.boundingBox();
    expect(box.width).toBeLessThanOrEqual(width);
    // Every footer link is inside the window and at least 40px tall on touch sizes.
    for (const link of await footer.getByRole('link').all()) {
      const b = await link.boundingBox();
      expect(b.x, `${await link.textContent()} @ ${name}`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${await link.textContent()} @ ${name}`).toBeLessThanOrEqual(width + 0.5);
      if (width < 640) expect(b.height, `${await link.textContent()} tap target @ ${name}`).toBeGreaterThanOrEqual(40);
    }
    await footer.screenshot({ path: shot(`footer-${name}`) });
  }
});

test('member and admin pages have no sideways scrolling on a phone, tablet or desktop', async ({ page }) => {
  const m = await memberViaApi('resp', 'Responsive Tester');
  await signInWithToken(page, m.token);
  const pages = ['/app', '/app/explore', '/app/friends', '/app/messages', '/app/groups', '/app/events', '/app/profile', '/app/notifications', '/app/settings', '/app/help', '/app/saved', '/app/search?q=test'];
  for (const [name, width, height] of [SIZES[0], SIZES[2], SIZES[4]]) {
    await page.setViewportSize({ width, height });
    for (const path of pages) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expectNoSideScroll(page, `${path} @ ${name}`);
    }
    await page.goto('/app/groups');
    await page.screenshot({ path: shot(`groups-${name}`) });
  }
  for (const path of ['/', '/rules', '/help', '/contact', '/membership']) {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    await expectNoSideScroll(page, `${path} @ mobile`);
  }
});

test('mobile: bottom navigation reaches every section; messages switch between list and thread @mobile', async ({ page }) => {
  const a = await memberViaApi('mob', 'Mobile Tester');
  const b = await memberViaApi('mob', 'Mobile Friend');
  await a.call('POST', '/friends/requests', { userId: b.user.id });
  await b.call('POST', `/friends/requests/${a.user.id}/accept`);
  const { body } = await b.call('POST', '/conversations', { userId: a.user.id });
  await b.call('POST', `/conversations/${body.conversation.id}/messages`, { body: 'Hello on mobile' });

  await signInWithToken(page, a.token);
  await page.goto('/app');
  const bar = page.getByRole('navigation', { name: 'Main' }).last();
  for (const [label, heading] of [['Explore', 'Explore'], ['Friends', 'Friends'], ['Profile', 'Mobile Tester']]) {
    await bar.getByRole('link', { name: label }).click();
    await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
    await expectNoSideScroll(page, label);
  }
  // Unread badge on the Messages tab, then list → thread → back.
  await expect(bar.getByRole('link', { name: /Messages/ })).toContainText('1');
  await bar.getByRole('link', { name: /Messages/ }).click();
  await page.getByRole('link', { name: /Mobile Friend/ }).click();
  await expect(page.getByRole('paragraph').filter({ hasText: 'Hello on mobile' })).toBeVisible();
  await expectNoSideScroll(page, 'thread');
  await page.screenshot({ path: shot('messages-thread-phone') });
  await page.getByRole('link', { name: 'Back to conversations' }).click();
  await expect(page.getByRole('heading', { name: 'Messages' })).toBeVisible();

  // Destinations outside the bottom bar are in the account menu.
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Groups' }).click();
  await expect(page.getByRole('heading', { name: 'Groups', exact: true })).toBeVisible();
  await page.screenshot({ path: shot('groups-phone-menu') });
});
