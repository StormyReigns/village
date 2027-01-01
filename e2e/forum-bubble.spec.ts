import { test, expect, type Page } from '@playwright/test';
import { shoot, watch } from './helpers';

// The way to the forum on a phone (Build 89, docs/home-button.md, "The Forum bubble"): the green chat bubble in a lobe of the
// Home section's own outline (Pixel: on a tile at the joystick's corner), in the same place on every Page.

test.skip(({ isMobile }) => !isMobile, 'the bottom bar: phone width only');
test.use({ viewport: { width: 390, height: 844 } });

const GAME = '/g/fortunes-weave';
const SKINS = ['clean', 'pixel', 'fantasy'] as const, SIDES = ['right', 'left'] as const;
type Skin = (typeof SKINS)[number];
type Side = (typeof SIDES)[number];

async function start(page: Page, skin: Skin, side: Side) {
  await page.addInitScript(([s, d]) => {
    localStorage.setItem('village:tabs-nudged', '1');
    localStorage.setItem('village:home-side', d);
    localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(s));
    // Anything in the bar that moves after it's drawn.
    const w = window as unknown as { barMoved: string[] };
    w.barMoved = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { sources?: { node?: Node | null }[] })[])
        for (const { node } of e.sources ?? []) if (node instanceof Element && node.closest('nav.fixed, .home-forum')) w.barMoved.push(node.className.toString());
    }).observe({ type: 'layout-shift', buffered: true });
  }, [skin, side]);
}
const bubble = (page: Page) => page.locator('[data-forum-tab]').locator('visible=true');
const spot = async (page: Page) => { const b = (await bubble(page).boundingBox())!; return [b.x, b.y, b.width, b.height].map((n) => Math.round(n * 2) / 2); };

for (const skin of SKINS) for (const side of SIDES) {
  test(`the Forum bubble is in the same spot on the game's home and every Page (${skin}, ${side})`, async ({ page }) => {
    test.slow();
    const errors = watch(page);
    await start(page, skin, side);
    await page.goto(GAME);
    await expect(bubble(page)).toHaveAccessibleName('Forum');
    const pages = await page.locator('.app-tabs > li:not(.app-tab-copy) > a').evaluateAll((a) => a.map((x) => x.getAttribute('href')!));
    expect(pages.length).toBeGreaterThan(5);
    expect(pages.filter((h) => h.includes('forum')), 'no Forum in the turning row').toEqual([]);
    // Middle of its 44 px: 93 px in from Home's edge, on Home's top line, 8.5 px over the tabs' (Pixel's tile: 96 px in, a little higher).
    const first = await spot(page), bar = (await page.locator('nav.fixed[aria-label="Pages"]').boundingBox())!;
    const inFrom = side === 'right' ? 390 - (first[0] + 22) : first[0] + 22;
    expect(inFrom).toBeCloseTo(skin === 'pixel' ? 96 : 93, 0);
    expect(Math.abs(first[1] + 22 - (bar.y - 8.5))).toBeLessThanOrEqual(3);
    // The stick's middle is level with the middle of the tabs' symbols, not of symbol and word (Matt, 2027-01-01).
    const level = await page.evaluate(() => { const mid = (q: string) => { const r = [...document.querySelectorAll<HTMLElement>(q)].find((e) => e.offsetWidth)!.getBoundingClientRect(); return r.top + r.height / 2; }; return mid('.hb-stick') - mid('.app-tabs > li:not(.app-tab-copy) .nav-tile > :first-child'); });
    expect(Math.abs(level)).toBeLessThanOrEqual(0.5);
    // Its tail points to Home.
    expect(await bubble(page).locator('svg').first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a)).toBe(side === 'right' ? -1 : 1);
    expect(first.slice(2)).toEqual([44, 44]);
    for (const href of [...pages, `${GAME}/forums`]) {
      await page.goto(href);
      await expect(bubble(page)).toBeVisible();
      expect(await spot(page), href).toEqual(first);
      await page.waitForTimeout(600);
      expect(await spot(page), `${href}, settled`).toEqual(first);
      expect(await page.evaluate(() => (window as unknown as { barMoved: string[] }).barMoved), `${href}: nothing in the bar moved`).toEqual([]);
      if (href.endsWith('/items')) await shoot(page, `forum-bubble-${skin}-${side}`);
    }
    await expect(bubble(page)).toHaveAttribute('aria-current', 'page');
    expect(errors, 'console errors').toEqual([]);
  });

  test(`each finger gets what it landed on: the bubble, Home, or the tab beside them (${skin}, ${side})`, async ({ page }) => {
    await start(page, skin, side);
    await page.goto(`${GAME}/items`);
    await expect(bubble(page)).toBeVisible();
    const hits = await page.evaluate(() => {
      const what = (x: number, y: number) => { const e = document.elementFromPoint(x, y); return e?.closest('[data-forum-tab]') ? 'forum' : e?.closest('[data-home-stick]') ? 'home' : e?.closest('.nav-tile') ? 'tab' : 'nothing'; };
      const round = (q: string, r?: number) => {
        const b = [...document.querySelectorAll(q)].find((e) => (e as HTMLElement).offsetWidth)!.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, far = (r ?? b.width / 2) - 1;
        return [...new Set([0, far / 2, far].flatMap((d) => Array.from({ length: 16 }, (_, i) => what(x + d * Math.cos((i * Math.PI) / 8), y + d * Math.sin((i * Math.PI) / 8)))))];
      };
      return { forum: round('[data-forum-tab]'), home: round('.hb-stick') };
    });
    expect(hits).toEqual({ forum: ['forum'], home: ['home'] });

    // A hold or a swipe that lands on the bubble is never Home's.
    const b = (await bubble(page).boundingBox())!, at = { x: b.x + 22, y: b.y + 22 };
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = at.x, y = at.y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart');
    for (let i = 1; i <= 6; i++) await touch('touchMove', at.x, at.y - i * 12);
    await touch('touchEnd');
    await page.waitForTimeout(400);
    await expect(page).toHaveURL(new RegExp(`${GAME}/items$`));
    await expect(page.locator('.hb-slot[data-pressed], .hb-slot[data-armed], .hb-slot[data-held]')).toHaveCount(0);
    await expect(page.locator('.hb-find:not([data-off]), .hb-quick:not([data-off])')).toHaveCount(0);

    // A tap opens the forum, and the bubble says you're there.
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForURL(new RegExp(`${GAME}/forums$`));
    await expect(bubble(page)).toHaveAttribute('aria-current', 'page');
  });
}

test('the next tab shows beside Home and opens from there', async ({ page }) => {
  await start(page, 'clean', 'right');
  await page.goto(`${GAME}/items`);
  await expect(page.locator('.app-tabs')).toBeVisible();
  // Just past where the row was cut before, on the label of the tab half under the outline.
  const next = await page.evaluate(() => { const f = document.querySelector('.app-tabs-frame')!.getBoundingClientRect(), e = document.elementFromPoint(f.right + 8, f.bottom - 14)?.closest('a'); return { href: e?.getAttribute('href'), x: f.right + 8, y: f.bottom - 14 }; });
  expect(next.href).toMatch(new RegExp(`^${GAME}/`));
  await page.touchscreen.tap(next.x, next.y);
  await page.waitForURL((u) => u.pathname === next.href);
});
