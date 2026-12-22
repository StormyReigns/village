import { test, expect, type Page } from '@playwright/test';
import { watch, shoot } from './helpers';

// The smart Home button (Build 22, docs/home-button.md, src/lib/home-gesture.ts): in the game app's bottom bar on
// phones, tap = the game's home, swipe up = builder tools, swipe down = the Builders page, hold = Back, Discussion,
// Share. On computers a click is the tap and a menu has the rest.
//
// The touches are made in the page (TouchEvents on the button), with real timing: in dev, Next's own "N" badge sits
// over the bottom-left corner and would take a touch sent to that spot on the screen.

const UNITS = '/g/fortunes-weave/units';
const stick = (page: Page) => page.locator('[data-home-stick]');

/** A finger on the button: lands at `path[0]` (px from its middle), moves through the rest a step every `gap` ms,
 *  lifts at the last point. `hold` ms before the first move. */
async function finger(page: Page, path: [number, number][], { gap = 16, hold = 0 } = {}) {
  await page.evaluate(async ({ path, gap, hold }) => {
    const el = document.querySelector<HTMLElement>('[data-home-stick]')!;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const fire = (type: string, [x, y]: [number, number]) => {
      const t = new Touch({ identifier: 1, target: el, clientX: cx + x, clientY: cy + y });
      const on = type === 'touchend' ? [] : [t];
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, targetTouches: on, changedTouches: [t] }));
    };
    const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    fire('touchstart', path[0]);
    if (hold) await wait(hold);
    for (const p of path.slice(1, -1)) { await wait(gap); fire('touchmove', p); }
    await wait(gap);
    fire('touchend', path[path.length - 1]);
  }, { path, gap, hold });
}

/** Waits for the app to have started (the button answers touches only once it has). */
async function ready(page: Page, path = UNITS) {
  await page.goto(path);
  await expect(page.locator('#units, main h1').first()).toBeVisible();
  await expect(stick(page)).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
}

/** Hides Next's dev badge for a screenshot (it isn't on the live site). */
const noBadge = (page: Page) => page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((n) => n.remove()));

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch gestures: phone width only');

  test('a quick tap goes home, and Back returns to the same spot', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    await page.evaluate(() => window.scrollTo(0, 1400));
    await page.waitForTimeout(300);
    const y = await page.evaluate(() => Math.round(window.scrollY));
    await noBadge(page);
    await shoot(page, 'home-button');
    await finger(page, [[0, 0], [2, 1], [2, 1]], { gap: 40 });
    await page.waitForURL((u) => u.pathname === '/g/fortunes-weave');
    await page.goBack();
    await page.waitForURL((u) => u.pathname === UNITS);
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(y);
    expect(errors, 'console errors').toEqual([]);
  });

  test('a slow press, or a drag past 8 px, is not a tap', async ({ page }) => {
    await ready(page);
    // 300 ms without moving: too slow for a tap, too short for a hold.
    await finger(page, [[0, 0], [0, 0]], { gap: 300 });
    // Out 12 px and back: once a drag has started it's never a tap.
    await finger(page, [[0, 0], [0, -6], [0, -12], [0, -4], [0, 0]], { gap: 20 });
    await page.waitForTimeout(800);
    expect(new URL(page.url()).pathname).toBe(UNITS);
    await expect(page.locator('[data-home-menu]')).toHaveCount(0);
    await expect(page.locator('[data-home-tools]')).toHaveCount(0);
  });

  test('a tap while the page is still scrolling only stops it', async ({ page }) => {
    await ready(page);
    // All in the page, so the timing is the page's own: a long smooth scroll, and a quick tap 150 ms into it.
    const { landed, stopped, later, end } = await page.evaluate(async () => {
      const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
      const end = document.documentElement.scrollHeight - innerHeight;
      window.scrollTo({ top: end, behavior: 'smooth' });
      await wait(150);
      const el = document.querySelector<HTMLElement>('[data-home-stick]')!;
      const r = el.getBoundingClientRect();
      const t = new Touch({ identifier: 1, target: el, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
      const landed = scrollY;
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }));
      await wait(40);
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t] }));
      await wait(50);
      const stopped = scrollY;
      await wait(600);
      return { landed, stopped, later: scrollY, end };
    });
    await page.waitForTimeout(500);
    expect(new URL(page.url()).pathname, 'no trip home').toBe(UNITS);
    expect(landed, 'the page was moving when the finger landed').toBeGreaterThan(0);
    expect(Math.abs(later - stopped), 'the page stopped where the finger landed').toBeLessThan(3);
    expect(later, 'it stopped short of where it was going').toBeLessThan(end - 100);
  });

  test('a 20 px drag does nothing', async ({ page }) => {
    await ready(page);
    await finger(page, [[0, 0], [0, -10], [0, -20], [0, -20]]);
    await finger(page, [[0, 0], [0, 10], [0, 20], [0, 20]]);
    await page.waitForTimeout(800);
    expect(new URL(page.url()).pathname).toBe(UNITS);
    await expect(page.locator('[data-home-tools]')).toHaveCount(0);
  });

  test('swipe up opens builder tools for the Page', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    await finger(page, [[0, 0], [0, -15], [0, -30], [1, -48], [1, -48]]);
    const sheet = page.getByRole('dialog', { name: 'Builder tools · Units' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('link', { name: 'Units in the Workshop' })).toHaveAttribute('href', '/g/fortunes-weave/workshop?page=units');
    await expect(sheet.getByRole('link', { name: /Waiting for votes/ })).toHaveAttribute('href', /tab=drafts/);
    await expect(sheet.getByRole('link', { name: 'Add to Units' })).toBeVisible();
    // Nothing is added to a Tier list: no row for it.
    await expect(sheet.getByRole('link', { name: 'Add to Unit tiers' })).toHaveCount(0);
    await expect(sheet.getByRole('link', { name: /Discussion/ })).toHaveAttribute('href', /tab=chat/);
    await noBadge(page);
    await shoot(page, 'home-button-tools');
    // Add opens the Block's own add sheet over the app, not the Workshop.
    await sheet.getByRole('link', { name: 'Add to Units' }).click();
    await expect(sheet).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(UNITS);
    expect(errors, 'console errors').toEqual([]);
  });

  test('swipe down opens the Builders page', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    await finger(page, [[0, -4], [0, 10], [0, 25], [-1, 42], [-1, 42]]);
    await page.waitForURL((u) => u.pathname === '/g/fortunes-weave/credits');
    await expect(page.getByRole('heading', { name: 'Builders', exact: true })).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => {});
    await noBadge(page);
    await shoot(page, 'home-button-builders');
    expect(errors, 'console errors').toEqual([]);
  });

  test('hold opens page tools, and moving cancels the hold', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    // Moving 12 px partway through: no menu.
    await finger(page, [[0, 0], [0, -12], [0, -12]], { gap: 250 });
    await page.waitForTimeout(400);
    await expect(page.locator('[data-home-menu]')).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(UNITS);
    // Still for 600 ms: the menu, which stays open after lifting.
    await finger(page, [[0, 0], [0, 0]], { gap: 600 });
    const menu = page.getByRole('menu', { name: 'Page tools' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button')).toHaveText(['Back', 'Discussion', 'Share']);
    expect(new URL(page.url()).pathname, 'the lift after a hold is not a tap').toBe(UNITS);
    await noBadge(page);
    await shoot(page, 'home-button-hold');
    expect(errors, 'console errors').toEqual([]);
  });

  test('with reduced motion, builder tools open without sliding', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ready(page);
    await finger(page, [[0, 0], [0, -25], [0, -50], [0, -50]]);
    const sheet = page.locator('[data-home-tools]');
    await expect(sheet).toBeVisible();
    expect(await sheet.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
});

test.describe('on a computer', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse and keyboard: computer width');

  test('App home has the menu with all four actions, by right-click or its "…"', async ({ page }) => {
    const errors = watch(page);
    await page.goto(UNITS);
    await expect(page.locator('#units')).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => {});
    const home = page.locator('aside').getByRole('link', { name: /App home/ });
    await home.click({ button: 'right' });
    const menu = page.getByRole('menu', { name: 'Home button menu' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button')).toHaveText([/Fortune's Weave home/, /Builder tools for Units/, 'Builders and supporters', 'Back', 'Discussion', 'Share']);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    // By keyboard: Tab from App home reaches the "…", which shows once focused.
    await home.focus();
    await page.keyboard.press('Tab');
    const more = page.locator('aside [data-home-more]');
    await expect(more).toBeFocused();
    await expect(more).toHaveCSS('opacity', '1');
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    await menu.getByRole('button', { name: /Builder tools/ }).click();
    await expect(page.getByRole('dialog', { name: 'Builder tools · Units' })).toBeVisible();
    await page.keyboard.press('Escape');
    // A click is the tap: the game's home.
    await home.click();
    await page.waitForURL((u) => u.pathname === '/g/fortunes-weave');
    expect(errors, 'console errors').toEqual([]);
  });
});
