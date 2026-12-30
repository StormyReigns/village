import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test, expect, type Page } from '@playwright/test';
import { at, DRAFT, GAME, KESTREL, message, NAME } from './forum-world';
import { json, shoot, supabaseUrl, watch } from './helpers';
import { reach, says } from './reach-world';
import { toForum } from './where';

// The header (Build 61, docs/forums.md, "On every page"): one row that stays, with the ways back and forward, the path, the
// game's name as the way to another game, the Workshop's hammer with what waits for you, and on a phone the count of new chats on
// the Forum tab in place of the bubble.
const OTHER = 'ocarina-of-time', POST = `/g/${GAME}/forum?chat=post:800001`, TITLE = 'Where do I find the second key?';
const phone = () => test.info().project.name === 'phone';
const top = (page: Page) => page.locator('.top-bar').locator('visible=true');
const path = (page: Page) => top(page).getByRole('navigation', { name: 'Where this is' });
const back = (page: Page) => top(page).locator('button.ch-back');
const ahead = (page: Page) => top(page).locator('button.ch-ahead');
const hammer = (page: Page) => top(page).getByRole('link', { name: /^Workshop/ });
const forumTab = (page: Page) => page.locator('.app-tabs > li:not(.app-tab-copy) [data-forum-tab]');
const y = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
const wear = (page: Page, skin: string) => page.addInitScript((s) => { for (const g of ['fortunes-weave', 'ocarina-of-time']) localStorage.setItem(`village:${g}:skin`, JSON.stringify(s)); localStorage.setItem('village:tabs-nudged', '1'); }, skin);

/** Votes and news waiting in the Workshop, as the database would answer the hammer. */
async function waiting(page: Page, has: { drafts: { id: string; mine: object[] }[]; news?: number; builds?: boolean }) {
  const base = supabaseUrl();
  await page.route(`${base}/rest/v1/drafts*`, (r) => {
    const q = new URL(r.request().url()).searchParams;
    if (q.get('select')?.includes('mine:draft_votes')) return json(r, has.drafts);
    if (q.get('author_id')?.startsWith('eq.') && q.get('select') === 'id') return json(r, has.builds === false ? [] : [{ id: 'mine' }]);
    return r.fallback();
  });
  await page.route(`${base}/rest/v1/draft_batches*`, (r) => (r.request().url().includes('mine%3Abatch_votes') || r.request().url().includes('mine:batch_votes') ? json(r, []) : r.fallback()));
  await page.route(`${base}/rest/v1/inbox*`, (r) => (r.request().url().includes('eq.draft_activity') ? json(r, Array.from({ length: has.news ?? 0 }, (_, id) => ({ id }))) : r.fallback()));
}

for (const skin of ['clean', 'pixel', 'fantasy']) {
  test(`one row, no taller than the old bar alone, and it stays while the page scrolls (${skin})`, async ({ page }) => {
    const errors = watch(page);
    await wear(page, skin);
    await reach(page);
    for (const url of [`/g/${GAME}/units`, `/g/${GAME}/forum`, '/builders']) {
      await page.goto(url);
      await expect(path(page)).toBeVisible();
      const bar = (await top(page).boundingBox())!;
      expect(bar.height, url).toBeLessThanOrEqual(skin === 'pixel' && url !== '/builders' ? 68 : 64);
      await expect(page.locator('.page-line, [data-page-line]').locator('visible=true'), url).toHaveCount(1);
      // What's under it starts under it.
      expect(await page.locator('main:visible').first().evaluate((el) => el.getBoundingClientRect().top), url).toBeGreaterThanOrEqual(bar.height - 1);
      await page.evaluate(() => window.scrollTo(0, 1200));
      await expect.poll(async () => (await top(page).boundingBox())!.y, { message: url }).toBe(0);
    }
    expect(errors).toEqual([]);
  });
}

test('back and forward land on the exact spot, and an arrow with nowhere to go is faint', async ({ page }) => {
  const errors = watch(page);
  await reach(page);
  await page.goto(`/g/${GAME}/items`);
  await expect(page.locator('section[aria-label="Sword"]')).toBeVisible();
  await expect(back(page)).toHaveCount(0);
  await expect(ahead(page)).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForTimeout(400);
  const was = await y(page);
  await hammer(page).click();
  await page.waitForURL(/\/workshop/);
  await expect(back(page)).toHaveAccessibleName('Back to Items');
  await back(page).click();
  await page.waitForURL((u) => u.pathname === `/g/${GAME}/items`);
  await expect.poll(() => y(page)).toBe(was);
  // The way forward is there now, the way back isn't.
  await expect(back(page)).toHaveCount(0);
  await expect(ahead(page)).toBeVisible();
  await ahead(page).click();
  await page.waitForURL(/\/workshop/);
  await expect(ahead(page)).toHaveCount(0);
  // The phone's own Back takes the same one step.
  await page.goBack();
  await page.waitForURL((u) => u.pathname === `/g/${GAME}/items`);
  await expect.poll(async () => Math.abs((await y(page)) - was)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test("the header's back and the phone's Back never step twice", async ({ page }) => {
  await reach(page);
  await page.goto('/builders');
  await page.waitForTimeout(1000);
  for (const p of ['units', 'items', 'classes']) {
    await page.goto(`/g/${GAME}/${p}`);
    await expect(back(page)).toBeVisible();
    await page.waitForTimeout(300);
  }
  const at = (p: string) => expect.poll(() => new URL(page.url()).pathname).toBe(p === 'builders' ? '/builders' : `/g/${GAME}/${p}`);
  await back(page).click();
  await at('items');
  await page.goBack();
  await at('units');
  await expect(ahead(page)).toBeVisible();
  await back(page).click();
  await at('builders');
  await page.goForward();
  await at('units');
  await expect(ahead(page)).toBeVisible();
  await ahead(page).click();
  await at('items');
});

test('a long path folds its middle, always keeps the game, and "…" shows all of it', async ({ page }) => {
  await reach(page);
  if (!phone()) await page.setViewportSize({ width: 660, height: 800 });
  await page.goto(POST);
  // A phone's title is on the chat's own line, whole.
  await expect(phone() ? page.locator('[data-chat-name]:visible') : path(page).getByRole('link', { name: TITLE })).toHaveText(TITLE);
  await expect(path(page).getByRole('button', { name: new RegExp(NAME) })).toBeVisible();
  // On a phone the way up stays whole: "Forums › Help" under the forum's name.
  if (phone()) {
    for (const n of ['Forums', 'Help']) await expect(path(page).getByRole('link', { name: n, exact: true })).toBeVisible();
    await expect(path(page).getByRole('button', { name: 'Show the full path' })).toBeHidden();
    return;
  }
  await expect(path(page).getByRole('link', { name: 'Help' })).toBeHidden();
  await path(page).getByRole('button', { name: 'Show the full path' }).click();
  const all = page.getByRole('group', { name: 'Full path' });
  await expect(all.getByRole('link')).toHaveText([/Forums/, new RegExp(NAME), /Help/, /second key/]);
  await shoot(page, 'header-full-path');
  await all.getByRole('link', { name: 'Help' }).click();
  await expect(page).toHaveURL(/topic=help/);
  await expect(all).toHaveCount(0);
  // With room, nothing is folded.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(path(page).getByRole('button', { name: 'Show the full path' })).toBeHidden();
  await expect(path(page).getByRole('link', { name: 'Help', exact: true })).toBeVisible();
});

test('the way up to the forum works while a chat is still loading', async ({ page }) => {
  await reach(page);
  await page.goto(POST);
  await expect(phone() ? page.locator('[data-chat-name]:visible') : path(page).getByRole('link', { name: TITLE })).toHaveText(TITLE);
  // The path as it is before the chat has said its name: its last part is the forum, whose list opens and stays open.
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, () => {});
  await page.goto(POST, { waitUntil: 'commit' });
  // One tap that lands is enough: had it done nothing, the address would stay the chat's.
  await toForum(page);
  await expect(page).toHaveURL(/\/forum$/);
});

test("the game's name opens your games, a search that finds games only, and the Look", async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript((g) => localStorage.setItem('village:recent-games', JSON.stringify(g)), [GAME, OTHER]);
  await reach(page);
  await page.goto(`/g/${GAME}/units`);
  const name = path(page).getByRole('button', { name: new RegExp(NAME) }), menu = page.getByRole('dialog', { name: 'Switch games' });
  await name.click();
  await expect(menu.getByRole('list', { name: 'Recent games' }).getByRole('link').nth(0)).toContainText('App home');
  await expect(menu.getByRole('list', { name: 'Recent games' }).getByRole('link').nth(1)).toContainText('Ocarina of Time');
  await shoot(page, 'header-games');
  // All of it on the screen, clear of the phone's bar.
  const box = (await menu.boundingBox())!, size = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(size.width);
  expect(box.y + box.height).toBeLessThanOrEqual(size.height - (phone() ? 70 : 0));
  await menu.getByRole('group', { name: 'Look' }).getByRole('button', { name: /^Pixel/ }).click();
  await expect(page.locator('[data-skin="pixel"] .top-bar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await name.click();
  await menu.getByRole('textbox', { name: 'Find a game' }).fill('eshmel');
  await expect(menu.getByText('No app for “eshmel” yet')).toBeVisible();
  await menu.getByRole('textbox', { name: 'Find a game' }).fill('oot');
  await menu.getByRole('link', { name: /Ocarina of Time/ }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${OTHER}$`));
  await expect(path(page).getByRole('button', { name: /Ocarina of Time/ })).toBeVisible();
  await expect(menu).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the hammer counts what waits for your vote and your updates' news, and has no number at zero", async ({ page }) => {
  const errors = watch(page);
  await reach(page);
  const has = { drafts: [{ id: DRAFT, mine: [] as object[] }, { id: 'voted', mine: [{ voter_id: 'me' }] }], news: 1 };
  await waiting(page, has);
  await page.goto(`/g/${GAME}/units`);
  await expect(hammer(page)).toHaveAccessibleName('Workshop, 2 waiting');
  await expect(hammer(page).locator('[data-work-badge]')).toHaveText('2');
  await shoot(page, 'header-hammer');
  has.drafts[0].mine = [{ voter_id: 'me' }];
  has.news = 0;
  await page.evaluate(() => window.dispatchEvent(new Event('village:work-changed')));
  await expect(hammer(page)).toHaveAccessibleName('Workshop');
  await expect(hammer(page).locator('[data-work-badge]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("in a game you don't build, votes waiting aren't yours", async ({ page }) => {
  await reach(page);
  await waiting(page, { drafts: [{ id: DRAFT, mine: [] }], builds: false });
  const asked = page.waitForResponse((r) => r.url().includes('eq.draft_activity'));
  await page.goto(`/g/${GAME}/units`);
  await asked;
  await page.waitForTimeout(500);
  await expect(hammer(page)).toHaveAccessibleName('Workshop');
});

test('someone tags you: on a phone the Forum tab has the number, on a computer the bubble', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  says(w, message(860001, '@newcomer have a look', 0.02, { thread_key: 'post:800001', topic_id: null }), 'tag');
  await page.goto(`/g/${GAME}/units`);
  const bubble = top(page).locator('[data-command="chats"]');
  if (phone()) {
    await expect(bubble).toBeHidden();
    await expect(forumTab(page).locator('[data-badge]')).toHaveText('1');
    await expect(forumTab(page)).toHaveAccessibleName('Forum, 1 new for you');
    await expect(forumTab(page).locator('[data-live-dot]')).toBeVisible();
    // Filled, though you're on another tab.
    await expect(forumTab(page).locator('.piece-solid, .piece-label').first()).toBeAttached();
    await shoot(page, 'header-forum-tab');
    await forumTab(page).click();
    await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forums$`));
    await expect(page.locator('[data-forums-home]:visible [data-your-chat]').first()).toBeVisible();
    // An open chat puts the bar away: the bubble is back.
    await page.goto(POST);
    await expect(bubble).toBeVisible();
    return;
  }
  await expect(bubble.locator('[data-badge]')).toHaveText('1');
  await bubble.click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forums$`));
  expect(errors).toEqual([]);
});

test('the live dot on the Forum tab goes after ten quiet minutes', async ({ page }) => {
  test.skip(!phone(), 'the bar is a phone’s');
  const w = await reach(page);
  w.rows.push(message(860002, 'Nine minutes ago', 9 / 60));
  await page.goto(`/g/${GAME}/units`);
  await expect(forumTab(page).locator('[data-live-dot]')).toBeVisible();
  w.rows.pop();
  w.rows.push(message(860003, 'Eleven minutes ago', 11 / 60));
  w.rows = w.rows.filter((r) => r.created_at <= at(10 / 60));
  await page.reload();
  await expect(forumTab(page)).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(forumTab(page).locator('[data-live-dot]')).toHaveCount(0);
  expect(w.rows.some((r) => r.author_id === KESTREL)).toBe(true);
});

/** Things in the row that sit on each other, and any that stick out of the screen. The logo's own bubble may touch it. */
const clashes = (page: Page) => page.evaluate(() => {
  const bar = [...document.querySelectorAll<HTMLElement>('.top-bar')].find((b) => b.offsetHeight)!;
  const parts = [...bar.querySelectorAll<HTMLElement>('.top-bar-word, .ch-way, .bar-path, .work-button, a.rounded-full, button.rounded-full')].filter((e) => e.offsetWidth && !e.closest('.ch-way button'));
  const seen = parts.map((e) => ({ name: e.className.slice(0, 24) || e.tagName, r: e.getBoundingClientRect(), e }));
  const out = seen.filter((p) => p.r.left < 0 || p.r.right > innerWidth + 0.5).map((p) => `${p.name} is off the screen`);
  for (const a of seen) for (const b of seen) if (a !== b && !a.e.contains(b.e) && !b.e.contains(a.e) && a.r.left < b.r.left && a.r.right > b.r.left + 1) out.push(`${a.name} on ${b.name}`);
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page is wider than the screen');
  return out;
});

test('nothing overlaps at 320 px, or at any width up', async ({ page }) => {
  await reach(page);
  await waiting(page, { drafts: Array.from({ length: 12 }, (_, i) => ({ id: String(i), mine: [] })) });
  for (const url of ['/', '/inbox', '/talk', `/g/${GAME}/units`, POST, `/g/${GAME}/workshop`]) {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(url);
    await expect(top(page).getByRole('button', { name: /Signed in as/ })).toBeVisible();
    await page.waitForTimeout(500);
    for (const width of phone() ? [320, 390, 430] : [320, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 640 });
      await page.waitForTimeout(150);
      expect(await clashes(page), `${url} at ${width}`).toEqual([]);
    }
  }
});

test('on an iPhone, as a home-screen app: the row stays, and the arrows are the way back', async ({ baseURL }) => {
  test.skip(!phone(), 'an iPhone');
  expect((await promisify(execFile)(process.execPath, ['scripts/check-header-iphone.mjs', baseURL!], { timeout: 80_000 })).stdout).toContain('ok');
});
