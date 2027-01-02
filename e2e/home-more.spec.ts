import { test, expect, type Locator, type Page } from '@playwright/test';
import { dress, forumList, GAME, message, post, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';
import { frontPart } from '../src/lib/front';
import { FEED, feedAfter, feedCandidates, type FeedThread } from '../src/lib/home-feed';

// The front page's conversations keep coming (Build 92, docs/home.md, "They keep going"). Which ones, in what order: src/lib/home-feed.test.ts.
const phone = () => test.info().project.name === 'phone';
const feed = (page: Page) => page.locator('[data-home-feed]');
const cards = (page: Page) => feed(page).locator('[data-feed-row="thread"]');
const end = (page: Page, how: 'more' | 'over' | 'failed') => feed(page).locator(`[data-feed-end="${how}"]`);
const beenHere = (page: Page, recent: string[] = []) => page.addInitScript((g) => { localStorage.setItem('village:home-played', '1'); localStorage.setItem('village:recent-games', JSON.stringify(g)); }, recent);

/** `n` posts, each quieter than the one before, each with an answer. */
async function busy(n: number): Promise<World> {
  const w = await world();
  w.rows = Array.from({ length: n }, (_, i) => [post(1000 + i, `Question ${i + 1}`, `Words of ${i + 1}.`, i + 1, 'help'), message(5000 + i, `An answer to ${i + 1}`, i + 0.5, { thread_key: `post:${1000 + i}` })]).flat();
  return w;
}
/** The site's shared answer and its parts, as src/lib/front-answer.ts makes them. Gives the parts asked for. */
async function shared(page: Page, w: World, down: { now: boolean } = { now: false }) {
  const asked: string[] = [];
  await page.route(/\/api\/asked\/wanted/, (r) => json(r, []));
  await page.route(/\/api\/asked\/front/, (r) => {
    const search = new URL(r.request().url()).search, part = frontPart(search);
    if (part === null || (part && down.now)) return r.fulfill({ status: 204 });
    if (part) asked.push(search);
    const list = forumList(w, new URLSearchParams({ p_scope: 'games' })), games = [GAME, 'ocarina-of-time'];
    const threads = list.posts.map((p): FeedThread & { p: typeof p } => ({ p, id: p.id, title: '', place: { scope: 'game', game: p.game_id! }, author: { id: '' }, spoiler: Boolean(p.spoiler), replies: p.replies, reactions: 0, lastAt: p.last_at }));
    const after = feedAfter(threads, [], games, part?.game), from = part ? (part.page - 1) * FEED.rows : 0, posts = (part ? after.slice(from, from + FEED.rows) : feedCandidates(threads, [], games)).map((t) => t.p);
    const keys = posts.map((p) => `post:${p.id}`);
    return json(r, { list: { posts, topics: [], names: [] }, rows: w.rows.filter((x) => keys.includes(x.thread_key!)).map((x) => ({ ...dress(x), votes: [] })).sort((a, b) => b.id - a.id), things: {}, videos: {}, talk: {}, more: after.length > (part ? from + FEED.rows : 0) });
  });
  return asked;
}
const watchShift = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { moved: number };
  w.moved = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) w.moved += e.value; }).observe({ type: 'layout-shift', buffered: true });
});
/** Down the page a screen at a time, as a reader goes, until `done`. */
async function down(page: Page, done: () => Promise<boolean>) {
  for (let i = 0; i < 80 && !(await done()); i++) { await page.evaluate(() => window.scrollBy({ top: window.innerHeight * 0.8, behavior: 'instant' })); await page.waitForTimeout(120); }
}

test('signed out, more come by themselves until there are no more: no question to the database, and nothing moves', async ({ page }) => {
  const errors = watch(page), w = await busy(30), questions: string[] = [];
  await beenHere(page);
  await watchShift(page);
  await stand(page, w);
  const asked = await shared(page, w);
  page.on('request', (r) => { if (r.url().startsWith(`${supabaseUrl()}/rest/`)) questions.push(r.url()); });
  await page.goto('/');
  await expect(cards(page).first()).toBeVisible();
  // No more than what's about to be reached is asked for.
  await page.waitForTimeout(500);
  expect(await cards(page).count()).toBeLessThanOrEqual(3 * FEED.rows);
  await expect(end(page, 'more')).toHaveCount(1);
  await down(page, async () => (await end(page, 'over').count()) > 0);
  await expect(end(page, 'over')).toContainText("That's every conversation for now.");
  await expect(end(page, 'over').getByRole('link', { name: 'Go to the forums' })).toHaveAttribute('href', /^\/forums/);
  expect(await cards(page).getByRole('heading').allTextContents()).toEqual(Array.from({ length: 30 }, (_, i) => `Question ${i + 1}`));
  await expect(cards(page).last()).toContainText('An answer to 30');
  expect(asked).toEqual(['?page=1', '?page=2', '?page=3']);
  expect(questions).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { moved: number }).moved)).toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

test('signed in they come from the list already here, in the same order', async ({ page }) => {
  const errors = watch(page);
  await beenHere(page);
  await fakeSignIn(page, 30);
  await stand(page, await busy(20));
  await page.goto('/');
  await down(page, async () => (await end(page, 'over').count()) > 0);
  await expect(cards(page).getByRole('heading')).toHaveText(Array.from({ length: 20 }, (_, i) => `Question ${i + 1}`));
  await expect(cards(page).last()).toContainText('An answer to 20');
  expect(errors).toEqual([]);
});

test('back from a chat, the post you left is where it was', async ({ page }) => {
  const w = await busy(30);
  await beenHere(page);
  await stand(page, w);
  await shared(page, w);
  await page.goto('/');
  const left = cards(page).filter({ has: page.getByRole('heading', { name: 'Question 21', exact: true }) });
  await down(page, async () => (await left.count()) > 0);
  await left.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const y = (await left.boundingBox())!.y;
  await left.getByRole('heading').getByRole('link').click();
  await expect(page).toHaveURL(/chat=post(:|%3A)1020/);
  await page.goBack();
  await expect(left).toBeInViewport();
  await page.waitForTimeout(800);
  expect(Math.abs((await left.boundingBox())!.y - y)).toBeLessThan(3);
});

test('when the next ones can’t be had it says so, and Try again brings them', async ({ page }) => {
  const w = await busy(20), off = { now: true };
  await beenHere(page);
  await stand(page, w);
  await shared(page, w, off);
  await page.goto('/');
  await down(page, async () => (await end(page, 'failed').count()) > 0);
  await expect(cards(page)).toHaveCount(FEED.rows);
  off.now = false;
  await end(page, 'failed').getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => cards(page).count()).toBeGreaterThan(FEED.rows);
});

test('a wide screen keeps the games at the left and Just built at the right; anywhere else Just built is after the fourth post', async ({ page }) => {
  const errors = watch(page), w = await busy(20);
  await beenHere(page, [GAME]);
  await stand(page, w);
  await shared(page, w);
  await page.goto('/');
  const column = page.locator('[data-games-column]'), built = feed(page).locator('[data-built]');
  await expect(built).toHaveAttribute('data-built', phone() ? 'among' : 'side');
  const among = async () => {
    const at = (await built.boundingBox())!;
    expect(at.y).toBeGreaterThan((await cards(page).nth(3).boundingBox())!.y);
    expect(at.y).toBeLessThan((await cards(page).nth(4).boundingBox())!.y);
  };
  if (phone()) { await among(); await expect(column).toBeHidden(); return; }
  // At the top the big gems are in sight, so the small ones aren't yet.
  await expect(column).toHaveAttribute('inert', '');
  await down(page, async () => page.evaluate(() => window.scrollY > 2500));
  await expect(column).not.toHaveAttribute('inert', '');
  const mid = (await cards(page).nth(6).boundingBox())!, left = (await column.boundingBox())!, right = (await built.boundingBox())!, tall = page.viewportSize()!.height;
  expect(left.x + left.width).toBeLessThanOrEqual(mid.x);
  expect(right.x).toBeGreaterThanOrEqual(mid.x + mid.width);
  for (const c of [left, right]) { expect(c.y).toBeGreaterThan(52); expect(c.y + c.height).toBeLessThanOrEqual(tall); }
  const games = column.getByRole('navigation', { name: 'Games' });
  await expect(games.getByRole('link').first()).toHaveAttribute('href', `/g/${GAME}`);
  await expect(games.getByRole('link').last()).toHaveAttribute('href', '/start');
  await page.setViewportSize({ width: 1180, height: 800 });
  await expect(column).toBeHidden();
  await expect(built).toHaveAttribute('data-built', 'among');
  await among();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('Most wanted and the links are reached without the end: among the posts, or beside them on a wide screen', async ({ page }) => {
  const errors = watch(page), w = await busy(30);
  await beenHere(page);
  await stand(page, w);
  await shared(page, w);
  await page.route(/\/api\/asked\/wanted/, (r) => json(r, [{ name: 'Elden Ring', name_key: 'eldenring', asks: 7 }, { name: 'Silksong', name_key: 'silksong', asks: 4 }]));
  await page.goto('/');
  const wanted = page.getByRole('region', { name: 'Most wanted' }), links = page.getByRole('navigation', { name: 'More of the village' }).locator('visible=true');
  await expect(wanted.getByRole('link', { name: 'Start Elden Ring' })).toBeAttached();
  await expect(page.locator('footer')).toHaveCount(0);
  const top = async (of: Locator) => (await of.boundingBox())!.y;
  if (phone()) {
    await expect(links).toHaveCount(1);
    expect(await top(wanted)).toBeGreaterThan(await top(cards(page).nth(FEED.rows - 1)));
    expect(await top(links)).toBeGreaterThan(await top(wanted));
    await wanted.scrollIntoViewIfNeeded();
  } else await down(page, async () => page.evaluate(() => window.scrollY > 1500));
  // More posts come after them, so neither waits for an end.
  await expect(async () => expect(await cards(page).count()).toBeGreaterThan(FEED.rows)).toPass();
  if (phone()) expect(await top(cards(page).nth(FEED.rows))).toBeGreaterThan(await top(links));
  await expect(wanted).toBeInViewport({ ratio: 0.9 });
  if (!phone()) await expect(links).toBeInViewport({ ratio: 0.9 });
  await shoot(page, 'home-more-wanted');
  await links.getByRole('button', { name: 'Credits' }).click();
  await expect(page.getByRole('dialog', { name: 'Credits' })).toContainText('CC BY-SA');
  expect(errors).toEqual([]);
});

/** A busy page: what the watchers of the screen have to say waits, then comes all at once, oldest first, as a browser does it. */
const late = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { tellAll: () => void }, Real = window.IntersectionObserver;
  let hold = true;
  const waiting: (() => void)[] = [];
  w.tellAll = () => { hold = false; waiting.splice(0).forEach((tell) => tell()); };
  window.IntersectionObserver = class extends Real {
    constructor(hear: IntersectionObserverCallback, how?: IntersectionObserverInit) {
      const kept: IntersectionObserverEntry[] = [];
      super((seen, io) => {
        if (!hold) return hear(seen, io);
        if (!kept.length) waiting.push(() => hear(kept, io));
        kept.push(...seen);
      }, how);
    }
  };
});
const tellAll = (page: Page) => page.evaluate(() => (window as unknown as { tellAll: () => void }).tellAll());
/** Two frames or so: long enough for each watcher to have looked. */
const looked = (page: Page) => page.waitForTimeout(300);
const toEnd = (page: Page) => page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));

for (const [posts, what] of [[30, 'a long page'], [1, 'a page too short for the gems to leave']] as const) {
  test(`a busy browser telling of several moves at once: the last one counts (${what})`, async ({ page }) => {
    const errors = watch(page), w = await busy(posts);
    await beenHere(page);
    await late(page);
    await stand(page, w);
    await shared(page, w);
    await page.goto('/');
    await expect(cards(page)).toHaveCount(Math.min(posts, FEED.rows));
    await looked(page);
    await toEnd(page);
    await looked(page);
    await tellAll(page);
    if (!phone()) await expect(page.locator('[data-games-column]')).not.toHaveAttribute('inert', '');
    expect(errors).toEqual([]);
  });
}
