import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// "Goes well with" (docs/blocks/entry-links.md), on the made-up game's cast: who shares a Job, with the same Home.
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const list = (page: Page) => page.locator('[data-goes-with]').filter({ visible: true });

test('a card lists who shares the most, with what they share, and opens them', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/cast?e=cast.wick`);
  await expect(list(page)).toHaveCount(1);
  await expect(list(page).getByRole('heading')).toHaveText('Works well with');
  await expect(list(page)).toContainText('Same Home, and they share Job');
  // Cinder shares Burn. Ember does too, but lives somewhere else; Brook lives there and shares nothing.
  await expect(list(page).getByRole('listitem')).toHaveText([/Cinder\s*Burn/]);
  await fits(page);
  await shoot(page, 'goes-with');
  await expect(async () => {
    await list(page).getByRole('button', { name: /Cinder/ }).click({ timeout: 1000 });
    await expect(list(page).getByRole('button', { name: /Wick/ })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  // Someone the player has wears a check.
  await page.getByRole('button', { name: 'Mark as recruited' }).filter({ visible: true }).first().click();
  await list(page).getByRole('button', { name: /Wick/ }).click();
  await expect(list(page).getByRole('img', { name: 'You have this one' })).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

test('nobody to go with: no list', async ({ page }) => {
  await page.goto(`/g/${CAST}/cast?e=cast.ember`);
  await expect(page.getByRole('heading', { name: 'Ember' }).filter({ visible: true }).first()).toBeVisible();
  await expect(list(page)).toHaveCount(0);
});

test('Set up: the list, its name, and what has to match', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/workshop?page=cast`);
  await expect(async () => {
    await page.getByRole('button', { name: 'Builder tools for Cast' }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const on = page.getByRole('checkbox', { name: 'Cards list who shares the most of these' });
  await expect(async () => {
    if (!await on.isVisible()) await page.locator('button[aria-expanded]').getByText('Job', { exact: true }).first().click({ timeout: 1000 });
    await expect(on).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(on).toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Name of the list' })).toHaveValue('Works well with');
  const same = page.getByRole('combobox', { name: 'Only with the same' });
  await expect(same.locator('option:checked')).toHaveText('Home');
  await expect(same.locator('option')).toHaveText(['Anything: everyone counts', 'Home']);
  await fits(page);
  await shoot(page, 'goes-with-setup');
  await on.uncheck();
  await expect(same).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});
