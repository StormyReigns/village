import { test, expect, type Page } from '@playwright/test';
import { watch } from './helpers';

// The game app's bottom bar on phones (Build 46, docs/home-button.md, "The bar"; src/lib/nav-tabs.ts): the tabs scroll
// in their own area, Home has a slot of its own at one end, and one divider stands between them.

test.skip(({ isMobile }) => !isMobile, 'the bottom bar: phone width only');
// The phone Matt uses.
test.use({ viewport: { width: 390, height: 844 } });

const SKINS = ['clean', 'pixel', 'fantasy'] as const;
const SIDES = ['right', 'left'] as const;

async function open(page: Page, path: string, skin: (typeof SKINS)[number], side: (typeof SIDES)[number] = 'right') {
  await page.addInitScript(([s, d]) => {
    localStorage.setItem('village:tabs-nudged', '1');
    localStorage.setItem('village:home-side', d);
    for (const g of ['fortunes-weave', 'ocarina-of-time']) localStorage.setItem(`village:${g}:skin`, JSON.stringify(s));
  }, [skin, side]);
  await page.goto(path);
  await expect(page.locator(`[data-skin="${skin}"] nav.fixed .app-tabs`)).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
}

/** Every tab in the row: how much of it shows (0 to 1), and whether it's under Home. */
const tabs = (page: Page) => page.evaluate(() => {
  const area = document.querySelector('.app-tabs')!.getBoundingClientRect(), home = document.querySelector('.hb-slot')!.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>('.app-tabs > li')].filter((l) => l.offsetWidth).map((l) => {
    const r = l.getBoundingClientRect(), left = Math.max(r.left, area.left), right = Math.min(r.right, area.right);
    return { id: l.dataset.tab!, shows: Math.max(0, right - left) / r.width, underHome: right > left && left < home.right - 0.5 && right > home.left + 0.5 };
  }).filter((t) => t.shows > 0.02);
});

/** The row at rest: whole tabs, then exactly half of the last one. */
async function expectHalfCut(page: Page, why: string) {
  await expect.poll(async () => (await tabs(page)).map((t) => Math.round(t.shows * 20) / 20), { message: why }).toEqual([1, 1, 1, 0.5]);
  expect((await tabs(page)).filter((t) => t.underHome), why).toEqual([]);
}

for (const skin of SKINS) for (const side of SIDES) {
  test(`Home has its own slot and no tab goes under it (${skin}, ${side})`, async ({ page }) => {
    const errors = watch(page);
    await open(page, '/g/ocarina-of-time/collectibles', skin, side);
    await expectHalfCut(page, 'on a Page');

    const at = await page.evaluate(() => {
      const box = (q: string) => { const r = document.querySelector(q)!.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
      const tile = document.querySelector('.app-tabs a[aria-current]')!.getBoundingClientRect();
      const line = (el: Element, part: string) => getComputedStyle(el, part).content;
      return {
        bar: box('nav.fixed[aria-label="Pages"]'), slot: box('.hb-slot'), stick: box('.hb-stick'), area: box('.app-tabs'),
        tile: { top: tile.top, bottom: tile.bottom },
        divider: { content: line(document.querySelector('.hb-slot')!, '::before'), width: parseFloat(getComputedStyle(document.querySelector('.hb-slot')!, '::before').width) },
        // The old line between two tabs hung on the tab itself.
        old: [...document.querySelectorAll('.app-tabs > li')].filter((l) => line(l, '::before') !== 'none' || line(l, '::after') !== 'none').length,
        fade: getComputedStyle(document.querySelector('.app-tabs')!).maskImage,
      };
    });
    // The slot is at the picked end, and the tabs' area ends where it starts.
    if (side === 'right') { expect(at.slot.right).toBeCloseTo(at.bar.right, 0); expect(at.area.right).toBeCloseTo(at.slot.left, 0); }
    else { expect(at.slot.left).toBeCloseTo(at.bar.left, 0); expect(at.area.left).toBeCloseTo(at.slot.right, 0); }
    // Round, as tall as the tabs, and all of it inside the bar.
    expect(at.stick.bottom - at.stick.top).toBeCloseTo(at.stick.right - at.stick.left, 0);
    expect(Math.abs(at.stick.top - at.tile.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(at.stick.bottom - at.tile.bottom)).toBeLessThanOrEqual(1);
    expect(at.stick.top).toBeGreaterThan(at.bar.top);
    // One thin divider, beside Home. No line between tabs, no fade.
    expect(at.divider.content).toBe('""');
    expect(at.divider.width).toBeLessThanOrEqual(6);
    expect(at.old).toBe(0);
    expect(at.fade).toBe('none');
    expect(errors, 'console errors').toEqual([]);
  });

  test(`swiped along, every label shows whole and the last tab is half cut (${skin}, ${side})`, async ({ page }) => {
    await open(page, '/g/fortunes-weave', skin, side);
    await expectHalfCut(page, "on the game's home");
    expect((await tabs(page))[0].id, 'the row starts at the first Page').toBe('units');
    const names = await page.evaluate(() => new Set([...document.querySelectorAll<HTMLElement>('.app-tabs > li')].map((l) => l.dataset.tab)).size);
    const whole = new Set<string>();
    for (let i = 0; i < names; i++) {
      const cut = await page.evaluate(() => {
        const area = document.querySelector('.app-tabs')!.getBoundingClientRect();
        return [...document.querySelectorAll<HTMLElement>('.app-tabs > li')].flatMap((l) => {
          const r = l.getBoundingClientRect(), w = l.querySelector<HTMLElement>('.nav-label')!;
          return r.left >= area.left - 1 && r.right <= area.right + 1 ? [{ id: l.dataset.tab!, fits: w.scrollWidth <= w.clientWidth }] : [];
        });
      });
      for (const t of cut) { expect(t.fits, `${t.id}'s label is whole`).toBe(true); whole.add(t.id); }
      // On by one tab, as a swipe that comes to rest there.
      await page.evaluate(() => { const r = document.querySelector('.app-tabs')!; r.scrollBy({ left: r.querySelector('li')!.getBoundingClientRect().width, behavior: 'instant' }); });
      await expectHalfCut(page, `after ${i + 1} swipes`);
    }
    expect(whole.size, 'every tab was seen whole').toBe(names);
  });
}

for (const skin of SKINS) {
  test(`each tab has its own color, the one you're on its gem, and the words read (${skin})`, async ({ page }) => {
    await open(page, '/g/ocarina-of-time/collectibles', skin);
    const seen = await page.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      /** A CSS color over another, as [r, g, b]. */
      const over = (...layers: string[]) => { c.clearRect(0, 0, 1, 1); for (const l of layers) { c.fillStyle = l; c.fillRect(0, 0, 1, 1); } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const light = (p: number[]) => { const [r, g, b] = p.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const contrast = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const nav = getComputedStyle(document.querySelector('nav.fixed[aria-label="Pages"]')!).backgroundColor;
      return [...document.querySelectorAll<HTMLElement>('.app-tabs > li:not(.app-tab-copy) > a, .hb-face')].map((a) => {
        const behind = over('#fff', nav, getComputedStyle(a).backgroundColor), svg = a.querySelector('svg')!;
        return {
          name: a.textContent, gem: Boolean(a.querySelector('.piece-solid, .piece-label')), on: a.getAttribute('aria-current') === 'page',
          symbol: getComputedStyle(svg).color, words: contrast(over(getComputedStyle(a.querySelector('.nav-label')!).color), behind),
          mark: contrast(over(getComputedStyle(svg).color), behind),
        };
      });
    });
    expect(seen).toHaveLength(8);
    for (const t of seen) expect(t.words, `${t.name}'s label`).toBeGreaterThan(7);
    // Only the Page you're on has a gem. Forum is the header's green chat bubble, filled.
    expect(seen.filter((t) => t.gem).map((t) => t.name)).toEqual(['Collect']);
    const green = await page.locator('.app-tabs > li:not(.app-tab-copy) [data-forum-tab] .forum-bubble path').locator('visible=true').evaluate((p) => getComputedStyle(p).fill);
    expect(green).toBe({ clean: 'rgb(53, 196, 106)', pixel: 'rgb(74, 168, 58)', fantasy: 'rgb(31, 168, 119)' }[skin]);
    expect(await page.locator('.chat-bubble-art path').first().evaluate((p) => getComputedStyle(p).fill), 'the same as in the header').toBe(green);
    expect(seen.filter((t) => t.on).map((t) => t.name)).toEqual(['Collect']);
    const rest = seen.filter((t) => !t.gem && t.name !== 'Home');
    for (const t of rest) expect(t.mark, `${t.name}'s symbol`).toBeGreaterThanOrEqual(3);
    expect(new Set(rest.map((t) => t.symbol)).size, 'no two alike').toBe(rest.length);
    // One Village set: the same in every skin.
    expect(rest.find((t) => t.name === 'World')!.symbol).toBe('rgb(33, 129, 135)');
  });
}

test('tapping the half-cut tab opens its Page and brings it whole into the row', async ({ page }) => {
  await open(page, '/g/ocarina-of-time/collectibles', 'fantasy');
  await page.locator('.app-tabs > li:not(.app-tab-copy) > a', { hasText: 'World' }).click({ position: { x: 12, y: 30 } });
  await page.waitForURL((u) => u.pathname === '/g/ocarina-of-time/world');
  await expectHalfCut(page, 'after the tap');
  expect((await tabs(page))[1].id, 'in the middle place').toBe('world');
});

for (const side of SIDES) {
  test(`Home sits in from the edge with room around it, and three and a half tabs or more show, on every phone (${side})`, async ({ page }) => {
    await open(page, '/g/fortunes-weave/units', 'clean', side);
    for (const width of [320, 360, 390, 412, 430]) {
      await page.setViewportSize({ width, height: 800 });
      const at = () => page.evaluate((side) => {
        const box = (q: string) => document.querySelector(q)!.getBoundingClientRect();
        const face = box('.hb-stick'), slot = box('.hb-slot'), hit = box('[data-home-stick]'), left = side === 'left';
        return {
          tabs: box('.app-tabs').width / box('.app-tabs > li').width, face: face.width, hit: hit.width - slot.width,
          edge: left ? face.left : innerWidth - face.right, divider: left ? slot.right - face.right : face.left - slot.left,
          middle: left ? (face.left + face.right) / 2 : innerWidth - (face.left + face.right) / 2,
          cut: [...document.querySelectorAll('.app-tabs .nav-label')].filter((l) => l.scrollWidth > l.clientWidth).length,
        };
      }, side);
      await expect.poll(async () => Math.round((await at()).tabs * 10) / 10, { message: `${width} px: tabs in view` }).toBe(width >= 430 ? 4.5 : 3.5);
      const b = await at();
      expect(b.cut, `${width} px: labels cut short`).toBe(0);
      expect(b.hit, `${width} px: the whole width can be tapped`).toBeCloseTo(0, 0);
      expect(b.face, `${width} px: the stick`).toBeGreaterThanOrEqual(width >= 360 ? 65 : 56);
      // A 320 px phone gives the tabs what they need first.
      expect(b.edge, `${width} px: clear of the edge`).toBeGreaterThanOrEqual(width >= 360 ? 14 : 8);
      expect(b.divider, `${width} px: clear of the divider`).toBeGreaterThanOrEqual(width >= 360 ? 14 : 8);
      if (width >= 360) expect(b.middle, `${width} px: in from the edge`).toBeGreaterThanOrEqual(50);
    }
  });
}

test('Home\'s end casts a shadow on the tabs in Clean and Pixel', async ({ page }) => {
  for (const skin of ['clean', 'pixel'] as const) for (const side of SIDES) {
    await open(page, '/g/fortunes-weave/units', skin, side);
    const s = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.app-tabs-frame')!, '::after'); return { painted: c.backgroundImage !== 'none' || c.backgroundColor !== 'rgba(0, 0, 0, 0)', left: c.left, right: c.right, taps: c.pointerEvents }; });
    expect(s.painted, `${skin}, ${side}`).toBe(true);
    expect(side === 'right' ? s.right : s.left, `${skin}, ${side}: beside Home`).toBe('0px');
    expect(s.taps).toBe('none');
  }
});
