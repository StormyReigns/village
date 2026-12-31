import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// Getting to a Block, and tags on a card opened on top (docs/blocks/items.md): a Block's tab and a link to it land on its title
// however long the list above it is, and a tag on a card from another Page shows the others with it.
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

/** The last Block of a Page with a long Items list above it, and whether its title sits just under the top bar. */
const LONG = '/g/fortunes-weave/items';
const lastTab = (page: Page) => page.locator('[data-block-chips]:visible a[href^="#"]').last();
const landed = (page: Page, id: string) => page.evaluate((block) => {
  const el = document.getElementById(block);
  if (!el) return false;
  const off = el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop);
  // At the very end of the page it can't come up any further.
  const end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  return window.scrollY > 500 && (Math.abs(off) <= 3 || (end && off > 0));
}, id);

test("a Block's tab lands on its title the first time", async ({ page }) => {
  const errors = watch(page);
  await page.goto(LONG);
  const id = (await lastTab(page).getAttribute('href'))!.slice(1);
  await page.waitForLoadState('networkidle');
  await lastTab(page).click();
  await expect.poll(() => landed(page, id)).toBe(true);
  // And it stays there once the page has settled.
  await page.waitForTimeout(1200);
  expect(await landed(page, id)).toBe(true);
  await shoot(page, 'jump-tab');
  expect(errors, 'console errors').toEqual([]);
});

test('a link straight to a Block opens there, gives way to a scroll, and Back comes back to it', async ({ page }) => {
  const errors = watch(page);
  await page.goto(LONG);
  const id = (await lastTab(page).getAttribute('href'))!.slice(1);
  await page.goto('/g/fortunes-weave');
  await page.goto(`${LONG}#${id}`);
  await expect.poll(() => landed(page, id), { timeout: 15_000 }).toBe(true);
  // Scrolling away is never undone.
  await page.mouse.move(200, 500);
  await page.mouse.wheel(0, -900);
  await expect.poll(() => landed(page, id)).toBe(false);
  await page.waitForTimeout(2500);
  expect(await landed(page, id)).toBe(false);
  // Back from another Page is at that Block, not the top (the browser follows the "#" itself then).
  await page.locator('nav[aria-label="Pages"] a:visible:not([aria-current])').first().evaluate((a) => (a as HTMLElement).click());
  await expect(page).not.toHaveURL(new RegExp(`${LONG}#`));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`#${id}$`));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  expect(errors, 'console errors').toEqual([]);
});

test('a scroll made before the scripts have started is never undone', async ({ page }) => {
  const errors = watch(page);
  await page.goto(LONG);
  const id = (await lastTab(page).getAttribute('href'))!.slice(1);
  await page.goto('about:blank');
  let go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  await page.route('**/_next/static/chunks/*.js*', async (route) => { await held; await route.continue(); });
  await page.goto(`${LONG}#${id}`, { waitUntil: 'commit' });
  // Where the browser puts them by itself, most times: with the scripts held back it sometimes doesn't, so it's done here.
  await expect(page.locator(`#${id}`)).toBeAttached({ timeout: 15_000 });
  await expect.poll(async () => { await page.evaluate((b) => document.getElementById(b)!.scrollIntoView(), id); return page.evaluate(() => window.scrollY); }).toBeGreaterThan(500);
  await page.mouse.move(200, 500);
  await page.mouse.wheel(0, -900);
  await expect.poll(() => landed(page, id)).toBe(false);
  go();
  // The scripts have started and asked where to land. Nothing has pulled them back.
  await page.waitForFunction(() => (window as unknown as { __hands?: string | null }).__hands === null, null, { timeout: 15_000 });
  await page.waitForTimeout(1500);
  expect(await landed(page, id)).toBe(false);
  expect(errors, 'console errors').toEqual([]);
});

test('a tag on a card opened from a guide shows the others with it, there on the card', async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
  const errors = watch(page);
  await page.goto(`/g/${CAST}/guides?e=howto.light-the-tower&peek=gear%2Fgear.kite`);
  const kite = page.getByRole('dialog', { name: 'Kite' });
  await expect(async () => {
    await kite.getByRole('button', { name: 'Show everything with Toy' }).click({ timeout: 1000 });
    await expect(kite.locator('[data-tag-mates]')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(kite.locator('[data-tag-mates]').getByRole('heading')).toHaveText('Gear: Toy · 1 more');
  await shoot(page, 'tag-mates');
  await kite.getByRole('button', { name: 'Hide everything with Toy' }).click();
  await expect(kite.locator('[data-tag-mates]')).toHaveCount(0);
  await kite.getByRole('button', { name: 'Show everything with Toy' }).click();
  await kite.locator('[data-tag-mates]').getByRole('link', { name: /Windmill/ }).click();
  await expect(page.getByRole('dialog', { name: 'Windmill' })).toBeVisible();
  // The guide is still behind it: nobody was moved to another Page.
  await expect(page).toHaveURL(/\/guides\?/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  // A tag that shows another Block first has the others as its second step, and one nobody else has stays plain.
  await page.goto(`/g/${CAST}/guides?e=howto.light-the-tower&peek=gear%2Fgear.logs`);
  const logs = page.getByRole('dialog', { name: 'Logs' });
  await expect(async () => {
    if (!await logs.locator('[data-tag-shows]').count()) await logs.getByRole('button', { name: 'Show what goes with Warm' }).click({ timeout: 1000 });
    await logs.getByRole('button', { name: 'Show everything with Warm' }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(logs.locator('[data-tag-mates]').getByRole('link')).toHaveText([/Lantern/]);
  await expect(logs.getByRole('button', { name: /with Wood/ })).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});

test("an Items kind wears the symbol its builders picked, on its chip and its rows", async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
  await page.goto(`/g/${CAST}/kits`);
  const kits = page.locator('#kits');
  await expect(kits.getByRole('button', { name: /^Homes/ }).first().locator('svg.lucide-glasses')).toBeVisible();
  await expect(kits.locator('section[data-section="Homes"] li svg.lucide-glasses')).toHaveCount(5);
  await expect(kits.locator('section[data-section="For a legend"] li svg.lucide-glasses')).toHaveCount(0);
  await shoot(page, 'kind-symbols');
});

test('Set up: a builder picks a symbol for a kind of item', async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
  const errors = watch(page);
  await page.goto(`/g/${CAST}/workshop?page=kits`);
  await expect(async () => {
    await page.getByRole('button', { name: 'Builder tools for Kits' }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const edit = page.getByRole('button', { name: 'Edit list' }).first();
  await expect(async () => {
    if (!await edit.isVisible()) await page.locator('button[aria-expanded]').getByText('Kind', { exact: true }).first().click({ timeout: 1000 });
    await edit.click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const list = page.getByRole('dialog', { name: 'Choices for Kind' });
  await expect(list.getByText('Change its symbol')).toBeVisible();
  await list.getByText('Pick a symbol').click();
  const symbols = list.getByRole('radiogroup', { name: 'Symbol for For a legend' });
  await symbols.getByRole('radio', { name: 'HairBow' }).click();
  await expect(symbols.getByRole('radio', { name: 'HairBow' })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // Nothing in the panel is wider than it, or a phone cuts it off at the side.
  expect(await list.locator('.workbench').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'pick-symbol');
  await list.getByRole('button', { name: 'Done' }).click();
  // Kept in the setup: there when the list is opened again.
  await edit.click();
  await expect(list.getByText('Change its symbol')).toHaveCount(2);
  expect(errors, 'console errors').toEqual([]);
});
