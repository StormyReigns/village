import { test, expect } from '@playwright/test';
import { homeLinks, watch, shoot } from './helpers';

// Who made each game (docs/games.md, "Who made it"): the line at the foot of a game's pages and the front page, and its box.
const FW = "Fortune's Weave is made by Intelligent Systems, published by Nintendo.";

test("a game's home, its Builders page and the front page say who made it", async ({ page }) => {
  const errors = watch(page);
  for (const path of ['/g/fortunes-weave', '/g/fortunes-weave/credits']) {
    await page.goto(path);
    await expect(page.locator('[data-made-by]')).toHaveText(`${FW} Village is a fan-made companion, not affiliated with them.`);
  }
  // Only the publisher is known: it doesn't claim more.
  await page.goto('/g/ocarina-of-time');
  await expect(page.locator('[data-made-by]')).toContainText('Ocarina of Time is published by Nintendo. Village');
  await page.goto('/');
  await (await homeLinks(page)).getByRole('button', { name: 'Credits' }).click();
  await expect(page.getByRole('dialog', { name: 'Credits' })).toContainText(`${FW} Ocarina of Time is published by Nintendo. Village is an unofficial fan project`);
  expect(errors, 'console errors').toEqual([]);
});

test('starting a game and Game settings each have the box, and it is optional', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/start?name=Hollow%20Spire');
  const box = page.getByRole('textbox', { name: 'Who made it (optional)' });
  await expect(box).toHaveValue('');
  await shoot(page, 'start-made-by');
  await page.goto('/g/fortunes-weave/workshop');
  await page.getByRole('button', { name: 'Game settings' }).click();
  await expect(box).toHaveValue('Intelligent Systems, published by Nintendo');
  await box.scrollIntoViewIfNeeded();
  await shoot(page, 'settings-made-by');
  expect(errors, 'console errors').toEqual([]);
});
