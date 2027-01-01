import { test, expect, type Page } from '@playwright/test';
import { watch, shoot, fakeSignIn, supabaseUrl } from './helpers';

// The smart Home button (the Stick, docs/home-button.md, src/lib/home-gesture.ts): in the game app's bottom bar on
// phones, tap = the game's home, swipe up = search over the page, swipe down = the Builders page, hold = quick actions
// (add, updates waiting, your route, talk, share), which a finger can slide onto. On computers a click is the tap and a
// menu has the rest. Its look and motion in every skin, left or right of the bar, and the Builders page's one-time
// "You found it".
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

/** The search sheet and the hold menu: in the page and out of sight until a finger brings them up. */
const search = (page: Page) => page.getByRole('dialog', { name: "Search Fortune's Weave" });
const quick = (page: Page) => page.getByRole('menu', { name: 'Quick actions' });
/** Nothing came up. */
async function nothingOpen(page: Page) {
  await expect(search(page)).toHaveCount(0);
  await expect(quick(page)).toHaveCount(0);
}
/** The search has come to rest: it's a step in history, so Back closes it. */
const settled = (page: Page) => expect.poll(() => page.evaluate(() => Boolean(history.state?.villageFind)), { message: 'the search came to rest' }).toBe(true);
const swipeUp = (page: Page) => finger(page, [[0, 0], [0, -15], [0, -30], [1, -48], [1, -48]]);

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
    await nothingOpen(page);
    // The search waits in the page, out of sight. It must not count as open: a card's arrow keys, the video dock and the
    // maps all ask which dialog is on top.
    await expect(page.locator('.hb-find')).toBeAttached();
    await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);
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

  test('a slow 20 px drag does nothing, and neither does pulling back', async ({ page }) => {
    await ready(page);
    await finger(page, [[0, 0], [0, -10], [0, -20], [0, -20]], { gap: 90 });
    await finger(page, [[0, 0], [0, 10], [0, 20], [0, 20]], { gap: 90 });
    // Far enough up to search, then back down before lifting.
    await finger(page, [[0, 0], [0, -25], [0, -50], [0, -35], [0, -20], [0, -8], [0, -8]], { gap: 30 });
    await page.waitForTimeout(800);
    expect(new URL(page.url()).pathname).toBe(UNITS);
    await nothingOpen(page);
  });

  test('a short quick flick up is a swipe too', async ({ page }) => {
    await ready(page);
    // By the clock, so a busy computer doesn't make it a slow one: 0.8 px every ms, lifted before it's a full swipe.
    await page.evaluate(async () => {
      const el = document.querySelector<HTMLElement>('[data-home-stick]')!, r = el.getBoundingClientRect(), t0 = performance.now();
      const fire = (type: string, dy: number) => { const t = new Touch({ identifier: 1, target: el, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 + dy }), on = type === 'touchend' ? [] : [t]; el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, targetTouches: on, changedTouches: [t] })); };
      fire('touchstart', 0);
      for (let dy = 0; dy > -30;) { await new Promise((ok) => setTimeout(ok, 4)); dy = -Math.min(34, (performance.now() - t0) * 0.8); fire('touchmove', dy); if (dy <= -30) fire('touchend', dy); }
    });
    await expect(search(page)).toBeVisible();
  });

  test('swipe up searches over the page: ready to type, and Back puts it away', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(300);
    const y = await page.evaluate(() => Math.round(window.scrollY));
    // An iPhone brings its keyboard up only when the box is focused in the touch itself, so it's looked at right there.
    const inTheTouch = await page.evaluate(async () => {
      const el = document.querySelector<HTMLElement>('[data-home-stick]')!, r = el.getBoundingClientRect();
      const fire = (type: string, dy: number) => {
        const t = new Touch({ identifier: 1, target: el, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 + dy }), on = type === 'touchend' ? [] : [t];
        el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, targetTouches: on, changedTouches: [t] }));
      };
      const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
      fire('touchstart', 0);
      for (const dy of [-15, -30, -45, -60]) { await wait(16); fire('touchmove', dy); }
      fire('touchend', -60);
      const box = document.activeElement as HTMLInputElement | null;
      return { type: box?.type, seen: box ? getComputedStyle(box).visibility : null };
    });
    expect(inTheTouch).toEqual({ type: 'search', seen: 'visible' });
    await expect(search(page)).toBeVisible();
    await settled(page);
    await noBadge(page);
    await shoot(page, 'home-button-search');
    await page.keyboard.type('theodra'); // a typo is fine
    await expect(search(page).getByRole('link', { name: /Theodora/ }).first()).toBeVisible();
    await page.goBack();
    await nothingOpen(page);
    expect(new URL(page.url()).pathname, 'still on the page').toBe(UNITS);
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { message: 'at the same spot', intervals: [50] }).toBe(y);
    // Opened again, the box is empty, and what's closed by its button leaves no step behind.
    await swipeUp(page);
    await settled(page);
    await expect(search(page).getByRole('searchbox')).toHaveValue('');
    await search(page).getByRole('button', { name: 'Close search' }).click();
    await nothingOpen(page);
    await expect.poll(() => page.evaluate(() => Boolean(history.state?.villageFind))).toBe(false);
    expect(errors, 'console errors').toEqual([]);
  });

  test('what the search finds opens as a card over the page, and closing it lands back there', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    await swipeUp(page);
    await settled(page);
    await page.keyboard.type('dancer');
    await search(page).getByRole('link', { name: /^Dancer/ }).first().click();
    await expect(search(page)).toHaveCount(0);
    const card = page.getByRole('dialog', { name: /Dancer/ });
    await expect(card).toBeVisible();
    expect(new URL(page.url()).pathname, 'over the page it was opened on').toBe(UNITS);
    await page.goBack();
    await expect(card).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(UNITS);
    // It's in "Opened lately" now, for the next time.
    await swipeUp(page);
    await expect(search(page).getByRole('heading', { name: 'Opened lately' })).toBeVisible();
    await expect(search(page).getByRole('link', { name: /Dancer/ })).toBeVisible();
    expect(errors, 'console errors').toEqual([]);
  });

  test('pulled down by its top, the search closes', async ({ page }) => {
    await ready(page);
    await swipeUp(page);
    await settled(page);
    const pull = (to: number) => search(page).evaluate(async (sheet, to) => {
      const top = sheet.firstElementChild!.firstElementChild!, r = top.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const fire = (type: string, dy: number) => { const t = new Touch({ identifier: 3, target: top, clientX: x, clientY: y + dy }), on = type === 'touchend' ? [] : [t]; top.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, targetTouches: on, changedTouches: [t] })); };
      fire('touchstart', 0);
      for (let i = 1; i <= 8; i++) { await new Promise((ok) => setTimeout(ok, 24)); fire('touchmove', (to * i) / 8); }
      await new Promise((ok) => setTimeout(ok, 200)); // rests there: how far counts, not how fast
      fire('touchmove', to);
      fire('touchend', to);
    }, to);
    await pull(60);
    await page.waitForTimeout(600);
    await expect(search(page), 'a little way: it goes back up').toBeVisible();
    await pull(420);
    await nothingOpen(page);
    expect(new URL(page.url()).pathname).toBe(UNITS);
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

  test('hold opens quick actions for the page, and moving cancels the hold', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    // Moving 12 px partway through: no menu.
    await finger(page, [[0, 0], [0, -12], [0, -12]], { gap: 250 });
    await page.waitForTimeout(400);
    await nothingOpen(page);
    expect(new URL(page.url()).pathname).toBe(UNITS);
    // Still for 600 ms: the menu, which stays open after lifting.
    await finger(page, [[0, 0], [0, 0]], { gap: 600 });
    const menu = quick(page), row = (id: string) => menu.locator(`[data-quick="${id}"]`);
    await expect(menu).toBeVisible();
    // The most used nearest the thumb (last). Updates waiting shows only when there are some.
    expect((await menu.locator('[data-quick]').evaluateAll((all) => all.map((r) => (r as HTMLElement).dataset.quick))).filter((id) => id !== 'waiting')).toEqual(['side', 'games', 'look', 'add-units']);
    await expect(row('look')).toContainText('Look: Clean');
    expect(new URL(page.url()).pathname, 'the lift after a hold is not a tap').toBe(UNITS);
    await noBadge(page);
    await shoot(page, 'home-button-hold');
    // A tap beside it closes it.
    await page.locator('.hb-dim').click({ position: { x: 40, y: 200 } });
    await expect(menu).toHaveCount(0);
    // Add opens the Block's own add sheet over the app, not the Workshop.
    await finger(page, [[0, 0], [0, 0]], { gap: 600 });
    await row('add-units').click();
    await nothingOpen(page);
    expect(new URL(page.url()).pathname).toBe(UNITS);
    await expect(page.locator('[data-app-sheet], [role="dialog"]').locator('visible=true').first()).toBeVisible();
    expect(errors, 'console errors').toEqual([]);
  });

  test('a held finger slides onto a quick action and lets go to pick it', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    /** Holds, slides to the middle of a row, and lifts there; says which row was lit. */
    const slide = (id: string) => page.evaluate(async (id) => {
      const el = document.querySelector<HTMLElement>('[data-home-stick]')!, r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
      const fire = (type: string, cx: number, cy: number) => { const t = new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy }), on = type === 'touchend' ? [] : [t]; el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, targetTouches: on, changedTouches: [t] })); };
      fire('touchstart', x, y);
      await wait(900); // the hold, and the menu settling
      const b = document.querySelector(`[data-quick="${id}"]`)!.getBoundingClientRect(), ty = b.top + b.height / 2;
      for (let i = 1; i <= 6; i++) { await wait(16); fire('touchmove', x - 5 * i, y + ((ty - y) * i) / 6); }
      const lit = [...document.querySelectorAll<HTMLElement>('[data-quick][data-hot]')].map((h) => h.dataset.quick);
      fire('touchend', x - 30, ty);
      return lit;
    }, id);
    expect(await slide('look')).toEqual(['look']);
    // Its own choices, in the same place; the whole app changes at once and the list stays, to compare.
    await expect(quick(page).locator('[data-quick^="look-"]')).toHaveText([/^Clean/, /^Pixel/, /^Fantasy/]);
    await quick(page).locator('[data-quick="look-pixel"]').click();
    await expect(page.locator('[data-skin="pixel"] .top-bar')).toBeVisible();
    await expect(quick(page).locator('[data-quick="look-pixel"]')).toHaveAttribute('aria-current', 'true');
    await shoot(page, 'home-button-look');
    await quick(page).locator('[data-quick="look-clean"]').click();
    await expect(page.locator('[data-skin="pixel"] .top-bar')).toHaveCount(0);
    await page.locator('.hb-dim').click({ position: { x: 40, y: 200 } });
    await nothingOpen(page);
    // Another game: those opened lately first, and all of them.
    expect(await slide('games')).toEqual(['games']);
    await expect(quick(page).locator('[data-quick="game-all"]')).toBeVisible();
    await quick(page).locator('[data-quick="game-ocarina-of-time"]').click();
    await page.waitForURL(/\/g\/ocarina-of-time$/);
    expect(errors, 'console errors').toEqual([]);
  });

  test('the cap follows the finger with the search behind it, and the chip turns yellow at a swipe', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    const look = () => {
      const slot = document.querySelector<HTMLElement>('.hb-slot')!, chip = slot.querySelector<HTMLElement>('.hb-chip')!, find = document.querySelector<HTMLElement>('.hb-find')!;
      return {
        y: new DOMMatrix(getComputedStyle(slot.querySelector('.hb-face')!).transform).m42, chip: Number(getComputedStyle(chip).opacity), says: chip.innerText.trim(),
        armed: slot.dataset.armed !== undefined, up: find.hasAttribute('data-off') ? 0 : Math.round(innerHeight - find.getBoundingClientRect().top),
      };
    };
    const short = await midDrag(page, [0, -11], look);
    expect(short.y, 'the cap moves with the finger').toBeLessThan(-3);
    expect(short.chip, 'no words before it is clear which way').toBeLessThan(0.05);
    const some = await midDrag(page, [0, -30], look);
    expect(some.chip, 'then it says what letting go would do').toBeGreaterThan(0.9);
    expect(some.says).toBe('Search');
    expect(some.armed).toBe(false);
    expect(some.up, 'the search is on its way up').toBeGreaterThan(5);
    const full = await midDrag(page, [0, -48], look);
    expect(full.armed, 'far enough to be a swipe').toBe(true);
    expect(full.up).toBeGreaterThan(some.up);
    expect(full.y, 'never past its limit').toBeGreaterThanOrEqual(-12.5);
    expect((await midDrag(page, [0, 48], look)).says).toBe('Builders');
    // Cancelled each time: nothing opened, and the cap is back in place.
    await nothingOpen(page);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.hb-face')!).transform)).toBe('none');
    expect(errors, 'console errors').toEqual([]);
  });

  test('left still, it shows one gesture not used yet, and stops the moment anything happens', async ({ page }) => {
    await ready(page);
    const chip = page.locator('.hb-chip');
    await expect(page.locator('.hb-slot')).toHaveAttribute('data-hint', 'up', { timeout: 12_000 });
    await expect(chip).toContainText('Swipe up to search');
    await expect.poll(() => chip.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0.9);
    await noBadge(page);
    await shoot(page, 'home-button-hint');
    await page.keyboard.press('Shift');
    await expect(page.locator('.hb-slot')).not.toHaveAttribute('data-hint', /./);
    await expect.poll(() => chip.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(0);
  });

  test('it sits on the right by default, moves left from its own menu, and stays there after a reload', async ({ page }) => {
    const errors = watch(page);
    await ready(page);
    expect(await sideOf(page)).toBe('right');
    await finger(page, [[0, 0], [0, 0]], { gap: 600 });
    await quick(page).locator('[data-quick="side"]').click();
    await expect.poll(() => sideOf(page)).toBe('left');
    await expect(page.getByRole('status').filter({ hasText: 'Home is on the left' })).toBeVisible();
    // The tabs reflow: the first tab starts to the right of the button.
    const [btnRight, rowLeft] = await page.evaluate(() => [
      document.querySelector('[data-home-stick]')!.getBoundingClientRect().right,
      document.querySelector('.app-tabs-frame')!.getBoundingClientRect().left,
    ]);
    expect(rowLeft).toBeGreaterThanOrEqual(btnRight - 4);
    await page.reload();
    await expect(stick(page)).toBeVisible();
    expect(await sideOf(page), 'already on the left as the page is drawn').toBe('left');
    await page.waitForLoadState('networkidle').catch(() => {});
    expect(await sideOf(page)).toBe('left');
    // Right-click menu's "Move" puts it back.
    await stick(page).click({ button: 'right' });
    await page.getByRole('button', { name: 'Move this button right' }).click();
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
    await stick(page).click({ button: 'right' });
    await page.getByRole('button', { name: 'Move this button left' }).click();
    // (A hint that has just shown is saved on the account too.)
    await expect.poll(() => saved).toContainEqual(expect.objectContaining({ data: expect.objectContaining({ home_side: 'left' }) }));
  });

  for (const s of SKINS) {
    test(`the button is drawn in its skin, on either side (${s})`, async ({ page }) => {
      const errors = watch(page);
      if (s !== 'clean') await useSkin(page, s);
      await ready(page);
      if (s !== 'clean') await expect(page.locator(`[data-skin="${s}"]`).first()).toBeAttached();
      const face = page.locator('.hb-face');
      await expect(face).toBeVisible();
      const look = await face.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor + getComputedStyle(el).backgroundImage, w: el.getBoundingClientRect().width }));
      expect(look.w).toBeGreaterThan(44);
      if (s === 'clean') expect(look.bg).toContain('rgb(21, 23, 28)linear-gradient');
      if (s === 'pixel') expect(look.bg).toBe('rgb(242, 176, 30)none');
      if (s === 'fantasy') expect(look.bg).toContain('radial-gradient');
      await noBadge(page);
      await shoot(page, `home-button-${s}-right`);
      await page.evaluate(() => localStorage.setItem('village:home-side', 'left'));
      await page.reload();
      await expect(face).toBeVisible();
      expect(await sideOf(page)).toBe('left');
      await page.waitForLoadState('networkidle').catch(() => {});
      await noBadge(page);
      await shoot(page, `home-button-${s}-left`);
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

  test('with reduced motion nothing moves: the cap stays put, and what it opens is simply there', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ready(page);
    const seen = await midDrag(page, [0, -48], () => ({
      face: getComputedStyle(document.querySelector('.hb-face')!).transform,
      chip: getComputedStyle(document.querySelector('.hb-chip')!).opacity,
      up: !document.querySelector('.hb-find')!.hasAttribute('data-off'),
    }));
    expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(seen.face);
    expect(seen.chip, 'the chip still says which way').toBe('1');
    expect(seen.up, 'no sheet sliding up with the finger').toBe(false);
    // Two pictures after lifting it's in its place, not on its way.
    await swipeUp(page);
    const at = await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(getComputedStyle(document.querySelector('.hb-find')!).transform)))));
    expect(at).toBe('none');
    await expect(search(page)).toBeVisible();
  });
});

test.describe('on a computer', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse and keyboard: computer width');

  test('App home has the whole menu, by right-click or its "…", and the search', async ({ page }) => {
    const errors = watch(page);
    await page.goto(UNITS);
    await expect(page.locator('#units')).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => {});
    const home = page.locator('aside').getByRole('link', { name: /App home/ });
    await home.click({ button: 'right' });
    const menu = page.getByRole('menu', { name: 'Home button menu' });
    await expect(menu).toBeVisible();
    expect((await menu.getByRole('button').allInnerTexts()).map((t) => t.split('\n')[0]).filter((t) => !/waiting/.test(t)))
      .toEqual(["Fortune's Weave home", 'Search', 'Add to Units', 'Look: Clean', 'Switch game', 'Units in the Workshop', 'Builders and supporters']);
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
    await menu.getByRole('button', { name: 'Search' }).click();
    await expect(search(page)).toBeVisible();
    await expect(search(page).getByRole('searchbox')).toBeFocused();
    await page.keyboard.type('dancer');
    await expect(search(page).getByRole('link', { name: /^Dancer/ }).first()).toBeVisible();
    await shoot(page, 'home-button-search-wide');
    await page.keyboard.press('Escape');
    await expect(search(page)).toHaveCount(0);
    // A click is the tap: the game's home.
    await home.click();
    await page.waitForURL((u) => u.pathname === '/g/fortunes-weave');
    expect(errors, 'console errors').toEqual([]);
  });
});
