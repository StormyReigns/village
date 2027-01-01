import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// "Goes well with" (docs/blocks/entry-links.md), on the made-up game's cast: who shares what they like, with the same Home, and what
// suits two of them together.
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
/** On the card a link opens; the page behind it has a picture of the same profile. */
const list = (page: Page) => page.getByRole('dialog').locator('[data-goes-with]').filter({ visible: true });

test('a card lists who shares the most, with what they share, and opens them', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/cast?e=cast.wick`);
  await expect(list(page)).toHaveCount(1);
  await expect(list(page).getByRole('heading')).toHaveText('Good neighbors');
  await expect(list(page)).toContainText('Same Home, and they share Likes');
  // Brook shares both, Cinder one. Ember shares one too, but lives somewhere else.
  await expect(list(page).getByRole('listitem')).toHaveText([/Brook\s*Toy and Light/, /Cinder\s*Light/]);
  await fits(page);
  await shoot(page, 'goes-with');
  await expect(async () => {
    await list(page).getByRole('button', { name: /Cinder/ }).click({ timeout: 1000 });
    await expect(list(page).getByRole('button', { name: /Wick/ })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  // Someone the player has wears a check.
  // Once the card has slid in: a page still moving closes its menus.
  const have = page.getByRole('switch', { name: 'I have it' });
  await expect(async () => {
    await page.getByRole('button', { name: 'My play: Cinder' }).filter({ visible: true }).first().click({ timeout: 1000 });
    await expect(have).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await have.click();
  await page.keyboard.press('Escape');
  await list(page).getByRole('button', { name: /Wick/ }).click();
  await expect(list(page).getByRole('img', { name: 'You have this one' })).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

test('ticking one puts them together and shows what suits them', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/cast?e=cast.wick`);
  const tick = (name: string) => list(page).getByRole('checkbox', { name: `Put ${name} together with Wick` });
  const group = list(page).locator('[data-together]');
  await expect(list(page)).toContainText('Tick one to see what suits both.');
  await expect(async () => {
    if (await tick('Brook').getAttribute('aria-checked') !== 'true') await tick('Brook').click({ timeout: 1000 });
    await expect(group).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(group).toContainText('Wick and Brook');
  await expect(group).toContainText('Both share Toy and Light');
  await expect(group.getByRole('heading', { level: 5 })).toHaveText('Gear for both · 3');
  await expect(group.getByRole('link')).toHaveText([/Lantern/, /Kite/, /Windmill/]);
  // Two is the most here, so the rest wait.
  await expect(tick('Cinder')).toBeDisabled();
  await fits(page);
  await shoot(page, 'goes-with-together');
  // Looking at Brook and coming back keeps them together.
  await list(page).getByRole('button', { name: /Brook/ }).click();
  await list(page).getByRole('button', { name: /Wick/ }).click();
  await expect(group).toContainText('Wick and Brook');
  await tick('Brook').click();
  await expect(group).toHaveCount(0);
  await tick('Cinder').click();
  await expect(group.getByRole('link')).toHaveText([/Lantern/]);
  // What suits them opens on top.
  await group.getByRole('link', { name: /Lantern/ }).click();
  await expect(page.getByRole('dialog', { name: 'Lantern' })).toBeVisible();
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
    if (!await on.isVisible()) await page.locator('button[aria-expanded]').getByText('Likes', { exact: true }).first().click({ timeout: 1000 });
    await expect(on).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(on).toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Name of the list' })).toHaveValue('Good neighbors');
  const same = page.getByRole('combobox', { name: 'Only with the same' });
  await expect(same.locator('option:checked')).toHaveText('Home');
  await expect(same.locator('option')).toHaveText(['Anything: everyone counts', 'Job', 'Home', 'Favorite flavor']);
  await expect(page.getByRole('combobox', { name: 'Players can tick' }).locator('option:checked')).toHaveText('A group of up to 2, to see what suits them all');
  await fits(page);
  await shoot(page, 'goes-with-setup');
  await on.uncheck();
  await expect(same).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});
