import { test, expect } from '@playwright/test';
import { watch, shoot } from './helpers';

// Skins (docs/skins.md, docs/skins-fantasy.md): each look is on before the app starts, and the Look menu switches it.

test('the pixel skin is on before the app starts, with no console errors', async ({ page }) => {
  const errors = watch(page);
  // This device picked Pixel for the game earlier (docs/skins.md).
  await page.addInitScript(() => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify('pixel')));
  await page.goto('/g/fortunes-weave/units');
  await expect(page.locator('#units')).toBeVisible();
  await expect(page.locator('[data-skin="pixel"]').first()).toBeAttached();
  // The chevron beside the game's name says which look is on.
  await expect(page.getByRole('button', { name: 'Look: Pixel' })).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'units-pixel');
  expect(errors, 'console errors in the pixel skin').toEqual([]);
});

test('the fantasy skin is on before the app starts, with no console errors', async ({ page }) => {
  const errors = watch(page);
  // This device picked Fantasy for the game earlier (docs/skins-fantasy.md).
  await page.addInitScript(() => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify('fantasy')));
  await page.goto('/g/fortunes-weave/units');
  await expect(page.locator('#units')).toBeVisible();
  await expect(page.locator('[data-skin="fantasy"]').first()).toBeAttached();
  await expect(page.getByRole('button', { name: 'Look: Fantasy' })).toBeVisible();
  // The skin's own stylesheet arrived: Blocks are dark glass, not the clean look's white.
  await expect(page.locator('#units')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'units-fantasy');
  expect(errors, 'console errors in the fantasy skin').toEqual([]);
});

test('the Look menu beside the game\'s name changes the look at once', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave');
  // A tap before the page has started up does nothing, so tap until the menu shows (a slow phone run needed it).
  const menu = page.getByRole('group', { name: 'Look' });
  await expect(async () => {
    if (!(await menu.isVisible())) await page.getByRole('button', { name: 'Look: Clean' }).click();
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
  await menu.getByRole('button', { name: /^Fantasy/ }).click();
  await expect(page.locator('[data-skin="fantasy"]').first()).toBeAttached();
  await expect(page.getByRole('button', { name: 'Look: Fantasy' })).toBeVisible();
  // It stays open to compare; Escape puts it away.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Look' })).toHaveCount(0);
  expect(errors, 'console errors switching the look').toEqual([]);
});
