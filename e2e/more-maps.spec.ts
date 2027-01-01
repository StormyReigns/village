import { test, expect, type Page } from '@playwright/test';
import { CAVE, MAPS } from '../scripts/test-mymap.mjs';
import { fits, map, pin, picker, wide } from './map-pins';
import { fakeSignIn, openAddBlock, pageSearch, shoot, watch } from './helpers';

// Several maps in one Block (Build 80b, docs/blocks/world.md, "Several maps"), on a made-up game whose Places has a cave beside its first map.
// What publishing one does is in supabase/tests/more-maps-check.mjs.

test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (!wide()) await page.setViewportSize({ width: 390, height: 844 }); });

const names = (page: Page) => page.getByRole('group', { name: 'Maps' });
const cards = (page: Page) => page.locator('[data-place-card]:visible [data-row-name]');
const turnTo = (page: Page, name: string) => expect(async () => {
  await names(page).getByRole('button', { name }).click({ timeout: 1000 });
  await expect(names(page).getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 });
}).toPass({ timeout: 20_000 });

test('a row of names turns from one map to another: its pins, its cards, and back to the first next time', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${MAPS}/world`);
  await expect(pin(page, 'Harbor')).toBeVisible();
  await expect(names(page).getByRole('button')).toHaveText(['Places', 'The cave']);
  await expect(pin(page, 'Crystal Hall')).toHaveCount(0);
  // A place with no pin yet waits on the first map.
  await expect(cards(page).filter({ hasText: 'Lost Shrine' })).toHaveCount(1);
  await shoot(page, 'more-maps-first');
  await turnTo(page, 'The cave');
  await expect(pin(page, 'Crystal Hall')).toBeVisible();
  await expect(pin(page, 'Harbor')).toHaveCount(0);
  await expect(cards(page)).toHaveText(['Crystal Hall']);
  await fits(page);
  await shoot(page, 'more-maps-cave');
  await page.reload();
  await expect(pin(page, 'Harbor')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the Page’s search and a link to a place bring its map with them', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${MAPS}/world`);
  await expect(pin(page, 'Harbor')).toBeVisible();
  const found = await pageSearch(page, 'Crystal');
  await found.getByText('Crystal Hall').first().click();
  await expect(names(page).getByRole('button', { name: 'The cave' })).toHaveAttribute('aria-pressed', 'true');
  await expect(cards(page).filter({ hasText: 'Crystal Hall' })).toBeInViewport();
  await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);

  await page.goto(`/g/${MAPS}/world?e=places.crystal-hall`);
  await expect(page.locator('[data-capture][role="dialog"]')).toBeVisible();
  await page.locator('[data-capture][role="dialog"]').getByRole('button', { name: 'Close' }).click();
  await expect(pin(page, 'Crystal Hall')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a player’s own pin stays on the map it was put on', async ({ page }) => {
  await page.goto(`/g/${MAPS}/world`);
  await expect(pin(page, 'Harbor')).toBeVisible();
  await turnTo(page, 'The cave');
  await expect(async () => { await page.locator('[data-my-pins]:visible').getByRole('button', { name: 'Add my own pin' }).click({ timeout: 1000 }); await expect(page.locator('[data-placing]')).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 15_000 });
  await map(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const f = (await map(page).boundingBox())!;
  await page.mouse.click(f.x + f.width * 0.7, f.y + f.height * 0.5);
  await picker(page).getByRole('textbox', { name: 'Write a note' }).fill('Chest here');
  await picker(page).getByRole('button', { name: 'Pin it' }).click();
  await expect(pin(page, 'Chest here')).toBeVisible();
  await turnTo(page, 'Places');
  await expect(pin(page, 'Harbor')).toBeVisible();
  await expect(pin(page, 'Chest here')).toHaveCount(0);
  await page.reload();
  await turnTo(page, 'The cave');
  await expect(pin(page, 'Chest here')).toBeVisible();
});

test('the Workshop: each map’s places, one moved across, and a new map named before it can go', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  await page.goto(`/g/${MAPS}/workshop?pins=places`);
  const list = (name: string) => page.locator('li:visible').filter({ hasText: name }).first();
  await expect(names(page).getByRole('button', { name: 'The cave' })).toBeVisible();
  await expect(list('Crystal Hall')).toContainText('On The cave');
  await turnTo(page, 'The cave');
  await expect(list('Harbor')).toContainText('On Places');
  await expect(list('Crystal Hall')).toContainText('On the map');
  await shoot(page, 'more-maps-workshop');
  // A place from another map: picked, then tapped here.
  await list('Harbor').getByRole('button').first().click();
  await expect(page.getByText('is on Places. Tap to move it here')).toBeVisible();
  const f = (await map(page).first().boundingBox())!;
  await page.mouse.click(f.x + f.width * 0.3, f.y + f.height * 0.3);
  await expect(list('Harbor')).toContainText('Moved · not sent');
  // And it's still so from the other map's side.
  await turnTo(page, 'Places');
  await expect(list('Harbor')).toContainText('On The cave · not sent');

  await page.getByRole('button', { name: /^More map tools/ }).click();
  await page.getByRole('button', { name: 'Add another map' }).click();
  await expect(page.getByRole('heading', { name: 'A new map' })).toBeVisible();
  await expect(names(page).getByRole('button', { name: 'New map' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByPlaceholder('The cave, Upper floor…').fill('Upper floor');
  await expect(names(page).getByRole('button', { name: 'Upper floor' })).toBeVisible();
  await shoot(page, 'more-maps-new');
  // A map with places on it stays until they've moved.
  await turnTo(page, 'The cave');
  const tools = page.getByRole('button', { name: /^More map tools/ });
  if (await tools.isVisible()) await tools.click();
  await expect(page.getByText('1 place is on this map. Move it before taking it out.')).toBeVisible();
  await fits(page);
  expect(errors).toEqual([]);
});

test('Add Block offers Map, with its example', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  await page.goto(`/g/${MAPS}/workshop?tab=app`);
  await openAddBlock(page);
  await page.getByRole('option', { name: /^Map\b/ }).click();
  await expect(page.getByText('Places are sorted by region until it has a picture.')).toBeVisible();
  await shoot(page, 'more-maps-add-block');
  expect(errors).toEqual([]);
});
