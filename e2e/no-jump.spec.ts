import { test, expect, type Page } from '@playwright/test';
import { fakeSignIn, watch } from './helpers';

// Nothing moves once it's drawn (CLAUDE.md, "Motion and loading"; src/lib/first-draw.ts): the front door of a game and of the forums, a game's
// forum and the Village's, a long Page and an entry's own address, for someone new, someone who's been here, and someone signed in. Answers come late, as on a phone, so what has no place held shows. What moved,
// and for made-up villagers with chats: scripts/perf-shift.mjs.
const GAME = '/g/fortunes-weave', FORUMS = [`${GAME}/forum`, '/g/ocarina-of-time/forum', '/forum'], LISTS = [`${GAME}/items`, `${GAME}/items/silver-shield`, '/g/ocarina-of-time/items'], UNIT = `${GAME}/units/alexandra`, PAGES = [GAME, '/forums', `${GAME}/forums`, ...FORUMS, UNIT, ...LISTS];
/** Under 0.1 is good, over 0.25 is poor (Google's yardstick). */
const MOST = 0.1;

async function shift(page: Page, path: string) {
  await page.addInitScript(() => {
    const w = window as unknown as { moved: number };
    w.moved = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) w.moved += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.route(/\/(rest\/v1|api\/asked)\//, async (r) => { await new Promise((ok) => setTimeout(ok, 250)); await r.fallback().catch(() => {}); });
  await page.goto(path);
  await expect(path === UNIT ? page.getByRole('dialog', { name: 'Alexandra', exact: true }) : LISTS.includes(path) ? page.locator('.items-section [data-entry]').first() : path === GAME ? page.locator('section[aria-labelledby="just-built"]') : FORUMS.includes(path) ? page.locator('.forum-list [data-chat-row]').first() : page.locator('[data-forum-row] time').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('main .shimmer:visible')).toHaveCount(0, { timeout: 20_000 });
  await page.waitForTimeout(500);
  return page.evaluate(() => (window as unknown as { moved: number }).moved);
}
const beenHere = (page: Page) => page.addInitScript(() => {
  localStorage.setItem('village:fortunes-weave:recent', JSON.stringify(['Alexandra', 'Eshmel', 'Sirocco'].map((name) => ({ name, href: `/g/fortunes-weave/units?e=units.${name.toLowerCase()}`, where: 'Units' }))));
  localStorage.setItem('village:fortunes-weave:prefs', JSON.stringify({ route: 'theodora', spoilers: false }));
});

for (const path of PAGES) test(`${path} stays put as it fills in`, async ({ page }) => {
  const errors = watch(page);
  expect(await shift(page, path), 'for someone new').toBeLessThan(MOST);
  await beenHere(page);
  expect(await shift(page, path), "for someone who's been here").toBeLessThan(MOST);
  if (path === GAME) await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the places held are the right ones before any of its code has run', async ({ page }) => {
  await page.route('**/_next/static/**/*.js*', (r) => r.abort());
  const fresh = page.getByRole('heading', { name: "New to Fortune's Weave?" }), ask = page.getByText('Which Flame Lord are you playing?'), signIn = page.getByText("Sign in to follow chats and see what's new for you.");
  await page.goto(GAME);
  await expect(fresh).toBeVisible(); await expect(ask).toBeVisible();
  await page.goto('/forums');
  await expect(signIn).toBeVisible();
  await beenHere(page);
  await page.goto(GAME);
  await expect(page.getByText('Coming up')).toBeVisible(); await expect(fresh).toBeHidden(); await expect(ask).toBeHidden();
  await fakeSignIn(page);
  await page.goto('/forums');
  await expect(page.getByRole('heading', { name: 'Yours' })).toBeVisible(); await expect(signIn).toBeHidden();
});
