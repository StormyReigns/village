import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// Names in the notes of a list ("Comes with: Windmill") open their cards, and a time in a line stays whole
// (docs/blocks/entry-links.md), on the made-up game's gear and meals (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('a name in a note opens its card, never its own, and 5:00 stays 5:00', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/gear?e=gear.kite`);
  const card = page.getByRole('dialog', { name: 'Kite' });
  const where = card.locator('section').filter({ has: page.locator('h3', { hasText: 'Where to get it' }) });
  await expect(where.locator('li')).toHaveText(['Opens at 5:00', 'Comes with Windmill, Kite']);
  await expect(where.locator('li').getByRole('link')).toHaveText(['Windmill']);
  await fits(page);
  await shoot(page, 'list-notes-card');
  await where.getByRole('link', { name: 'Windmill' }).click();
  await expect(page.getByRole('dialog', { name: 'Windmill' })).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

test('the same with a kind of source, on the card and in the opened row', async ({ page }) => {
  await page.goto(`/g/${CAST}/meals?e=meals.sweet-stew`);
  const line = page.getByRole('dialog', { name: 'Sweet stew' }).getByRole('listitem').filter({ hasText: 'Shop' });
  await expect(line).toHaveText('Shop · behind the Windmill, from 5:00');
  await expect(line.getByRole('link', { name: 'Windmill' })).toBeVisible();

  await page.goto(`/g/${CAST}/meals`);
  const row = page.locator('#meals li').filter({ has: page.locator('button[aria-expanded]').filter({ hasText: 'Sweet stew' }) });
  await row.locator('button[aria-expanded]').first().click();
  await expect(row.getByRole('listitem').filter({ hasText: 'behind the' })).toHaveText('Shop · behind the Windmill, from 5:00');
  await fits(page);
  await shoot(page, 'list-notes-row');
  await row.getByRole('link', { name: 'Windmill' }).click();
  await expect(page.getByRole('dialog', { name: 'Windmill' })).toBeVisible();
});
