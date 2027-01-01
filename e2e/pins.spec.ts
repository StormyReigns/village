import { test, expect, type Page } from '@playwright/test';
import { at, GAME, ME, message, post, TOPICS, type World } from './forum-world';
import { inSite, mark, open, panel, reach, type Reach } from './reach-world';
import { json, shoot, supabaseUrl, watch } from './helpers';

// Build 40 (docs/forums.md, "Pins", "Save" and "Quiet forums"), over the forums' stand-in. Who may pin, the three, and that
// nobody reads your saves are the database's, checked in supabase/tests/pins-check.mjs; this answers as it does.
interface Pinned { message_id: number; created_at: string; key?: string }
interface Pins extends Reach { pins: Pinned[]; saves: { message_id: number; created_at: string }[]; asked: number }
const phone = () => test.info().project.name === 'phone';
const row = (page: Page, id: number) => page.locator(`[data-message="${id}"]`);
const cards = (page: Page) => page.getByRole('list', { name: 'Chats' }).locator('> [data-chat-row]');
const card = (page: Page, id: number) => page.locator(`[data-chat-row="post:${id}"]`);
test.use({ actionTimeout: 15_000 });

/** `as`: a moderator of the game, a top builder, a builder who isn't near the top, or just a player. */
async function start(page: Page, as: 'moderator' | 'top' | 'builder' | 'player' = 'player', more: (w: World) => void = () => {}): Promise<Pins> {
  const base = supabaseUrl(), w: Pins = Object.assign(await reach(page), { pins: [], saves: [], asked: 0 });
  w.rows.push(post(800011, 'Which house first?', 'No spoilers past chapter 2.', 90, 'help'), post(800012, 'What are you running?', 'Your setup.', 100, 'builds'), post(800013, 'The banquet scene', 'I had to put the controller down.', 110, 'story'));
  w.pins.push({ message_id: 800011, created_at: at(3) }, { message_id: 800012, created_at: at(2) }, { message_id: 800013, created_at: at(1) });
  more(w);
  const body = (id: number) => w.rows.find((r) => r.id === id);
  if (as === 'moderator') await page.route(`${base}/rest/v1/moderators*`, (r) => json(r, [{ game_id: GAME }]));
  await page.route('**/api/highlights', (r) => json(r, as === 'top' || as === 'builder' ? { [ME]: { [GAME]: [as === 'top' ? 40 : 2, 0, 0, 0] } } : {}));
  await page.route(`${base}/rest/v1/pinned_posts*`, (r) => {
    const q = new URL(r.request().url()).searchParams;
    return json(r, w.pins.filter((p) => q.get('scope') === `eq.${body(p.message_id)!.scope}`).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => ({ ...p, message: { body: body(p.message_id)!.body } })));
  });
  const may = as === 'moderator' || as === 'top';
  await page.route(`${base}/rest/v1/rpc/can_pin*`, (r) => { w.asked++; return json(r, may); });
  await page.route(`${base}/rest/v1/rpc/pin_post*`, (r) => {
    const { p_message, p_on, p_replace } = r.request().postDataJSON(), without = (id: number) => w.pins.filter((p) => p.message_id !== id);
    if (!p_on) { w.pins = without(p_message); return json(r, null); }
    const left = without(p_replace);
    if (left.length >= 3) return json(r, { code: 'P0001', message: 'This forum has all its pins. Pick one to replace.' }, 400);
    w.pins = [...left, { message_id: p_message, created_at: at(0) }];
    return json(r, null);
  });
  await page.route(`${base}/rest/v1/chat_saves*`, (r) => {
    // Always asked for by who you are, on top of the database's own rule.
    expect(new URL(r.request().url()).searchParams.get('profile_id')).toBe(`eq.${ME}`);
    return json(r, [...w.saves].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((s) => ({ ...s, message: { ...body(s.message_id), topic: TOPICS.find((t) => t.id === body(s.message_id)?.topic_id) ?? null, author: { username: 'kestrel_fw', display_name: 'Kestrel' } } })));
  });
  await page.route(`${base}/rest/v1/rpc/save_message*`, (r) => {
    const { p_message, p_on } = r.request().postDataJSON();
    w.saves = w.saves.filter((s) => s.message_id !== p_message);
    if (p_on) w.saves.push({ message_id: p_message, created_at: new Date().toISOString() });
    return json(r, null);
  });
  return w;
}
const openMenu = async (page: Page, id: number) => {
  await page.addStyleTag({ content: 'nextjs-portal { display: none; }' });
  const words = row(page, id).locator('.whitespace-pre-wrap').first();
  await words.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  if (!phone()) await words.click({ button: 'right', position: { x: 10, y: 8 } });
  else {
    const box = (await words.boundingBox())!, touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 20, y: box.y + 8 }] });
    await page.waitForTimeout(700);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const menu = page.getByRole('dialog', { name: 'Message options' });
  await expect(menu).toBeVisible();
  return menu;
};
const order = (page: Page) => cards(page).evaluateAll((l) => l.map((x) => x.getAttribute('data-chat-row')));

test('pins sit on top of All and of their own topic, with a small pin', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await page.goto(`/g/${GAME}/forum`);
  await expect(card(page, 800013)).toBeVisible();
  // Newest pin first, over posts spoken in since.
  await expect.poll(async () => (await order(page)).slice(0, 3)).toEqual(['post:800013', 'post:800012', 'post:800011']);
  await expect(page.locator('[data-pinned]')).toHaveCount(3);
  await expect(card(page, 800001).locator('[data-pinned]')).toHaveCount(0);
  await page.waitForTimeout(400);
  await shoot(page, 'pins-forum');
  await page.goto(`/g/${GAME}/forum?topic=help`);
  await expect.poll(() => order(page)).toEqual(['post:800011', 'post:800001']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('a starter nobody has answered is under the talk, without a pin, two at most in All', async ({ page }) => {
  const w = await start(page, 'player', (w) => { for (const p of (w as Pins).pins) p.key = `start:${GAME}:${p.message_id}`; });
  await page.goto(`/g/${GAME}/forum`);
  await expect(card(page, 800001)).toBeVisible();
  await expect.poll(async () => (await order(page)).filter((k) => /80001[123]/.test(k!))).toHaveLength(2);
  const keys = await order(page);
  expect(keys.slice(-2).every((k) => /80001[123]/.test(k!)), 'last').toBe(true);
  await expect(page.locator('[data-pinned]')).toHaveCount(0);
  await page.waitForTimeout(400);
  await shoot(page, 'forum-starters-last');
  // Each is still in its own topic, under what people asked there.
  await page.goto(`/g/${GAME}/forum?topic=help`);
  await expect.poll(() => order(page)).toEqual(['post:800001', 'post:800011']);
  // Answered, it's a pinned post like any other.
  w.rows.push(message(800070, 'The lion house, easily.', 1, { thread_key: 'post:800011' }));
  await page.reload();
  await expect.poll(() => order(page)).toEqual(['post:800011', 'post:800001']);
  await expect(page.locator('[data-pinned]')).toHaveCount(1);
});

for (const as of ['moderator', 'top'] as const) {
  test(`a ${as === 'top' ? 'top builder' : 'moderator'} pins a post; a fourth asks which to replace`, async ({ page }) => {
    const w = await start(page, as);
    await page.goto(`/g/${GAME}/forum`);
    await card(page, 800001).getByRole('link').click();
    await expect(row(page, 800001)).toBeVisible();
    await expect.poll(() => w.asked).toBe(1);
    let menu = await openMenu(page, 800001);
    await menu.getByRole('button', { name: 'Pin to the top' }).click();
    const which = menu.getByRole('group', { name: 'Replace a pin' });
    await expect(which).toContainText('3 posts are pinned already');
    await expect(which.getByRole('button')).toHaveText(['The banquet scene', 'What are you running?', 'Which house first?', 'Cancel']);
    expect(w.pins).toHaveLength(3);
    await page.waitForTimeout(300);
    await shoot(page, `pins-replace-${as}`);
    await which.getByRole('button', { name: 'Which house first?' }).click();
    await expect(page.getByText('Pinned to the top')).toBeVisible();
    await expect(menu).toHaveCount(0);
    expect(w.pins.map((p) => p.message_id).sort()).toEqual([800001, 800012, 800013]);
    // The list behind it has it on top.
    await page.goBack();
    await expect.poll(async () => (await order(page))[0]).toBe('post:800001');
    await card(page, 800001).getByRole('link').click();
    await expect(row(page, 800001)).toBeVisible();
    menu = await openMenu(page, 800001);
    await menu.getByRole('button', { name: 'Unpin' }).click();
    await expect.poll(() => w.pins.length).toBe(2);
    // With room, nothing is asked.
    menu = await openMenu(page, 800001);
    await menu.getByRole('button', { name: 'Pin to the top' }).click();
    await expect.poll(() => w.pins.length).toBe(3);
  });
}

test('nobody else is offered it, nor is a reply', async ({ page }) => {
  const w = await start(page, 'builder');
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  await expect(row(page, 800001)).toBeVisible();
  await expect.poll(() => w.asked).toBe(1);
  await expect((await openMenu(page, 800001)).getByRole('button', { name: /Pin|Unpin/ })).toHaveCount(0);
});
test('a player is not even asked about, and a moderator pins no reply', async ({ page }) => {
  const w = await start(page, 'moderator');
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  await expect(row(page, 800002)).toBeVisible();
  await expect.poll(() => w.asked).toBe(1);
  await expect((await openMenu(page, 800002)).getByRole('button', { name: /Pin|Unpin/ })).toHaveCount(0);
  await page.route('**/rest/v1/moderators*', (r) => json(r, []));
  await page.reload();
  await expect(row(page, 800001)).toBeVisible();
  const menu = await openMenu(page, 800001);
  await expect(menu.getByRole('button', { name: 'Save' })).toBeVisible();
  await expect(menu.getByRole('button', { name: /Pin|Unpin/ })).toHaveCount(0);
  expect(w.asked).toBe(1);
});

test('Save keeps a message, Saved takes it back, and the Saved chip opens it where it was said', async ({ page }) => {
  const errors = watch(page), w = await start(page);
  w.marks.push(mark('post:800005'));
  for (let i = 0; i < 40; i++) w.rows.push(inSite(810000 + i, `Site line ${i}.`, 7 - i / 10));
  w.saves.push({ message_id: 810003, created_at: at(30) }, { message_id: 800013, created_at: at(5) }, { message_id: 800004, created_at: at(4) });
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  await expect(row(page, 800002)).toBeVisible();
  let menu = await openMenu(page, 800002);
  await menu.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved. Find it in Forums, under Saved')).toBeVisible();
  expect(w.saves.map((s) => s.message_id)).toContain(800002);
  await open(page);
  await panel(page).getByRole('button', { name: 'Saved' }).click();
  const rows = panel(page).locator('[data-saved]');
  await expect(rows).toHaveCount(4);
  expect(await rows.evaluateAll((l) => l.map((x) => x.getAttribute('data-saved')))).toEqual(['800002', '800004', '800013', '810003']);
  await expect(rows.nth(0)).toContainText('Help › Where do I find the second key?');
  await expect(rows.nth(0)).toContainText('Third waterfall, behind the statue.');
  await expect(rows.nth(1)).toContainText('Eshmel');
  await expect(rows.nth(2)).toContainText('The banquet scene');
  await expect(rows.nth(3)).toContainText('Village forum › General › What are you playing this week?');
  await page.waitForTimeout(400);
  await shoot(page, 'saved-chip');
  await rows.nth(3).click();
  await expect(page).toHaveURL(/\/forum\?chat=post:800005&msg=810003$/);
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('#msg-810003')).toBeInViewport();
  // Its menu says Saved, and that takes it off.
  menu = await openMenu(page, 810003);
  await menu.getByRole('button', { name: /^Saved/ }).click();
  await expect.poll(() => w.saves.map((s) => s.message_id)).not.toContain(810003);
  await open(page);
  await panel(page).getByRole('button', { name: 'Saved' }).click();
  await expect(rows).toHaveCount(3);
  // An entry's chat, whose thread may have moved, opens at the message too.
  await rows.filter({ hasText: 'chapter 3' }).click();
  await expect(page.locator('#msg-800004')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('with saves and no chats of your own the chips are there; with none saved, a friendly line', async ({ page }) => {
  const w = await start(page);
  w.saves.push({ message_id: 800013, created_at: at(5) });
  await page.goto('/builders');
  await open(page);
  await panel(page).getByRole('button', { name: 'Saved' }).click();
  await expect(panel(page).locator('[data-saved]')).toHaveCount(1);
  w.saves = [];
  w.marks.push(mark('post:800005'));
  await page.reload();
  await open(page);
  await panel(page).getByRole('button', { name: 'Saved' }).click();
  await expect(panel(page)).toContainText('Nothing saved yet.');
});

test('a quiet forum shows what is busy elsewhere, under its own posts and only in All', async ({ page }) => {
  const errors = watch(page), OTHER = 'ocarina-of-time';
  await start(page, 'player', (w) => {
    const other = (id: number, title: string, h: number) => ({ ...post(id, title, 'Come and see.', h, 'help'), game_id: OTHER });
    w.rows.push(other(800030, 'Water Temple, again', 6), other(800031, 'Nobody answered this', 1), inSite(800040, 'Everything at once.', 2), inSite(800041, 'Hades.', 1));
    for (let i = 0; i < 4; i++) w.rows.push(message(800032 + i, 'Boots on, boots off.', 3, { game_id: OTHER, thread_key: 'post:800030' }));
  });
  await page.goto(`/g/${GAME}/forum`);
  const busy = page.getByRole('region', { name: 'Busy elsewhere' });
  await expect(busy.locator('[data-chat-row]')).toHaveCount(2);
  await expect(busy).toContainText('Ocarina of Time › Help');
  await expect(busy).toContainText('Village forum › General');
  await expect(busy).not.toContainText('Nobody answered this');
  const last = (await cards(page).last().boundingBox())!, first = (await busy.boundingBox())!;
  expect(first.y).toBeGreaterThan(last.y + last.height - 1);
  await busy.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shoot(page, 'busy-elsewhere');
  await page.goto(`/g/${GAME}/forum?topic=help`);
  await expect(cards(page).first()).toBeVisible();
  await expect(busy).toHaveCount(0);
  expect(errors).toEqual([]);
});
test('a busy forum shows none', async ({ page }) => {
  await start(page, 'player', (w) => {
    for (let i = 0; i < 5; i++) w.rows.push(post(800060 + i, `Post ${i}`, 'Words.', 2 + i, 'help'));
    w.rows.push(inSite(800040, 'Everything at once.', 2));
  });
  await page.goto(`/g/${GAME}/forum`);
  await expect(card(page, 800064)).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(page.getByRole('heading', { name: 'Busy elsewhere' })).toHaveCount(0);
});
