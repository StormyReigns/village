import { test, expect, type Page } from '@playwright/test';
import { watch, shoot, fakeSignIn, json, supabaseUrl } from './helpers';

// The front page's banner (Build 19, docs/home.md): find your game on the left, a ghost becoming an entry on the
// right (a strip under the search on a phone). Which cards it picks (the 24-hour window, the cap, no spoilers, the
// fallback) is checked in src/lib/banner.test.ts; here, that it draws, works and stays still when asked.

const card = (page: Page) => page.locator('[data-banner-card]').first();

test('the banner draws, with its card and both actions', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const banner = page.locator('header.home-banner');
  await expect(banner.getByRole('textbox', { name: 'Search games and everything in them' })).toBeVisible();
  await expect(banner.getByRole('link', { name: 'Start building' })).toBeVisible();
  await expect(card(page)).toBeVisible();
  // No AI-made art: the hill picture is gone.
  await expect(page.locator('img[src*="banner.jpg"]')).toHaveCount(0);
  // The search comes before the builders' strip (on a phone, the first thing a thumb reaches).
  const search = await banner.getByRole('textbox', { name: 'Search games and everything in them' }).boundingBox();
  const start = await banner.getByRole('link', { name: 'Start building' }).boundingBox();
  if (test.info().project.name === 'phone') expect(search!.y).toBeLessThan(start!.y);
  // Nothing spills sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'home-banner');
  expect(errors, 'console errors on the home page').toEqual([]);
});

test('the banner in the fantasy skin keeps to the skin', async ({ page }) => {
  const errors = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/lab/banner');
  const fantasy = page.getByRole('region', { name: 'Fantasy look' });
  await expect(fantasy.locator('[data-banner-card]')).toBeVisible();
  // The skin's colors: the banner is the skin's dark card, not the clean look's white.
  await expect(fantasy.locator('header.home-banner')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await fantasy.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle').catch(() => {});
  await fantasy.screenshot({ path: `test-results/smoke/${test.info().project.name}-home-banner-fantasy.png` });
  expect(errors, 'console errors on the banner lab').toEqual([]);
});

test('the search works from the banner', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const box = page.locator('header.home-banner').getByRole('textbox', { name: 'Search games and everything in them' });
  // Typing before the page has started up is lost, so type until the results show.
  await expect(async () => {
    await box.fill('oot');
    await expect(page.getByRole('link', { name: /Ocarina of Time.*Open the app/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await shoot(page, 'home-banner-search');
  await box.press('Escape');
  await expect(page.getByRole('heading', { name: 'Results' })).toHaveCount(0);
  expect(errors, 'console errors while searching').toEqual([]);
});

test('with reduced motion the card is finished and still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(card(page)).toHaveAttribute('data-state', 'entry');
  await expect(card(page)).toContainText('Added by');
  const first = await card(page).getAttribute('data-banner-card');
  // No autoplay: the same card, still finished, a while later.
  await page.waitForTimeout(4000);
  await expect(card(page)).toHaveAttribute('data-banner-card', first!);
  await expect(page.locator('.banner-stage')).toHaveAttribute('data-step', 'done');
  await expect(page.locator('.banner-queued')).toHaveCount(0);
});

test('the card starts as a ghost and becomes the entry', async ({ page }) => {
  await page.goto('/');
  await expect(card(page)).toHaveAttribute('data-state', 'ghost');
  await expect(card(page)).toHaveClass(/ghost-part/);
  await expect(card(page)).toHaveAttribute('data-state', 'entry', { timeout: 8000 });
  await expect(card(page)).toContainText('Added by');
});

test('tapping a finished card opens its entry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const href = await card(page).getAttribute('href');
  expect(href).toMatch(/^\/g\/[a-z0-9-]+\/[a-z0-9-]+\//);
  // The app may move a short entry address to its own form (/g/<game>/<page>?e=<block>.<entry>): either way, that entry.
  const [, game, pageId] = href!.split('/').slice(1);
  const entry = href!.split('/').pop()!.split('.').pop()!;
  await card(page).click();
  await expect(page).toHaveURL(new RegExp(`/g/${game}/${pageId}.*${entry}`));
  // Next keeps the page you left, hidden.
  await expect(page.locator('header.home-banner')).toBeHidden();
});

test('the video slot shows its placeholder', async ({ page }) => {
  test.skip(test.info().project.name === 'phone', 'the video card is on computers only');
  await page.goto('/');
  // While the page streams in, the slot's loading copy can still be there beside it for a moment: the last is the real one.
  const slot = page.locator('[data-video-placeholder]').last();
  await expect(slot).toBeVisible();
  await expect(slot).toContainText('What Village does');
  await expect(slot).toContainText('Coming soon');
});

// ------------------------------------------------------------------------------------------------- below the header
// Build 20 (docs/home.md): games straight after the search, a slim live strip under each gem, "No app for … yet" with
// Start it and Ask for it, Most wanted, and Just built saying what changed. Asks are stood in for here (the rules
// themselves are checked in supabase/tests/asks-check.mjs); how each change is worded, stats and grouped rows
// included, is in src/lib/change-line.test.ts.

/** Stands in for the asks: the player's own rows, and the counts, kept across reloads. */
async function fakeAsks(page: Page, wanted: { name: string; name_key: string; asks: number }[] = []) {
  const base = supabaseUrl();
  const mine: { name_key: string; name: string }[] = [];
  const posts: string[] = [];
  await page.route(`${base}/rest/v1/game_asks*`, async (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      const body = req.postDataJSON() as { name: string };
      const key = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
      posts.push(key);
      if (mine.some((m) => m.name_key === key)) return json(route, { code: '23505', message: 'duplicate key value' }, 409);
      mine.push({ name_key: key, name: body.name });
      return route.fulfill({ status: 201 });
    }
    if (req.method() === 'DELETE') { mine.length = 0; return route.fulfill({ status: 204 }); }
    const key = /name_key=eq\.([^&]+)/.exec(req.url())?.[1];
    const rows = mine.filter((m) => !key || m.name_key === decodeURIComponent(key));
    return req.headers().accept?.includes('vnd.pgrst.object')
      ? (rows[0] ? json(route, rows[0]) : json(route, { code: 'PGRST116', message: 'no rows' }, 406))
      : json(route, rows);
  });
  await page.route(`${base}/rest/v1/rpc/wanted_count*`, (route) => json(route, mine.length));
  await page.route(`${base}/rest/v1/rpc/wanted_games*`, (route) => json(route, wanted));
  return { posts };
}

const banner = (page: Page) => page.locator('header.home-banner');
const searchBox = (page: Page) => banner(page).getByRole('textbox', { name: 'Search games and everything in them' });
/** Types until the page has started up (typing before that is lost). */
async function search(page: Page, words: string) {
  await expect(async () => {
    await searchBox(page).fill(words);
    await expect(page.locator('[data-no-game]')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test('the games come straight after the search, with a slim live strip', async ({ page }) => {
  const errors = watch(page);
  // A returning player: "Back to" fills in beside the Try chips.
  await page.addInitScript(() => localStorage.setItem('village:recent-games', JSON.stringify(['fortunes-weave'])));
  await page.goto('/');
  const gems = page.locator('[data-gems]');
  await expect(gems).toBeVisible();
  const head = (await banner(page).boundingBox())!;
  const top = (await gems.boundingBox())!;
  expect(top.y - (head.y + head.height), 'space between the header and the gems').toBeLessThanOrEqual(48);
  // The removed headings and sections are gone.
  for (const gone of ['Pick your game', 'Answers, not wiki pages', 'Every kind of game, each in its own look']) {
    await expect(page.getByRole('heading', { name: gone })).toHaveCount(0);
  }
  await expect(page.getByText(/games so far, more on the way/)).toHaveCount(0);
  // The strip: what it's played on and its kind, then its live count. No "Out" or "Look".
  await expect(page.locator('[data-gem-live]').first()).toHaveText(/^\d[\d,]* entr(y|ies)( · \d[\d,]* updates? waiting)?$|^Being built/);
  await expect(page.locator('.gem-strip').first()).not.toContainText('Look');
  // The chips under the search keep to one line: "Back to …", then whatever fits.
  await expect(page.getByRole('link', { name: /Back to Fortune's Weave/ })).toBeVisible();
  const tops = await page.locator('[data-chips] > *').evaluateAll((els) =>
    els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size, 'chips on one line').toBe(1);
  // Five to a row on a computer ("Your game next?" included).
  if (test.info().project.name === 'desktop') {
    const columns = await gems.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(5);
  }
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'home-games');
  expect(errors, 'console errors on the home page').toEqual([]);
});

test('a search with no game offers Start it and Ask for it', async ({ page }) => {
  await fakeAsks(page);
  await page.goto('/');
  await search(page, 'Elden Ring');
  const box = page.locator('[data-no-game]');
  await expect(box).toContainText('No app for “Elden Ring” yet');
  await expect(box.getByRole('link', { name: 'Start it' })).toHaveAttribute('href', '/start?name=Elden%20Ring');
  await expect(box.getByRole('button', { name: 'Ask for it' })).toBeVisible();
  await shoot(page, 'home-no-game');
});

test('signed out, Ask for it opens the sign-in sheet', async ({ page }) => {
  await fakeAsks(page);
  await page.goto('/');
  await search(page, 'Elden Ring');
  await page.locator('[data-no-game]').getByRole('button', { name: 'Ask for it' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toContainText('Sign in to ask for Elden Ring');
});

test('asking counts once and survives a reload', async ({ page }) => {
  await fakeSignIn(page);
  const asks = await fakeAsks(page);
  await page.goto('/');
  await search(page, 'Elden Ring');
  const box = page.locator('[data-no-game]');
  await box.getByRole('button', { name: 'Ask for it' }).click();
  await expect(box.locator('[data-ask-note]')).toHaveText('Asked. 1 player wants Elden Ring.');
  await expect(box.getByRole('button', { name: 'Ask for it' })).toHaveCount(0);
  expect(asks.posts).toEqual(['eldenring']);
  // Reload, and ask about it in other letters: the same game, already asked.
  await page.reload();
  await search(page, 'elden-ring');
  await expect(box.locator('[data-ask-note]')).toHaveText('Asked. 1 player wants elden-ring.');
  await expect(box.getByText('Asked', { exact: true })).toBeVisible();
  expect(asks.posts).toEqual(['eldenring']);
});

test('most wanted is hidden with no asks', async ({ page }) => {
  await fakeAsks(page, []);
  await page.goto('/');
  await expect(page.locator('[data-gems]')).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('heading', { name: 'Most wanted' })).toHaveCount(0);
});

test('most wanted lists the most asked for first, two asks or more, each with Start it', async ({ page }) => {
  await fakeAsks(page, [
    { name: 'Hades II', name_key: 'hadesii', asks: 2 },
    { name: 'Elden Ring', name_key: 'eldenring', asks: 7 },
    { name: 'Silksong', name_key: 'silksong', asks: 4 },
    // One player alone: never listed (Matt, 2026-12-21), so a name only they typed stays off the page.
    { name: 'Just Me', name_key: 'justme', asks: 1 },
  ]);
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Most wanted' });
  await expect(section).toBeVisible();
  await expect(section.locator('[data-wanted]')).toHaveCount(3);
  expect(await section.locator('[data-asks]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-asks'))))).toEqual([7, 4, 2]);
  await expect(section.getByRole('link', { name: 'Start Elden Ring' })).toHaveAttribute('href', '/start?name=Elden%20Ring');
  await expect(section.getByText('Just Me')).toHaveCount(0);
  await section.scrollIntoViewIfNeeded();
  await shoot(page, 'home-most-wanted');
});

test('Just built says what changed', async ({ page }) => {
  await page.goto('/');
  const rows = page.locator('[data-built-row]');
  await expect(rows.first()).toBeVisible();
  // Rows from published fixes name the change ("Pin placed", "Symbols updated"); none says only "updated" when its
  // versions were found.
  await expect(page.locator('[data-built-row] [data-change]').first()).toBeVisible();
  await expect(rows.first()).toContainText(', by ');
  await page.getByRole('heading', { name: 'Just built' }).scrollIntoViewIfNeeded();
  await shoot(page, 'home-just-built');
});
