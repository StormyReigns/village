import { test, expect, type Page } from '@playwright/test';
import { watch, shoot, fakeSignIn, supabaseUrl } from './helpers';

// The smart Home button (Build 22, docs/home-button.md, src/lib/home-gesture.ts): in the game app's bottom bar on
// phones, tap = the game's home, swipe up = builder tools, swipe down = the Builders page, hold = Back, Discussion,
// Share. On computers a click is the tap and a menu has the rest. Build 23: its look and motion in every skin, left or
// right of the bar, and the Builders page's one-time "You found it".
//
// The touches are made in the page (TouchEvents on the button), with real timing: in dev, Next's own "N" badge sits
// over the bottom-left corner and would take a touch sent to that spot on the screen.

const UNITS = '/g/fortunes-weave/units';
const stick = (page: Page) => page.locator('[data-home-stick]');
const SKINS = ['clean', 'pixel', 'fantasy'] as const;
const useSkin = (page: Page, s: (typeof SKINS)[number]) =>
  page.addInitScript((v) => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(v)), s);
/** Where the button sits: 'left' or 'right' of the middle of the screen. */
const sideOf = (page: Page) => page.evaluate(() => {
  const r = document.querySelector('[data-home-stick]')!.getBoundingClientRect();
  return r.left + r.width / 2 < innerWidth / 2 ? 'left' : 'right';
});

/** A finger that lands, moves to `to` (px from the middle) and stays down while `look` reads the page; then lifts. */
async function midDrag<T>(page: Page, to: [number, number], look: () => T | Promise<T>): Promise<Awaited<T>> {
  await page.evaluate(async ([x, y]) => {
    const el = document.querySelector<HTMLElement>('[data-home-stick]')!;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const touch = (dx: number, dy: number) => new Touch({ identifier: 7, target: el, clientX: cx + dx, clientY: cy + dy });
    const fire = (type: string, t: Touch) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }));
    const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    fire('touchstart', touch(0, 0));
    for (let i = 1; i <= 4; i++) { await wait(16); fire('touchmove', touch((x * i) / 4, (y * i) / 4)); }
    await wait(150); // the follow settles
  }, to);
  const seen = await page.evaluate(look);
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('[data-home-stick]')!;
    const r = el.getBoundingClientRect();
    const t = new Touch({ identifier: 7, target: el, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
    el.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t] }));
  });
  return seen as Awaited<T>;
}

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

  test('the key follows the finger, and the swipe hint shows past halfway and turns solid at a swipe', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    const look = () => {
      const slot = document.querySelector<HTMLElement>('.hb-slot')!;
      const up = document.querySelector<HTMLElement>('.hb-hint-up')!;
      return { y: new DOMMatrix(getComputedStyle(slot.querySelector('.hb-face')!).transform).m42, up: Number(getComputedStyle(up).opacity), armed: slot.dataset.armed !== undefined };
    };
    const short = await midDrag(page, [0, -15], look);
    expect(short.y, 'the key moves with the finger').toBeLessThan(-3);
    expect(short.up, 'no hint before halfway').toBe(0);
    const half = await midDrag(page, [0, -30], look);
    expect(half.up, 'the hint shows past halfway').toBe(1);
    expect(half.armed).toBe(false);
    const full = await midDrag(page, [0, -48], look);
    expect(full.armed, 'far enough to be a swipe').toBe(true);
    expect(full.up).toBe(1);
    expect(full.y, 'never past its limit').toBeGreaterThanOrEqual(-14.5);
    // Cancelled each time: nothing opened, and the key is back in place.
    await expect(page.locator('[data-home-tools]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.hb-face')!).transform)).toMatch(/none|matrix\(1, 0, 0, 1, 0, 0\)/);
    expect(errors, 'console errors').toEqual([]);
  });

  test('it sits on the right by default, moves left from Look, and stays there after a reload', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    expect(await sideOf(page)).toBe('right');
    await page.getByRole('button', { name: /^Look:/ }).click();
    await page.locator('[data-home-side-pick="left"]').click();
    await expect.poll(() => sideOf(page)).toBe('left');
    await page.keyboard.press('Escape');
    // The tabs reflow: the first tab starts to the right of the button.
    const [btnRight, rowLeft] = await page.evaluate(() => [
      document.querySelector('[data-home-stick]')!.getBoundingClientRect().right,
      document.querySelector('.app-tabs')!.getBoundingClientRect().left,
    ]);
    expect(rowLeft).toBeGreaterThanOrEqual(btnRight - 4);
    await page.reload();
    await expect(stick(page)).toBeVisible();
    expect(await sideOf(page), 'already on the left as the page is drawn').toBe('left');
    await page.waitForLoadState('networkidle').catch(() => {});
    expect(await sideOf(page)).toBe('left');
    // Right-click menu's "Move" puts it back.
    await stick(page).click({ button: 'right' });
    await page.getByRole('button', { name: 'Move this button to the right' }).click();
    await expect.poll(() => sideOf(page)).toBe('right');
    expect(errors, 'console errors').toEqual([]);
  });

  test('signed in, the side is saved on the account', async ({ page }) => {
    await fakeSignIn(page);
    const saved: unknown[] = [];
    await page.route(`${supabaseUrl()}/auth/v1/user`, async (route) => {
      if (route.request().method() === 'PUT') saved.push(route.request().postDataJSON());
      return route.fallback();
    });
    await ready(page);
    await page.getByRole('button', { name: /^Look:/ }).click();
    await page.locator('[data-home-side-pick="left"]').click();
    // (A hint that has just shown is saved on the account too.)
    await expect.poll(() => saved).toContainEqual(expect.objectContaining({ data: expect.objectContaining({ home_side: 'left' }) }));
  });

  for (const s of SKINS) {
    test(`the button is drawn in its skin, on either side (${s})`, async ({ page }) => {
      const errors = watch(page);
      if (s !== 'clean') await useSkin(page, s);
      await ready(page);
      if (s !== 'clean') await expect(page.locator(`[data-skin="${s}"]`)).toHaveCount(1);
      const face = page.locator('.hb-face');
      await expect(face).toBeVisible();
      const look = await face.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor + getComputedStyle(el).backgroundImage, w: el.getBoundingClientRect().width }));
      expect(look.w).toBeGreaterThan(50);
      // The bump in the bar's material: stepped in Pixel, smooth elsewhere.
      await expect(page.locator(s === 'pixel' ? '.hb-cradle-steps' : '.hb-cradle-smooth')).toBeVisible();
      await expect(page.locator(s === 'pixel' ? '.hb-cradle-smooth' : '.hb-cradle-steps')).toBeHidden();
      if (s === 'clean') expect(look.bg).toContain('rgb(21, 23, 28)');
      if (s === 'pixel') expect(look.bg).not.toContain('rgb(21, 23, 28)');
      if (s === 'fantasy') expect(look.bg).toContain('radial-gradient');
      await noBadge(page);
      if (s !== 'pixel') await shoot(page, `home-button-${s}-right`);
      await page.evaluate(() => localStorage.setItem('village:home-side', 'left'));
      await page.reload();
      await expect(face).toBeVisible();
      expect(await sideOf(page)).toBe('left');
      await page.waitForLoadState('networkidle').catch(() => {});
      await noBadge(page);
      if (s !== 'pixel') await shoot(page, `home-button-${s}-left`);
      expect(errors, 'console errors').toEqual([]);
    });
  }

  test('"You found it" shows the first time a swipe down opens the Builders page, then never again', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    await finger(page, [[0, -4], [0, 10], [0, 25], [-1, 42], [-1, 42]]);
    await page.waitForURL((u) => u.pathname === '/g/fortunes-weave/credits');
    const found = page.locator('[data-found-it]');
    await expect(found).toBeVisible();
    await expect(found).toContainText('You found it.');
    await page.waitForLoadState('networkidle').catch(() => {});
    await noBadge(page);
    await shoot(page, 'builders-found-it');
    await page.goBack();
    await page.waitForURL((u) => u.pathname === UNITS);
    await expect(stick(page)).toBeVisible();
    await finger(page, [[0, -4], [0, 10], [0, 25], [-1, 42], [-1, 42]]);
    await page.waitForURL((u) => u.pathname === '/g/fortunes-weave/credits');
    await expect(page.getByRole('heading', { name: 'Builders', exact: true })).toBeVisible();
    await page.waitForTimeout(500);
    await expect(found).toHaveCount(0);
    expect(errors, 'console errors').toEqual([]);
  });

  test('with reduced motion the key stays still under the finger', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ready(page);
    const seen = await midDrag(page, [0, -30], () => ({
      face: getComputedStyle(document.querySelector('.hb-face')!).transform,
      up: Number(getComputedStyle(document.querySelector('.hb-hint-up')!).opacity),
      ring: getComputedStyle(document.querySelector('.hb-ring')!).display,
    }));
    expect(seen.face).toBe('none');
    expect(seen.up, 'the hint still says which way, without moving').toBe(1);
    expect(seen.ring).toBe('none');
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
