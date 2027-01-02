import { test, expect, type Page } from '@playwright/test';
import { message, post, DRAFT, KESTREL } from './forum-world';
import { asksItself, fakeSignIn, json, supabaseUrl, watch } from './helpers';
import { inSite, mark, reach } from './reach-world';

// The site asks the database for no more than it needs (docs/database-use.md): who's signed in once a page, a chat once,
// a signed-out read without asking the browser's permission, and no live line for someone only reading.

const GAME = 'fortunes-weave', ME = '99999999-9999-4999-8999-999999999999';

/** What the page asks the database, as it asks it. */
function asks(page: Page) {
  const seen: { path: string; url: string; headers: Record<string, string> }[] = [];
  page.on('request', (r) => {
    if (r.method() === 'GET' && r.url().startsWith(`${supabaseUrl()}/rest/v1/`)) seen.push({ path: new URL(r.url()).pathname.split('/').pop()!, url: decodeURIComponent(r.url()), headers: r.headers() });
  });
  return seen;
}
const settled = (page: Page) => page.waitForLoadState('networkidle').catch(() => {});

test('who is signed in is asked once, however many parts of the page want to know, and not again on the next page', async ({ page }) => {
  await fakeSignIn(page);
  const errors = watch(page), seen = asks(page);
  const mine = () => [seen.filter((r) => r.path === 'profiles' && r.url.includes(`id=eq.${ME}`)).length, seen.filter((r) => r.path === 'moderators').length];
  await page.goto(`/g/${GAME}`);
  await expect(page.getByRole('button', { name: /Signed in as/ }).first()).toBeVisible();
  await settled(page);
  expect(mine()).toEqual([1, 1]);
  await page.getByRole('link', { name: /Items/ }).first().click();
  await page.waitForURL(`**/g/${GAME}/items`);
  await settled(page);
  expect(mine()).toEqual([1, 1]);
  expect(errors).toEqual([]);
});

test('the Workshop reads its chat and its Drafts once for someone signed in', async ({ page }) => {
  await fakeSignIn(page);
  const seen = asks(page);
  // The first page after signing in, this device doesn't know them yet.
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('village:me'))).not.toBeNull();
  seen.length = 0;
  await page.goto(`/g/${GAME}/workshop`);
  await expect(page.locator('li.msg').first()).toBeAttached();
  await settled(page);
  expect(seen.filter((r) => r.path === 'chat_messages' && r.url.includes('select=*') && r.url.includes('limit=300')).length).toBe(1);
  expect(seen.filter((r) => r.path === 'drafts' && r.url.includes('limit=200') && r.url.includes('content')).length).toBe(1);
  expect(seen.filter((r) => r.path === 'draft_scores').length).toBe(1);
});

const FORUM = `/g/${GAME}/forum`;
// A game's forum was 8, 2 more for "Busy elsewhere" and five lines; its last 7 are Build 91's second slice.
// What was 7 on a game's home, 5 on Items, 7 on an item's own address and 4 on the forum home (docs/database-use.md, "Signed out").
for (const [name, path, most] of [["a game's home", `/g/${GAME}`, 0], ['Items', `/g/${GAME}/items`, 0], ['Units', `/g/${GAME}/units`, 0], ["an item's own address", `/g/${GAME}/items/silver-shield`, 2], ['the forum home', '/forums', 0], ['the front page', '/', 0], ["a game's forum", FORUM, 7]] as const) {
  test(`${name} asks the database ${most || 'nothing'} for someone signed out, and holds no live line open`, async ({ page }) => {
    let lines = 0, ours = 0;
    // As a person's browser: who's here now is never listened for in a test's (here.ts), so a line opened for it would go unseen.
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
    page.on('websocket', (ws) => { if (ws.url().includes('/realtime/')) lines += 1; });
    page.on('response', (r) => { if (r.url().includes('/api/asked/') && r.status() === 200) ours += 1; });
    const errors = watch(page), seen = trips(page);
    await page.goto(path);
    if (path === FORUM) {
      // Down to its end, where "Busy elsewhere" is: the forum home's kept answer.
      await expect(page.getByRole('list', { name: 'Chats' })).toBeVisible();
      await expect(async () => { await page.keyboard.press('End'); expect(ours).toBeGreaterThan(0); }).toPass();
    }
    await expect.poll(() => ours).toBeGreaterThan(0);
    await settled(page);
    // A dev server draws everything twice, so an answer not yet kept is asked for twice there.
    expect(process.env.SMOKE_URL ? new Set(seen.map((r) => r.whole)).size : seen.length, seen.map((r) => r.whole).join('\n')).toBeLessThanOrEqual(most);
    expect(lines).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('with no answer of ours to be had, a visitor reads a game with plain requests and holds no live line open', async ({ page }) => {
  await asksItself(page);
  let lines = 0;
  page.on('websocket', (ws) => { if (ws.url().includes('/realtime/')) lines += 1; });
  const errors = watch(page), seen = asks(page);
  await page.goto(`/g/${GAME}/items`);
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  await settled(page);
  for (const r of seen) {
    expect(r.url).toContain('apikey=');
    expect(Object.keys(r.headers).filter((h) => ['authorization', 'apikey', 'x-client-info', 'accept-profile'].includes(h)), r.url).toEqual([]);
  }
  expect(lines).toBe(0);
  expect(errors).toEqual([]);
});

/** Everything the page asks the database, "who am I" and the questions that are posted included. */
function trips(page: Page) {
  const seen: { what: string; whole: string }[] = [], base = supabaseUrl();
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!r.url().startsWith(base) || r.method() === 'OPTIONS' || !/^\/(rest|auth)\/v1\//.test(u.pathname)) return;
    // The key goes in the address or in a header: the same question either way.
    u.searchParams.delete('apikey');
    seen.push({ what: `${r.method()} ${u.pathname.replace(/^\/(rest|auth)\/v1\//, '')}`, whole: `${r.method()} ${decodeURIComponent(u.pathname + u.search)} ${r.postData() ?? ''}` });
  });
  return seen;
}
const twice = (seen: { whole: string }[]) => [...new Set(seen.map((r) => r.whole))].filter((q) => seen.filter((r) => r.whole === q).length > 1);
const count = (seen: { what: string }[], what: string) => seen.filter((r) => r.what === what).length;

/** A forum with what costs the most: my own wins among its lines, somebody else's, a busy comment, and chats I follow. */
async function busyForum(page: Page) {
  const w = await reach(page), live = '00000000-0000-4000-8000-0000000000c2';
  await page.route(`${supabaseUrl()}/rest/v1/profiles*`, (r) => ((new URL(r.request().url()).searchParams.get('id') ?? '').includes(KESTREL)
    ? json(r, [{ id: KESTREL, username: 'kestrel_fw', display_name: 'Kestrel' }, { id: ME, username: 'newcomer', display_name: 'Newcomer' }]) : r.fallback()));
  w.drafts.push({ ...w.drafts[0], id: live, card_id: w.card, title: 'Eshmel', status: 'stable', author_id: ME });
  const says = (id: number, h: number, event: Record<string, unknown>) => message(id, 'A line.', h, { kind: 'system', thread_key: `line:${id}`, event });
  w.rows.push(
    says(800060, 0.2, { type: 'busy', message: 800004 }),
    says(800061, 0.4, { type: 'win', draft: live, action: 'edit', isNew: false, parts: ['icon'], builders: [ME, KESTREL] }),
    says(800062, 0.6, { type: 'win', batch: DRAFT, block: 'units', count: 14, builders: [ME] }),
    says(800063, 0.8, { type: 'win', batch: DRAFT, block: 'items', count: 3, builders: [KESTREL] }),
    post(800070, 'Which class for Eshmel?', 'She keeps dying.', 2, 'builds'), inSite(800071, 'New here.', 1),
  );
  const here = { scope: 'game', game_id: GAME };
  w.marks.push(mark('post:800005', { follow: 'self' }), mark('post:800001', { ...here, last_read_id: 800001 }), mark(`card:${w.card}`, { ...here, last_read_id: 800004 }));
}
// What each came down to with a list and Yours in one answer each (Build 77, slice 2; docs/forums.md, "Fewer trips").
const FORUMS = [
  { name: "a game's forum", path: `/g/${GAME}/forum`, first: '[aria-label="Chats"] > li', limit: 20 },
  { name: 'the forum home', path: '/forums', first: '[data-forums-home] [data-your-chat]', limit: 15 },
];
for (const { name, path, first, limit } of FORUMS) for (const known of [true, false]) {
  test(`${name} opens in under ${limit} questions, "who am I" once and none twice (${known ? 'a device that knows them' : 'a new device'})`, async ({ page }) => {
    await busyForum(page);
    const errors = watch(page);
    if (known) {
      await page.goto('/start');
      await expect.poll(() => page.evaluate(() => localStorage.getItem('village:me'))).not.toBeNull();
      await settled(page);
    }
    const seen = trips(page);
    await page.goto(path);
    await expect(page.locator(first).first()).toBeVisible();
    await settled(page);
    const list = seen.map((r) => r.what).sort().join('\n');
    expect(count(seen, 'GET user'), list).toBe(1);
    expect(twice(seen)).toEqual([]);
    // A forum short enough to show "Busy elsewhere" at once, as this one is on a computer, asks for that too: one list, and its votes.
    // A line about a comment reads that comment, and a home with nothing busy its starters. My new win is kept with my sign-in: a save, not a question.
    const elsewhere = await page.getByRole('region', { name: 'Busy elsewhere' }).isVisible() ? 2 : 0, extra = elsewhere + (path === '/forums' ? count(seen, 'GET pinned_posts') : Number(await page.locator('[data-forum-line="busy"]').first().isVisible()));
    expect(extra - elsewhere, 'one more at most').toBeLessThanOrEqual(1);
    expect(seen.length - count(seen, 'PUT user'), list).toBeLessThan(limit + extra);
    // The Workshop's chat is one read, whoever is looking (none on the forum home).
    expect(seen.filter((r) => r.whole.includes('/chat_messages') && r.whole.includes('limit=300')).length).toBeLessThanOrEqual(1);
    // What the game's page came with isn't asked for again: its Pages, its Blocks, an entry's card.
    if (path !== '/forums') for (const t of ['app_pages', 'game_blocks', 'card_pointers']) expect(count(seen, `GET ${t}`), t).toBe(0);
    expect(errors).toEqual([]);
  });
}
