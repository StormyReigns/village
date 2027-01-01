import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { test, expect, type Page } from '@playwright/test';
import { at, DRAFT, GAME, KESTREL, message, NAME } from './forum-world';
import { asksItself, json, shoot, supabaseUrl, watch } from './helpers';
import { reach, says } from './reach-world';
import { follow, toForum, wherePath } from './where';

// The header (docs/forums.md, "On every page"): two slim rows that stay, the ink bar and the path's strip, with the ways back and
// forward, the path, the Workshop's hammer with what waits for you, and on a phone the count of new chats on
// the Forum tab in place of the bubble.
const POST = `/g/${GAME}/forum?chat=post:800001`, TITLE = 'Where do I find the second key?';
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
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, (r) => {
    const q = new URL(r.request().url()).searchParams;
    if (q.get('select')?.includes('mine:draft_votes(voter_id)')) return json(r, has.drafts);
    if (q.get('author_id')?.startsWith('eq.') && q.get('select') === 'id') return json(r, has.builds === false ? [] : [{ id: 'mine' }]);
    return r.fallback();
  });
  await page.route(`${base}/rest/v1/draft_batches*`, (r) => (r.request().url().includes('mine%3Abatch_votes') || r.request().url().includes('mine:batch_votes') ? json(r, []) : r.fallback()));
  await page.route(`${base}/rest/v1/inbox*`, (r) => (r.request().url().includes('draft_activity') ? json(r, Array.from({ length: has.news ?? 0 }, (_, id) => ({ id, type: 'draft_activity', game_id: GAME, payload: {} }))) : r.fallback()));
}

for (const skin of ['clean', 'pixel', 'fantasy']) {
  test(`a slim bar and the path under it, which stay while the page scrolls (${skin})`, async ({ page }) => {
    const errors = watch(page);
    await wear(page, skin);
    await reach(page);
    for (const url of [`/g/${GAME}/units`, `/g/${GAME}/forum`, '/builders']) {
      await page.goto(url);
      await expect(path(page)).toBeVisible();
      const bar = (await top(page).boundingBox())!;
      expect(bar.height, url).toBe((phone() ? 80 : 82) + (skin === 'pixel' && url !== '/builders' ? 4 : 0));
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

test('a long path folds, and "…" shows all of it', async ({ page }) => {
  await reach(page);
  if (!phone()) await page.setViewportSize({ width: 660, height: 800 });
  await page.goto(POST);
  await wherePath(page, ['Forums', NAME, 'Help', TITLE]);
  await expect(path(page).getByRole('link', { name: TITLE })).toBeVisible();
  // The chat's own buttons are on the same strip.
  for (const n of ['Search', 'Follow']) await expect(top(page).getByRole('button', { name: n }).first()).toBeVisible();
  const all = page.getByRole('group', { name: 'Full path' });
  if (!phone()) await page.setViewportSize({ width: 480, height: 800 });
  await expect(path(page).getByRole('link', { name: 'Help' })).toBeHidden();
  await path(page).getByRole('button', { name: 'Show the full path' }).click();
  await expect(all.getByRole('link')).toHaveText([/Forums/, new RegExp(NAME), /Help/, /second key/]);
  await shoot(page, 'header-full-path');
  await all.getByRole('link', { name: 'Help' }).click();
  await expect(page).toHaveURL(/topic=help/);
  await expect(all).toHaveCount(0);
  if (phone()) return;
  // With room, nothing is folded.
  await page.goto(POST);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(path(page).getByRole('link', { name: 'Help', exact: true })).toBeVisible();
  await expect(path(page).getByRole('button', { name: 'Show the full path' })).toBeHidden();
});

test("in a chat the game's name always shows, whole: the title is what's cut, and the name goes to its forum", async ({ page }) => {
  const errors = watch(page);
  await reach(page);
  for (const width of phone() ? [390, 360] : [1280, 500]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(POST);
    await wherePath(page, ['Forums', NAME, 'Help', TITLE]);
    const name = path(page).getByRole('link', { name: NAME, exact: true }), title = path(page).getByRole('link', { name: TITLE });
    await expect(name).toBeVisible();
    await expect(title).toBeVisible();
    const cut = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1;
    expect(await name.locator('.game-name').evaluate(cut), `the name at ${width}`).toBe(false);
    if (width <= 390) expect(await title.evaluate(cut), `the title at ${width}`).toBe(true);
    expect((await title.boundingBox())!.width, `room for the title at ${width}`).toBeGreaterThan(24);
    if (width === 390) await shoot(page, 'header-chat-path');
  }
  await path(page).getByRole('link', { name: NAME, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  expect(errors).toEqual([]);
});

test('the way up to the forum works while a chat is still loading', async ({ page }) => {
  await reach(page);
  await page.goto(POST);
  await expect(path(page).getByRole('link', { name: TITLE })).toHaveText(TITLE);
  // The path as it is before the chat has said its name: its last part is the forum, whose list opens and stays open.
  await asksItself(page);
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, () => {});
  await page.goto(POST, { waitUntil: 'commit' });
  // One tap that lands is enough: had it done nothing, the address would stay the chat's.
  await toForum(page);
  await expect(page).toHaveURL(/\/forum$/);
});

test("the game's name is its home, whole on a phone, with no list of its own", async ({ page }) => {
  const errors = watch(page);
  await reach(page);
  await page.goto(`/g/${GAME}/units`);
  await wherePath(page, ['Village', NAME, 'Units']);
  await expect(path(page).getByRole('button', { name: 'Show the full path' })).toBeHidden();
  await expect(path(page).locator('.bar-game svg')).toHaveCount(0);
  await follow(page, NAME);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}$`));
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
  const asked = page.waitForResponse((r) => r.url().includes('draft_activity'));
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
    // The green bubble, in a gem only once you're there.
    await expect(forumTab(page).locator('.forum-bubble')).toBeVisible();
    await expect(forumTab(page).locator('.piece-solid, .piece-label')).toHaveCount(0);
    await shoot(page, 'header-forum-tab');
    await forumTab(page).click();
    await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forums$`));
    await expect(page.locator('[data-forums-home]:visible [data-your-chat]').first()).toBeVisible();
    await expect(forumTab(page).locator('visible=true').locator('.piece-solid, .piece-label').first()).toBeAttached();
    // An open chat puts the bar away: the bubble is back.
    await page.goto(POST);
    await expect(bubble).toBeVisible();
    return;
  }
  await expect(bubble.locator('[data-badge]')).toHaveText('1');
  // In the sidebar Forum is the first tile, as big as a Page's, with the same number and dot.
  const tiles = page.locator('aside nav[aria-label="Pages"] a'), tile = tiles.first();
  await expect(tile).toHaveAccessibleName('Forum, 1 new for you');
  await expect(tile.locator('[data-live-dot]')).toBeVisible();
  const [a, b] = [(await tile.boundingBox())!, (await tiles.nth(1).boundingBox())!];
  expect([a.width, Math.round(a.height)]).toEqual([b.width, Math.round(b.height)]);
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

test('the bubble is just right of the "e", inside the dark and level with the word', async ({ page }) => {
  await reach(page);
  for (const url of ['/', '/builders', `/g/${GAME}/workshop`]) {
    await page.goto(url);
    await expect(top(page).locator('.chat-bubble')).toBeVisible();
    const at = await top(page).evaluate((bar) => {
      const box = (q: string) => bar.querySelector(q)!.getBoundingClientRect(), word = box('.top-bar-word'), art = box('.chat-bubble-art svg');
      return { gap: art.left - word.right, over: word.top - art.top, foot: (innerWidth >= 1024 ? 82 : box('.bar-row').bottom) - art.bottom };
    });
    expect(at.gap, `${url}: beside the word`).toBeGreaterThanOrEqual(0);
    expect(at.gap, `${url}: close to it`).toBeLessThanOrEqual(4);
    expect(at.over, `${url}: not floating over it`).toBeLessThanOrEqual(8);
    expect(at.foot, `${url}: on the dark`).toBeGreaterThanOrEqual(0);
  }
});

test('on a computer the logo and its word are one piece on the dark, clear of the arrows, and the header no taller', async ({ page }) => {
  test.skip(phone(), 'computers');
  await reach(page);
  for (const skin of ['clean', 'pixel', 'fantasy']) {
    await wear(page, skin);
    await page.goto(`/g/${GAME}/units`);
    await expect(top(page).locator('.header-mark')).toBeVisible();
    for (const width of [1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const at = await top(page).evaluate((bar) => {
        const box = (q: string) => bar.querySelector(q)!.getBoundingClientRect(), mark = box('.header-mark'), row = box('.bar-row'), strip = box('.path-strip');
        const word = box('.top-bar-word'), house = mark.top + (44 / 62) * mark.height;
        return { level: Math.abs((word.top + 0.56 * word.height) - house), tall: innerWidth && bar.getBoundingClientRect().height - parseFloat(getComputedStyle(bar).borderBottomWidth), size: [mark.width, mark.height], top: mark.top, foot: strip.bottom - mark.bottom, arrows: box('.ch-way').left - (mark.left + mark.width * 0.8), rows: [row.height, strip.height] };
      });
      expect(at.size, `${skin}, ${width}`).toEqual([92, 74]);
      expect(at.top).toBeGreaterThanOrEqual(0);
      expect(at.foot, 'inside the strip').toBeGreaterThanOrEqual(0);
      // The house, its lowest gem, ends four fifths across.
      expect(at.arrows, `${skin}, ${width}: clear of the arrows`).toBeGreaterThanOrEqual(4);
      expect(at.rows).toEqual([52, 30]);
      expect(at.tall).toBe(82);
      expect(at.level, `${skin}, ${width}: the word is level with the house`).toBeLessThanOrEqual(1);
      // What's behind the word and the bubble, with them away: the bar's own dark, all of it.
      const hide = await page.addStyleTag({ content: '.header-logo, .chat-bubble { visibility: hidden !important; }' });
      const [word, art] = await top(page).evaluate((bar) => ['.top-bar-word', '.chat-bubble-art svg'].map((q) => { const r = bar.querySelector(q)!.getBoundingClientRect(); return { x: Math.floor(r.x), y: Math.floor(r.y), right: Math.ceil(r.right), bottom: Math.ceil(r.bottom) }; }));
      const { data, info } = await sharp(await page.screenshot({ clip: { x: word.x, y: word.y, width: art.right - word.x, height: word.bottom - word.y }, scale: 'css' })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const bar = { clean: [21, 23, 28], pixel: [138, 74, 32], fantasy: [15, 11, 36] }[skin]!;
      let off = 0;
      for (let i = 0; i < data.length; i += info.channels) off = Math.max(off, ...bar.map((c, k) => Math.abs(c - data[i + k])));
      expect(off, `${skin}, ${width}: only the bar behind the word`).toBeLessThanOrEqual(skin === 'pixel' ? 32 : 10);
      await hide.evaluate((el) => (el as unknown as HTMLElement).remove());
    }
    // The arrows can be pressed: nothing of the bar lies over them.
    expect(await top(page).evaluate((bar) => [...bar.querySelectorAll('.ch-way > *')].filter((e) => { const r = e.getBoundingClientRect(); return !document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.ch-way'); }).length)).toBe(0);
  }
});

test('beside the logo a long path folds, and keeps the game and the last part', async ({ page }) => {
  test.skip(phone(), 'computers');
  const w = await reach(page), long = 'Where do I find the second key, and is there any way back into the temple once the door has closed behind me for good? Asking for a friend who saved inside';
  w.rows = w.rows.map((r) => (r.id === 800001 ? { ...r, body: String(r.body).replace(TITLE, long) } : r));
  for (const width of [1024, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(POST);
    await wherePath(page, ['Forums', NAME, 'Help', long]);
    const name = path(page).getByRole('link', { name: NAME, exact: true }), last = path(page).getByRole('link', { name: long });
    await expect(name).toBeVisible();
    expect(await name.locator('.game-name').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'the game whole').toBe(true);
    expect((await last.boundingBox())!.width, 'the last part').toBeGreaterThan(100);
    await expect(path(page).getByRole('button', { name: 'Show the full path' })).toBeVisible();
    expect(await clashes(page), `at ${width}`).toEqual([]);
    if (width === 1024) await shoot(page, 'header-long-path');
  }
  await path(page).getByRole('button', { name: 'Show the full path' }).click();
  await expect(page.getByRole('group', { name: 'Full path' }).getByRole('link', { name: 'Help' })).toBeVisible();
});

/** Things in the row that sit on each other, and any that stick out of the screen. The logo's own bubble may touch it. */
const clashes = (page: Page) => page.evaluate(() => {
  const bar = [...document.querySelectorAll<HTMLElement>('.top-bar')].find((b) => b.offsetHeight)!;
  const parts = [...bar.querySelectorAll<HTMLElement>('.top-bar-word, .ch-way, .bar-path, .strip-tools, .work-button, a.rounded-full, button.rounded-full')].filter((e) => e.offsetWidth && !e.closest('.ch-way button'));
  // The word hangs over the strip on purpose, as the logo does.
  const hangs = (a: Element, b: Element) => (a.matches('.top-bar-word') && b.closest('.path-strip')) || (b.matches('.top-bar-word') && a.closest('.path-strip'));
  const seen = parts.map((e) => ({ name: e.className.slice(0, 24) || e.tagName, r: e.getBoundingClientRect(), e }));
  const out = seen.filter((p) => p.r.left < 0 || p.r.right > innerWidth + 0.5).map((p) => `${p.name} is off the screen`);
  for (const a of seen) for (const b of seen) if (a !== b && !a.e.contains(b.e) && !b.e.contains(a.e) && !hangs(a.e, b.e) && a.r.left < b.r.left && a.r.right > b.r.left + 1 && Math.min(a.r.bottom, b.r.bottom) > Math.max(a.r.top, b.r.top) + 2) out.push(`${a.name} on ${b.name}`);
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

test('on an iPhone, as a home-screen app: the header stays, and the arrows are the way back', async ({ baseURL }) => {
  test.skip(!phone(), 'an iPhone');
  expect((await promisify(execFile)(process.execPath, ['scripts/check-header-iphone.mjs', baseURL!], { timeout: 80_000 })).stdout).toContain('ok');
});

test("far down a page its name in the path wears an arrow, and goes back to the top; so does the tab you're on", async ({ page }) => {
  const errors = watch(page);
  await reach(page);
  await page.goto(`/g/${GAME}/units`);
  const name = path(page).locator('.bar-end a'), arrow = path(page).locator('[data-to-top]');
  await expect(name).toBeVisible();
  await expect(arrow).toHaveCount(0);
  // Again until it's there: a page still filling in is too short to go that far.
  const down = () => expect.poll(() => page.evaluate(() => { window.scrollTo({ top: window.innerHeight * 2, behavior: 'instant' }); return window.scrollY / window.innerHeight; })).toBeGreaterThan(1.9);
  await down();
  await expect(arrow).toBeVisible();
  await name.click();
  await expect.poll(() => y(page)).toBe(0);
  await expect(arrow).toHaveCount(0);
  if (phone()) {
    await down();
    await page.locator('.app-tabs a[data-on]:not([tabindex="-1"])').click();
    await expect.poll(() => y(page)).toBe(0);
  }
  expect(errors, 'console errors').toEqual([]);
});
