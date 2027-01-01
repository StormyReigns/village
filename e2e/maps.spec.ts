import { test, expect, type Page } from '@playwright/test';
import { pageSearch, watch, shoot } from './helpers';

// Maps (the map sample at /lab/map): framing, straightening, labels and zones. Then the places as cards under a game's own map.

test('a map can be trimmed and turned, and its pins stay on their places', async ({ page }) => {
  const errors = watch(page);
  // The map sample (signing in isn't needed there): the same framing view the Workshop's map editor opens.
  await page.goto('/lab/map');
  const pins = page.locator('[data-lab-app] [aria-roledescription="map"] button[aria-label="Old Wood Shrine"]');
  await expect(pins).toBeAttached();
  await page.getByRole('button', { name: 'Straighten and frame' }).click();
  const framer = page.getByRole('dialog', { name: 'Frame the map' });
  // A flat drawing needs no straightening: on to trimming.
  await framer.getByRole('button', { name: 'Next: trim and turn' }).click();
  const box = framer.locator('[aria-roledescription="framing box"]');
  await expect(box).toHaveAttribute('aria-label', /100% wide and 100% tall/);
  // Trim the top-left corner with the mouse (a finger on a phone sends the same pointer events).
  // Once the dialog has finished rising into place.
  await framer.locator('[data-handle="nw"]').hover();
  const corner = (await framer.locator('[data-handle="nw"]').boundingBox())!;
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + 60, corner.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(box).not.toHaveAttribute('aria-label', /100% wide and 100% tall/);
  await framer.getByRole('button', { name: 'Turn right' }).click();
  await expect(framer).toContainText('turned 90°');
  await shoot(page, 'map-framer');
  await framer.getByRole('button', { name: 'Use this framing' }).click();
  await expect(framer).toHaveCount(0);
  await expect(page.locator('[data-lab-crop]')).toContainText('turned 90°');
  // Old Wood Shrine is in the middle of the map, so it's still in the framing, on its place.
  await expect(pins).toBeAttached();
  await shoot(page, 'map-framed');
  expect(errors, 'console errors while framing a map').toEqual([]);
});

// The table photo's map corners (src/app/lab/map/table.ts), and where the sample's places are on the drawing.
const TABLE = [[27.5, 21], [73, 19.5], [94, 87], [6.5, 90]] as const;

test('a map photographed on a table can be straightened, labelled and zoned, and all stays on its places after a reload', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watch(page);
  await page.goto('/lab/map?sample=table');
  const app = page.locator('[data-lab-app] [aria-roledescription="map"]');
  await expect(app.locator('img')).toBeVisible();
  await expect.poll(() => app.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await app.scrollIntoViewIfNeeded();
  await shoot(page, 'map-table-before');

  // Straighten: each corner handle dragged onto the map's own corner, the magnifier showing while it's held.
  await page.getByRole('button', { name: 'Straighten and frame' }).click();
  const framer = page.getByRole('dialog', { name: 'Frame the map' });
  const area = framer.locator('[data-map-straighten]');
  await expect(area).toBeVisible();
  await page.waitForTimeout(400); // the view rises into place
  for (let i = 0; i < 4; i++) {
    const handle = (await framer.locator(`[data-corner="${i}"]`).boundingBox())!;
    const b = (await area.boundingBox())!;
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + (TABLE[i][0] / 100) * b.width, b.y + (TABLE[i][1] / 100) * b.height, { steps: 8 });
    if (i === 0) { await expect(framer.locator('.rounded-full.ring-white[aria-hidden="true"]')).toBeVisible(); await shoot(page, 'map-straighten-magnifier'); }
    await page.mouse.up();
  }
  await expect(framer.getByRole('img', { name: 'The map made flat' })).toBeVisible();
  await shoot(page, 'map-straighten');
  await framer.getByRole('button', { name: 'Next: trim and turn' }).click();
  await framer.getByRole('button', { name: 'Use this framing' }).click();
  await expect(framer).toHaveCount(0);
  await expect(page.locator('[data-lab-straight="yes"]')).toBeAttached({ timeout: 30_000 });

  /** Where something is on the map as it shows, in percent of the picture. */
  const at = async (map: typeof app, sel: string) => {
    const img = (await map.locator('img').boundingBox())!;
    const el = (await map.locator(sel).first().boundingBox())!;
    return { x: ((el.x + el.width / 2 - img.x) / img.width) * 100, y: ((el.y + el.height / 2 - img.y) / img.height) * 100 };
  };
  const near = (a: { x: number; y: number }, b: { x: number; y: number }, by = 1.5) => Math.abs(a.x - b.x) <= by && Math.abs(a.y - b.y) <= by;
  // Straightened, a pin sits where its place is on the flat drawing (Old Wood Shrine: 46% across, 58% down).
  const shrine = await at(app, 'button[aria-label="Old Wood Shrine"]');
  expect(near(shrine, { x: 46, y: 58 }, 2), `Old Wood Shrine at ${JSON.stringify(shrine)}`).toBe(true);

  // A label: tap the map, type its words.
  const editor = page.locator('[data-lab-editor] [aria-roledescription="map"]');
  await editor.scrollIntoViewIfNeeded();
  const tapAt = async (x: number, y: number) => { const img = (await editor.locator('img').boundingBox())!; await page.mouse.click(img.x + (x / 100) * img.width, img.y + (y / 100) * img.height); };
  await tapAt(30, 80);
  await page.keyboard.type('The Flats');
  await page.locator('[data-lab-editor]').getByRole('button', { name: 'Done' }).click();
  await expect(app.locator('[data-map-label]')).toHaveText('The Flats');

  // A zone: draw four corners around the Old Wood, close it on the first point, name it.
  await page.locator('[data-lab-editor]').getByRole('tab', { name: 'Zones' }).click();
  await page.locator('[data-lab-editor]').getByRole('button', { name: 'Draw a zone' }).click();
  for (const [x, y] of [[36, 46], [58, 46], [58, 70], [36, 70]]) await tapAt(x, y);
  await editor.locator('[data-sketch-start]').click();
  await page.keyboard.type('Old Wood');
  await page.locator('[data-lab-editor]').getByRole('button', { name: 'Done' }).click();
  // Players see a zone only under the mouse (or once tapped), unless "Show all zones" is on.
  await expect(app.locator('[data-zone]')).toHaveCount(0);
  const showZones = page.locator('[data-lab-app]').getByRole('button', { name: 'Show all zones' });
  await showZones.click();
  await expect(app.locator('[data-zone]')).toHaveCount(1);

  const before = { shrine: await at(app, 'button[aria-label="Old Wood Shrine"]'), label: await at(app, '[data-map-label]'), zone: await at(app, '[data-zone] polygon') };
  await page.reload();
  await expect(page.locator('[data-lab-straight="yes"]')).toBeAttached({ timeout: 30_000 });
  await expect.poll(() => app.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await app.scrollIntoViewIfNeeded();
  // A fresh visit: zones under the mouse only again. Pointing at it shows it, with its name.
  await expect(app.locator('[data-zone]')).toHaveCount(0);
  if (test.info().project.name === 'desktop') {
    const pic = (await app.locator('img').boundingBox())!;
    await page.mouse.move(pic.x + 0.39 * pic.width, pic.y + 0.49 * pic.height);
    await expect(app.locator('[data-zone-name]')).toHaveText('Old Wood');
    await shoot(page, 'map-zone-hover');
  }
  await showZones.click();
  const after = { shrine: await at(app, 'button[aria-label="Old Wood Shrine"]'), label: await at(app, '[data-map-label]'), zone: await at(app, '[data-zone] polygon') };
  for (const k of ['shrine', 'label', 'zone'] as const) expect(near(before[k], after[k]), `${k}: ${JSON.stringify(before[k])} then ${JSON.stringify(after[k])}`).toBe(true);
  await expect(app.locator('[data-map-label]')).toHaveText('The Flats');
  await shoot(page, 'map-table-after');

  // A player taps the zone: its name, and "only pins here".
  const img = (await app.locator('img').boundingBox())!;
  // Inside the zone, clear of its pin (pins sit over zones, so a tap on one opens the place).
  await page.mouse.click(img.x + 0.39 * img.width, img.y + 0.49 * img.height);
  const card = page.locator('[data-zone-card]');
  await expect(card).toContainText('Old Wood');
  await card.getByRole('button', { name: 'Only pins here' }).click();
  await expect(page.locator('[data-lab-app] [role="status"]').first()).toContainText('in Old Wood');
  await shoot(page, 'map-zone');

  // The same map in another skin.
  await page.goto('/lab/map?sample=table&skin=fantasy');
  await expect(page.locator('[data-lab-straight="yes"]')).toBeAttached({ timeout: 30_000 });
  await expect(page.locator('[data-skin="fantasy"] [data-lab-app] [data-map-label]')).toHaveText('The Flats');
  await expect.poll(() => app.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await app.scrollIntoViewIfNeeded();
  await shoot(page, 'map-table-fantasy');
  expect(errors, 'console errors while straightening, labelling and zoning a map').toEqual([]);
});

// Build 80 (docs/blocks/world.md, "The places under the map"): the places are a row of cards under the map, which stays in view.
const WORLD = '/g/fortunes-weave/world', BLOCK = 'dungeons-and-places';
const phone = () => test.info().project.name !== 'desktop';
const block = (page: Page) => page.locator(`#${BLOCK}:visible`);
const worldMap = (page: Page) => block(page).locator('[aria-roledescription="map"]');
const cards = (page: Page) => block(page).locator('[data-place-card]');
const lit = (page: Page) => block(page).locator('[data-place-card][data-lit]');
const litPin = (page: Page) => worldMap(page).locator('button[aria-pressed="true"]');
const opened = (page: Page) => page.locator('[data-capture][role="dialog"][aria-modal="true"]');
const strip = (page: Page) => block(page).locator('[data-place-cards] .chip-strip');
const filters = (page: Page) => block(page).getByRole('group', { name: 'Show on the map' });
async function openWorld(page: Page) {
  await page.goto(WORLD);
  await expect(worldMap(page).locator('button[aria-pressed]').first()).toBeAttached();
  await expect(cards(page).first()).toBeVisible();
  // Started up: a filter answers.
  await expect(async () => { await filters(page).getByRole('button').nth(1).click({ timeout: 1000 }); await expect(filters(page).getByRole('button').nth(1)).toHaveAttribute('aria-pressed', 'true', { timeout: 500 }); }).toPass({ timeout: 20_000 });
  await filters(page).getByRole('button').first().click();
  await worldMap(page).evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'instant' }));
}
/** Points at a card the way this screen does: a finger's first tap, or the mouse over it. */
const point = (page: Page, i: number) => (phone() ? cards(page).nth(i).getByRole('button').tap() : cards(page).nth(i).hover());

test('every place is a card in one row under the map, and the map stays in view beside it', async ({ page }) => {
  const errors = watch(page);
  await openWorld(page);
  await expect(page.getByRole('group', { name: 'Show as' })).toHaveCount(0);
  const all = Number(/\d+/.exec((await filters(page).getByRole('button').first().textContent())!)![0]);
  await expect(cards(page)).toHaveCount(all);
  // By region, each named once over its cards.
  const names = await block(page).locator('[data-place-group]').allTextContents();
  expect(names.length).toBeGreaterThan(1);
  expect(new Set(names).size).toBe(names.length);
  // One screen holds the map and a whole card, at the start of the row and at its end.
  const top = Math.round((await worldMap(page).boundingBox())!.y);
  await expect(cards(page).first()).toBeInViewport({ ratio: 1 });
  await strip(page).evaluate((el) => { el.scrollLeft = el.scrollWidth; });
  await expect(cards(page).last()).toBeInViewport({ ratio: 0.98 });
  expect(Math.round((await worldMap(page).boundingBox())!.y)).toBe(top);
  await expect(worldMap(page)).toBeInViewport({ ratio: 0.9 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'nothing wider than the screen').toBeLessThanOrEqual(0);
  await shoot(page, 'map-cards');
  expect(errors).toEqual([]);
});

test('a card lights its pin, then opens the place; closing it leaves both lit', async ({ page }) => {
  const errors = watch(page);
  await openWorld(page);
  const name = (await cards(page).nth(1).locator('[data-row-name]').textContent())!;
  await point(page, 1);
  await expect(litPin(page)).toHaveAttribute('aria-label', name);
  await expect(lit(page)).toHaveCount(1);
  await expect(opened(page)).toHaveCount(0);
  await expect(litPin(page)).toBeInViewport();
  await shoot(page, 'map-card-lit');
  if (phone()) {
    // A second tap in the very same spot would be on the same card: one that shows whole stays under the finger.
    // (The first isn't on the map, so it would open at once.)
    await cards(page).nth(2).scrollIntoViewIfNeeded();
    await expect(cards(page).nth(2)).toHaveAttribute('data-pin', '');
    const at = Math.round((await cards(page).nth(2).boundingBox())!.x);
    await point(page, 2);
    await page.waitForTimeout(500);
    expect(Math.round((await cards(page).nth(2).boundingBox())!.x)).toBe(at);
    // Another card has taken the light. Back to the first, and a second tap opens it.
    await expect(litPin(page)).not.toHaveAttribute('aria-label', name);
    await point(page, 1);
    await expect(litPin(page)).toHaveAttribute('aria-label', name);
    await point(page, 1);
  } else {
    // The light goes with the mouse. One click opens.
    await page.mouse.move(2, 2);
    await expect(litPin(page)).toHaveCount(0);
    await cards(page).nth(1).getByRole('button').click();
  }
  await expect(opened(page).getByRole('heading', { level: 2 })).toHaveText(name);
  await opened(page).getByRole('button', { name: 'Close' }).click();
  await expect(opened(page)).toHaveCount(0);
  await expect(litPin(page)).toHaveAttribute('aria-label', name);
  await expect(lit(page).locator('[data-row-name]')).toHaveText(name);
  expect(errors).toEqual([]);
});

test('on a phone a swipe lights the card it stops on, and the page never moves', async ({ page }) => {
  test.skip(!phone(), 'a finger');
  await openWorld(page);
  const r = (await strip(page).boundingBox())!, y = r.y + r.height / 2, down = await page.evaluate(() => scrollY);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  await touch('touchStart', r.x + r.width - 40);
  for (let i = 1; i <= 15; i++) await touch('touchMove', r.x + r.width - 40 - i * 16);
  await touch('touchEnd');
  await expect(lit(page)).toHaveCount(1);
  // Whole, wherever the finger let go.
  await expect(lit(page)).toBeInViewport({ ratio: 0.98 });
  await expect(litPin(page)).toHaveAttribute('aria-label', (await lit(page).locator('[data-row-name]').textContent())!);
  expect(await page.evaluate(() => scrollY)).toBe(down);
  // Then a filter with few places: the row gets shorter and moves by itself, and nothing else lights up.
  const was = (await lit(page).locator('[data-row-name]').textContent())!;
  await strip(page).evaluate((el) => { el.scrollLeft = el.scrollWidth; });
  await page.waitForTimeout(400);
  await expect(litPin(page)).toHaveAttribute('aria-label', was);
  await filters(page).getByRole('button').last().tap();
  await page.waitForTimeout(400);
  for (const name of await lit(page).locator('[data-row-name]').allTextContents()) expect(name).toBe(was);
});

test('a pin has its card in view under the map, and the map\'s groups filter the cards too', async ({ page }) => {
  await openWorld(page);
  // The last place with a pin of its own on screen: far along the row.
  const spots = await worldMap(page).locator('button[aria-pressed]').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')!));
  const order = await cards(page).locator('[data-row-name]').allTextContents();
  const far = [...spots].sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
  await worldMap(page).getByRole('button', { name: far, exact: true }).click();
  await expect(opened(page).getByRole('heading', { level: 2 })).toHaveText(far);
  await opened(page).getByRole('button', { name: 'Close' }).click();
  await expect(lit(page).locator('[data-row-name]')).toHaveText(far);
  await expect(lit(page)).toBeInViewport({ ratio: 0.98 });
  const group = filters(page).getByRole('button').nth(1), n = Number(/(\d+)\s*$/.exec((await group.textContent())!)![1]);
  await group.click();
  await expect(cards(page)).toHaveCount(n);
  await expect(worldMap(page).getByRole('status')).toContainText(`${n} of `);
});

test('the Page\'s search finds a place in the row, with the map still in view', async ({ page }) => {
  await openWorld(page);
  const last = cards(page).last(), name = (await last.locator('[data-row-name]').textContent())!;
  await pageSearch(page, name);
  await page.locator(`[data-find="${await last.getAttribute('data-entry')}"]:visible`).first().click();
  await expect(last).toBeInViewport({ ratio: 0.98 });
  await expect(worldMap(page)).toBeInViewport({ ratio: 0.9 });
  await expect(opened(page)).toHaveCount(0);
  if (await last.getAttribute('data-pin') !== null) await expect(litPin(page)).toHaveAttribute('aria-label', name);
});
