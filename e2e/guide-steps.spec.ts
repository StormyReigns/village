import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// Steps you can tick (docs/blocks/guides.md, "Ticking off steps"), on the made-up game's guides (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const step = (page: Page, n: number) => page.getByRole('checkbox', { name: `Done: step ${n}` });
/** A tap before the page has started up is lost, so it's tried until it holds. */
const tick = (page: Page, n: number) => expect(async () => {
  if (await step(page, n).getAttribute('aria-checked') !== 'true') await step(page, n).click({ timeout: 1000 });
  await expect(step(page, n)).toHaveAttribute('aria-checked', 'true', { timeout: 1000 });
}).toPass({ timeout: 20_000 });

test('ticking off steps: how far you are, kept through a reload and shown in the list', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/guides?e=howto.light-the-tower`);
  await expect(page.getByText('Tick each one as you do it')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(4);
  await tick(page, 1);
  await expect(page.getByText('1 of 4 done')).toBeVisible();
  // A covered step can be ticked, and stays covered.
  await tick(page, 3);
  await expect(page.getByText('2 of 4 done')).toBeVisible();
  await expect(page.getByText('Wake the old keeper.')).toHaveCount(0);
  const box = (await step(page, 2).boundingBox())!;
  expect(Math.min(box.width, box.height), 'big enough for a thumb').toBeGreaterThanOrEqual(43);
  await shoot(page, 'guide-steps');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.reload();
  await expect(page.getByText('2 of 4 done')).toBeVisible();
  await expect(step(page, 2)).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'All guides' }).click();
  await expect(page.getByRole('button', { name: /Light the tower/ })).toContainText('2 of 4 done');
  await expect(page.getByRole('button', { name: /Ring the bell/ })).toContainText('1 step');
  await shoot(page, 'guide-steps-list');
  expect(errors, 'console errors').toEqual([]);
});

test('start over clears them, and undo puts them back', async ({ page }) => {
  await page.goto(`/g/${CAST}/guides?e=howto.light-the-tower`);
  for (const n of [1, 2, 3, 4]) await tick(page, n);
  await expect(page.getByText('All 4 done')).toBeVisible();
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(step(page, 1)).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('All 4 done')).toBeVisible();
  // One tap takes a single one back.
  await step(page, 4).click();
  await expect(page.getByText('3 of 4 done')).toBeVisible();
});

test('a guide of one step has nothing to tick', async ({ page }) => {
  await page.goto(`/g/${CAST}/guides?e=howto.ring-the-bell`);
  await expect(page.getByText('Pull the rope')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

// The Windmill is a spot to build and an item: the word after the name says which one (src/lib/text-names.ts).
test('a name two cards share links to the one the text means', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/guides?e=howto.ring-the-bell`);
  const link = page.getByRole('link', { name: 'Windmill', exact: true });
  await expect(link).toHaveAttribute('href', new RegExp(`/g/${CAST}/spots/windmill`));
  const card = page.getByRole('dialog');
  await expect(async () => {
    if (!await card.isVisible()) await link.click({ timeout: 1000 });
    await expect(card).toContainText('Shore', { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  expect(errors, 'console errors').toEqual([]);
});
