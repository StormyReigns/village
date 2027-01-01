import { test, expect, type Page } from '@playwright/test';
import { asksItself, shoot, fakeSignIn, json, supabaseUrl } from './helpers';

// Asking for a game that isn't here, and Most wanted, on the front page (Build 20, docs/home.md). The rest of the page is in
// home-new.spec.ts; which cards the build animation picks, in src/lib/banner.test.ts.

const HOME = '/';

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

const searchBox = (page: Page) => page.getByRole('textbox', { name: 'Find your game' });
/** Types until the page has started up (typing before that is lost). */
async function search(page: Page, words: string) {
  await expect(async () => {
    await searchBox(page).fill(words);
    await expect(page.locator('[data-no-game]')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test('signed out, Ask for it opens the sign-in sheet', async ({ page }) => {
  await fakeAsks(page);
  await page.goto(HOME);
  await search(page, 'Elden Ring');
  await page.locator('[data-no-game]').getByRole('button', { name: 'Ask for it' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toContainText('Sign in to ask for Elden Ring');
});

test('asking counts once and survives a reload', async ({ page }) => {
  await fakeSignIn(page);
  const asks = await fakeAsks(page);
  await page.goto(HOME);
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
  await page.goto(HOME);
  await expect(searchBox(page)).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('heading', { name: 'Most wanted' })).toHaveCount(0);
});

test('most wanted lists the most asked for first, two asks or more, each with Start it', async ({ page }) => {
  await asksItself(page);
  await fakeAsks(page, [
    { name: 'Hades II', name_key: 'hadesii', asks: 2 },
    { name: 'Elden Ring', name_key: 'eldenring', asks: 7 },
    { name: 'Silksong', name_key: 'silksong', asks: 4 },
    // One player alone: never listed (Matt, 2026-12-21), so a name only they typed stays off the page.
    { name: 'Just Me', name_key: 'justme', asks: 1 },
  ]);
  await page.goto(HOME);
  const section = page.getByRole('region', { name: 'Most wanted' });
  await expect(section).toBeVisible();
  await expect(section.locator('[data-wanted]')).toHaveCount(3);
  expect(await section.locator('[data-asks]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-asks'))))).toEqual([7, 4, 2]);
  await expect(section.getByRole('link', { name: 'Start Elden Ring' })).toHaveAttribute('href', '/start?name=Elden%20Ring');
  await expect(section.getByText('Just Me')).toHaveCount(0);
  await section.scrollIntoViewIfNeeded();
  await shoot(page, 'home-most-wanted');
});
