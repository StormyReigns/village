import { randomUUID } from 'node:crypto';
import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { BARE, MAPPED, spotCard } from '../scripts/test-mymap.mjs';
import { GAME, stand, world } from './forum-world';
import { fakeSignIn, shoot, supabaseUrl, watch } from './helpers';

// My map (Build 55, docs/blocks/world.md, "My map"), on made-up games that keep each made-up player's map (scripts/test-mymap.mjs).
// A phone 390 px wide, and a computer. The database's rules: supabase/tests/my-map-check.mjs, and scripts/check-my-map.mjs with real accounts.
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (!wide()) await page.setViewportSize({ width: 390, height: 844 }); });

const wide = () => test.info().project.name === 'desktop';
const map = (page: Page) => page.locator('[aria-roledescription="map"]:visible');
const pins = (page: Page) => map(page).locator('button[data-pin-moves]');
const pin = (page: Page, name: string) => map(page).getByRole('button', { name, exact: true });
const card = (page: Page) => page.locator('[data-capture][role="dialog"][aria-modal="true"]');
const picker = (page: Page) => page.getByRole('dialog', { name: 'What’s here?' });
const toggle = (page: Page, name: 'My map' | 'Community map') => page.getByRole('group', { name: 'Whose map' }).getByRole('button', { name });
const saved = (page: Page) => expect(page.locator('[data-save="saved"]')).toBeVisible();
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

/** Signed in as `id`, whose own map the stand-in keeps: those questions go as that player, not as a visitor. */
async function signIn(page: Page, id: string) {
  await fakeSignIn(page, 30, id);
  for (const t of ['player_maps*', 'rpc/save_my_map', 'rpc/share_my_map']) await page.route(`${supabaseUrl()}/rest/v1/${t}`, (r) => r.continue());
}
async function open(page: Page, game = MAPPED) {
  await page.goto(`/g/${game}/world`);
  await expect(async () => { await toggle(page, 'My map').click({ timeout: 1000 }); await expect(page.locator('[data-my-map]')).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 20_000 });
  await map(page).scrollIntoViewIfNeeded();
}
/** Where a pin's middle is, from the map's own corner. */
async function at(page: Page, which: Locator) {
  const [p, f] = [await which.boundingBox(), await map(page).boundingBox()];
  return { x: p!.x + p!.width / 2 - f!.x, y: p!.y + p!.height / 2 - f!.y, px: p!.x + p!.width / 2, py: p!.y + p!.height / 2 };
}
/** Taps the map at a share of its size, then picks a thing from a list. */
async function add(page: Page, x: number, y: number, list: string, name: string) {
  const f = (await map(page).boundingBox())!;
  await page.mouse.click(f.x + f.width * x, f.y + f.height * y);
  if (await picker(page).getByRole('button', { name: list, pressed: true }).count() === 0) await picker(page).getByRole('group', { name: 'Look in' }).getByRole('button', { name: list }).click();
  await picker(page).getByRole('group', { name: 'Pin this' }).getByRole('button', { name, exact: true }).click();
  await expect(picker(page)).toHaveCount(0);
  await expect(pin(page, name)).toBeVisible();
}
/** A real finger (Chrome): pressed, moved in steps, let go. */
async function finger(page: Page, from: { px: number; py: number }, by: { x: number; y: number } | null, holdMs = 0) {
  const c = await page.context().newCDPSession(page);
  const send = (type: string, x: number, y: number) => c.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', from.px, from.py);
  if (holdMs) await page.waitForTimeout(holdMs);
  if (by) for (let i = 1; i <= 8; i++) await send('touchMove', from.px + (by.x * i) / 8, from.py + (by.y * i) / 8);
  await send('touchEnd', 0, 0);
}
async function mouse(page: Page, from: { px: number; py: number }, by: { x: number; y: number } | null, holdMs = 0) {
  await page.mouse.move(from.px, from.py);
  await page.mouse.down();
  if (holdMs) await page.waitForTimeout(holdMs);
  if (by) await page.mouse.move(from.px + by.x, from.py + by.y, { steps: 8 });
  await page.mouse.up();
}
// Safari's engine has no way to send a finger from here: there it's a mouse.
const press = (page: Page, ...a: [{ px: number; py: number }, { x: number; y: number } | null, number?]) => (wide() || page.context().browser()?.browserType().name() === 'webkit' ? mouse : finger)(page, ...a);

test('add, label, move and remove pins without typing a name, and a pin opens its full card', async ({ page }) => {
  const errors = watch(page), me = randomUUID();
  await signIn(page, me);
  await open(page);
  await expect(page.getByText('Tap anywhere and pick what\'s there.')).toBeVisible();
  await expect(map(page).locator('[data-map-grid]')).toBeVisible();
  await expect(map(page).locator('img')).toHaveCount(0);
  await shoot(page, 'my-map-empty');

  // Tap a spot, pick the list, pick the thing: it's there. The list is remembered for the next one.
  await add(page, 0.3, 0.35, 'Habitats', 'Tall Grass');
  await expect(page.getByRole('textbox', { name: 'Label for Tall Grass' })).toHaveAttribute('placeholder', 'Label (optional)');
  await shoot(page, 'my-map-first-pin');
  await page.getByRole('button', { name: 'Done with this pin' }).click();
  const f = (await map(page).boundingBox())!;
  await page.mouse.click(f.x + f.width * 0.7, f.y + f.height * 0.35);
  await expect(picker(page).getByRole('button', { name: 'Habitats', pressed: true })).toBeVisible();
  // Typing narrows it, in every list when none is picked, and a spoiler stays out.
  await picker(page).getByRole('button', { name: 'Habitats', pressed: true }).click();
  await picker(page).getByRole('searchbox').fill('ember');
  await expect(picker(page).getByRole('group', { name: 'Pin this' }).getByRole('button')).toHaveCount(1);
  await picker(page).getByRole('searchbox').fill('traitor');
  await expect(picker(page).getByText('One spoiler is left out')).toBeVisible();
  await picker(page).getByRole('searchbox').fill('emb');
  await shoot(page, 'my-map-picker');
  await picker(page).getByRole('button', { name: /Ember/ }).click();
  await page.getByRole('textbox', { name: 'Label for Ember' }).fill('By the  river');
  await page.keyboard.press('Enter');
  await expect(pin(page, 'By the river')).toBeVisible();
  await page.getByRole('button', { name: 'Done with this pin' }).click();
  await saved(page);
  // No picture of anything: only Village's own symbols and letters.
  await expect(page.locator('[data-my-map] img')).toHaveCount(0);

  // Dragged, it stays where it was let go, and doesn't open. The page doesn't scroll under the finger.
  const from = await at(page, pin(page, 'Tall Grass')), top = await page.evaluate(() => scrollY);
  await press(page, from, { x: 40, y: 70 });
  const to = await at(page, pin(page, 'Tall Grass'));
  expect(Math.abs(to.x - from.x - 40)).toBeLessThan(3);
  expect(Math.abs(to.y - from.y - 70)).toBeLessThan(3);
  expect(await page.evaluate(() => scrollY)).toBe(top);
  await expect(card(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Done with this pin' }).click();

  // A tap opens the whole card over the map; closing it leaves the map as it was.
  await pin(page, 'Tall Grass').click();
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('Tall Grass');
  await expect(card(page).getByRole('link', { name: 'Fix', exact: true })).toBeVisible();
  await page.waitForTimeout(400);
  await shoot(page, 'my-map-card');
  await card(page).getByRole('button', { name: 'Close' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(pins(page)).toHaveCount(2);

  // Held, it's taken off, and can be put back.
  await press(page, await at(page, pin(page, 'Tall Grass')), null, 700);
  await expect(pins(page)).toHaveCount(1);
  await expect(card(page)).toHaveCount(0);
  await expect(picker(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(pins(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove Tall Grass' }).first().click();
  await expect(pins(page)).toHaveCount(1);
  await saved(page);

  // It's all there on the next visit, from the account: this device's copy is thrown away first.
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes(':my-map:')) localStorage.removeItem(k); });
  await open(page);
  await expect(pins(page)).toHaveCount(1);
  await expect(pin(page, 'By the river')).toBeVisible();
  await fits(page);
  expect(errors).toEqual([]);
});

test('the keyboard moves and removes a pin, and the picture can sit faintly behind', async ({ page }) => {
  test.skip(!wide(), 'a keyboard');
  const errors = watch(page);
  await open(page);
  await add(page, 0.5, 0.5, 'Folk', 'Moss');
  // On the community's picture the pin keeps its place on the map as it shows.
  const share = async () => { const b = (await at(page, pin(page, 'Moss'))); const base = (await map(page).locator('[data-map-grid], img').first().boundingBox())!; return { x: (b.px - base.x) / base.width, y: (b.py - base.y) / base.height }; };
  const before = await share();
  await page.getByRole('group', { name: 'Drawn on' }).getByRole('button', { name: 'Faint map' }).click();
  await expect(map(page).locator('img')).toHaveCSS('opacity', '0.4');
  await expect.poll(() => map(page).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  const after = await share();
  expect(Math.abs(after.x - before.x)).toBeLessThan(0.01);
  expect(Math.abs(after.y - before.y)).toBeLessThan(0.01);
  await shoot(page, 'my-map-faint');
  const from = await at(page, pin(page, 'Moss'));
  await pin(page, 'Moss').focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => Math.round((await at(page, pin(page, 'Moss'))).x - from.x)).toBeGreaterThan(5);
  await pin(page, 'Moss').focus();
  await page.keyboard.press('Delete');
  await expect(pins(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('signed out it stays on the device; signing in takes it along; another account sees nothing of it', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await add(page, 0.5, 0.4, 'Folk', 'Gale');
  await expect(page.getByText('Kept on this device. Sign in to keep it in your account.')).toBeVisible();
  await open(page);
  await expect(pin(page, 'Gale')).toBeVisible();
  const ana = randomUUID();
  await signIn(page, ana);
  await open(page);
  await expect(pin(page, 'Gale')).toBeVisible();
  await saved(page);
  // Somebody else on the same computer: an empty map, and Ana's isn't saved as theirs.
  await page.context().clearCookies();
  await signIn(page, randomUUID());
  await open(page);
  await saved(page);
  await expect(pins(page)).toHaveCount(0);
  await expect(page.getByText('Your world, your map')).toBeVisible();
  expect(errors).toEqual([]);
});

/** Another browser: signed out, or as somebody else. */
async function elsewhere(browser: Browser, id?: string) {
  const ctx = await browser.newContext({ ...test.info().project.use, ...(wide() ? {} : { viewport: { width: 390, height: 844 } }) });
  const page = await ctx.newPage();
  if (id) await signIn(page, id);
  return page;
}

test('private until shared; the link is read-only for others and signed out, and stops when it is private again', async ({ page, browser }) => {
  const errors = watch(page);
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as { copied?: string }).copied = t; } } }); });
  await signIn(page, randomUUID());
  await open(page);
  await add(page, 0.35, 0.4, 'Habitats', 'Campfire');
  await page.getByRole('textbox', { name: 'Label for Campfire' }).fill('Secret base');
  await page.keyboard.press('Enter');
  await saved(page);
  await expect(page.getByText('Only you can see it')).toBeVisible();
  await page.getByRole('button', { name: 'Share', exact: true }).last().click();
  await expect(page.locator('[data-shared]')).toBeVisible();
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied.')).toBeVisible();
  const link = new URL((await page.evaluate(() => (window as { copied?: string }).copied))!).pathname;
  expect(link).toMatch(new RegExp(`^/g/${MAPPED}/my-map/[0-9a-f-]{36}$`));
  await shoot(page, 'my-map-shared');

  for (const id of [undefined, randomUUID()]) {
    const other = await elsewhere(browser, id), wrong = watch(other);
    await other.goto(link);
    await expect(other.getByRole('heading', { name: 'Newcomer’s map' })).toBeVisible();
    await expect(map(other)).toBeVisible();
    // The thing's name, not the owner's label; nothing to move, add or remove.
    await expect(pin(other, 'Campfire')).toBeVisible();
    await expect(other.getByText('Secret base')).toHaveCount(0);
    expect(await other.content()).not.toContain('Secret base');
    await expect(pins(other)).toHaveCount(0);
    await expect(other.getByRole('button', { name: 'Add a pin' })).toHaveCount(0);
    await fits(other);
    await shoot(other, `my-map-visitor-${id ? 'signed-in' : 'signed-out'}`);
    await expect(async () => { await pin(other, 'Campfire').click({ timeout: 1000 }); await expect(card(other)).toHaveCount(1, { timeout: 2000 }); }).toPass({ timeout: 15_000 });
    await expect(card(other).getByRole('heading', { level: 2 })).toHaveText('Campfire');
    expect(wrong).toEqual([]);
    await other.context().close();
  }

  await page.getByRole('button', { name: 'Make it private' }).click();
  await expect(page.locator('[data-shared]')).toHaveCount(0);
  const after = await elsewhere(browser);
  await after.goto(link);
  await expect(after.getByRole('heading', { name: 'This map isn\'t shared' })).toBeVisible();
  await after.context().close();
  expect(errors).toEqual([]);
});

test('a shared map goes into a chat as a # card', async ({ page }) => {
  const errors = watch(page), me = randomUUID(), w = await world();
  await fakeSignIn(page, 30, me);
  await stand(page, w);
  await signInRoutes(page);
  await open(page);
  await add(page, 0.4, 0.4, 'Habitats', 'Windmill');
  await saved(page);
  await page.getByRole('button', { name: 'Share', exact: true }).last().click();
  await expect(page.locator('[data-shared]')).toBeVisible();

  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  const box = page.getByRole('combobox', { name: 'Reply' });
  await box.click();
  await page.keyboard.type('Look: #my map', { delay: 20 });
  const mine = page.getByRole('listbox', { name: 'Point at something' }).getByRole('option', { name: /My map/ });
  await expect(mine).toBeVisible();
  await mine.click();
  await page.getByRole('button', { name: 'Send', exact: true }).last().click();
  await expect.poll(() => w.rows.at(-1)!.body).toMatch(new RegExp(`^Look: <#${MAPPED}:map:[0-9a-f-]{36}>$`));
  const made = page.getByRole('link', { name: /Newcomer’s map/ }).last();
  await expect(made).toContainText('1 pin');
  await made.scrollIntoViewIfNeeded();
  await shoot(page, 'my-map-chat-card');
  await expect(made).toHaveAttribute('href', new RegExp(`^/g/${MAPPED}/my-map/`));
  // Made private again, a chat opened later has no name and no link.
  await open(page);
  await page.getByRole('button', { name: 'Make it private' }).click();
  await expect(page.locator('[data-shared]')).toHaveCount(0);
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  await expect(page.getByText('No longer available').last()).toBeVisible();
  await expect(page.getByRole('link', { name: /Newcomer’s map/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});
async function signInRoutes(page: Page) {
  for (const t of ['player_maps*', 'rpc/save_my_map', 'rpc/share_my_map', 'rpc/shared_map']) await page.route(`${supabaseUrl()}/rest/v1/${t}`, (r) => r.continue());
}

test('the community map is as it was, and an empty one opens on My map', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${MAPPED}/world`);
  await expect(toggle(page, 'Community map')).toHaveAttribute('aria-pressed', 'true');
  await expect(map(page).locator('img')).toHaveCSS('opacity', '1');
  await expect.poll(() => map(page).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(map(page).getByRole('button', { name: 'Harbor', exact: true })).toBeVisible();
  await expect(pins(page)).toHaveCount(0);
  for (const name of ['Search Places', 'Share Places · World']) await expect(page.getByRole('button', { name })).toBeVisible();
  await shoot(page, 'my-map-community');
  // A game without the setting has no toggle at all.
  await page.goto(`/g/${GAME}/world`);
  await expect(map(page)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Whose map' })).toHaveCount(0);
  await page.goto(`/g/${BARE}/world`);
  await expect(toggle(page, 'My map')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Your world, your map')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Drawn on' })).toHaveCount(0);
  await shoot(page, 'my-map-bare');
  await fits(page);
  expect(errors).toEqual([]);
});

test('switching between the two maps with 50 pins is instant', async ({ page }) => {
  const kept = { map: { pins: Array.from({ length: 50 }, (_, i) => ({ x: 6 + (i % 10) * 9.7, y: 10 + Math.floor(i / 10) * 19, card: spotCard(i + 1) })) }, at: Date.now() };
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`village:${MAPPED}:my-map:guest`, JSON.stringify(kept)] as const);
  await open(page);
  await expect(page.getByRole('button', { name: '50 pins' })).toBeVisible();
  const took = await page.evaluate(async () => {
    const press = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Whose map"] button')].find((b) => b.textContent === name)!;
    const drawn = () => new Promise<void>((go) => requestAnimationFrame(() => requestAnimationFrame(() => go())));
    const out: { to: string; ms: number }[] = [];
    for (let i = 0; i < 6; i++) for (const to of ['Community map', 'My map']) {
      const from = performance.now();
      press(to).click();
      const there = () => (to === 'My map' ? document.querySelectorAll('[data-my-map] [data-map-ui]').length > 2 : !document.querySelector('[data-my-map]') && document.querySelector('[aria-roledescription="map"] [data-map-ui]'));
      while (!there()) await new Promise((go) => requestAnimationFrame(go));
      await drawn();
      out.push({ to, ms: performance.now() - from });
      await new Promise((go) => setTimeout(go, 150));
    }
    return out;
  });
  const middle = (to: string) => { const l = took.filter((t) => t.to === to).map((t) => t.ms).sort((a, b) => a - b); return Math.round(l[l.length >> 1]); };
  test.info().annotations.push({ type: 'switch', description: `to My map ${middle('My map')} ms, to the community map ${middle('Community map')} ms` });
  // A whole suite shares the computer: a slow moment there isn't the site's. The real measure is scripts/perf-my-map.mjs.
  expect(middle('My map')).toBeLessThan(400);
  expect(middle('Community map')).toBeLessThan(400);
});
