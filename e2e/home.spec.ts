import { test, expect, type Page } from '@playwright/test';
import { watch, shoot } from './helpers';

// The front page's banner (Build 19, docs/home.md): find your game on the left, a ghost becoming an entry on the
// right (a strip under the search on a phone). Which cards it picks (the 24-hour window, the cap, no spoilers, the
// fallback) is checked in src/lib/banner.test.ts; here, that it draws, works and stays still when asked.

const card = (page: Page) => page.locator('[data-banner-card]').first();

test('the banner draws, with its card and both actions', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const banner = page.locator('header.home-banner');
  await expect(banner.getByRole('textbox', { name: 'Search games and everything in them' })).toBeVisible();
  await expect(banner.getByRole('link', { name: 'Start building' })).toBeVisible();
  await expect(card(page)).toBeVisible();
  // No AI-made art: the hill picture is gone.
  await expect(page.locator('img[src*="banner.jpg"]')).toHaveCount(0);
  // The search comes before the builders' strip (on a phone, the first thing a thumb reaches).
  const search = await banner.getByRole('textbox', { name: 'Search games and everything in them' }).boundingBox();
  const start = await banner.getByRole('link', { name: 'Start building' }).boundingBox();
  if (test.info().project.name === 'phone') expect(search!.y).toBeLessThan(start!.y);
  // Nothing spills sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'home-banner');
  expect(errors, 'console errors on the home page').toEqual([]);
});

test('the banner in the fantasy skin keeps to the skin', async ({ page }) => {
  const errors = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/lab/banner');
  const fantasy = page.getByRole('region', { name: 'Fantasy look' });
  await expect(fantasy.locator('[data-banner-card]')).toBeVisible();
  // The skin's colors: the banner is the skin's dark card, not the clean look's white.
  await expect(fantasy.locator('header.home-banner')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await fantasy.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle').catch(() => {});
  await fantasy.screenshot({ path: `test-results/smoke/${test.info().project.name}-home-banner-fantasy.png` });
  expect(errors, 'console errors on the banner lab').toEqual([]);
});

test('the search works from the banner', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const box = page.locator('header.home-banner').getByRole('textbox', { name: 'Search games and everything in them' });
  // Typing before the page has started up is lost, so type until the results show.
  await expect(async () => {
    await box.fill('oot');
    await expect(page.getByRole('link', { name: /Ocarina of Time.*Open the app/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await shoot(page, 'home-banner-search');
  await box.press('Escape');
  await expect(page.getByRole('heading', { name: 'Results' })).toHaveCount(0);
  expect(errors, 'console errors while searching').toEqual([]);
});

test('with reduced motion the card is finished and still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(card(page)).toHaveAttribute('data-state', 'entry');
  await expect(card(page)).toContainText('Added by');
  const first = await card(page).getAttribute('data-banner-card');
  // No autoplay: the same card, still finished, a while later.
  await page.waitForTimeout(4000);
  await expect(card(page)).toHaveAttribute('data-banner-card', first!);
  await expect(page.locator('.banner-stage')).toHaveAttribute('data-step', 'done');
  await expect(page.locator('.banner-queued')).toHaveCount(0);
});

test('the card starts as a ghost and becomes the entry', async ({ page }) => {
  await page.goto('/');
  await expect(card(page)).toHaveAttribute('data-state', 'ghost');
  await expect(card(page)).toHaveClass(/ghost-part/);
  await expect(card(page)).toHaveAttribute('data-state', 'entry', { timeout: 8000 });
  await expect(card(page)).toContainText('Added by');
});

test('tapping a finished card opens its entry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const href = await card(page).getAttribute('href');
  expect(href).toMatch(/^\/g\/[a-z0-9-]+\/[a-z0-9-]+\//);
  // The app may move a short entry address to its own form (/g/<game>/<page>?e=<block>.<entry>): either way, that entry.
  const [, game, pageId] = href!.split('/').slice(1);
  const entry = href!.split('/').pop()!.split('.').pop()!;
  await card(page).click();
  await expect(page).toHaveURL(new RegExp(`/g/${game}/${pageId}.*${entry}`));
  // Next keeps the page you left, hidden.
  await expect(page.locator('header.home-banner')).toBeHidden();
});

test('the video slot shows its placeholder', async ({ page }) => {
  test.skip(test.info().project.name === 'phone', 'the video card is on computers only');
  await page.goto('/');
  // While the page streams in, the slot's loading copy can still be there beside it for a moment: the last is the real one.
  const slot = page.locator('[data-video-placeholder]').last();
  await expect(slot).toBeVisible();
  await expect(slot).toContainText('What Village does');
  await expect(slot).toContainText('Coming soon');
});
