import { test, expect, type Page } from '@playwright/test';
import { GAME, NAME, message, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';
import { LiveLine } from './live-line';
import { PACE } from '../src/lib/banner-pace';

// The new home (Build 37, docs/home.md, "The new home"), behind /?home=new: a plain header, find your game, and what's
// happening. Threads are stood in (forum-world.ts); builds and games are the real ones. Which rows the feed picks, and the
// switch's rules: src/lib/home-feed.test.ts.
const HOME = '/?home=new';
const phone = () => test.info().project.name === 'phone';
const bar = (page: Page) => page.locator('.top-bar:visible');
const box = (page: Page) => page.locator('[data-find-game]:visible');
const strip = (page: Page) => page.locator('.home-strip');
const feed = (page: Page) => page.locator('[data-home-feed]');
const row = (page: Page, kind: 'thread' | 'build') => feed(page).locator(`[data-feed-row="${kind}"]`);
/** A device that has been here before. */
const beenHere = (page: Page, recent: string[] = []) => page.addInitScript((g) => {
  localStorage.setItem('village:home-played', '1');
  if (g.length) localStorage.setItem('village:recent-games', JSON.stringify(g));
}, recent);
const quiet = async (page: Page) => { const w = await world(); w.rows = []; await stand(page, w); };
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('a plain bar as tall as a game’s, then the search, then the games', async ({ page }) => {
  const errors = watch(page);
  await beenHere(page);
  await stand(page, await world());
  await page.goto(HOME);
  // The logo, the search icon and the chat bubble; nothing else, and no words.
  await expect(bar(page).locator('a, button')).toHaveCount(3);
  for (const [role, name] of [['link', 'Village square'], ['button', 'Find your game'], ['button', 'Chats']] as const) await expect(bar(page).getByRole(role, { name })).toBeVisible();
  await expect(bar(page)).toHaveText('village');
  await expect(strip(page)).toBeHidden();
  await expect(page.locator('[data-game-tile]').first()).toBeVisible();
  const tall = (await bar(page).boundingBox())!.height;
  const search = (await box(page).boundingBox())!, games = (await page.locator('[data-gems]').boundingBox())!;
  expect(search.y).toBeGreaterThan(tall);
  expect(games.y).toBeGreaterThan(search.y + search.height);
  // The icon goes to the search, from anywhere down the page.
  await expect(row(page, 'thread').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 9999, behavior: 'instant' }));
  await bar(page).getByRole('button', { name: 'Find your game' }).click();
  await expect(box(page)).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await page.goto(`/g/${GAME}`);
  await expect(bar(page)).toBeVisible();
  expect((await bar(page).boundingBox())!.height).toBe(tall);
  expect(errors).toEqual([]);
});

test('your last game leads, saying Continue', async ({ page }) => {
  await beenHere(page, ['ocarina-of-time', GAME]);
  await quiet(page);
  await page.goto(HOME);
  const tiles = page.locator('[data-game-tile]');
  await expect(page.locator('[data-continue]')).toHaveCount(1);
  await expect(tiles.first()).toHaveAttribute('data-game-tile', 'ocarina-of-time');
  await tiles.first().getByRole('link', { name: /^Continue / }).click();
  await expect(page).toHaveURL(/\/g\/ocarina-of-time$/);
});

test('a search finds a game, and a miss offers Start it and Ask for it, back to this home', async ({ page }) => {
  const errors = watch(page);
  await beenHere(page);
  await quiet(page);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/wanted_count*`, (r) => json(r, 0));
  await page.goto(HOME);
  await expect(async () => {
    await box(page).fill('oot');
    await expect(page.getByRole('link', { name: /Ocarina of Time.*Open the app/ })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await box(page).fill('Elden Ring');
  const none = page.locator('[data-no-game]');
  await expect(none).toContainText('No app for “Elden Ring” yet');
  await expect(none.getByRole('link', { name: 'Start it' })).toHaveAttribute('href', '/start?name=Elden%20Ring');
  await shoot(page, 'home-new-miss');
  await none.getByRole('button', { name: 'Ask for it' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toContainText('Sign in to ask for Elden Ring');
  // Signed in, they land here again with the search filled in.
  await page.goto('/?home=new&q=Elden%20Ring');
  await expect(none).toContainText('Elden Ring');
  await expect(page).toHaveURL(/\/\?home=new$/);
  expect(errors).toEqual([]);
});

test('the feed mixes threads and builds, live, and each opens in its home', async ({ page }) => {
  const errors = watch(page), w = await world(), line = new LiveLine();
  await beenHere(page);
  await line.serve(page);
  w.rows.push(message(800060, 'Just found it!', 0, { thread_key: 'post:800001' }));
  await stand(page, w);
  await page.goto(HOME);
  await expect(row(page, 'build').first()).toBeVisible();
  const key = row(page, 'thread').filter({ hasText: 'Where do I find the second key?' });
  // Spoken in just now: first, with its dot. Its path says where it lives; the site forum's posts aren't a game's.
  await expect(feed(page).locator('[data-feed-row]').first()).toContainText('Where do I find the second key?');
  await expect(key).toContainText(`${NAME} › Help`);
  await expect(key).toContainText('2 replies');
  await expect(key.locator('[data-live-dot]')).toHaveCount(1);
  await expect(feed(page)).not.toContainText('What are you playing this week?');
  expect(await feed(page).locator('[data-feed-row]').count()).toBeLessThanOrEqual(10);
  // Who's in that forum, without counting this page among them.
  await expect.poll(() => line.topics()).toContain(`here:${GAME}`);
  for (const who of ['a', 'b']) line.arrive(GAME, who);
  await page.waitForTimeout(500);
  await expect(feed(page).locator('[data-here-now]')).toHaveCount(0);
  line.arrive(GAME, 'c');
  await expect(key.locator('[data-here-now]')).toHaveText('· 3 here now');
  // A new message moves its thread up as it's said.
  const fresh = message(800061, 'Really?', 0, { thread_key: 'post:800003' });
  w.rows.push(fresh);
  line.say(fresh);
  await expect(feed(page).locator('[data-feed-row]').first()).toContainText('Tank Eshmel actually works');
  await shoot(page, 'home-new-feed');
  await key.click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=post(:|%3A)800001`));
  await expect(page.locator('#msg-800001')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/\?home=new$/);
  const build = row(page, 'build').first(), href = (await build.getAttribute('href'))!;
  await build.click();
  // The app may give a short entry address its own form (?e=<block>.<entry>): either way, that entry.
  const [, , game, pageId, item] = href.split('/');
  await expect(page).toHaveURL(new RegExp(`/g/${game}/${pageId}.*${item.split('.').pop()}`));
  expect(errors).toEqual([]);
});

test('your games’ rows come first', async ({ page }) => {
  await beenHere(page, ['ocarina-of-time']);
  await stand(page, await world());
  await page.goto(HOME);
  await expect(feed(page).locator('[data-feed-row]').first()).toContainText('Ocarina of Time');
  await expect(row(page, 'thread').first()).toContainText(NAME);
});

test('with no threads and no builds the feed isn’t there', async ({ page }) => {
  await quiet(page);
  const asked = page.waitForResponse((r) => r.url().includes('/rest/v1/chat_messages'));
  await page.goto('/lab/home-feed');
  await asked;
  await page.waitForTimeout(800);
  await expect(feed(page)).toHaveCount(0);
  await expect(page.getByText("What's happening")).toHaveCount(0);
});

test('and with threads alone it is', async ({ page }) => {
  await stand(page, await world());
  await page.goto('/lab/home-feed');
  await expect(row(page, 'thread')).toHaveCount(2);
});

test('the animation plays once, folds away, and isn’t there on the second visit', async ({ page }) => {
  const errors = watch(page);
  await stand(page, await world());
  await page.goto(HOME);
  await expect(strip(page)).toBeVisible();
  const card = strip(page).locator('[data-banner-card]');
  await expect(card).toHaveAttribute('data-state', 'ghost');
  await expect(row(page, 'thread').first()).toBeVisible();
  await shoot(page, 'home-new-first-visit');
  await expect(card).toHaveAttribute('data-state', 'entry', { timeout: PACE.ghost + PACE.fill + PACE.solid + 5000 });
  await expect(card).toContainText('Added by');
  await expect(strip(page)).toHaveCount(0, { timeout: PACE.done + 5000 });
  await page.reload();
  await expect(row(page, 'thread').first()).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
  await shoot(page, 'home-new-second-visit');
  // Any time, from the bottom.
  await page.getByRole('button', { name: 'What is Village?' }).click();
  const what = page.getByRole('dialog', { name: 'What is Village?' });
  await expect(what.locator('[data-banner-card]')).toBeVisible();
  await shoot(page, 'home-new-what');
  await page.keyboard.press('Escape');
  await expect(what).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a visit cut short doesn’t play it again', async ({ page }) => {
  await quiet(page);
  await page.goto(HOME);
  await expect(strip(page).locator('[data-banner-card]')).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-game-tile]').first()).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
});

test('with reduced motion the strip is the finished card, still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await quiet(page);
  await page.goto(HOME);
  await expect(strip(page).locator('[data-banner-card]')).toHaveAttribute('data-state', 'entry');
});

test('the old home is unchanged at /', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('header.home-banner')).toBeVisible();
  for (const name of ['Just built', 'Built by the village', /Know a game/]) await expect(page.getByRole('heading', { name }).or(page.getByRole('link', { name })).first()).toBeAttached();
  await expect(page.locator('.home-strip')).toHaveCount(0);
  await expect(box(page)).toHaveCount(0);
  await shoot(page, 'home-old');
});

test('staff can keep the new home on, and go back', async ({ page }) => {
  await beenHere(page);
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => json(r, [{ game_id: null }]));
  await page.goto('/builders');
  await page.getByRole('button', { name: /Signed in as/ }).click();
  const on = page.getByRole('switch', { name: /New home page/ });
  await expect(on).toHaveAttribute('aria-checked', 'false');
  await on.click();
  await expect(box(page)).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$|[^/]\/$/);
  // Through a link too, not only a fresh page.
  await page.locator('[data-game-tile]').first().getByRole('link').click();
  await expect(page).toHaveURL(/\/g\//);
  await bar(page).getByRole('link', { name: 'Village square' }).click();
  await expect(box(page)).toBeVisible();
  // The copy Next kept of the first one is hidden: the icon goes to the search on screen.
  await bar(page).getByRole('button', { name: 'Find your game' }).click();
  await expect(box(page)).toBeFocused();
  await page.getByRole('button', { name: 'Old home page' }).click();
  await expect(page.locator('header.home-banner')).toBeVisible();
});

test('at 390 px the first row of the feed is on the first screen', async ({ page }) => {
  test.skip(!phone(), 'phones only');
  await page.setViewportSize({ width: 390, height: 844 });
  await stand(page, await world());
  const top = async () => { await expect(row(page, 'thread').first()).toBeVisible(); return Math.round((await feed(page).locator('[data-feed-row]').first().boundingBox())!.y); };
  await page.goto(HOME);
  await expect(strip(page).locator('[data-banner-card]')).toBeVisible();
  const first = await top();
  await page.reload();
  const second = await top();
  console.log(`first feed row at 390 px: ${first} px down on a first visit, ${second} px after`);
  expect(first).toBeLessThan(600);
  expect(second).toBeLessThan(450);
});
