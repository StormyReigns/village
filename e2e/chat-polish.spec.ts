import { test, expect, type Page } from '@playwright/test';
import { GAME, message, post, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 42 (docs/forums.md, "Cards, motion and taps"): nothing jumps as a chat opens and its cards fill in.
const HELP = 842100;

/** A Help post, never opened, whose replies hold every kind of card. */
function cards(w: World, origin: string) {
  const say = (n: number, body: string) => message(HELP + n, body, 5 - n / 10, { thread_key: `post:${HELP}` });
  w.rows.push(post(HELP, 'Which one first?', 'Two on my list.', 6, 'help'),
    say(1, `${origin}/g/${GAME}/forum?msg=800004`),
    say(2, `${origin}/g/${GAME}/units/eshmel`),
    say(3, `${origin}/g/${GAME}/forum?msg=999999`),
    say(4, `Start with <#${GAME}:card:${w.card}> I think`),
    say(5, `Or <#${GAME}:block:units>, or <#${GAME}:card:${w.card}>.`), say(6, "And then the rest."));
}

/** Where every message on screen is, each frame from the first one drawn: what moved, and how far. */
async function watchMoves(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { moves: { id: string; from: number; to: number; at: number }[] };
    w.moves = [];
    let was = new Map<string, number>(), list: Element | null = null;
    const look = () => {
      const now = [...document.querySelectorAll<HTMLElement>('[data-chat-list]')].find((e) => e.offsetHeight) ?? null, at = new Map<string, number>();
      if (now !== list) { was = new Map(); list = now; }
      const edge = now?.getBoundingClientRect();
      for (const m of now?.querySelectorAll<HTMLElement>('[data-message]') ?? []) {
        const r = m.getBoundingClientRect(), id = m.dataset.message!, had = was.get(id);
        at.set(id, r.top);
        if (had !== undefined && Math.abs(had - r.top) > 1 && r.bottom > edge!.top && Math.min(had, r.top) < edge!.bottom) w.moves.push({ id, from: Math.round(had), to: Math.round(r.top), at: Math.round(performance.now()) });
      }
      was = at;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}
const moves = (page: Page) => page.evaluate(() => (window as unknown as { moves: unknown[] }).moves);

/** The heights of the cards and chat windows on screen, or of their loading shapes. */
const sizes = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-link-card],[aria-label="Loading a link"],[aria-label="Loading a chat"],[data-chat-window]')].filter((e) => e.offsetHeight).map((e) => e.offsetHeight));

for (const how of ['link', 'list'] as const) {
  test(`nothing moves as a chat with cards opens (by its ${how})`, async ({ page, baseURL }) => {
    const errors = watch(page), w = await world();
    await fakeSignIn(page, 30);
    await stand(page, w);
    cards(w, baseURL!);
    // Never opened: it starts at its question, not at the newest.
    await page.route(`${supabaseUrl()}/rest/v1/chat_thread_marks*`, (r) => json(r, []));
    // What the cards show comes late, so their loading shapes are really seen.
    await page.route(`${supabaseUrl()}/rest/v1/**`, async (r) => {
      if (/card_pointers|app_pages|game_blocks|id=eq\.(800004|999999)/.test(r.request().url())) await new Promise((x) => setTimeout(x, 900));
      await r.fallback().catch(() => {});
    });
    await watchMoves(page);
    if (how === 'link') await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
    else {
      await page.goto(`/g/${GAME}/forum`);
      await page.locator(`[data-chat-row="post:${HELP}"] a`).first().click();
    }
    await expect(page.locator(`#msg-${HELP + 1}`)).toBeVisible();
    await expect(page.getByLabel('Loading a link').first()).toBeVisible();
    const loading = await sizes(page);
    if (how === 'link') await shoot(page, 'chat-cards-loading');
    await expect(page.locator('[data-link-card="message"]')).toBeVisible();
    await expect(page.locator('[data-link-card="gone"]')).toBeVisible();
    await page.waitForTimeout(1500);
    if (how === 'link') await shoot(page, 'chat-cards-loaded');
    expect(loading.length).toBeGreaterThan(4);
    expect(await sizes(page)).toEqual(loading);
    expect(await moves(page)).toEqual([]);
    // The ones further down load as they come near, at the size their shapes had.
    await page.locator(`#msg-${HELP + 6}`).scrollIntoViewIfNeeded();
    await expect(page.getByLabel(/^Loading a (link|chat)$/)).toHaveCount(0);
    await page.waitForTimeout(600);
    expect(await sizes(page)).toEqual(loading);
    if (how === 'link') await shoot(page, 'chat-windows-loaded');
    expect(errors).toEqual([]);
  });
}

test('a time line shows after 15 quiet minutes, and not after 5', async ({ page }) => {
  const errors = watch(page), w = await world(), T = 842200, now = new Date();
  await fakeSignIn(page, 30);
  await stand(page, w);
  // From noon today or, in the morning, noon yesterday, so no message lands on another day.
  const noon = new Date(now); noon.setHours(12, 0, 0, 0); if (noon > now) noon.setDate(noon.getDate() - 1);
  const when = (min: number) => new Date(noon.getTime() + min * 60000 - 3600000).toISOString();
  const say = (n: number, min: number, body: string) => ({ ...message(T + n, body, 0, { thread_key: `post:${T}` }), created_at: when(min) });
  w.rows.push({ ...post(T, 'Fishing tonight?', 'The lake is calm.', 0, 'help'), created_at: when(0) },
    say(1, 5, 'Five minutes on'), say(2, 20, 'Fifteen after that'), say(3, 34, 'Fourteen after that'), say(4, 59, 'And a long think'));
  await page.goto(`/g/${GAME}/forum?chat=post:${T}`);
  await expect(page.locator(`#msg-${T + 4}`)).toBeVisible();
  const pauses = page.locator('[data-pause]');
  await expect(pauses).toHaveCount(2);
  await expect(pauses.first()).toHaveText(/^(Today|Yesterday) 11:20\sAM$/);
  await expect(page.locator(`li:has(#msg-${T + 2}), li#msg-${T + 2}`).first()).toBeVisible();
  // Each sits right above the message that broke the quiet.
  const order = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-pause],[data-message]')].filter((e) => e.offsetHeight).map((e) => e.dataset.message ?? 'pause'));
  expect(order).toEqual([T, T + 1, 'pause', T + 2, T + 3, 'pause', T + 4].map(String));
  await shoot(page, 'chat-time-line');
  expect(errors).toEqual([]);
});

/** What's under 44px to tap, its unseen edge counted. */
const small = (page: Page, inside: string) => page.evaluate((q) => {
  const out: string[] = [];
  for (const box of document.querySelectorAll(q)) for (const e of box.querySelectorAll<HTMLElement>('a,button')) {
    const r = e.getBoundingClientRect();
    // The path's last part is where you are: it does nothing.
    if (e.getAttribute('aria-current') === 'page') continue;
    if (!r.width || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const a = getComputedStyle(e, '::after'), grown = e.classList.contains('tap') && a.position === 'absolute';
    const wide = r.width - (grown ? 2 * parseFloat(a.left) : 0), high = r.height - (grown ? 2 * parseFloat(a.top) : 0);
    // A word in the path is as wide as the word.
    if (high < 43.5 || (wide < 43.5 && !e.closest('nav'))) out.push(`${e.getAttribute('aria-label') ?? e.textContent} ${Math.round(wide)}x${Math.round(high)}`);
  }
  return out;
}, inside);

test('everything in the shell, the message menu and the chat home is 44px to tap on a phone', async ({ page }) => {
  test.skip(test.info().project.name !== 'phone', 'touch only');
  const w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  const m = page.locator('[data-message="800002"] .whitespace-pre-wrap').first();
  await expect(m).toBeVisible();
  expect(await small(page, '[data-chat-header]')).toEqual([]);
  await page.addStyleTag({ content: 'nextjs-portal { display: none; }' });
  await page.waitForTimeout(500);
  const at = (await m.boundingBox())!, touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x + 20, y: at.y + 8 }] });
  await page.waitForTimeout(700);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('dialog', { name: 'Message options' })).toBeVisible();
  await page.waitForTimeout(400);
  expect(await small(page, '[role="dialog"]')).toEqual([]);
  await page.goto('/forum');
  await expect(page.locator('[data-chat-row="post:800005"]')).toBeVisible();
  expect(await small(page, '[data-chat-header], [data-topics]')).toEqual([]);
});
