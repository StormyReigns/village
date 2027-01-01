import { test, expect, type Locator, type Page } from '@playwright/test';
import { GALLERY } from '../scripts/test-gallery.mjs';
import { shoot, watch } from './helpers';

// Finding a row from the preview (docs/workshop.md, "Tap the preview to find a field"): in Set up a tap on a part of the sample
// card brings its field's row into view and rings it; in a map's editor a tapped pin does the same for its place.
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const row = (page: Page, part: string) => page.locator(`[data-field-row="${part}"]`);
const part = (page: Page, key: string) => page.locator(`[data-sheet] [data-field-part="${key}"]`).first();
/** Whether all of it shows in the editor's own column. */
const inView = (el: Locator) => el.evaluate((x) => {
  const r = x.getBoundingClientRect(), b = x.closest('.editable')!.getBoundingClientRect();
  return r.top >= b.top - 1 && r.bottom <= b.bottom + 1;
});
const scrollTo = (page: Page, end: 'top' | 'bottom') => page.locator('.editable').first().evaluate((x, e) => { x.scrollTop = e === 'top' ? 0 : x.scrollHeight; }, end);

/** A tap before the page has started up is lost, so it's tried until Set up is open. */
async function setUp(page: Page, game: string, tab: string, name: string) {
  await page.goto(`/g/${game}/workshop?page=${tab}`);
  await expect(async () => {
    // A Page with updates waiting opens on those.
    await page.getByRole('button', { name: /^In the app/ }).or(page.getByRole('tab', { name: /^In the app/ })).first().click({ timeout: 1000 });
    await page.getByRole('button', { name: `Builder tools for ${name}` }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole('dialog', { name: `Set up ${name}` })).toBeVisible();
}

test('a tap on the sample card finds its field, and changes nothing', async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
  const errors = watch(page);
  await setUp(page, GALLERY, 'cast', 'Cast');
  const before = await page.locator('.editable').first().innerText();

  // From the far end of the list, where the row is out of sight if the list is long enough to scroll.
  await scrollTo(page, 'top');
  await part(page, 'section:What it does').getByText('What it does', { exact: true }).click();
  await expect(row(page, 'section:What it does')).toHaveAttribute('data-found', '');
  await expect.poll(() => inView(row(page, 'section:What it does'))).toBe(true);
  await shoot(page, 'setup-find-field');

  await scrollTo(page, 'bottom');
  await page.locator('[data-sheet]').getByRole('heading', { name: 'John Doe' }).getByText('John Doe').click();
  await expect(row(page, 'name')).toHaveAttribute('data-found', '');
  await expect.poll(() => inView(row(page, 'name'))).toBe(true);
  // One at a time, and only for a moment.
  await expect(page.locator('[data-field-row][data-found]')).toHaveCount(1);
  await expect(row(page, 'name')).not.toHaveAttribute('data-found', '', { timeout: 5000 });

  // No row opened, nothing to save.
  expect(await page.locator('.editable').first().innerText()).toBe(before);
  await page.getByRole('dialog', { name: 'Set up Cast' }).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Set up Cast' })).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});

test('numbers on the sample card point at their field instead of opening the table', async ({ page }) => {
  const errors = watch(page);
  await setUp(page, 'fortunes-weave', 'units', 'Units');
  await scrollTo(page, 'bottom');
  const open = await page.getByRole('dialog').count();
  await page.locator('[data-sheet] [data-field-part="stats"]').getByRole('button').first().click();
  await expect(row(page, 'stats')).toHaveAttribute('data-found', '');
  await expect.poll(() => inView(row(page, 'stats'))).toBe(true);
  await expect(page.getByRole('dialog')).toHaveCount(open);
  expect(errors, 'console errors').toEqual([]);
});

test('in the app a card has none of this in it', async ({ page }) => {
  await page.goto('/g/fortunes-weave/units');
  await expect(page.locator('[data-entry]').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-field-part]')).toHaveCount(0);
});

test('a pin tapped in a map\'s editor brings its place into view in the list', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/workshop?pins=dungeons-and-places');
  const map = page.locator('[data-sheet] [aria-roledescription="map"]');
  const pins = map.locator('button[data-map-ui][aria-pressed][aria-label]:not([data-map-label])');
  await expect(pins.first()).toBeAttached({ timeout: 20_000 });
  // The one furthest down the list (it's A to Z).
  const last = (await pins.evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')!))).sort((a, b) => a.localeCompare(b)).at(-1)!;
  const place = page.locator('[data-place-row]', { hasText: last }).first();
  // A search that leaves it out gives way to it.
  const find = page.locator('.editable').getByRole('searchbox', { name: 'Find a place' });
  await find.fill('zzzz');
  await expect(place).toHaveCount(0);
  await scrollTo(page, 'top');
  await map.getByRole('button', { name: last, exact: true }).evaluate((b) => (b as HTMLElement).click());
  await expect(place.locator('button[aria-pressed="true"]')).toBeVisible();
  await expect.poll(() => inView(place)).toBe(true);
  await shoot(page, 'setup-find-pin');
  expect(errors, 'console errors').toEqual([]);
});
