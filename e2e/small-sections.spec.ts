import { test, expect } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// An Items section a builder listed keeps its own name and chip however small; small ones nobody listed still fold
// into "Other" (docs/blocks/items.md), on the made-up game's kits (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

test('a listed kind of two keeps its section, and unlisted ones share Other', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/kits`);
  const sections = page.locator('#kits section[data-section]');
  await expect(sections).toHaveCount(3);
  expect(await sections.evaluateAll((all) => all.map((s) => s.getAttribute('data-section')))).toEqual(['Homes', 'For a legend', 'Other']);
  await expect(sections.nth(2).locator('h3')).toContainText('Shed, Sign');
  // Its chip goes to it.
  await page.locator('#kits').getByRole('button', { name: /^For a legend/ }).first().click();
  await expect(sections.nth(1).getByText('Ice altar', { exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'small-sections');
  expect(errors, 'console errors').toEqual([]);
});
