import { test, expect, webkit, devices, type Page } from '@playwright/test';
import { shoot, watch } from './helpers';
import { openLook } from './where';

// Above the header (CLAUDE.md): an iPhone pulled past the top shows the page's canvas, which has the header's color in
// every skin, and the status bar takes the same one. Chrome doesn't bounce, so the pull is played by hand: the page is
// moved down and what shows above it is read from the picture. Chats and the keyboard: forum-shell.spec.ts.

test.beforeEach(async ({ page }) => { if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 }); });

const GAME = 'fortunes-weave', PULL = 90;
const SKINS = { clean: '#15171c', pixel: '#93592e', fantasy: '#08061a' };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const status = (page: Page) => page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content);

/** The colors at these heights, near the left edge, as drawn: in the page's pixels, or the screen's own (`device`). */
async function drawn(page: Page, ys: number[], scale: 'css' | 'device' = 'css') {
  const shot = (await page.screenshot({ caret: 'initial', scale })).toString('base64');
  return page.evaluate(async ([src, at]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    return at.map((y) => [...g.getImageData(3, y, 1, 1).data].slice(0, 3));
  }, [shot, ys] as const);
}

for (const [skin, color] of Object.entries(SKINS)) {
  test(`pulled past the top, only the header's color shows above it: ${skin}`, async ({ page }) => {
    const errors = watch(page);
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`village:${GAME}:skin`, JSON.stringify(skin)]);
    await page.goto(`/g/${GAME}/units`);
    await expect(page.locator('#units')).toBeVisible();
    await expect.poll(() => status(page)).toBe(color);
    const bar = page.locator('.top-bar:visible');
    // One color: what the strip behind the clock is given, the bar's plain color (an iPhone may take that one), and its first rows as painted.
    await expect(bar).toHaveCSS('background-color', `rgb(${rgb(color).join(', ')})`);
    await expect(page.locator('html')).toHaveCSS('background-color', `rgb(${rgb(color).join(', ')})`);
    for (const c of await drawn(page, [0, 1, 2])) expect(c).toEqual(rgb(color));
    // Down the page, the header stays at the top.
    await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    expect(Math.round((await bar.boundingBox())!.y)).toBe(0);
    // Back up, and past the top.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const height = (await bar.boundingBox())!.height;
    const before = await drawn(page, [height + 6, 700]);
    await page.evaluate((px) => { document.body.style.position = 'relative'; document.body.style.top = `${px}px`; }, PULL);
    expect(Math.round((await bar.boundingBox())!.y)).toBe(PULL);
    const [top, middle, edge] = await drawn(page, [2, PULL / 2, PULL - 2]);
    for (const c of [top, middle, edge]) expect(c).toEqual(rgb(color));
    // No hairline where the two meet, on the screen's own pixels.
    const seam = Math.floor(PULL * await page.evaluate(() => devicePixelRatio));
    for (const c of await drawn(page, [seam - 1, seam, seam + 1], 'device')) for (const [i, v] of rgb(color).entries()) expect(Math.abs(c[i] - v)).toBeLessThan(5);
    await shoot(page, `header-pull-${skin}`);
    await page.evaluate(() => { document.body.style.position = ''; document.body.style.top = ''; });
    // Under the header the page keeps its own color.
    expect(await drawn(page, [height + 6, 700])).toEqual(before);
    for (const c of before) expect(c).not.toEqual(rgb(color));
    expect(errors).toEqual([]);
  });
}

test('the new home, pulled past the top, shows only the header\'s color above it', async ({ page }) => {
  // Where Matt saw it (Chrome on an iPhone, 2026-12-24).
  await page.goto('/');
  await expect(page.locator('.top-bar:visible')).toBeVisible();
  await expect.poll(() => status(page)).toBe(SKINS.clean);
  await page.evaluate((px) => { document.body.style.position = 'relative'; document.body.style.top = `${px}px`; }, PULL);
  for (const c of await drawn(page, [2, PULL / 2, PULL - 2])) expect(c).toEqual(rgb(SKINS.clean));
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 245, 247)');
  await shoot(page, 'header-pull-home');
});

test('the phone app: the strip behind the clock is the page\'s own color, on one tag that is never taken away', async ({ page, request }) => {
  // What an iPhone does with it can only be seen on one; this is what it's told.
  expect((await (await request.get('/manifest.webmanifest')).json()).theme_color).toBeUndefined();
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`village:${GAME}:skin`, JSON.stringify('pixel')]);
  await page.goto('/');
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'default');
  await expect.poll(() => status(page)).toBe(SKINS.clean);
  await page.evaluate(() => {
    const w = window as unknown as { gone: number };
    w.gone = 0;
    new MutationObserver(() => { if (!document.head.querySelector('meta[data-header]')) w.gone++; }).observe(document.head, { childList: true });
  });
  // By links, as in the app: no page is loaded anew.
  await page.locator(`a[href="/g/${GAME}"]`).locator('visible=true').first().click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}$`));
  await expect.poll(() => status(page)).toBe(SKINS.pixel);
  await page.goBack();
  await expect.poll(() => status(page)).toBe(SKINS.clean);
  await page.goForward();
  await expect.poll(() => status(page)).toBe(SKINS.pixel);
  expect(await page.locator('meta[data-header]').count()).toBe(1);
  expect(await page.evaluate(() => (window as unknown as { gone: number }).gone)).toBe(0);
});

test('on an iPhone the strip, the canvas and the bar change color together when the look does', async ({}, { project }) => {
  test.skip(project.name !== 'phone', 'Safari\'s engine, once');
  // It didn't always read the page-wide rules again: from Clean to Pixel, everything above the wood stayed ink (2027-01-01).
  const browser = await webkit.launch({ channel: undefined, args: [] });
  try {
    const page = await (await browser.newContext({ ...devices['iPhone 15'], baseURL: project.use.baseURL })).newPage();
    await page.goto(`/g/${GAME}`);
    for (const skin of ['clean', 'pixel', 'fantasy', 'clean', 'pixel'] as const) {
      await page.evaluate(([k, v]) => { localStorage.setItem(k, v); dispatchEvent(new StorageEvent('storage', { key: k })); }, [`village:${GAME}:skin`, JSON.stringify(skin)]);
      const want = `rgb(${rgb(SKINS[skin]).join(', ')})`;
      await expect.poll(() => status(page), { message: skin }).toBe(SKINS[skin]);
      const bar = page.locator('.top-bar:visible');
      await expect(bar, skin).toHaveCSS('background-color', want);
      await expect(page.locator('html'), skin).toHaveCSS('background-color', want);
      expect(await bar.evaluate((e) => getComputedStyle(e, '::before').backgroundColor), skin).toBe(want);
    }
  } finally { await browser.close(); }
});

test('the status bar follows the page and the look; the old front page is as it was', async ({ page }) => {
  await page.goto('/builders');
  await expect.poll(() => status(page)).toBe(SKINS.clean);
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(21, 23, 28)');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 245, 247)');
  await page.goto(`/g/${GAME}`);
  const menu = await openLook(page);
  for (const [name, color] of [['Pixel', SKINS.pixel], ['Fantasy', SKINS.fantasy]]) {
    await menu.getByRole('button', { name: new RegExp(`^${name}`) }).click();
    await expect.poll(() => status(page)).toBe(color);
  }
  await page.keyboard.press('Escape');
  // Out of the game, by a link: the ink again, with the game's screen still kept by Next.
  await page.getByRole('link', { name: 'Village square' }).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => status(page)).toBe(SKINS.clean);
});
