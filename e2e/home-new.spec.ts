import { test, expect, type Page } from '@playwright/test';
import { at, GAME, NAME, message, post, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';
import { LiveLine } from './live-line';
import { PACE } from '../src/lib/banner-pace';

// The new home (Build 37, docs/home.md, "The new home"): a plain header, find your game, and what's
// happening. Threads are stood in (forum-world.ts); builds and games are the real ones. Which rows the feed picks, and the
// switch's rules: src/lib/home-feed.test.ts.
const HOME = '/';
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

test('the usual bar, as tall as a game’s and with no path under it, then one stage: the games, then the search', async ({ page }) => {
  const errors = watch(page);
  await beenHere(page);
  await stand(page, await world());
  await page.goto(HOME);
  // The logo with the chat bubble beside it, then the search icon and Sign in.
  await expect(bar(page).locator('a, button')).toHaveCount(4);
  for (const [role, name] of [['link', 'Village square'], ['link', 'Chats'], ['button', 'Find your game'], ['button', 'Sign in']] as const) await expect(bar(page).getByRole(role, { name })).toBeVisible();
  const x = async (name: string, role: 'link' | 'button' = 'button') => (await bar(page).getByRole(role, { name }).boundingBox())!.x;
  expect(await x('Chats', 'link')).toBeLessThan(await x('Find your game') - 40);
  await expect(strip(page)).toBeHidden();
  await expect(page.locator('[data-game-tile]').first()).toBeVisible();
  const row1 = bar(page).locator('.bar-row'), tall = (await bar(page).boundingBox())!.height;
  expect((await row1.boundingBox())!.height).toBe(tall);
  const search = (await box(page).boundingBox())!, games = (await page.locator('[data-gems]').boundingBox())!;
  const stage = page.locator('.find-stage:visible'), box1 = (await stage.boundingBox())!;
  // One piece with the bar: the same ink, nothing between them.
  expect(Math.round(box1.y)).toBe(Math.round(tall));
  expect(await stage.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await bar(page).evaluate((el) => getComputedStyle(el).backgroundColor));
  expect(games.y).toBeGreaterThan(tall);
  expect(search.y).toBeGreaterThan(games.y + games.height);
  expect(search.y + search.height).toBeLessThan(box1.y + box1.height);
  // The search is the way out, in words that fit.
  const hint = stage.locator('.find-hint > span').locator('visible=true');
  await expect(hint).toHaveText(phone() ? 'Don’t see yours? Find it or ask' : 'Don’t see your game? Find it or ask for it');
  expect(await stage.locator('.find-hint').evaluate((el) => el.scrollWidth <= el.clientWidth), 'the words fit').toBe(true);
  // The icon goes to the search, from anywhere down the page.
  await expect(row(page, 'thread').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 9999, behavior: 'instant' }));
  await bar(page).getByRole('button', { name: 'Find your game' }).click();
  await expect(box(page)).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await page.goto(`/g/${GAME}`);
  await expect(bar(page)).toBeVisible();
  expect((await row1.boundingBox())!.height).toBe(tall);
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
  // Its results open under it, over the feed.
  const found = page.getByRole('link', { name: /Ocarina of Time.*Open the app/ });
  expect((await found.boundingBox())!.y).toBeGreaterThan((await box(page).boundingBox())!.y);
  expect(await found.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), 'nothing over it').toBe(true);
  await expect(page.locator('.find-hint')).toBeHidden();
  await box(page).fill('Elden Ring');
  const none = page.locator('[data-no-game]');
  await expect(none).toContainText('No app for “Elden Ring” yet');
  await expect(none.getByRole('link', { name: 'Start it' })).toHaveAttribute('href', '/start?name=Elden%20Ring');
  await shoot(page, 'home-new-miss');
  await none.getByRole('button', { name: 'Ask for it' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toContainText('Sign in to ask for Elden Ring');
  // Signed in, they land here again with the search filled in.
  await page.goto('/?q=Elden%20Ring');
  await expect(none).toContainText('Elden Ring');
  await expect(page).toHaveURL(/[^/]\/$/);
  expect(errors).toEqual([]);
});

test('at 390 px the search finds games only; what’s inside a game is found in that game', async ({ page }) => {
  test.skip(!phone(), 'phones only');
  const errors = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await beenHere(page);
  await quiet(page);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/wanted_count*`, (r) => json(r, 0));
  await page.goto(HOME);
  const results = page.locator('section[aria-live]').filter({ has: page.getByRole('heading', { name: 'Results' }) });
  const links = results.getByRole('link'), none = results.locator('[data-no-game]');
  await expect(async () => {
    await box(page).fill('oot');
    await expect(links).toHaveCount(1, { timeout: 1000 });
  }).toPass();
  for (const [q, game] of [['oot', 'ocarina-of-time'], ['zel', 'ocarina-of-time'], ['Ocarina of Time', 'ocarina-of-time'], ['fire emblem', GAME], ['weave', GAME]]) {
    await box(page).fill(q);
    await expect(links).toHaveCount(1);
    await expect(links).toHaveAttribute('href', `/g/${game}`);
    await expect(none).toHaveCount(0);
  }
  await shoot(page, 'home-new-games-only');
  // A unit, an item, a Block and a made-up name: only the way to start or ask for a game.
  for (const q of ['Alexandra', 'Hover Boots', 'Units', 'Zzyzx Quest']) {
    await box(page).fill(q);
    await expect(none).toContainText(`No app for “${q}” yet`);
    await expect(none.getByRole('button', { name: 'Ask for it' })).toBeVisible();
    await expect(links).toHaveCount(1);
    await expect(links).toHaveText('Start it');
  }
  await shoot(page, 'home-new-no-entries');
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  // The same names, in their games.
  for (const [game, name] of [[GAME, 'Alexandra'], ['ocarina-of-time', 'Hover Boots']]) {
    await page.goto(`/g/${game}`);
    await expect(async () => {
      await page.getByRole('searchbox', { name: 'Search the app' }).fill(name);
      await expect(page.getByRole('listitem').getByRole('link', { name: new RegExp(name) }).first()).toBeVisible({ timeout: 1000 });
    }).toPass();
  }
  expect(errors).toEqual([]);
});

test('conversation leads, live, and each opens its chat; builds are a strip below', async ({ page }) => {
  const errors = watch(page), w = await world(), line = new LiveLine();
  await beenHere(page);
  await line.serve(page);
  w.rows.push(message(800060, 'Just found it!', 0, { thread_key: 'post:800001' }));
  await stand(page, w);
  await page.goto(HOME);
  await expect(row(page, 'build').first()).toBeVisible();
  const key = row(page, 'thread').filter({ hasText: 'Where do I find the second key?' });
  // Each kind of link on a card: its title, one message.
  const opens = (card: typeof key) => card.getByRole('heading').getByRole('link'), reply = (words: string) => key.locator('[data-bubble]').filter({ hasText: words });
  // The busiest first, with its dot. Its path says where it lives; the site forum's posts aren't a game's.
  await expect(feed(page).locator('[data-feed-row]').first()).toContainText('Where do I find the second key?');
  await expect(key).toContainText(`${NAME} › Help`);
  await expect(key).toContainText('2 replies');
  // Readable without opening it: what was said, the newest at the bottom.
  await expect(key.locator('[data-bubble]')).toContainText(['I have looked behind every waterfall.', 'Third waterfall, behind the statue.', 'Just found it!']);
  await expect(row(page, 'thread').filter({ hasText: 'Tank Eshmel' })).toContainText('Say something first…');
  await expect(key.locator('[data-live-dot]')).toHaveCount(1);
  await expect(feed(page)).not.toContainText('What are you playing this week?');
  // The builds are fewer, and all under the conversations.
  expect(await row(page, 'build').count()).toBeLessThan(await row(page, 'thread').count());
  expect((await row(page, 'build').first().boundingBox())!.y).toBeGreaterThan((await row(page, 'thread').last().boundingBox())!.y);
  // Who's in that forum, without counting this page among them.
  await expect.poll(() => line.topics()).toContain(`here:${GAME}`);
  for (const who of ['a', 'b']) line.arrive(GAME, who);
  await page.waitForTimeout(500);
  await expect(feed(page).locator('[data-here-now]')).toHaveCount(0);
  line.arrive(GAME, 'c');
  await expect(key.locator('[data-here-now]')).toHaveText('3 here now');
  // A new message shows in its post as it's said.
  const fresh = message(800061, 'Really?', 0, { thread_key: 'post:800003' });
  w.rows.push(fresh);
  line.say(fresh);
  await expect(row(page, 'thread').filter({ hasText: 'Tank Eshmel' }).locator('[data-bubble]').last()).toContainText('Really?');
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await shoot(page, 'home-new-feed');
  await opens(key).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=post(:|%3A)800001`));
  await expect(page.locator('#msg-800001')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/[^/]\/$/);
  // A reply opens its post at that reply.
  await reply('Third waterfall').getByRole('link').click();
  await expect(page).toHaveURL(/msg=800002/);
  await expect(page.locator('#msg-800002')).toBeInViewport();
  await page.goBack();
  await expect(page).toHaveURL(/[^/]\/$/);
  const build = row(page, 'build').first().getByRole('link'), href = (await build.getAttribute('href'))!;
  await build.click();
  // The app may give a short entry address its own form (?e=<block>.<entry>): either way, that entry.
  const [, , game, pageId, item] = href.split('/');
  await expect(page).toHaveURL(new RegExp(`/g/${game}/${pageId}.*${item.split('.').pop()}`));
  expect(errors).toEqual([]);
});

test('your games come first', async ({ page }) => {
  await beenHere(page, ['ocarina-of-time']);
  await stand(page, await world());
  await page.goto(HOME);
  await expect(row(page, 'build').first()).toContainText('Ocarina of Time');
  // A post still leads, though none is in that game.
  await expect(feed(page).locator('[data-feed-row]').first()).toContainText(NAME);
});

test('long words stay inside their card, and the card on the screen', async ({ page }) => {
  await beenHere(page);
  const w = await world(), long = 'A very long line about the tier list that goes on well past the edge of any phone, and then some more. '.repeat(3);
  w.rows.push(post(800031, 'Official item tier list. I will not be taking questions at this time, thank you all for coming', long, 1, 'builds'),
    message(800032, long, 0, { thread_key: 'post:800001' }), message(800033, long, 0, { thread_key: 'post:800003' }), message(800034, 'x'.repeat(200), 0, { thread_key: 'post:800031' }));
  await stand(page, w);
  await page.goto(HOME);
  await expect(row(page, 'thread')).toHaveCount(3);
  // Measured, as the page hides what runs off its side: nothing scrolls, it's only cut.
  const over = await feed(page).evaluate((el) => [...el.querySelectorAll('[data-feed-row="thread"], [data-feed-row="thread"] *, [data-feed-ask]')]
    .filter((x) => !x.matches('.truncate *') && x.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).map((x) => x.textContent!.slice(0, 40)));
  expect(over).toEqual([]);
  await shoot(page, 'home-new-long');
});

test('a build people talk about shows how much, and opens that chat', async ({ page }) => {
  await beenHere(page);
  await stand(page, await world());
  // Two messages on the first entry asked about, whichever the site has just built.
  let card = '';
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, (r) => {
    const q = new URL(r.request().url()).searchParams;
    if (q.get('select') !== 'thread_key' || !q.get('thread_key')?.includes('draft:')) return r.fallback();
    card = q.get('thread_key')!.match(/card:[0-9a-f-]+/)![0];
    return json(r, [{ thread_key: card }, { thread_key: card }]);
  });
  await page.goto(HOME);
  const talked = row(page, 'build').filter({ has: page.locator('[data-build-chat]') });
  await expect(talked).toHaveCount(1);
  await expect(talked).toContainText('2 messages');
  await talked.getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/g/[a-z0-9-]+/forum\\?chat=${card.replace(':', '(:|%3A)')}`));
});

test('a quiet site still has conversation: older talk, a starter, then the made-up, and a way in', async ({ page }) => {
  const errors = watch(page), w = await world(), old = (id: number, title: string, days: number) => post(id, title, 'Some words.', days * 24, 'help');
  const seed = '5eed0000-0000-4000-8000-000000000001';
  w.rows = [old(800021, 'What do you wish you’d known?', 1), old(800022, 'An old question', 40), message(800023, 'An old answer', 39 * 24, { thread_key: 'post:800022' }),
    { ...old(800024, 'Made up', 0), author_id: seed, created_at: at(1) }];
  await stand(page, w);
  await page.goto('/lab/home-feed');
  await expect(row(page, 'thread').getByRole('heading')).toHaveText(['An old question', 'What do you wish you’d known?', 'Made up']);
  await expect(row(page, 'thread').first()).toContainText('An old answer');
  const ask = feed(page).locator('[data-feed-ask]').first();
  await expect(ask).toContainText('Ask something about');
  await shoot(page, 'home-new-quiet');
  await ask.click();
  await expect(page).toHaveURL(/\/g\/[a-z0-9-]+\/forum\?topic=help&new=1$/);
  expect(errors).toEqual([]);
});

test('a moderator seeing the site as a visitor isn’t shown the made-up villagers', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('village:view-as', 'visitor'));
  const w = await world(), seed = '5eed0000-0000-4000-8000-000000000001';
  w.rows = [post(800021, 'A real question', 'Some words.', 24, 'help'), message(800023, 'A made-up answer', 2, { thread_key: 'post:800021', author_id: seed }),
    { ...post(800024, 'Made up', 'Some words.', 1, 'help'), author_id: seed }];
  await stand(page, w);
  await page.goto('/lab/home-feed');
  await expect(row(page, 'thread').getByRole('heading')).toHaveText(['A real question']);
  await expect(feed(page)).not.toContainText('A made-up answer');
});

test('switching to Visitor view drops the made-up replies at once, not when the next read lands', async ({ page }) => {
  const w = await world(), seed = '5eed0000-0000-4000-8000-000000000001';
  w.rows = [post(800021, 'A real question', 'Some words.', 24, 'help'), message(800023, 'A made-up answer', 2, { thread_key: 'post:800021', author_id: seed })];
  await stand(page, w);
  await page.goto('/lab/home-feed');
  await expect(feed(page)).toContainText('A made-up answer');
  // From here every read waits till it's let go.
  let go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  await page.route('**/rest/v1/chat_messages**', async (r) => { await held; await r.fallback(); });
  await page.evaluate(() => { localStorage.setItem('village:view-as', 'visitor'); window.dispatchEvent(new Event('village:view-as')); });
  await expect(feed(page)).not.toContainText('A made-up answer', { timeout: 1500 });
  go();
  await expect(row(page, 'thread').getByRole('heading')).toHaveText(['A real question']);
  await expect(feed(page)).not.toContainText('A made-up answer');
});

test('with nothing said at all there’s still a way in', async ({ page }) => {
  await beenHere(page);
  await quiet(page);
  await page.goto('/lab/home-feed');
  await expect(feed(page).locator('[data-feed-ask]')).toHaveCount(2);
  await expect(row(page, 'thread')).toHaveCount(0);
  await page.goto(HOME);
  await expect(feed(page).locator('[data-feed-ask]')).toHaveCount(2);
  await expect(row(page, 'build')).toHaveCount(2);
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

test('the old home is at /?home=old, for people only, and the new one still has its own address', async ({ page }) => {
  const robots = page.locator('meta[name="robots"]');
  await page.goto('/?home=old');
  await expect(page.locator('header.home-banner')).toBeVisible();
  for (const name of ['Just built', 'Built by the village', /Know a game/]) await expect(page.getByRole('heading', { name }).or(page.getByRole('link', { name })).first()).toBeAttached();
  await expect(page.locator('.home-strip')).toHaveCount(0);
  await expect(box(page)).toHaveCount(0);
  await expect(robots).toHaveAttribute('content', /noindex/);
  await shoot(page, 'home-old');
  for (const path of ['/?home=new', '/']) {
    await page.goto(path);
    await expect(box(page)).toBeVisible();
    await expect(robots).toHaveCount(0);
  }
});

test('staff can go back to the old home for their browser, and return', async ({ page }) => {
  await beenHere(page);
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => json(r, [{ game_id: null }]));
  await page.goto('/builders');
  // Through links, not only a fresh page.
  await bar(page).getByRole('link', { name: 'Village square' }).click();
  await expect(box(page)).toBeVisible();
  await page.locator('[data-game-tile]').first().getByRole('link').click();
  await expect(page).toHaveURL(/\/g\//);
  await bar(page).getByRole('link', { name: 'Village square' }).click();
  await expect(box(page)).toBeVisible();
  // The copy Next kept of the first one is hidden: the icon goes to the search on screen.
  await bar(page).getByRole('button', { name: 'Find your game' }).click();
  await expect(box(page)).toBeFocused();
  await bar(page).getByRole('button', { name: /Signed in as/ }).click();
  await shoot(page, 'home-new-signed-in');
  const on = page.getByRole('switch', { name: /New home page/ });
  await expect(on).toHaveAttribute('aria-checked', 'true');
  await on.click();
  await expect(page.locator('header.home-banner')).toBeVisible();
  await expect(page).toHaveURL(/[^/]\/$/);
  // And on again, from any page's menu.
  await page.goto('/builders');
  await page.getByRole('button', { name: /Signed in as/ }).click();
  await expect(on).toHaveAttribute('aria-checked', 'false');
  await on.click();
  await expect(box(page)).toBeVisible();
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
  // No lower than before the stage (2026-12-30): 542 and 398.
  expect(first).toBeLessThanOrEqual(542);
  expect(second).toBeLessThanOrEqual(398);
});

test('with 24 games the feed stays where it was: five, and the rest a tap away', async ({ page }) => {
  await page.goto('/lab/home-games');
  const tiles = page.locator('[data-game-tile]');
  await expect(tiles).toHaveCount(5);
  // With this many the search leads, in its own words.
  expect((await box(page).boundingBox())!.y).toBeLessThan((await tiles.first().boundingBox())!.y);
  await expect(box(page)).toHaveAttribute('placeholder', 'Find your game');
  // On a phone they're one row that swipes, so more games never push the feed down.
  if (phone()) expect(new Set(await tiles.evaluateAll((all) => all.map((t) => Math.round(t.getBoundingClientRect().top)))).size).toBe(1);
  await shoot(page, 'home-new-many-games');
  // "Your game next?" is the third gem, on the first screen (2026-12-30), with the row short or all of it open.
  const third = page.locator('.home-tiles > li').nth(2);
  await expect(third).toHaveAttribute('data-start-tile');
  await expect(third).toBeInViewport({ ratio: 0.99 });
  await page.getByRole('button', { name: 'All 24 games' }).click();
  await expect(third).toHaveAttribute('data-start-tile');
  await expect(tiles).toHaveCount(24);
  await shoot(page, 'home-new-many-games-open');
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

// 2026-12-29: the gems' edges are SVG alone (a clip-path or a stretched picture steps on a slant), and the row leaves room for
// the stone's point, at rest and lifted: it used to cut it off flat.
test('a game’s gem is drawn whole, with nothing cut out by CSS', async ({ page }) => {
  await beenHere(page);
  await quiet(page);
  await page.goto(HOME);
  const tile = page.locator('[data-game-tile]').first();
  await expect(tile).toBeVisible();
  expect(await page.locator('[data-gems] .gem-tile').evaluateAll((tiles) => tiles.flatMap((t) => [...t.querySelectorAll('*')])
    .filter((e) => !(e instanceof SVGElement) && getComputedStyle(e).clipPath !== 'none').map((e) => e.className)), 'cut out by CSS').toEqual([]);
  await expect(tile.locator('.gem-edge').last()).toBeVisible();
  // Its lower third again in the floor, right under its point, still, and its strip over it.
  const floor = await tile.evaluate((li) => {
    const box = (q: string) => li.querySelector(q)!.getBoundingClientRect(), mirror = box('.gem-reflection'), stone = box('.gem-stone'), strip = box('.gem-label');
    const top = document.elementFromPoint(strip.left + strip.width / 2, strip.top + 3)!;
    return { gap: mirror.top - stone.bottom, tall: mirror.height / stone.height, over: strip.top - mirror.top, strip: Boolean(top.closest('.gem-label')), moves: getComputedStyle(li.querySelector('.gem-reflection')!).animationName };
  });
  expect(Math.abs(floor.gap)).toBeLessThan(1);
  expect(floor.tall).toBeCloseTo(0.34, 1);
  expect(floor.over, 'seen between the stone and its strip').toBeGreaterThanOrEqual(18);
  expect(floor.strip).toBe(true);
  expect(floor.moves).toBe('none');
  const room = () => tile.evaluate((li) => li.querySelector('.gem-stone')!.getBoundingClientRect().top - li.parentElement!.getBoundingClientRect().top);
  expect(await room(), 'room above the stone').toBeGreaterThanOrEqual(2);
  if (phone()) return;
  const before = await room(), sunk = () => tile.evaluate((li) => li.querySelector('.gem-reflection')!.getBoundingClientRect().top - li.parentElement!.getBoundingClientRect().top), was = await sunk();
  await tile.hover();
  await expect.poll(room, { message: 'lifts on hover' }).toBeLessThan(before - 7);
  await expect.poll(sunk, { message: 'its reflection goes down as far' }).toBeGreaterThan(was + 7);
  await page.waitForTimeout(600);
  expect(await room(), 'room above the lifted stone').toBeGreaterThanOrEqual(1);
});
