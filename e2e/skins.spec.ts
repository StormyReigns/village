import { test, expect } from '@playwright/test';
import { watch, shoot } from './helpers';
import { openLook } from './where';

// Skins (docs/skins.md, docs/skins-fantasy.md): each look is on before the app starts, and the Look menu switches it.

test('the pixel skin is on before the app starts, with no console errors', async ({ page }) => {
  const errors = watch(page);
  // This device picked Pixel for the game earlier (docs/skins.md).
  await page.addInitScript(() => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify('pixel')));
  await page.goto('/g/fortunes-weave/units');
  await expect(page.locator('#units')).toBeVisible();
  await expect(page.locator('[data-skin="pixel"]').first()).toBeAttached();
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
  // The skin's own stylesheet arrived: Blocks are dark glass, not the clean look's white.
  await expect(page.locator('#units')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'units-fantasy');
  // Solid, so the page passing under the phone's bar never shows through its words (A3-2).
  expect(await page.locator('nav.fixed[aria-label="Pages"]').evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/);
  expect(errors, 'console errors in the fantasy skin').toEqual([]);
});

test('the Look in the Home button\'s menu changes the look at once', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave');
  // A tap before the page has started up does nothing, so tap until the menu shows (a slow phone run needed it).
  const menu = await openLook(page);
  await menu.getByRole('button', { name: /^Fantasy/ }).click();
  await expect(page.locator('[data-skin="fantasy"]').first()).toBeAttached();
  await expect(menu.getByRole('button', { name: /^Fantasy/ })).toHaveAttribute('aria-pressed', 'true');
  // It stays open to compare; Escape puts it away.
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  expect(errors, 'console errors switching the look').toEqual([]);
});
