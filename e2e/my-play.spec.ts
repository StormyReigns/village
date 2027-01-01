import { test, expect, type Locator, type Page } from '@playwright/test';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// My play (docs/blocks/my-play.md, Builds 73 and 78a): hold an entry, on its row, tile, picture or card, and say "I have it", "In my
// party" or "Use with…".
// A mouse right-clicks, a keyboard has the menu key. The ticks and the party are the ones that were there before.
const GAME = 'fortunes-weave', UNITS = `/g/${GAME}/units`, ITEMS = `/g/${GAME}/items`, CREATURES = '/lab/long-list';
const phone = () => test.info().project.name === 'phone';
const seen = { 'my-play': { shown: 2, done: true }, 'entry-chat': { shown: 2, done: true }, 'chat-bubble': { shown: 1, done: true } };
const set = (page: Page, more: Record<string, unknown> = {}) => page.addInitScript((o) => { for (const [k, v] of Object.entries(o)) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v)); },
  { 'village:hints': seen, [`village:${GAME}:prefs`]: { route: 'theodora', spoilers: false }, ...more });
const row = (page: Page, key: string) => page.locator(`[data-entry="${key}"]:visible`).first();
/** The first item the Planner takes: only those can be used with someone. */
const gear = (page: Page) => page.locator('.items-block [data-entry^="weapons-and-magic."]:visible').first();
const menu = (page: Page) => page.locator('[data-play-menu]');
const flip = (page: Page, name: string) => page.locator('[data-my-play]').getByRole('switch', { name });
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
/** What the device keeps: signed out, or `of` an account (src/lib/shelf.ts). */
const ticks = (page: Page, game = GAME, of = '') => stored(page, `village:${game}:ticks${of && `@${of}`}`);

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
  const at = gear(page), key = (await at.getAttribute('data-entry'))!;
  await open(page, at);
  // The keyboard's ring isn't on it: nobody pressed a key.
  expect(await flip(page, 'I have it').evaluate((el) => [document.activeElement === el, getComputedStyle(el).outlineStyle])).toEqual([true, 'none']);
  // Nothing else opened: the row is as it was, and the menu has what an item can be.
  await expect(menu(page).getByRole('button').or(menu(page).getByRole('switch'))).toHaveText(['I have it', 'Use with…']);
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
  const card = page.locator('[role="dialog"][data-capture]').filter({ has: page.getByRole('heading', { level: 2, name: 'Anna' }) }).filter({ visible: true }).last();
  // A tick from before this build still shows; the pills are gone.
  await expect(card.locator('[data-play-line]')).toHaveText('You have it');
  await expect(page.getByRole('button', { name: /Mark as|Recruited/ }).filter({ visible: true })).toHaveCount(0);
  const both = page.locator('[data-hold-menu]');
  await open(page, card.getByRole('heading', { level: 2 }).first(), both);
  await expect(both.locator('button')).toHaveText(['I have it', /^In my party/, 'Use with…', /chat|Discussion/, 'Fix', 'Share', 'Report a concern']);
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
  const runs = menu(page).getByRole('switch').filter({ hasNotText: /I have it/ }), n = await runs.count();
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

test('signed in: what another device changed since the menu opened is kept', async ({ page }) => {
  await set(page);
  await fakeSignIn(page, 30);
  const one = { card: '11111111-1111-4111-8111-111111111111' }, two = { card: '22222222-2222-4222-8222-222222222222' }, sent: { p: { party: unknown[] } }[] = [];
  let account = [one], asks = 0;
  await page.route(`${supabaseUrl()}/rest/v1/party_plans*`, (route) => { asks++; return json(route, [{ route: 'theodora', plan: { party: account }, updated_at: new Date().toISOString() }]); });
  await page.route(`${supabaseUrl()}/rest/v1/rpc/save_party_plan*`, (route) => { sent.push(route.request().postDataJSON()); return json(route, null); });
  await listView(page);
  await open(page, row(page, 'units.anna'));
  await expect.poll(() => asks).toBeGreaterThan(0);
  // The other device adds someone while this menu is open. Two reads within a tenth of a second are one (shared-fetch.ts); nobody taps that fast.
  await page.waitForTimeout(200);
  account = [one, two];
  await flip(page, 'In my party').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].p.party.slice(0, 2)).toEqual([one, two]);
  expect(sent[0].p.party).toHaveLength(3);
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
  // Pressed: what the row always did, on the same page. An item folds open in the list.
  const press = (l: Locator) => (phone() ? l.tap() : l.click());
  await press(link);
  await expect(link).toHaveAttribute('aria-expanded', 'true');
  expect(page.url()).toBe(was);
  expect(errors).toEqual([]);
});

test('a creature that is a link opens its card over the same page', async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
  const errors = watch(page), press = (l: Locator) => (phone() ? l.tap() : l.click());
  await set(page);
  await page.goto('/g/made-up-creatures/creatures');
  await page.waitForTimeout(1500);
  await page.evaluate(() => { (window as unknown as { same: boolean }).same = true; });
  await press(page.locator('[data-entry="creatures.albat"] a[href]:visible').first());
  await expect(page).toHaveURL(/e=creatures\.albat/);
  expect(await page.evaluate(() => (window as unknown as { same?: boolean }).same)).toBe(true);
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------ "Use with…" (Build 78a)

const picker = (page: Page) => page.locator('[data-use-with]');
const choice = (page: Page, name: string | RegExp) => picker(page).getByRole('switch', { name }).first();
const links = (page: Page, of = '') => stored(page, `village:${GAME}:links${of && `@${of}`}`);
/** A hold and "Use with…": the entry in the picker is the second tap. */
const useWith = async (page: Page, at: Locator) => { await open(page, at); await menu(page).getByRole('button', { name: /Use with/ }).click(); await expect(picker(page)).toBeVisible(); };

test('use an item with a unit who isn’t in the party: one link, seen from both sides, and apart again from the other', async ({ page }) => {
  const errors = watch(page);
  await set(page);
  await page.goto(ITEMS);
  const at = gear(page), key = (await at.getAttribute('data-entry'))!;
  await useWith(page, at);
  await picker(page).getByRole('searchbox').fill('anna');
  await choice(page, /^Anna/).click();
  await expect(choice(page, /^Anna/)).toHaveAttribute('aria-checked', 'true');
  await shoot(page, 'use-with');
  await page.keyboard.press('Escape');
  await expect(picker(page)).toHaveCount(0);
  await expect(row(page, key).getByRole('img', { name: 'With Anna' })).toBeVisible();
  const made = await links(page);
  expect(made).toHaveLength(1);
  expect([made[0].a, made[0].b].sort()).toEqual([key, 'units.anna'].sort());
  expect(made[0].run).toBe('theodora');
  // Anna's side: on her card, and at the top of her picker, to take apart.
  await page.goto(`${UNITS}?e=units.anna`);
  const line = page.locator('[role="dialog"] [data-play-line]').filter({ visible: true }).last();
  await expect(line).toContainText(/^With /);
  await page.keyboard.press('Escape');
  await listView(page);
  await useWith(page, row(page, 'units.anna'));
  const now = picker(page).getByRole('region', { name: 'Together now' }).getByRole('switch');
  await expect(now).toHaveCount(1);
  await now.click();
  await expect(now).toHaveAttribute('aria-checked', 'false');
  expect(await links(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('use an item with someone in the party: it is their gear, as the Planner keeps it, and no link', async ({ page }) => {
  await set(page);
  await listView(page);
  await open(page, row(page, 'units.anna'));
  await flip(page, 'In my party').click();
  await page.keyboard.press('Escape');
  await page.goto(ITEMS);
  const at = gear(page), item = (await at.getAttribute('data-entry'))!.split('.')[1];
  await useWith(page, at);
  // In the party: near the top, no search needed.
  await choice(page, /^Anna/).click();
  await expect(choice(page, /^Anna/)).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => page.evaluate((g) => Object.entries(localStorage).filter(([k]) => k.startsWith(`village:${g}:plan:`)).map(([, v]) => JSON.stringify(JSON.parse(v).theodora.builds?.anna?.gear)), GAME)).toEqual([expect.stringContaining(item)]);
  expect((await links(page)) ?? []).toEqual([]);
  await choice(page, /^Anna/).click();
  await expect.poll(() => page.evaluate((g) => Object.entries(localStorage).filter(([k]) => k.startsWith(`village:${g}:plan:`)).map(([, v]) => v).join(), GAME)).not.toContain(item);
});

test('a class put with a party member is their class step on the Planner', async ({ page }) => {
  await set(page);
  await listView(page);
  await open(page, row(page, 'units.anna'));
  await flip(page, 'In my party').click();
  await page.keyboard.press('Escape');
  await useWith(page, row(page, 'units.anna'));
  const classes = picker(page).getByRole('region', { name: 'Classes' }).getByRole('switch').first(), name = (await classes.locator('.truncate').textContent())!;
  await classes.click();
  await page.keyboard.press('Escape');
  await page.goto(`/g/${GAME}/party`);
  await expect(page.locator('#member-anna:visible').getByRole('button', { name: `Anna’s classes: ${name}, planned` })).toBeVisible();
  await shoot(page, 'use-with-planner');
});

test('signed in: when the account takes no more marks, links still go', async ({ page }) => {
  const me = '99999999-9999-4999-8999-999999999999', saves: { adds: unknown[] }[] = [], one = { a: 'classes.y', b: 'units.anna', an: 'y', bn: 'Anna', run: '' };
  await set(page, {
    [`village:${GAME}:ticks`]: ['recruited:units.leda'], [`village:${GAME}:ticks-unsent`]: { who: me, add: ['recruited:units.leda'], drop: [] },
    [`village:${GAME}:links`]: [one], [`village:${GAME}:links-unsent`]: { who: me, add: ['classes.y|units.anna|'], drop: [] },
  });
  await fakeSignIn(page, 30, me);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/my_play*`, (route) => json(route, { marks: [], links: [] }));
  await page.route(`${supabaseUrl()}/rest/v1/player_marks*`, (route) => json(route, { message: 'You’ve marked 5,000 things in this game, and that’s all it can keep.' }, 400));
  await page.route(`${supabaseUrl()}/rest/v1/rpc/save_links*`, (route) => { saves.push(route.request().postDataJSON()); return json(route, [one]); });
  await listView(page);
  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0].adds).toHaveLength(1);
  // The mark is still here, to be sent another time.
  expect(await ticks(page, GAME, me)).toEqual(['recruited:units.leda']);
});

test('signed in: what was made signed out is sent once, and what was taken away on another device goes here too', async ({ page }) => {
  const me = '99999999-9999-4999-8999-999999999999', link = (a: string, b: string) => ({ a, b, an: a, bn: b, run: '' });
  await set(page, {
    [`village:${GAME}:ticks`]: ['recruited:units.anna', 'recruited:units.leda'],
    [`village:${GAME}:ticks-unsent`]: { who: me, add: ['recruited:units.leda'], drop: ['recruited:units.gone'] },
    [`village:${GAME}:links`]: [link('classes.x', 'units.anna'), link('classes.y', 'units.anna')],
    [`village:${GAME}:links-unsent`]: { who: me, add: ['classes.y|units.anna|'], drop: [] },
  });
  await fakeSignIn(page, 30, me);
  const sent: string[] = [], saves: { adds: unknown[]; drops: unknown[] }[] = [];
  await page.route(`${supabaseUrl()}/rest/v1/rpc/my_play*`, (route) => json(route, { marks: ['recruited:units.gone'], links: [] }));
  await page.route(`${supabaseUrl()}/rest/v1/rpc/save_links*`, (route) => { saves.push(route.request().postDataJSON()); return json(route, [link('classes.y', 'units.anna')]); });
  await page.route(`${supabaseUrl()}/rest/v1/player_marks*`, (route) => { sent.push(`${route.request().method()} ${route.request().postData() ?? decodeURIComponent(route.request().url())}`); return json(route, []); });
  await listView(page);
  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0]).toMatchObject({ adds: [{ a: 'classes.y', b: 'units.anna', run: '' }], drops: [] });
  expect(await ticks(page, GAME, me)).toEqual(['recruited:units.leda']);
  expect((await links(page, me)).map((l: { a: string }) => l.a)).toEqual(['classes.y']);
  expect(sent.filter((s) => s.startsWith('DELETE'))).toHaveLength(1);
  expect(sent.find((s) => s.startsWith('DELETE'))).toContain('units.gone');
  expect(sent.find((s) => s.startsWith('POST'))).toContain('units.leda');
  expect(sent.find((s) => s.startsWith('POST'))).not.toContain('units.anna');
});

test('two accounts on one device: each has their own and the signed-out ones, and signing out leaves nothing on screen', async ({ page }) => {
  const errors = watch(page), A = '99999999-9999-4999-8999-999999999999', B = '88888888-8888-4888-8888-888888888888';
  const have: Record<string, string[]> = { [A]: ['recruited:units.fianna'], [B]: [] }, posts: { profile_id: string; mark: string }[] = [], parties: { who: string; party: unknown[] }[] = [];
  let who = A, signal = true;
  await set(page);
  const signIn = async (id: string) => {
    who = id;
    await fakeSignIn(page, 30, id);
    await page.route(`${supabaseUrl()}/rest/v1/rpc/my_play*`, (route) => json(route, { marks: have[who], links: [] }));
    await page.route(`${supabaseUrl()}/rest/v1/player_marks*`, (route) => {
      if (!signal) return route.abort();
      if (route.request().method() === 'POST') for (const m of route.request().postDataJSON() as typeof posts) { posts.push(m); have[m.profile_id].push(m.mark); }
      return json(route, []);
    });
    await page.route(`${supabaseUrl()}/rest/v1/party_plans*`, (route) => json(route, []));
    await page.route(`${supabaseUrl()}/rest/v1/rpc/save_party_plan*`, (route) => { parties.push({ who, party: route.request().postDataJSON().p.party }); return json(route, null); });
    await listView(page);
  };
  const has = (key: string) => row(page, key).getByRole('img', { name: 'You have it' }), inParty = (key: string) => row(page, key).getByRole('img', { name: 'In your party' });
  const signOut = async () => {
    await page.getByRole('button', { name: /^Signed in as/ }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Sign in', exact: true }).first()).toBeVisible();
  };
  await signIn(A);
  await expect(has('units.fianna')).toBeVisible();
  // A marks one more and puts them in the party; the mark can't be sent.
  signal = false;
  await open(page, row(page, 'units.anna'));
  await flip(page, 'I have it').click();
  await flip(page, 'In my party').click();
  await page.keyboard.press('Escape');
  await expect(has('units.anna')).toBeVisible();
  await expect.poll(() => parties.length).toBe(1);
  await signOut();
  // On the very page they left, and on the next one.
  for (const again of [false, true]) {
    if (again) await listView(page);
    await expect(row(page, 'units.anna')).toBeVisible();
    for (const mark of [has('units.fianna'), has('units.anna'), inParty('units.anna')]) await expect(mark).toHaveCount(0);
  }
  // Nobody signed in: one mark.
  await open(page, row(page, 'units.benditz'));
  await flip(page, 'I have it').click();
  await page.keyboard.press('Escape');
  signal = true;
  await signIn(B);
  await expect(has('units.benditz')).toBeVisible();
  await expect(has('units.anna')).toHaveCount(0);
  await expect(inParty('units.anna')).toHaveCount(0);
  await expect.poll(() => posts.map((p) => [p.profile_id, p.mark])).toEqual([[B, 'recruited:units.benditz']]);
  // A again: what waited is sent now, as theirs.
  await signOut();
  await signIn(A);
  await expect(has('units.anna')).toBeVisible();
  await expect(inParty('units.anna')).toBeVisible();
  await expect(has('units.benditz')).toHaveCount(0);
  await expect.poll(() => posts.slice(1).map((p) => [p.profile_id, p.mark])).toEqual([[A, 'recruited:units.anna']]);
  expect(parties.every((p) => p.who === A)).toBe(true);
  // The mark that couldn't be sent, and nothing else.
  expect(errors.filter((e) => !/ERR_FAILED|Failed to (load|fetch)/i.test(e))).toEqual([]);
});

test('no signal to renew the sign-in with: what is theirs is still on screen', async ({ page }) => {
  const me = '99999999-9999-4999-8999-999999999999';
  await page.addInitScript((id) => localStorage.setItem('village:whose', id), me);
  await set(page, { [`village:${GAME}:ticks@${me}`]: ['recruited:units.fianna'], [`village:${GAME}:ticks-unsent@${me}`]: { add: [], drop: [] } });
  await fakeSignIn(page, 30, me);
  // The same sign-in, run out an hour ago, and nobody to ask for another.
  const [cookie] = (await page.context().cookies()).filter((c) => c.name.endsWith('-auth-token')), session = JSON.parse(Buffer.from(cookie.value.replace('base64-', ''), 'base64url').toString());
  await page.context().addCookies([{ ...cookie, value: `base64-${Buffer.from(JSON.stringify({ ...session, expires_at: Math.floor(Date.now() / 1000) - 3600 })).toString('base64url')}` }]);
  let asked = 0;
  await page.route(`${supabaseUrl()}/auth/v1/**`, (route) => { asked++; return route.abort(); });
  await listView(page);
  const mark = row(page, 'units.fianna').getByRole('img', { name: 'You have it' });
  await expect(mark).toBeVisible();
  // And still there once asking has failed.
  await expect.poll(() => asked).toBeGreaterThan(0);
  await page.waitForTimeout(2000);
  await expect(mark).toBeVisible();
});
