import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { live } from '../scripts/local/only-local.mjs';
import { askOnce } from './live-once';

// Shared by the Playwright specs in e2e/. Each spec covers one area of the site; quick.spec.ts is the
// small set run all the time (npm run test:quick), the rest run with it before pushing (npm run test:full).

/** Console errors and uncaught exceptions while the page is open. A file that failed to load is named (the browser's
 *  message alone doesn't say which). */
export function watch(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    // Safari says so of a viewport setting it doesn't know (WebKit runs).
    if (m.type() !== 'error' || m.text().startsWith('Viewport argument key')) return;
    const url = m.text().startsWith('Failed to load resource') ? m.location()?.url : '';
    errors.push(url ? `${m.text()} ${url}` : m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  // On the live site (npm run test:live): each question is asked of the live database once a run. Not
  // waited for: Playwright does things in the order it's told, so this is in place before the test opens a page.
  if (live) askOnce(page, realUrl(), `${process.env.SMOKE_RESULTS}/asked`).catch(() => {});
  return errors;
}

/**
 * Keeps a screenshot in test-results/smoke/<width>-<name>.png. The text cursor is left as it is: hiding it, Playwright
 * writes `caret-color` onto the page's text boxes, and a page still starting up (a busy full run) then reports a
 * hydration mismatch (the sign-in test's flake, 2026-12-19).
 */
export async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/smoke/${test.info().project.name}-${name}.png`, caret: 'initial' });
}

/** A JSON answer for a stood-in request. It says any page may read it, as the database does: Safari's engine (the iPhone runs)
 *  holds a stood-in answer to that, where Chrome doesn't. */
export const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }, body: JSON.stringify(body) });

/** Somebody with a profile to look at: made up on this PC (scripts/local/fill.ts), Matt's own on the live site. */
export const VILLAGER = live ? 'stormyreigns' : 'juniper';

/** Where the real database's address and key are: this PC's, or the live one's when that was asked for (docs/local-database.md). */
const ENV = live ? '.env.live' : '.env.local';

/** The database address the site being tested uses: the stand-in's (playwright.config.ts sets it), or the real one. */
export const supabaseUrl = (): string => process.env.NEXT_PUBLIC_SUPABASE_URL ?? realUrl();

/** The real database's address, behind the stand-in. Only for a test about the database itself. */
export function realUrl(): string {
  try {
    const env = readFileSync(ENV, 'utf8');
    return /NEXT_PUBLIC_SUPABASE_URL=(\S+)/.exec(env)?.[1] ?? '';
  } catch { return ''; }
}

/** The Supabase key the site uses in the browser (public). */
export function supabaseKey(): string {
  try {
    const env = readFileSync(ENV, 'utf8');
    return /NEXT_PUBLIC_SUPABASE_(?:PUBLISHABLE|ANON)_KEY=(\S+)/.exec(env)?.[1] ?? '';
  } catch { return ''; }
}

/**
 * Signs in a made-up account, `daysOld` days old: a session cookie (for the site being tested) its Supabase client reads, and the
 * database's answers about who that is. Other database requests go through as a signed-out visitor. `id`: another made-up
 * player, such as the one who moderates the made-up games (scripts/test-games.mjs).
 */
export async function fakeSignIn(page: Page, daysOld = 1, id = '99999999-9999-4999-8999-999999999999', meta: Record<string, unknown> = {}) {
  const base = supabaseUrl();
  const ref = new URL(base).hostname.split('.')[0];
  const created = new Date(Date.now() - daysOld * 86400000).toISOString();
  const user = { id, aud: 'authenticated', role: 'authenticated', email: 'new@example.test', app_metadata: { provider: 'email' }, user_metadata: meta, created_at: created };
  const b64 = (s: string) => Buffer.from(s).toString('base64url');
  const token = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ sub: id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.sig`;
  const session = { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'fake', user };
  await page.context().addCookies([{ name: `sb-${ref}-auth-token`, value: 'base64-' + b64(JSON.stringify(session)), url: test.info().project.use.baseURL ?? 'http://localhost:3000' }]);
  await page.route(`${base}/auth/v1/**`, (route) => json(route, route.request().url().includes('/user') ? user : {}));
  await page.route(`${base}/rest/v1/profiles*`, (route) => {
    const profile = { id, username: 'newcomer', display_name: 'Newcomer', is_founder: false, created_at: created };
    return json(route, route.request().headers().accept?.includes('vnd.pgrst.object') ? profile : [profile]);
  });
  await page.route(`${base}/rest/v1/moderators*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/flags*`, (route) => json(route, []));
  // The player's own "Show in my app" list: signed-in only (visitors are refused it, a 401 and a console error), and
  // read on every game page, so the made-up player has an empty one. Specs that need shown updates stand in their own.
  await page.route(`${base}/rest/v1/draft_shows*`, (route) => route.request().method() === 'GET'
    ? json(route, [])
    : route.fulfill({ status: route.request().method() === 'DELETE' ? 204 : 201 }));
  // Their marks and what they put together, asked for on every game page: none, unless a spec keeps them (my-play.spec.ts).
  await page.route(`${base}/rest/v1/rpc/my_play*`, (route) => json(route, { marks: [], links: [] }));
  // Their own pins, looked for on every map: none, unless a spec keeps them (map-pins.ts).
  await page.route(`${base}/rest/v1/player_maps*`, (route) => json(route, []));
  // Their shared sheets, looked for by a chat's "#": none, unless a spec keeps them (sheets.spec.ts).
  await page.route(`${base}/rest/v1/player_sheets*`, (route) => json(route, []));
  // Chats (Build 29): this account follows and has nothing new, unless a spec stands in more (chat-reach.spec.ts).
  await page.route(`${base}/rest/v1/chat_thread_marks*`, (route) => {
    const q = new URL(route.request().url()).searchParams;
    return json(route, q.has('follow') ? [] : [{ thread_key: q.get('thread_key')?.startsWith('eq.') ? q.get('thread_key')!.slice(3) : null, follow: null, last_read_id: 1e12 }]);
  });
  // Saves, and whether you may pin: signed-in only too (pins.spec.ts stands in more).
  await page.route(`${base}/rest/v1/rpc/can_pin*`, (route) => json(route, false));
  for (const t of ['chat_saves', 'chat_mentions', 'inbox', 'rpc/my_chats', 'rpc/mark_chat_read', 'rpc/follow_chat_thread', 'rpc/my_concerns', 'rpc/staff_concerns', 'rpc/staff_reports', 'rpc/staff_bans', 'rpc/reported_here']) await page.route(`${base}/rest/v1/${t}*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/rpc/my_chat_counts*`, (route) => json(route, [{ threads: 0, mentions: 0, total: 0 }]));
  // The live line refuses a made-up sign-in too, and would be asked again every few seconds: it's answered here, and says
  // nothing. A spec's own stand-in (live-line.ts), on its page, goes first.
  await page.context().routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => {
    ws.onMessage((raw) => {
      if (typeof raw !== 'string') return;
      const [join, ref, topic, event, payload] = JSON.parse(raw);
      const asked = ((payload?.config?.postgres_changes ?? []) as object[]).map((c, i) => ({ ...c, id: i + 1 }));
      if (ref) ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response: event === 'phx_join' ? { postgres_changes: asked } : {} }]));
    });
  });
  await page.context().route(`${base}/realtime/v1/api/broadcast/**`, (route) => route.fulfill({ status: 202 }));
  // Anything else goes to the database as a visitor (the made-up token would be refused).
  await page.route(`${base}/rest/v1/**`, (route) => {
    const h = route.request().headers();
    return route.fallback({ headers: { ...h, authorization: `Bearer ${h.apikey}` } });
  });
}


/** Signed out, a page gets what every reader asks from the site's own answer (src/lib/asked.ts). A spec that stands in for the database's answers
 *  says there's none to be had, so the browser asks the database itself, as it does when that answer fails. */
export const asksItself = (page: Page) => page.route('**/api/asked/**', (route) => route.fulfill({ status: 204 }));

/** Types in the Page's search (Build 63) until its list answers: typing before the page has started up is lost. Returns the list. */
export async function pageSearch(page: Page, words: string) {
  const box = page.locator('[data-page-search]:visible').getByRole('searchbox'), list = page.getByRole('region', { name: 'Search results' });
  await expect(async () => {
    await box.fill(words, { timeout: 1000 });
    await expect(list).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  return list;
}

/**
 * A Block's "…" on a phone: in its header, or, on a Page with several Blocks, in the pinned row of Blocks while it's the one in view
 * (Build 71). Matches nothing on a computer there.
 */
export const blockMore = (page: Page, block: string) => page.locator(`#${block}:visible [data-block-head] [data-block-more], [data-tools-for="${block}"]:visible [data-block-more]`);

/**
 * A Block's Download, Share or Chat button (Build 63): in its header on a computer, behind its "…" on a phone. Presses it.
 * `block`: the Block's id.
 */
export async function blockTool(page: Page, block: string, tool: 'Download' | 'Share' | 'Chat') {
  const head = page.locator(`#${block}:visible [data-block-head]`), more = blockMore(page, block);
  const phone = (page.viewportSize()?.width ?? 1280) < 640, tab = page.locator(`[data-chip="${block}"]:visible`);
  await expect(async () => {
    // Another Block is the one in view: its tab brings this one's tools.
    if (phone && !await more.isVisible() && await tab.count()) { await tab.click({ timeout: 1000 }); await expect(more).toBeVisible({ timeout: 1000 }); }
    if (await more.isVisible()) {
      const menu = page.locator('[role="dialog"][aria-label^="More for "]');
      if (!await menu.isVisible()) await more.click({ timeout: 1000 });
      await menu.getByRole('button', { name: tool === 'Chat' ? /^(Chat|Start a chat)/ : tool }).click({ timeout: 1000 });
    } else await head.locator(`[data-block-tool="${tool.toLowerCase()}"] button`).first().click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

/** The Workshop's Add Block, which is in the Page's Builder tools (Build 63b). */
export async function openAddBlock(page: Page) {
  const add = page.getByRole('menuitem', { name: /^Add Block/ });
  await expect(async () => {
    if (!await add.isVisible()) await page.getByRole('button', { name: /^Builder tools for the/ }).click({ timeout: 1000 });
    await add.click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

/** The front page's links (HomeLinks.tsx): after its first posts, or in a wide screen's left column once the big gems have scrolled away. */
export async function homeLinks(page: Page) {
  const nav = page.getByRole('navigation', { name: 'More of the village' }).locator('visible=true');
  await expect(async () => {
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect(nav).toBeVisible({ timeout: 500 });
  }).toPass();
  return nav;
}
