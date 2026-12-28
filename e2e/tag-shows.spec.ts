import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// Parts that link with a how-many, and tags that show another Block's entries (docs/blocks/entry-links.md), on the made-up
// game's cast, spots and gear (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('a part with a how-many opens its item, and the item says where it goes', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/spots?e=spots.campfire`);
  const card = page.getByRole('dialog', { name: 'Campfire' });
  await expect(card.getByRole('link', { name: 'Logs × 3' })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Lantern' })).toBeVisible();
  await shoot(page, 'tag-shows-parts');
  await expect(async () => {
    await card.getByRole('link', { name: 'Logs × 3' }).click({ timeout: 1000 });
    await expect(page.getByRole('dialog', { name: 'Logs' })).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 20_000 });
  const item = page.getByRole('dialog', { name: 'Logs' });
  await expect(item.locator('section').filter({ hasText: 'Placed in' }).getByRole('link', { name: /Campfire/ })).toContainText('× 3');
  expect(errors, 'console errors').toEqual([]);
});

test('an item without numbers opens to what is known about it, before the full card', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/gear`);
  const row = page.locator('#gear li').filter({ has: page.locator('button[aria-expanded]').filter({ hasText: 'Lantern' }) });
  const button = row.locator('button[aria-expanded]').first();
  // What can be pressed shows the finger.
  expect(await button.evaluate((b) => getComputedStyle(b).cursor)).toBe('pointer');
  await expect(async () => {
    if (await button.getAttribute('aria-expanded') !== 'true') await button.click({ timeout: 1000 });
    await expect(row.locator('[data-quick]')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const quick = row.locator('[data-quick]');
  await expect(quick.locator('h4')).toContainText(['Suits', 'Where to get it']);
  await expect(quick).toContainText('The shop');
  await expect(quick.getByText('Warm', { exact: true })).toBeVisible();
  await shoot(page, 'item-row-open');
  await fits(page);
  // A spot that needs it opens on top.
  await quick.locator('section').filter({ hasText: 'Placed in' }).getByRole('link', { name: /Campfire/ }).click();
  await expect(page.getByRole('dialog', { name: 'Campfire' })).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

test("a tag opens the other Block's entries under it, and everyone with it is one more tap", async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/cast?e=cast.ember`);
  const pill = page.getByRole('button', { name: 'Show what goes with Warm' }).filter({ visible: true }).first();
  const shows = page.locator('[data-tag-shows]').filter({ visible: true });
  await expect(async () => {
    if (!await shows.count()) await pill.click({ timeout: 1000 });
    await expect(shows).toHaveCount(1, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(shows.getByRole('heading')).toHaveText('Gear: Warm · 2');
  await expect(shows.getByRole('link')).toHaveText([/Lantern/, /Logs/]);
  await fits(page);
  await shoot(page, 'tag-shows-open');
  // Again closes it.
  await page.getByRole('button', { name: 'Hide what goes with Warm' }).filter({ visible: true }).click();
  await expect(shows).toHaveCount(0);
  await pill.click();

  // An item opens on top, and shows who it suits; closing it leaves the list as it was.
  await shows.getByRole('link', { name: /Lantern/ }).click();
  const item = page.getByRole('dialog', { name: 'Lantern' });
  await item.getByRole('button', { name: 'Show what goes with Dark' }).click();
  await expect(item.locator('[data-tag-shows]').getByRole('heading')).toHaveText('Cast: Dark · 3');
  await fits(page);
  await shoot(page, 'tag-shows-back');
  await item.getByRole('button', { name: 'Close' }).click();
  await expect(item).toHaveCount(0);
  await expect(shows.getByRole('heading')).toHaveText('Gear: Warm · 2');

  await shows.getByRole('button', { name: 'Show everyone with Warm' }).click();
  await expect(page.locator('section.app-block li button .font-bold.truncate')).toHaveText(['Ember']);
  expect(errors, 'console errors').toEqual([]);
});

test('a tag on an item shows every item with it, from an open row and from the full card', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/gear`);
  const gear = page.locator('#gear'), rows = gear.locator('li button[aria-expanded] .font-bold.truncate');
  const row = gear.locator('li').filter({ has: page.locator('button[aria-expanded]').filter({ hasText: 'Lantern' }) });
  const button = row.locator('button[aria-expanded]').first();
  await expect(async () => {
    if (await button.getAttribute('aria-expanded') !== 'true') await button.click({ timeout: 1000 });
    await expect(row.locator('[data-quick]')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(rows).toHaveCount(4);

  // One of the several values it holds: everything with it, whatever its section, and a chip that says so.
  await row.getByRole('button', { name: 'Show everything with Warm' }).click();
  const picked = gear.locator('[data-tag-pick]');
  await expect(picked).toContainText('Suits: Warm');
  await expect(picked).toContainText('2 of 4');
  await expect(rows).toHaveText(['Lantern', 'Logs']);
  await fits(page);
  await shoot(page, 'item-tag-picked');
  await picked.getByRole('button', { name: 'Clear Suits: Warm' }).click();
  await expect(picked).toHaveCount(0);
  await expect(rows).toHaveCount(4);

  // From the full card: it closes, and the list starts from its top, in sight. A tag that shows another Block has it as its second step.
  await page.goto(`/g/${CAST}/gear?e=gear.logs`);
  const card = page.getByRole('dialog', { name: 'Logs' });
  await expect(async () => {
    const more = card.getByRole('button', { name: 'Show everything with Warm' });
    if (!await more.count()) await card.getByRole('button', { name: 'Show what goes with Warm' }).click({ timeout: 1000 });
    await more.click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(card).toHaveCount(0);
  await expect(rows).toHaveText(['Lantern', 'Logs']);
  await expect(picked).toBeInViewport();
  // The arrows on a card step through only those.
  await gear.locator('li button[aria-expanded]').first().click();
  await gear.getByRole('button', { name: 'Full card' }).click();
  await expect(page.getByRole('dialog', { name: 'Lantern' })).toContainText('1 of 2');
  await page.getByRole('dialog', { name: 'Lantern' }).getByRole('button', { name: 'Close' }).click();

  // A search looks inside the tag, and says what it leaves out.
  await gear.getByRole('button', { name: /^Search/ }).first().click();
  await gear.getByRole('searchbox').or(gear.getByRole('textbox')).first().fill('Kite');
  await expect(gear.locator('[data-kept-miss]')).toContainText('Also without Warm: Kite');
  await gear.locator('[data-kept-miss]').getByRole('button', { name: 'Show all' }).click();
  await expect(picked).toHaveCount(0);
  await expect(rows).toHaveText(['Kite']);
  expect(errors, 'console errors').toEqual([]);
});

test('a value nothing goes with works as before', async ({ page }) => {
  await page.goto(`/g/${CAST}/cast?e=cast.gale`);
  await expect(page.getByRole('button', { name: 'Show everyone with Bright' }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show what goes with Bright' })).toHaveCount(0);
});

test('Set up: which Block a tag shows, by which of its tags', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/workshop?page=cast`);
  await expect(async () => {
    await page.getByRole('button', { name: 'Builder tools for Cast' }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const pick = page.getByRole('combobox', { name: 'Tapping one also shows' }).first();
  await expect(async () => {
    if (!await pick.isVisible()) await page.locator('button[aria-expanded]').getByText('Home', { exact: true }).first().click({ timeout: 1000 });
    await expect(pick).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(pick.locator('option:checked')).toHaveText('Gear, by Suits');
  await expect(pick.locator('option')).toHaveText(['Nothing more', 'Spots, by Group', 'Gear, by Type', 'Gear, by Suits', 'Dishes, by Kind', 'Dishes, by Flavor', 'Dishes, by Needs help from', 'Today, by Where', 'Kits, by Kind']);
  await pick.selectOption({ label: 'Nothing more' });
  await expect(pick.locator('option:checked')).toHaveText('Nothing more');
  await fits(page);
  await shoot(page, 'tag-shows-setup');
  expect(errors, 'console errors').toEqual([]);
});
