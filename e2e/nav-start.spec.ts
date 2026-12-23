import { expect, test } from '@playwright/test';
import { watch } from './helpers';

// Leaving a page before its menu has started (docs/home-button.md). The menu reaches the browser a moment after the rest
// of the page; read the address too early and it keeps the page you left marked as the current one.
test('leaving before the menu has arrived never leaves the old page marked', async ({ page }) => {
  const errors = watch(page);
  // Holds the late part of the page (React puts it in place with $RV) until the next page is on screen.
  await page.addInitScript(() => {
    const w = window as unknown as { held?: boolean; next?: { router?: { push(href: string): void } } };
    let real: (parts: unknown[]) => void = () => {};
    const hold = (parts: unknown[]) => {
      if (!location.pathname.endsWith('/credits') || !document.querySelector('[data-builders]')) return void setTimeout(hold, 20, parts);
      w.held = true;
      real(parts);
    };
    Object.defineProperty(window, '$RV', { configurable: true, get: () => hold, set: (f) => { real = f; } });
    // The jump, as soon as the page itself has started.
    const go = () => {
      const frame = document.querySelector('[data-skin]');
      if (!w.next?.router || !frame || !Object.keys(frame).some((k) => k.startsWith('__reactProps'))) return void setTimeout(go, 20);
      w.next.router.push('/g/fortunes-weave/credits');
    };
    go();
  });
  await page.goto('/g/fortunes-weave');
  await expect(page).toHaveURL(/\/credits$/);
  await expect(page.getByRole('heading', { name: 'Builders', exact: true })).toBeVisible();
  // The menu is in, started, and marks nothing: the Builders page isn't one of its Pages.
  const homes = page.locator('aside a[href="/g/fortunes-weave"]');
  await expect(homes).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { held?: boolean }).held), 'the menu came after the jump').toBe(true);
  await expect.poll(() => homes.evaluate((el) => Object.keys(el).some((k) => k.startsWith('__reactProps')))).toBe(true);
  await expect(page.locator('aside [aria-current="page"], nav[aria-label="Pages"] [aria-current="page"]')).toHaveCount(0);
  await expect(homes).not.toHaveClass(/ring-1/);
  expect(errors).toEqual([]);
});
