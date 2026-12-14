import { test, expect, type Page } from '@playwright/test';
import { watch, shoot } from './helpers';

// Pages load: the pages people land on most, at computer and phone width (home and the game page are in
// quick.spec.ts). Each must load with no console errors, and leaves a screenshot in test-results/smoke/.

const PAGES: { name: string; path: string; ready: (page: Page) => Promise<void> }[] = [
  { name: 'units', path: '/g/fortunes-weave/units', ready: async (p) => { await expect(p.locator('#units')).toBeVisible(); } },
  { name: 'items', path: '/g/fortunes-weave/items', ready: async (p) => { await expect(p.locator('section[aria-label="Sword"]')).toBeVisible(); } },
  { name: 'unit', path: '/g/fortunes-weave/units/alexandra', ready: async (p) => { await expect(p.getByRole('heading', { name: 'Alexandra' }).first()).toBeVisible(); } },
  { name: 'item', path: '/g/fortunes-weave/items/weapons-and-magic.iron-sword', ready: async (p) => { await expect(p.getByRole('dialog', { name: 'Iron Sword' })).toBeVisible(); } },
  { name: 'credits', path: '/g/fortunes-weave/credits', ready: async (p) => { await expect(p.getByRole('heading', { name: 'Builders' })).toBeVisible(); } },
];

for (const pg of PAGES) {
  test(`${pg.name} loads with no console errors`, async ({ page }) => {
    const errors = watch(page);
    await page.goto(pg.path);
    await pg.ready(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    await shoot(page, pg.name);
    expect(errors, `console errors on ${pg.path}`).toEqual([]);
    // Nothing grabbed focus and popped a tooltip over the page on its own (the Download button did, 2026-12-11).
    await expect(page.locator('.tip'), 'a tooltip open on load').toHaveCount(0);
  });
}
