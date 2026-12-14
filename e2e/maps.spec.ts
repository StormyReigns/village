import { test, expect } from '@playwright/test';
import { watch, shoot } from './helpers';

// Maps (the map sample at /lab/map): framing, straightening, labels and zones.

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
