import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// A second Items Block made from the first one's items, and from its own (docs/blocks/entry-links.md): dishes, on the
// made-up game's meals (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const part = (card: ReturnType<Page['getByRole']>, heading: string) => card.locator('section').filter({ has: card.page().locator('h3', { hasText: heading }) });

test('a dish opens what it is made from, and the dish it uses', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/meals?e=meals.sweet-stew`);
  const card = page.getByRole('dialog', { name: 'Sweet stew' });
  await expect(part(card, 'Made from').getByRole('link', { name: /Logs/ })).toContainText('× 2');
  await expect(part(card, 'Uses a dish')).toContainText('Ash soup');
  await fits(page);
  await shoot(page, 'meals-dish');
  await part(card, 'Made from').getByRole('link', { name: /Logs/ }).click();
  // An ingredient says both what it makes and what it's cooked into, each on its own.
  const logs = page.getByRole('dialog', { name: 'Logs' });
  await expect(part(logs, 'Used to make')).toContainText('Lantern');
  await expect(part(logs, 'Cooked into').getByRole('link')).toHaveText([/Ash soup× 1/, /Sweet stew× 2/]);
  await fits(page);
  await shoot(page, 'meals-ingredient');
  expect(errors, 'console errors').toEqual([]);
});

test('a dish says which dish it goes into, and leaves "anything" as words', async ({ page }) => {
  await page.goto(`/g/${CAST}/meals?e=meals.ash-soup`);
  const card = page.getByRole('dialog', { name: 'Ash soup' });
  await expect(part(card, 'Goes into')).toContainText('Sweet stew');
  await expect(part(card, 'Made from')).toContainText('Anything');
  await expect(part(card, 'Made from').getByRole('link', { name: /Anything/ })).toHaveCount(0);
});

test('a favorite flavor opens the dishes with it', async ({ page }) => {
  await page.goto(`/g/${CAST}/cast?e=cast.moss`);
  const shows = page.locator('[data-tag-shows]').filter({ visible: true });
  await expect(async () => {
    if (!await shows.count()) await page.getByRole('button', { name: 'Show what goes with Sweet' }).filter({ visible: true }).first().click({ timeout: 1000 });
    await expect(shows.getByRole('link', { name: /Sweet stew/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
});

test('dishes that all do the same say how they differ on their rows, and a card says what a tag is', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/meals`);
  const stew = page.locator('li').filter({ visible: true }).filter({ has: page.getByRole('button', { name: /Sweet stew/ }) }).first();
  await expect(stew).toContainText('Sweet · Needs help from: Baker');
  await expect(stew).not.toContainText('Warms you up');
  // What both do is said once, over them.
  await expect(page.getByText('Warms you up for the climb.').filter({ visible: true })).toHaveCount(1);
  await fits(page);
  await shoot(page, 'meals-rows');
  await page.goto(`/g/${CAST}/meals?e=meals.sweet-stew`);
  await expect(page.getByRole('dialog', { name: 'Sweet stew' })).toContainText('Needs help from:');
  await shoot(page, 'meals-named-tag');
  expect(errors, 'console errors').toEqual([]);
});
