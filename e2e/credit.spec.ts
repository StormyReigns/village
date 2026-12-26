import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { watch, shoot, supabaseUrl, fakeSignIn, json } from './helpers';

// Builder credit (docs/rewards.md, "Credit from what's live"): an entry's "Added by · fixed by" line, the game's
// "Built by N builders" and its Builders page, the profile headline and "Share my builder card", and the front
// page's "Built by the village" row, in each skin. Which fixes still count, and that votes on your own Drafts
// never do, is checked in the database's own test (supabase/tests/credit-check.mjs).

const ENTRY = '/g/fortunes-weave/units/units.sirocco';
const SKINS = ['clean', 'pixel', 'fantasy'] as const;
const skin = async (page: Page, s: (typeof SKINS)[number]) => {
  if (s !== 'clean') await page.addInitScript((v) => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(v)), s);
};
/** Waits for the skin to apply: its frame is marked and its heading font has loaded (each skin's font loads only once
 *  the page uses it), instead of waiting on the network to go quiet, which under load could still be early. */
const skinApplied = async (page: Page, s: (typeof SKINS)[number]) => {
  if (s === 'clean') return;
  await expect(page.locator(`[data-skin="${s}"]`).first()).toBeAttached();
  const font = s === 'fantasy' ? 'cinzel' : 'pixelify';
  await expect.poll(() => page.evaluate(async (f) => {
    await document.fonts.ready;
    return [...document.fonts].some((x) => x.status === 'loaded' && x.family.toLowerCase().includes(f));
  }, font), { message: `the ${s} skin's font loads` }).toBe(true);
};

/** The game's credit as /api/builders/<game> sends it, with made-up builders on Sirocco. */
async function fakeEntryCredit(page: Page) {
  await page.route('**/api/builders/fortunes-weave', async (route) => {
    const real = await (await route.fetch()).json();
    const people = { a: { id: 'a', name: 'Alex', username: 'alex' }, s: { id: 's', name: 'Sam', username: 'sam' }, k: { id: 'k', name: 'Kai' }, l: { id: 'l', name: 'Lu' } };
    // Every entry gets the same made-up credit, so whichever card is Sirocco's shows it.
    const entries = Object.fromEntries(Object.keys(real.entries.entries).map((id) => [id, ['a', ['s', 'k', 'l']]]));
    return json(route, { ...real, entries: { people, entries } });
  });
}

for (const s of SKINS) {
  test(`an entry shows who built it (${s})`, async ({ page }) => {
    const errors = watch(page);
    await skin(page, s);
    await fakeEntryCredit(page);
    await page.goto(ENTRY);
    const line = page.locator('[data-entry-credit]').first();
    await expect(line).toHaveText('Added by Alex · fixed by Sam and 2 others');
    // Names open their profile; "2 others" names the rest in a tooltip.
    await expect(line.getByRole('link', { name: 'Alex' })).toHaveAttribute('href', '/u/alex');
    await expect(line.getByRole('link', { name: 'Sam' })).toHaveAttribute('href', '/u/sam');
    await line.scrollIntoViewIfNeeded();
    await shoot(page, `entry-credit-${s}`);
    expect(errors, `console errors on the entry (${s})`).toEqual([]);
  });
}

test('an entry\'s line comes from the real credit too', async ({ page }) => {
  await page.goto(ENTRY);
  // Sirocco was fixed by the founder: a line that names someone, with no made-up data.
  await expect(page.locator('[data-entry-credit]').first()).toContainText(/(Added|Fixed) by \S/);
});

test('the footer count matches the Builders page', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave');
  const footer = page.locator('[data-built-by]');
  await expect(footer).toBeVisible();
  const n = Number(await footer.getAttribute('data-built-by'));
  expect(n).toBeGreaterThan(0);
  await expect(footer).toHaveText(new RegExp(`Built by ${n} builders?`));
  await footer.click();
  await expect(page).toHaveURL(/\/g\/fortunes-weave\/credits$/);
  await expect(page.getByRole('heading', { name: 'Builders', exact: true })).toBeVisible();
  await expect(page.locator('[data-builders] > li')).toHaveCount(n);
  expect(errors).toEqual([]);
});

for (const s of SKINS) {
  test(`the Builders page shows builders, this week and creators (${s})`, async ({ page }) => {
    const errors = watch(page);
    await skin(page, s);
    await page.goto('/g/fortunes-weave/credits');
    await expect(page.getByRole('heading', { name: 'Everyone who built it' })).toBeVisible();
    await expect(page.locator('[data-builders] > li').first()).toContainText(/live|confirmed|answer/);
    await expect(page.getByRole('heading', { name: 'Creators' })).toBeVisible();
    await skinApplied(page, s);
    await shoot(page, `builders-${s}`);
    expect(errors, `console errors on the Builders page (${s})`).toEqual([]);
  });
}

/** A made-up villager's credit, as the database sends it. */
async function fakeCredit(page: Page, rows: { game_id: string; entries: number; fixes: number; confirmed: number; answers: number }[]) {
  await page.route(`${supabaseUrl()}/rest/v1/rpc/builder_credit`, (route) => json(route, rows.map((r) => ({ ...r, profile_id: 'x', week: 0, moderator: false }))));
}

test('the profile headline hides zero lines', async ({ page }) => {
  await fakeSignIn(page, 30);
  await fakeCredit(page, [{ game_id: 'fortunes-weave', entries: 0, fixes: 3, confirmed: 0, answers: 2 }]);
  await page.goto('/u/newcomer');
  const card = page.locator('[data-builder-card]');
  await expect(card.locator('[data-headline]')).toHaveText('3 fixes live');
  await expect(card).toContainText('3 fixes live in Fortune');
  await expect(page.locator('[data-answers]')).toHaveText('Answers that became entries: 2');
  await expect(page.locator('[data-confirmed]')).toHaveCount(0);
  // Votes cast and active weeks aren't in the headline; on your own profile they're lower down, just for you.
  await expect(card).not.toContainText(/vote|week/i);
  await expect(page.getByLabel('Just for you')).toBeVisible();
});

test('someone else\'s profile has no votes or weeks, and no share button', async ({ page }) => {
  await fakeCredit(page, [{ game_id: 'fortunes-weave', entries: 2, fixes: 0, confirmed: 4, answers: 0 }]);
  await page.goto('/u/stormyreigns');
  await expect(page.locator('[data-headline]')).toHaveText('2 entries live');
  await expect(page.locator('[data-confirmed]')).toHaveText('Confirmed by others: 4');
  await expect(page.getByLabel('Just for you')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Share my builder card' })).toHaveCount(0);
});

test('the builder card fits a 375px screen and shares as a small picture', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await fakeSignIn(page, 30);
  await fakeCredit(page, [
    { game_id: 'fortunes-weave', entries: 12, fixes: 1234, confirmed: 3, answers: 0 },
    { game_id: 'ocarina-of-time', entries: 361, fixes: 4, confirmed: 0, answers: 0 },
  ]);
  await page.goto('/u/newcomer');
  const card = page.locator('[data-builder-card]');
  await expect(card.locator('[data-headline]')).toHaveText('373 entries live · 1,238 fixes live');
  const fits = await card.evaluate((el) => ({ right: el.getBoundingClientRect().right, over: el.scrollWidth - el.clientWidth }));
  expect(fits.right).toBeLessThanOrEqual(375);
  expect(fits.over).toBeLessThanOrEqual(0);
  await card.scrollIntoViewIfNeeded();
  await shoot(page, 'builder-card-375');

  // Phones save the picture (computers copy it): 440px wide, drawn at twice the size.
  const share = page.getByRole('button', { name: 'Share my builder card' });
  if (test.info().project.name === 'phone') {
    const [file] = await Promise.all([page.waitForEvent('download'), share.click()]);
    const png = readFileSync(await file.path());
    expect(png.readUInt32BE(16), 'picture width').toBe(880);
    await file.saveAs('test-results/smoke/builder-card-picture.png');
    await expect(page.getByRole('status')).toContainText('Saved');
  } else {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await share.click();
    await expect(page.getByRole('status')).toContainText('Copied', { timeout: 20000 });
  }
});

test('the old front page has a small "Built by the village" row and the Founding spots left', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?home=old');
  const row = page.locator('section[aria-labelledby="built-by-village"]');
  await expect(row).toBeVisible();
  await expect(row).toContainText(/Founding Builder spots left: \d+ of \d+/);
  await row.scrollIntoViewIfNeeded();
  await shoot(page, 'home-built-by-village');
  await row.getByRole('link', { name: /Built by the village/ }).click();
  await expect(page).toHaveURL(/\/builders$/);
  await expect(page.getByRole('heading', { name: 'Builders', exact: true })).toBeVisible();
  // Each game's Builders page is listed.
  await expect(page.locator('a[href="/g/fortunes-weave/credits"]').first()).toBeVisible();
  await shoot(page, 'village-builders');
  expect(errors).toEqual([]);
});
