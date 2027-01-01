import { test, expect, type Page } from '@playwright/test';
import { stand, world } from './forum-world';
import { shoot, watch } from './helpers';

// Build 84 (docs/database-use.md, "Pages Vercel saves"): the home, the forum and the Workshop come without the game's entries, which
// the browser asks for once, and an address that isn't there is drawn for that visit.
const FW = '/g/fortunes-weave';
const results = (page: Page) => page.getByRole('region', { name: 'Search results' });

/** Holds the entries back till told, and counts the asks. */
async function hold(page: Page) {
  const asked = { n: 0, fail: false, go: () => {} };
  const told = new Promise<void>((done) => { asked.go = done; });
  await page.route('**/api/entries/**', async (route) => {
    asked.n++;
    if (asked.fail) return route.fulfill({ status: 503, body: '{}' });
    await told;
    return route.fallback();
  });
  return asked;
}

test('the home is there before its entries: guides hold their places, and a search waits and then answers', async ({ page }) => {
  const errors = watch(page), entries = await hold(page);
  await page.goto(FW);
  const guide = page.getByRole('region', { name: /^New to/ });
  await expect(guide.locator('.shimmer')).toHaveCount(3);
  const before = await guide.boundingBox();
  await page.getByRole('searchbox').first().fill('sword');
  await expect(results(page)).toBeVisible();
  await expect(results(page).getByRole('link')).toHaveCount(0);
  await shoot(page, 'whole-game-home-waiting');
  entries.go();
  await expect(results(page).getByRole('link').first()).toBeVisible();
  await expect(guide.locator('.shimmer')).toHaveCount(0);
  // Nothing below it moves.
  expect(Math.abs((await guide.boundingBox())!.height - before!.height)).toBeLessThanOrEqual(6);
  expect(errors).toEqual([]);
});

test('the forum’s posts don’t wait for the entries, and one fetch does for the home, the forum and the Workshop', async ({ page }) => {
  const entries = await hold(page);
  await page.goto(`${FW}/forum`);
  await expect(page.getByRole('list', { name: 'Chats' }).locator('a[href*="chat=post:"]').first()).toBeVisible();
  entries.go();
  await page.locator('header a[href$="/workshop"]').click();
  await expect(page).toHaveURL(/\/workshop/);
  await expect(page.getByText('In the app').first()).toBeVisible();
  expect(entries.n).toBeLessThanOrEqual(1);
});

test('a Workshop chat in the forum doesn’t wait either: its name has a place, and comes without moving a row', async ({ page }) => {
  const errors = watch(page), w = await world(), entries = await hold(page);
  await stand(page, w);
  await page.goto(`${FW}/forum`);
  const chat = page.locator(`[data-chat-window="card:${w.card}"]`), rows = page.getByRole('list', { name: 'Chats' }).locator(':scope > li');
  await expect(chat.locator('h3 .shimmer')).toBeVisible();
  const places = () => rows.evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().y + scrollY)));
  const before = await places();
  await shoot(page, 'whole-game-forum-waiting');
  entries.go();
  await expect(chat.locator('h3')).toHaveText('Eshmel');
  expect(await places()).toEqual(before);
  expect(errors).toEqual([]);
});

test('entries that can’t be had are said so, and Try again brings them', async ({ page }) => {
  const entries = await hold(page);
  entries.fail = true; entries.go();
  await page.goto(`${FW}/workshop`);
  const again = page.getByRole('button', { name: 'Try again' });
  await expect(again).toBeVisible();
  expect(entries.n).toBeGreaterThanOrEqual(2);
  entries.fail = false;
  await again.click();
  await expect(again).toHaveCount(0);
  await expect(page.getByText('In the app').first()).toBeVisible();
});

test('an address that isn’t there says so, and a Page drawn for the visit is the Page', async ({ page }) => {
  await page.goto(`${FW}/no-such-page`);
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  await expect(page).toHaveURL(new RegExp(`${FW}/no-such-page$`));
  const errors = watch(page);
  await page.goto(`${FW}/units/-`);
  await expect(page.getByRole('searchbox', { name: 'Search Units' })).toBeVisible();
  await page.goto(`${FW}/-/-`);
  await expect(page.getByRole('searchbox').first()).toBeVisible();
  expect(errors).toEqual([]);
});
