import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Tags that hold several, and filters that combine (docs/blocks/characters.md), on a made-up cast (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const chips = (page: Page, tag: string) => page.getByRole('group', { name: `Filter by ${tag}` });
const names = (page: Page) => page.locator('section.app-block li button .font-bold.truncate');
async function list(page: Page) {
  await page.goto(`/g/${CAST}/cast`);
  // A tap before the page has started up is lost.
  await expect(async () => {
    await page.getByRole('button', { name: 'List', exact: true }).click({ timeout: 1000 });
    await expect(names(page)).toHaveCount(6, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test('someone with two jobs is under both, and picks narrow together', async ({ page }) => {
  const errors = watch(page);
  await list(page);
  await expect(chips(page, 'Job').getByRole('button')).toHaveText(['All · 6', 'Burn · 3', 'Fly · 2', 'Search · 2', 'Water · 1']);
  await chips(page, 'Job').getByRole('button', { name: /^Fly/ }).click();
  await expect(names(page)).toHaveText(['Ember', 'Gale']);
  // One more job narrows to who has both; a job nobody left has isn't offered.
  await expect(chips(page, 'Job').getByRole('button')).toHaveText(['All · 6', 'Burn · 1', 'Fly · 2', 'Search · 1']);
  await chips(page, 'Job').getByRole('button', { name: /^Fly/ }).click();

  // Burn, then Dark: another tag joins in, and both picks say so.
  await chips(page, 'Job').getByRole('button', { name: /^Burn/ }).click();
  await page.getByRole('combobox', { name: /^Filter by/ }).selectOption('Home');
  await expect(chips(page, 'Home').getByRole('button')).toHaveText(['All · 3', 'Warm · 1', 'Dark · 2']);
  await chips(page, 'Home').getByRole('button', { name: /^Dark/ }).click();
  await expect(names(page)).toHaveText(['Cinder', 'Wick']);
  await expect(page.locator('[data-kept]:visible')).toHaveText(['Job: Burn', 'Home: Dark']);
  // One home each: another home swaps.
  await chips(page, 'Home').getByRole('button', { name: /^Warm/ }).click();
  await expect(names(page)).toHaveText(['Ember']);
  await fits(page);
  await shoot(page, 'tags-combined');
  await page.getByRole('button', { name: 'Clear Job: Burn' }).click();
  await page.getByRole('button', { name: /^All/ }).click();
  await expect(names(page)).toHaveCount(6);
  expect(errors, 'console errors').toEqual([]);
});

test('a search says what the picks leave out', async ({ page }) => {
  await list(page);
  await chips(page, 'Job').getByRole('button', { name: /^Water/ }).click();
  await expect(async () => {
    const box = page.getByRole('searchbox', { name: 'Search cast' });
    if (!await box.isVisible()) await page.getByRole('button', { name: 'Search Cast' }).click({ timeout: 1000 });
    await box.fill('Ember', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('[data-kept-miss]')).toContainText('Also without Water: Ember');
  await page.locator('[data-kept-miss]').getByRole('button', { name: 'Show all' }).click();
  await expect(names(page)).toHaveText(['Ember']);
});

test('a card shows a pill for each, and a tap shows everyone with it', async ({ page }) => {
  await page.goto(`/g/${CAST}/cast?e=cast.ember`);
  await expect(page.getByRole('button', { name: 'Show everyone with Burn' })).toBeVisible();
  await expect(async () => {
    await page.getByRole('button', { name: 'Show everyone with Fly' }).click({ timeout: 1000 });
    await expect(names(page)).toHaveText(['Ember', 'Gale'], { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
});

test('Set up: a tag can have more than one', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/workshop?page=cast`);
  await expect(async () => {
    await page.getByRole('button', { name: 'Builder tools for Cast' }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const several = page.getByRole('checkbox', { name: 'Can have more than one' });
  await expect(async () => {
    if (!await several.first().isVisible()) await page.locator('button[aria-expanded]').getByText('Home', { exact: true }).first().click({ timeout: 1000 });
    await expect(several.first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(several.first()).not.toBeChecked();
  await several.first().check();
  await expect(several.first()).toBeChecked();
  await shoot(page, 'tags-setup');
  expect(errors, 'console errors').toEqual([]);
});

test('Fix: tap every job someone has, posted as one update', async ({ page }) => {
  const errors = watch(page);
  const sent: { content: { categories: Record<string, string> } }[] = [];
  await fakeSignIn(page, 30);
  const base = supabaseUrl();
  await page.route(`${base}/rest/v1/drafts*`, (route) => {
    if (route.request().method() !== 'POST') return json(route, []);
    sent.push(route.request().postDataJSON());
    return json(route, { id: '00000000-0000-4000-8000-0000000000d1' }, 201);
  });
  for (const t of ['draft_credits', 'draft_scores', 'draft_votes']) await page.route(`${base}/rest/v1/${t}*`, (route) => json(route, []));
  await page.goto(`/g/${CAST}/cast?e=cast.cinder`);
  await expect(page.getByRole('heading', { level: 2, name: /^Cinder/ })).toBeVisible();
  await page.getByRole('link', { name: 'Fix', exact: true }).first().click();
  const jobs = page.locator('[data-card-editor]').getByRole('group', { name: 'Job' });
  await expect(jobs.getByRole('button', { name: 'Burn' })).toHaveAttribute('aria-pressed', 'true');
  await jobs.getByRole('button', { name: 'Water' }).click();
  await shoot(page, 'tags-fix');
  await page.getByRole('button', { name: /^Post my update · 1 change/ }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].content.categories.Job).toBe('Burn\nWater');
  expect(errors, 'console errors').toEqual([]);
});
