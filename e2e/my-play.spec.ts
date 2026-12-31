import { test, expect, type Locator, type Page } from '@playwright/test';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// My play (docs/blocks/my-play.md, Build 73): hold an entry, on its row, tile, picture or card, and say "I have it" or "In my party".
// A mouse right-clicks, a keyboard has the menu key. The ticks and the party are the ones that were there before.
const GAME = 'fortunes-weave', UNITS = `/g/${GAME}/units`, ITEMS = `/g/${GAME}/items`, CREATURES = '/lab/long-list';
const phone = () => test.info().project.name === 'phone';
const seen = { 'my-play': { shown: 2, done: true }, 'entry-chat': { shown: 2, done: true }, 'chat-bubble': { shown: 1, done: true } };
const set = (page: Page, more: Record<string, unknown> = {}) => page.addInitScript((o) => { for (const [k, v] of Object.entries(o)) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v)); },
  { 'village:hints': seen, [`village:${GAME}:prefs`]: { route: 'theodora', spoilers: false }, ...more });
const row = (page: Page, key: string) => page.locator(`[data-entry="${key}"]:visible`).first();
const menu = (page: Page) => page.locator('[data-play-menu]');
const flip = (page: Page, name: string) => page.locator('[data-my-play]').getByRole('switch', { name });
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
const ticks = (page: Page, game = GAME) => stored(page, `village:${game}:ticks`);

async function hold(page: Page, at: Locator, ms = 650) {
  await at.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(400);
  if (!phone()) { await at.click({ button: 'right', position: { x: 24, y: 20 } }); return; }
  const b = (await at.boundingBox())!, cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 24, y: b.y + 20 }] });
  await page.waitForTimeout(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
/** Holds until the menu is there: a page still starting up doesn't listen yet. */
const open = (page: Page, at: Locator, m = menu(page)) => expect(async () => { await hold(page, at); await expect(m).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 30_000 });
const listView = async (page: Page) => { await page.goto(UNITS); await page.getByRole('button', { name: 'List', exact: true }).first().click(); };

test('hold an item in the list: "I have it", its mark, and off again', async ({ page }) => {
  const errors = watch(page);
  await set(page);
  await page.goto(ITEMS);
  const at = page.locator('.items-block [data-entry]:visible').first(), key = (await at.getAttribute('data-entry'))!;
  await open(page, at);
  // The keyboard's ring isn't on it: nobody pressed a key.
  expect(await flip(page, 'I have it').evaluate((el) => [document.activeElement === el, getComputedStyle(el).outlineStyle])).toEqual([true, 'none']);
  // Nothing else opened: the row is as it was, and the menu has the one thing an item can be.
  await expect(menu(page).getByRole('switch')).toHaveText(['I have it']);
  await expect(page).not.toHaveURL(/e=/);
  await shoot(page, 'my-play-item');
  await flip(page, 'I have it').click();
  await expect(menu(page)).toHaveCount(0);
  await expect(row(page, key).getByRole('img', { name: 'You have it' })).toBeVisible();
  expect(JSON.stringify(await ticks(page))).toContain(`got:${key}`);
  await page.reload();
  await expect(row(page, key).getByRole('img', { name: 'You have it' })).toBeVisible();
  await open(page, row(page, key));
  await expect(flip(page, 'I have it')).toHaveAttribute('aria-checked', 'true');
  await flip(page, 'I have it').click();
  await expect(row(page, key).getByRole('img', { name: 'You have it' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('hold a unit: both marks in one visit, kept where they were always kept, and letting go changes nothing', async ({ page }) => {
  const errors = watch(page);
  await set(page);
  await listView(page);
  const at = row(page, 'units.anna');
  await open(page, at);
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  expect((await ticks(page)) ?? []).toEqual([]);
  await open(page, at);
  await flip(page, 'I have it').click();
  await flip(page, 'In my party').click();
  await expect(menu(page)).toBeVisible();
  await shoot(page, 'my-play-unit');
  await page.keyboard.press('Escape');
  await expect(at.getByRole('img', { name: 'You have it' })).toBeVisible();
  await expect(at.getByRole('img', { name: 'In your party' })).toBeVisible();
  expect(JSON.stringify(await ticks(page))).toContain('recruited:units.anna');
  const plans = await page.evaluate((g) => Object.entries(localStorage).filter(([k]) => k.startsWith(`village:${g}:plan:`)).map(([, v]) => JSON.parse(v)), GAME);
  expect(plans).toHaveLength(1);
  expect(plans[0].theodora.party).toEqual(['anna']);
  // The Party Page has her.
  await page.goto(`/g/${GAME}/party`);
  await expect(page.getByRole('region', { name: 'Your party', exact: true }).filter({ visible: true }).last()).toContainText('Anna');
  // Nobody is taken out by a hold there: the Planner does that.
  await page.goBack();
  await open(page, row(page, 'units.anna'));
  await flip(page, 'In my party').click();
  await expect(row(page, 'units.anna').getByRole('img', { name: 'In your party' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('on the card: the same menu, its own rows under it, one quiet line, and Undo', async ({ page }) => {
  const errors = watch(page);
  await set(page, { [`village:${GAME}:ticks`]: ['recruited:units.anna'] });
  await page.goto(`${UNITS}?e=units.anna`);
  const card = page.locator('#units [data-capture]').filter({ has: page.getByRole('heading', { level: 2, name: 'Anna' }) }).filter({ visible: true }).last();
  // A tick from before this build still shows; the pills are gone.
  await expect(card.locator('[data-play-line]')).toHaveText('You have it');
  await expect(page.getByRole('button', { name: /Mark as|Recruited/ }).filter({ visible: true })).toHaveCount(0);
  const both = page.locator('[data-hold-menu]');
  await open(page, card.getByRole('heading', { level: 2 }).first(), both);
  await expect(both.locator('button')).toHaveText(['I have it', /^In my party/, /chat|Discussion/, 'Fix', 'Share', 'Report a concern']);
  await expect(menu(page)).toHaveCount(0);
  await shoot(page, 'my-play-card');
  await flip(page, 'In my party').click();
  await page.keyboard.press('Escape');
  await expect(card.locator('[data-play-line]')).toContainText('In your party');
  await card.getByRole('button', { name: 'Undo' }).click();
  await expect(card.locator('[data-play-line]')).toHaveText('You have it');
  // The picture opens it too, with a tap or the keyboard.
  await card.getByRole('button', { name: 'My play: Anna' }).press('Enter');
  await expect(both).toBeVisible();
  await flip(page, 'I have it').click();
  await page.keyboard.press('Escape');
  await expect(card.locator('[data-play-line]')).toContainText('No longer marked');
  await shoot(page, 'my-play-undo');
  expect(errors).toEqual([]);
});

test('a grid of pictures: hold one, and its corner wears the mark', async ({ page }) => {
  await set(page);
  await page.goto(`${CREATURES}?view=grid`);
  const at = page.locator('[data-entry]:visible').nth(5), key = (await at.getAttribute('data-entry'))!;
  await open(page, at);
  await flip(page, 'I have it').click();
  await expect(row(page, key).getByRole('img', { name: 'You have it' })).toBeVisible();
  await expect(row(page, key).locator('[data-cut]').first()).toHaveAttribute('data-cut', 'on');
  await shoot(page, 'my-play-grid');
});

test('with no route picked, the party asks whose run', async ({ page }) => {
  await set(page, { [`village:${GAME}:prefs`]: { route: 'all', spoilers: false } });
  await listView(page);
  const at = page.locator('#units [data-entry][data-holds]:visible').first();
  await open(page, at);
  await menu(page).getByRole('button', { name: /In my party/ }).click();
  const runs = menu(page).getByRole('switch').filter({ hasNotText: 'I have it' }), n = await runs.count();
  expect(n).toBeGreaterThan(1);
  await runs.first().click();
  await expect(runs.first()).toHaveAttribute('aria-checked', 'true');
  await shoot(page, 'my-play-routes');
});

test('the keyboard: the menu key on a row opens it, and closing goes back to the row', async ({ page }) => {
  test.skip(phone(), 'a computer');
  await set(page);
  await page.goto(ITEMS);
  const btn = page.locator('.items-block [data-entry]:visible').first().getByRole('button').first();
  await expect(async () => { await btn.focus(); await page.keyboard.press('Shift+F10'); await expect(menu(page)).toBeVisible({ timeout: 1000 }); }).toPass();
  await expect(flip(page, 'I have it')).toBeFocused();
  await expect(flip(page, 'I have it')).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(btn).toBeFocused();
});

test('a scroll is not a hold, and a tap still opens the row', async ({ page }) => {
  test.skip(!phone(), 'a finger');
  await set(page);
  await listView(page);
  const at = row(page, 'units.benditz'), b = (await at.boundingBox())!, cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 40, y: b.y + 20 }] });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b.x + 40, y: b.y + 20 - i * 12 }] }); await page.waitForTimeout(16); }
  await page.waitForTimeout(600);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(menu(page)).toHaveCount(0);
  await expect(page.locator('[data-pressing]')).toHaveCount(0);
  await page.waitForTimeout(300);
  await at.tap();
  await expect(page).toHaveURL(/e=units\.benditz/);
});

test('signed in: a party kept in the account gains one unit and keeps the rest of its plan', async ({ page }) => {
  await set(page);
  await fakeSignIn(page, 30);
  const kept = [{ card: '11111111-1111-4111-8111-111111111111', gear: { weapons: ['a'] } }], sent: { p: { party: unknown[] }; r: string }[] = [];
  await page.route(`${supabaseUrl()}/rest/v1/party_plans*`, (route) => json(route, [{ route: 'theodora', plan: { party: kept }, updated_at: new Date().toISOString() }]));
  await page.route(`${supabaseUrl()}/rest/v1/rpc/save_party_plan*`, (route) => { sent.push(route.request().postDataJSON()); return json(route, null); });
  await listView(page);
  await open(page, row(page, 'units.anna'));
  await flip(page, 'In my party').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].r).toBe('theodora');
  expect(sent[0].p.party).toHaveLength(2);
  expect(sent[0].p.party[0]).toEqual(kept[0]);
});

test('signed in: when it can’t be saved the mark goes back', async ({ page }) => {
  await set(page);
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/party_plans*`, (route) => json(route, []));
  await page.route(`${supabaseUrl()}/rest/v1/rpc/save_party_plan*`, (route) => json(route, { message: 'no' }, 500));
  await listView(page);
  await open(page, row(page, 'units.anna'));
  await flip(page, 'In my party').click();
  await expect(flip(page, 'In my party')).toHaveAttribute('aria-checked', 'false');
  await expect(row(page, 'units.anna').getByRole('img', { name: 'In your party' })).toHaveCount(0);
});

test('the hint shows on a pause, twice at most, and never after a hold', async ({ page }) => {
  test.skip(!phone(), 'a finger');
  await set(page, { 'village:hints': { ...seen, 'my-play': { shown: 1, done: false } } });
  const count = () => page.evaluate(() => JSON.parse(localStorage.getItem('village:hints')!)['my-play']);
  await page.goto(ITEMS);
  const peek = page.locator('[data-play-peek]');
  await expect(peek).toBeVisible();
  await expect(page.locator('[data-holds][data-pressing]')).toHaveCount(1);
  await shoot(page, 'my-play-hint');
  await expect(peek).toHaveCount(0);
  expect((await count()).shown).toBe(2);
  await page.reload();
  await page.waitForTimeout(5000);
  await expect(peek).toHaveCount(0);
  await open(page, page.locator('.items-block [data-entry]:visible').first());
  await expect.poll(async () => (await count()).done).toBe(true);
});

test('a row that is a link: a tap opens it here, a hold is still a hold, and the link is there to copy or open elsewhere', async ({ page, context }) => {
  const errors = watch(page);
  await set(page);
  await page.goto(ITEMS);
  const at = page.locator('.items-block [data-entry]:visible').first(), link = at.locator('a[href]').first();
  await expect(link).toHaveAttribute('href', new RegExp(`^${ITEMS}/[\\w.-]+$`));
  // Held: the menu, on the same page, and the phone's own link menu is kept away.
  await page.evaluate(() => { document.addEventListener('contextmenu', (e) => { (window as unknown as { kept: boolean }).kept = e.defaultPrevented; }); });
  const was = page.url();
  await open(page, link);
  expect(page.url()).toBe(was);
  if (phone()) expect(await link.evaluate((el) => getComputedStyle(el).userSelect)).toBe('none');
  else expect(await page.evaluate(() => (window as unknown as { kept: boolean }).kept)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  // Opened somewhere else (a mouse with Ctrl): its own page, in a tab of its own, and nothing opens here.
  if (!phone()) {
    const [tab] = await Promise.all([context.waitForEvent('page'), link.click({ modifiers: ['ControlOrMeta'] })]);
    await expect(tab).toHaveURL(new RegExp(ITEMS));
    await tab.close();
    expect(page.url()).toBe(was);
  }
  // Pressed: what the row always did, on the same page. An item folds open in the list; a creature's card opens over it.
  const press = (l: Locator) => (phone() ? l.tap() : l.click());
  await press(link);
  await expect(link).toHaveAttribute('aria-expanded', 'true');
  expect(page.url()).toBe(was);
  await page.goto('/g/made-up-creatures/creatures');
  await page.waitForTimeout(1500);
  await page.evaluate(() => { (window as unknown as { same: boolean }).same = true; });
  await press(page.locator('[data-entry="creatures.albat"] a[href]:visible').first());
  await expect(page).toHaveURL(/e=creatures\.albat/);
  expect(await page.evaluate(() => (window as unknown as { same?: boolean }).same)).toBe(true);
  expect(errors).toEqual([]);
});
