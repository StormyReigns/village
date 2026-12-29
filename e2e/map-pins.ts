import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { MAPPED } from '../scripts/test-mymap.mjs';
import { fakeSignIn, supabaseUrl } from './helpers';

// Shared by my-map.spec.ts and own-pins.spec.ts: finding, adding, dragging and holding a player's own pins, and signing in as someone
// whose map the made-up games keep.

export const wide = () => test.info().project.name === 'desktop';
export const map = (page: Page) => page.locator('[aria-roledescription="map"]:visible');
export const pins = (page: Page) => map(page).locator('button[data-pin-moves]');
export const pin = (page: Page, name: string) => map(page).getByRole('button', { name, exact: true });
export const card = (page: Page) => page.locator('[data-capture][role="dialog"][aria-modal="true"]');
export const picker = (page: Page) => page.getByRole('dialog', { name: 'What’s here?' });
export const toggle = (page: Page, name: 'My map' | 'Community map') => page.getByRole('group', { name: 'Whose map' }).getByRole('button', { name });
export const saved = (page: Page) => expect(page.locator('[data-save="saved"]')).toBeVisible();
export const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

/** Signed in as `id`, whose own map the stand-in keeps: those questions go as that player, not as a visitor. */
export async function signIn(page: Page, id: string) {
  await fakeSignIn(page, 30, id);
  for (const t of ['player_maps*', 'rpc/save_my_map', 'rpc/share_my_map']) await page.route(`${supabaseUrl()}/rest/v1/${t}`, (r) => r.continue());
}
export async function open(page: Page, game = MAPPED) {
  await page.goto(`/g/${game}/world`);
  await expect(async () => { await toggle(page, 'My map').click({ timeout: 1000 }); await expect(page.locator('[data-my-map]')).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 20_000 });
  await map(page).scrollIntoViewIfNeeded();
}
/** Where a pin's middle is, from the map's own corner. */
export async function at(page: Page, which: Locator) {
  const [p, f] = [await which.boundingBox(), await map(page).boundingBox()];
  return { x: p!.x + p!.width / 2 - f!.x, y: p!.y + p!.height / 2 - f!.y, px: p!.x + p!.width / 2, py: p!.y + p!.height / 2 };
}
/** Taps the map at a share of its size, then picks a thing from a list. */
export async function add(page: Page, x: number, y: number, list: string, name: string) {
  const f = (await map(page).boundingBox())!;
  await page.mouse.click(f.x + f.width * x, f.y + f.height * y);
  if (await picker(page).getByRole('button', { name: list, pressed: true }).count() === 0) await picker(page).getByRole('group', { name: 'Look in' }).getByRole('button', { name: list }).click();
  await picker(page).getByRole('group', { name: 'Pin this' }).getByRole('button', { name, exact: true }).click();
  await expect(picker(page)).toHaveCount(0);
  await expect(pin(page, name)).toBeVisible();
}
/** A real finger (Chrome): pressed, moved in steps, let go. */
export async function finger(page: Page, from: { px: number; py: number }, by: { x: number; y: number } | null, holdMs = 0) {
  const c = await page.context().newCDPSession(page);
  const send = (type: string, x: number, y: number) => c.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', from.px, from.py);
  if (holdMs) await page.waitForTimeout(holdMs);
  if (by) for (let i = 1; i <= 8; i++) await send('touchMove', from.px + (by.x * i) / 8, from.py + (by.y * i) / 8);
  await send('touchEnd', 0, 0);
}
export async function mouse(page: Page, from: { px: number; py: number }, by: { x: number; y: number } | null, holdMs = 0) {
  await page.mouse.move(from.px, from.py);
  await page.mouse.down();
  if (holdMs) await page.waitForTimeout(holdMs);
  if (by) await page.mouse.move(from.px + by.x, from.py + by.y, { steps: 8 });
  await page.mouse.up();
}
// Safari's engine has no way to send a finger from here: there it's a mouse.
export const press = (page: Page, ...a: [{ px: number; py: number }, { x: number; y: number } | null, number?]) => (wide() || page.context().browser()?.browserType().name() === 'webkit' ? mouse : finger)(page, ...a);

/** Another browser: signed out, or as somebody else. */
export async function elsewhere(browser: Browser, id?: string) {
  const ctx = await browser.newContext({ ...test.info().project.use, ...(wide() ? {} : { viewport: { width: 390, height: 844 } }) });
  const page = await ctx.newPage();
  if (id) await signIn(page, id);
  return page;
}
