import { test, expect, type Page } from '@playwright/test';
import { pageSearch, shoot, watch } from './helpers';

// A long cast (docs/blocks/characters.md, "A long cast"; Build 72): pictures shown whole, four across on a phone, with letters to
// slide along. On the made-up Block of /lab/long-list: no game in the local database has one.
const LAB = '/lab/long-list';
const show = (page: Page, view: string) => page.getByRole('group', { name: 'Show as' }).first().getByRole('button', { name: view, exact: true });
const tiles = (page: Page) => page.locator('#creatures [data-picture-grid] > li');
const rail = (page: Page) => page.locator('#creatures').getByRole('slider', { name: 'Jump to a letter' });
const phone = () => test.info().project.name !== 'desktop';
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
/** The lowest edge of what's pinned at the top. */
const pinned = (page: Page) => page.evaluate(() => Math.max(...[...document.querySelectorAll('.top-bar, [data-block-chips]')].map((e) => e.getBoundingClientRect().bottom)));
const pick = async (page: Page, view: string) => expect(async () => {
  await show(page, view).click({ timeout: 1000 });
  await expect(show(page, view)).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 });
}).toPass({ timeout: 20_000 });

test.beforeEach(async ({ page }) => { if (phone()) await page.setViewportSize({ width: 390, height: 844 }); });

test('a long Block opens as a grid, at least 16 on a phone\'s first screen, and goes to a List and back', async ({ page }) => {
  const errors = watch(page);
  await page.goto(LAB);
  await expect(show(page, 'Grid')).toHaveAttribute('aria-pressed', 'true');
  await expect(tiles(page)).toHaveCount(394);
  await expect(show(page, 'Profiles')).toHaveCount(0);
  if (phone()) {
    await expect.poll(async () => Math.round((await tiles(page).first().boundingBox())!.y)).toBeLessThanOrEqual(281);
    const whole = await tiles(page).evaluateAll((all) => {
      const bar = [...document.querySelectorAll('nav[aria-label="Pages"]')].find((n) => getComputedStyle(n).position === 'fixed')!.getBoundingClientRect().top;
      return all.filter((li) => li.getBoundingClientRect().bottom <= bar).length;
    });
    expect(whole).toBeGreaterThanOrEqual(16);
  }
  await fits(page);
  await shoot(page, 'long-list-grid');
  await pick(page, 'List');
  await expect(tiles(page)).toHaveCount(0);
  await expect(page.locator('#creatures li[data-entry]')).toHaveCount(394);
  await expect(rail(page)).toBeVisible();
  await fits(page);
  await pick(page, 'Grid');
  await expect(tiles(page)).toHaveCount(394);
  // A tile opens its card.
  await tiles(page).nth(1).getByRole('button').click();
  await expect(page.getByRole('dialog')).toContainText((await tiles(page).nth(1).innerText()).split('\n').at(-1)!);
  expect(errors, 'console errors').toEqual([]);
});

test('only the first screen\'s pictures start with the page, and from the first touch none are held back', async ({ page }) => {
  const asked = new Set<string>();
  page.on('request', (r) => { if (/\/reactions\/.*\?n=|table-map/.test(r.url())) asked.add(r.url()); });
  await page.goto(LAB);
  await expect(rail(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
  const { pictures, onScreen, before } = await tiles(page).evaluateAll((all) => {
    const has = all.filter((li) => li.querySelector('img'));
    return { pictures: has.length, onScreen: has.filter((li) => li.getBoundingClientRect().top < innerHeight).length, before: all.slice(0, 200).map((li) => li.getBoundingClientRect().height) };
  });
  console.log(`${test.info().project.name}: ${asked.size} pictures asked for, ${onScreen} on the screen, of ${pictures}`);
  expect(asked.size).toBeGreaterThanOrEqual(onScreen);
  expect(asked.size).toBeLessThanOrEqual(Math.max(onScreen, phone() ? 24 : 48));
  const held = () => tiles(page).evaluateAll((all) => all.filter((li) => { const i = li.querySelector('img'); return i && getComputedStyle(i).display === 'none'; }).length);
  expect(await held()).toBeGreaterThan(200);
  // A finger down, before the page has moved: every picture has its place, so none comes to be during the scroll, and what's coming loads.
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', isPrimary: true, bubbles: true })));
  expect(await held()).toBe(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => asked.size).toBeGreaterThan(onScreen + 8);
  // The browser still waits with the ones far down.
  expect(asked.size).toBeLessThan(pictures / 2);
  // Another order keeps it so.
  await page.locator('#creatures select:visible').first().selectOption('za');
  await expect(rail(page).locator('[data-letter]').first()).toHaveText('Z');
  expect(await held()).toBe(0);
  await page.locator('#creatures select:visible').first().selectOption('az');
  // Far down in one go: what's there now is drawn.
  await tiles(page).nth(300).scrollIntoViewIfNeeded();
  await expect.poll(() => tiles(page).evaluateAll((all) => all.filter((li) => { const r = li.getBoundingClientRect(), i = li.querySelector('img'); return i && r.bottom > 0 && r.top < innerHeight && !(i.complete && i.naturalWidth && i.getClientRects().length); }).length)).toBe(0);
  expect(await tiles(page).evaluateAll((all) => all.slice(0, 200).map((li) => li.getBoundingClientRect().height))).toEqual(before);
});

test('a Block of 60 or fewer is as it was: Profiles or a List, no letters', async ({ page }) => {
  await page.goto(`${LAB}?n=60`);
  await expect(show(page, 'List')).toHaveAttribute('aria-pressed', 'true');
  await expect(show(page, 'Profiles')).toBeVisible();
  await expect(show(page, 'Grid')).toHaveCount(0);
  await expect(rail(page)).toHaveCount(0);
  await expect(tiles(page)).toHaveCount(0);
});

test('Builders\' own pick holds in a long Block, with the grid a tap away', async ({ page }) => {
  await page.goto(`${LAB}?view=profiles`);
  await expect(show(page, 'Profiles')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#creatures [data-capture] h2').first()).toBeVisible();
  await pick(page, 'Grid');
  await expect(show(page, 'Profiles')).toBeVisible();
});

test('a letter is one tap or one slide away, and says how many it has', async ({ page }) => {
  const errors = watch(page);
  await page.goto(LAB);
  const bar = rail(page), marker = page.locator('[data-letter-now]');
  await expect(bar).toBeVisible(); // its letters are placed once the page has started
  await expect(bar).toHaveAttribute('aria-valuetext', /^A, \d+$/);
  const middle = async (l: string) => { const b = (await bar.locator(`[data-letter="${l}"]`).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  /** A letter's first entry sits just under what's pinned. */
  const landed = async (l: string) => {
    const y = (await tiles(page).filter({ has: page.locator(`[data-letter-mark="${l}"]`) }).boundingBox())!.y, under = await pinned(page);
    expect(y).toBeGreaterThanOrEqual(under); expect(y).toBeLessThan(under + 30);
  };
  // Pressed on G: there at once, with the marker.
  let at = await middle('G');
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await expect(marker).toHaveText(/^G\d+$/);
  const n = Number((await marker.innerText()).replace(/\D/g, ''));
  expect(n).toBe(await tiles(page).evaluateAll((all) => all.filter((li) => li.querySelector<HTMLElement>('[role="button"]')!.innerText.trim().split('\n').at(-1)!.startsWith('G')).length));
  await landed('G');
  // Slid on to P without letting go: the rail stays under the finger.
  at = await middle('P');
  await page.mouse.move(at.x - 20, at.y, { steps: 8 });
  await expect(marker).toHaveText(/^P\d+$/);
  await landed('P');
  await shoot(page, 'long-list-slide');
  // A finger that stays on a letter doesn't keep the marker over the page.
  await expect(marker).toHaveCount(0, { timeout: 2500 });
  await page.mouse.up();
  await expect(bar).toHaveAttribute('aria-valuetext', /^P, /);
  // With the keyboard, and it follows the page.
  await bar.press('ArrowUp');
  await expect(bar).toHaveAttribute('aria-valuetext', /^O, /);
  await landed('O');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(bar).toHaveAttribute('aria-valuetext', /^A, /);
  // Z to A runs the other way; in another order the letters step aside, and each tile says what it's sorted by.
  const sort = page.locator('#creatures select:visible').first();
  await sort.selectOption('za');
  await expect(bar.locator('[data-letter]').first()).toHaveText('Z');
  await sort.selectOption('group:Home');
  await expect(bar).toHaveCount(0);
  await expect(tiles(page).first()).toContainText('Bright');
  expect(errors, 'console errors').toEqual([]);
});

test('a picture is whole, in its own shape; an entry without one is the solid piece', async ({ page }) => {
  await page.goto(LAB);
  const at = (id: string) => page.locator(`[data-entry="creatures.${id}"]`);
  // A wide photo, a wider one, and a square drawing.
  for (const id of ['c11', 'c21', 'c1']) {
    await at(id).scrollIntoViewIfNeeded();
    const pic = at(id).locator('[data-whole] img');
    await expect.poll(() => pic.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    const s = await pic.evaluate((i: HTMLImageElement) => { const c = getComputedStyle(i), r = i.getBoundingClientRect(), t = i.parentElement!.getBoundingClientRect(); return { fit: c.objectFit, mask: c.maskImage, inside: r.left >= t.left && r.right <= t.right && r.top >= t.top && r.bottom <= t.bottom }; });
    expect(s).toEqual({ fit: 'contain', mask: 'none', inside: true });
    await expect(at(id).locator('.piece-label')).toHaveCount(await at(id).locator('[data-letter-mark]').count());
  }
  // c4 has none.
  await expect(at('c4').locator('.entry-tile .piece-solid')).toHaveCount(1);
  await expect(at('c4').locator('img')).toHaveCount(0);
  // The same on its card.
  await at('c1').getByRole('button').click();
  await expect(page.getByRole('dialog').locator('[data-whole] img').first()).toHaveCSS('object-fit', 'contain');
});

test('a searched entry lands clear of what is pinned', async ({ page }) => {
  await page.goto(`${LAB}?two`);
  await expect(tiles(page)).toHaveCount(394);
  const list = await pageSearch(page, 'Highland Woolly');
  await list.locator('[data-find]').first().click();
  const found = page.locator('[data-entry="creatures.c8"]');
  await expect(found).toHaveAttribute('data-found', '');
  await expect.poll(async () => (await found.boundingBox())!.y - await pinned(page)).toBeGreaterThanOrEqual(0);
  await expect(found).toBeInViewport({ ratio: 1 });
});

for (const skin of ['pixel', 'fantasy']) test(`the grid in ${skin}`, async ({ page }) => {
  const errors = watch(page);
  await page.goto(`${LAB}?skin=${skin}`);
  await expect(tiles(page)).toHaveCount(394);
  await fits(page);
  if (phone()) expect((await tiles(page).first().boundingBox())!.y).toBeLessThanOrEqual(281);
  await shoot(page, `long-list-${skin}`);
  expect(errors, 'console errors').toEqual([]);
});
