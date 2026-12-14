import { test, expect } from '@playwright/test';
import { watch, shoot } from './helpers';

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

test('sign-in page loads', QUICK, async ({ page }) => {
  const errors = watch(page);
  await page.goto('/signin');
  await expect(page.getByRole('heading', { name: 'Join the village' })).toBeVisible();
  await expect(page.locator('#signin-email')).toBeVisible();
  await shoot(page, 'signin');
  expect(errors, 'console errors on the sign-in page').toEqual([]);
});
