import { test, expect } from '@playwright/test';
import { watch, shoot, VILLAGER } from './helpers';

// The quick set (tag @quick): the few things that must always work, at computer and phone width.
// npm run test:quick runs only these, plus the spec for the area being changed:
//   npm run test:quick -- items        quick set + e2e/items.spec.ts
// Keep it small: the whole run should stay under 2 minutes.

const QUICK = { tag: '@quick' };

test('home page loads', QUICK, async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Fortune's Weave/ }).first()).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'home');
  expect(errors, 'console errors on the home page').toEqual([]);
  // Nothing grabbed focus and popped a tooltip over the page on its own (the Download button did, 2026-12-11).
  await expect(page.locator('.tip'), 'a tooltip open on load').toHaveCount(0);
});

test('a game page loads', QUICK, async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave');
  await expect(page.getByRole('link', { name: /Units/ }).first()).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'game');
  expect(errors, 'console errors on the game page').toEqual([]);
  await expect(page.locator('.tip'), 'a tooltip open on load').toHaveCount(0);
});

test('search finds an entry', QUICK, async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave');
  const box = page.getByRole('searchbox', { name: 'Search the app' });
  // Typing before the page has started up is lost, so type until the results show.
  await expect(async () => {
    await box.fill('Alexandra');
    await expect(page.getByRole('link', { name: /Alexandra/ }).first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await shoot(page, 'search');
  expect(errors, 'console errors while searching').toEqual([]);
});

// What the server answers from its kept copy of a game. The box above finds entries the page already has, so it passed while
// both of these were broken on the live site (2026-12-27, docs/database-use.md).
test('the server finds an entry too', QUICK, async ({ request }) => {
  const all = await request.get('/api/find/fortunes-weave');
  expect(all.status()).toBe(200);
  expect(await all.text()).toContain('Alexandra');
  const some = await request.get(`/api/things?q=alex&game=fortunes-weave&at=${Date.now()}`);
  expect(some.status()).toBe(200);
  expect(await some.text()).toContain('Alexandra');
});

test('sign-in page loads', QUICK, async ({ page }) => {
  const errors = watch(page);
  await page.goto('/signin');
  await expect(page.getByRole('heading', { name: 'Join the village' })).toBeVisible();
  await expect(page.locator('#signin-email')).toBeVisible();
  await shoot(page, 'signin');
  expect(errors, 'console errors on the sign-in page').toEqual([]);
});

// A profile at a phone's width (375px): the header card, its title chip (Keeper stars condensed), the stats
// and the "In the app" rows all fit, with nothing cut off at the right edge (2026-12-19: the stars widened it).
test('a profile fits a phone', QUICK, async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/u/${VILLAGER}`);
  // The profile leads with what they built (docs/rewards.md, Build 7).
  await expect(page.locator('[data-headline]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'In the app' })).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  // Anything past the right edge that isn't inside a row that scrolls sideways on purpose.
  const past = await page.evaluate(() => {
    const scrolls = (e: Element) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (['auto', 'scroll'].includes(getComputedStyle(x).overflowX)) return true; return false; };
    return [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && !scrolls(e); })
      .slice(0, 3).map((e) => `${e.tagName} "${(e.textContent ?? '').trim().slice(0, 30)}"`);
  });
  expect(past, 'parts of the profile past the right edge at 375px').toEqual([]);
  await shoot(page, 'profile-375');
  expect(errors, 'console errors on a profile').toEqual([]);
});
