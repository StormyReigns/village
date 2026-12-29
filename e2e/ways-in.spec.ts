import { test, expect, type Page } from '@playwright/test';
import { GAME, KESTREL, message, post, stand, world, type World } from './forum-world';
import { skinKey } from '../src/lib/skins';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 36 (docs/forums.md, "Ways in"): the chat home behind the green bubble, the small bubble on entries and Blocks that
// have a chat, the press-and-hold menu a new one starts from, the wordless pencil, and the icon's hint. Chats are stood in
// (forum-world.ts): Eshmel's has one message, everything else none.
const UNIT = `/g/${GAME}/units?e=units.eshmel`;
const phone = () => test.info().project.name === 'phone';
const home = (page: Page) => page.getByRole('dialog', { name: 'Chats' });
const card = (page: Page) => page.locator('#units [data-capture]').filter({ has: page.getByRole('heading', { level: 2 }) }).first();
/** An entry's bubble with a number on it. */
const icon = (page: Page) => page.locator('[data-ghost-talk]:not([data-quiet])');
const menu = (page: Page) => page.locator('[data-hold-menu]');
/** Hints that would move something else, already seen. */
const calm = (page: Page, more: object = {}) => page.addInitScript((h) => { if (!localStorage.getItem('village:hints')) localStorage.setItem('village:hints', JSON.stringify(h)); }, { 'chat-bubble': { shown: 1, done: true }, ...more });
const seen = { 'entry-chat': { shown: 2, done: true } };

/** The card's corner in the middle of the screen, still, for a picture. */
const corner = async (page: Page) => { await card(page).locator('[data-ghost-talk]').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(400); };

async function openHome(page: Page) {
  await expect(async () => {
    if (!await home(page).isVisible()) await page.locator('.chat-bubble:visible').click({ timeout: 1000 });
    await expect(home(page)).toBeVisible({ timeout: 1000 });
  }).toPass();
}
/** Holds a finger on plain words (a phone), or right-clicks them. */
async function hold(page: Page, at: ReturnType<Page['locator']>) {
  // Clear of the bars at the top and the bottom.
  await at.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(400);
  if (!phone()) { await at.click({ button: 'right' }); return; }
  const b = (await at.boundingBox())!, cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height * 0.7 }] });
  await page.waitForTimeout(650);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function sheetSays(page: Page, name: string, words: string) {
  const sheet = page.getByRole('dialog', { name: `Discussion: ${name}` });
  await expect(sheet).toContainText(words);
  return sheet;
}
async function start(page: Page, more: (w: World) => void = () => {}) {
  const w = await world();
  more(w);
  await fakeSignIn(page, 30);
  await stand(page, w);
  return w;
}
const busier = (w: World) => {
  // Six posts, each busier than the last, and one in the site forum, which isn't a game's.
  for (let i = 0; i < 6; i++) {
    w.rows.push(post(840000 + i * 10, `Busy post ${i}`, 'Words.', 5, 'help'));
    for (let n = 0; n <= i; n++) w.rows.push(message(840001 + i * 10 + n, `Reply ${n}`, n === i && i === 5 ? 0 : 2, { thread_key: `post:${840000 + i * 10}` }));
  }
};

test('the bubble opens the chat home: your chats, then the five busiest, with a live dot', async ({ page }) => {
  const errors = watch(page);
  await calm(page);
  const w = await start(page, busier);
  // Seven chats of your own, two of them busy: those two aren't said again under Busy now.
  for (let i = 0; i < 4; i++) w.rows.push(post(841000 + i, `Old post ${i}`, 'Words.', 24 * 40, 'help'));
  const chats = [840040, 840030, 841000, 841001, 841002, 841003].map((id) => ({ thread_key: `post:${id}` as string })).concat({ thread_key: `card:${w.card}` });
  await page.route(`${supabaseUrl()}/rest/v1/rpc/my_chats*`, (r) => json(r, chats.map((c, i) => ({ scope: 'game', game_id: GAME, thread_key: c.thread_key, follow: 'self', posted: true, last_read_id: 899999, unread: 0, last_id: 800004 - i, last_at: new Date(Date.now() - i * 3600000).toISOString() }))));
  await page.goto('/builders');
  await openHome(page);
  const mine = home(page).locator('[data-your-chat]'), busy = home(page).locator('[data-busy-chat]');
  // Five of the seven, then the rest on a tap.
  await expect(mine).toHaveCount(5);
  for (const name of ['All', 'Unread', 'Tagged']) await expect(home(page).getByRole('button', { name, exact: true })).toBeVisible();
  await expect(mine.first()).toContainText('Busy post 4');
  await expect(busy.first()).toContainText('Busy post 5');
  await expect(busy.filter({ hasText: /Busy post [34]/ })).toHaveCount(0);
  await expect(busy.nth(1)).toContainText('Busy post 2');
  await expect(busy.first().locator('[data-live-dot]')).toHaveCount(1);
  await expect(busy.nth(1).locator('[data-live-dot]')).toHaveCount(0);
  await expect(home(page)).not.toContainText('Jump in anywhere.');
  expect((await mine.first().boundingBox())!.y).toBeLessThan((await busy.first().boundingBox())!.y);
  // One scroller, and no more than one screen of scrolling.
  const over = await home(page).evaluate((el) => [...el.querySelectorAll('*')].filter((x) => getComputedStyle(x).overflowY === 'auto').map((x) => x.scrollHeight - x.clientHeight));
  expect(over).toHaveLength(1);
  if (phone()) expect(over[0]).toBeLessThan(page.viewportSize()!.height);
  await page.waitForTimeout(300);
  await shoot(page, 'ways-home');
  await home(page).getByRole('button', { name: 'Show all 7' }).click();
  await expect(mine).toHaveCount(7);
  await busy.first().click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=post:840050`));
  await expect(home(page)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/builders$/);
  expect(errors).toEqual([]);
});

test('with no chats, what is busy leads', async ({ page }) => {
  const errors = watch(page);
  await calm(page);
  await start(page, busier);
  await page.goto('/builders');
  await openHome(page);
  await expect(home(page)).toContainText('Jump in anywhere.');
  await expect(home(page)).toContainText('No chats yet.');
  const at = (name: string) => home(page).getByRole('region', { name, exact: true }).boundingBox();
  expect((await at('Busy now'))!.y).toBeLessThan((await at('Your chats'))!.y);
  await expect(home(page).locator('[data-busy-chat]')).toHaveCount(5);
  await page.waitForTimeout(300);
  await shoot(page, 'ways-home-none');
  expect(errors).toEqual([]);
});

test('the chat home over the site forum: both lists live on one page', async ({ page }) => {
  const errors = watch(page);
  await calm(page);
  await start(page, busier);
  await page.goto('/forum');
  await expect(page.getByRole('region', { name: 'Rising' })).toContainText('Busy post 5');
  await openHome(page);
  await expect(home(page).locator('[data-busy-chat]').first()).toContainText('Busy post 5');
  expect(errors).toEqual([]);
});

test('an entry with messages has the bubble and its number beside a wordless pencil, and it opens the chat', async ({ page }) => {
  const errors = watch(page);
  await calm(page, seen);
  await start(page);
  await page.goto(UNIT);
  const talk = card(page).getByRole('button', { name: 'Discussion (1)' }), fix = card(page).getByRole('link', { name: 'Fix', exact: true });
  await expect(talk).toHaveText('1');
  await expect(fix).toHaveText('');
  await expect(fix.locator('svg')).toBeVisible();
  // Side by side, on one line, apart. Measured in one go: the card is still sliding in.
  const [t, f] = await card(page).evaluate((el) => ['[data-ghost-talk]', '[data-tool="fix"]'].map((q) => { const { x, y, width, height } = el.querySelector(q)!.getBoundingClientRect(); return { x, y, width, height }; }));
  expect(Math.abs(t.y + t.height / 2 - f.y - f.height / 2)).toBeLessThan(2);
  expect(f.x - t.x - t.width).toBeGreaterThanOrEqual(2);
  expect(f.x - t.x - t.width).toBeLessThan(24);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  if (!phone()) {
    // What loads above the card pushes it down a moment later, out from under the mouse, which closes the tip: point again.
    await expect(async () => {
      await page.mouse.move(0, 0);
      await fix.hover();
      await expect(page.getByRole('tooltip')).toContainText('Fix', { timeout: 1500 });
    }).toPass();
    await page.mouse.move(0, 0);
  }
  await corner(page);
  await shoot(page, 'ways-entry');
  await talk.click();
  await sheetSays(page, 'Eshmel', 'Is her chapter 3 line right?');
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Discussion: Eshmel' })).toHaveCount(0);
  await expect(page).toHaveURL(/e=units\.eshmel/);
  expect(errors).toEqual([]);
});

test('an entry with none has a quiet bubble with no number: one tap starts a chat, and so does holding the card', async ({ page }) => {
  const errors = watch(page);
  await calm(page, seen);
  await start(page, (w) => { w.rows = w.rows.filter((r) => !r.thread_key?.startsWith('card:')); });
  const counted = page.waitForResponse((r) => r.url().includes('/chat_messages') && r.url().includes('thread_key.in'));
  await page.goto(UNIT);
  await counted;
  // The page opens on the first character until it has read the address.
  await expect(card(page).getByRole('heading', { level: 2 }).first()).toHaveText('Eshmel');
  await expect(card(page).getByRole('link', { name: 'Fix', exact: true })).toBeVisible();
  const quiet = card(page).getByRole('button', { name: 'Start a chat', exact: true });
  await expect(quiet).toHaveText('');
  await expect(quiet).toHaveAttribute('data-quiet', '');
  await expect(page.locator('[data-block-talk]').first()).toHaveAccessibleName(/^Start a chat about /);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await corner(page);
  await shoot(page, 'ways-quiet');
  await quiet.click();
  await sheetSays(page, 'Eshmel', 'Start the thread');
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Discussion: Eshmel' })).toHaveCount(0);
  await hold(page, card(page).getByRole('heading', { level: 2 }).first());
  await expect(menu(page).getByRole('button')).toHaveText(['Start a chat', 'Fix', 'Share', 'Report a concern']);
  await shoot(page, 'ways-hold');
  await menu(page).getByRole('button', { name: 'Start a chat' }).click();
  const sheet = await sheetSays(page, 'Eshmel', 'Start the thread');
  await sheet.getByRole('combobox').fill('First here.');
  await sheet.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(sheet).toContainText('First here.');
  await sheet.getByRole('button', { name: 'Close discussion' }).click();
  await expect(card(page).getByRole('button', { name: 'Discussion (1)' })).toBeVisible();
  // The menu's Fix is the pencil.
  await hold(page, card(page).getByRole('heading', { level: 2 }).first());
  await menu(page).getByRole('button', { name: 'Fix' }).click();
  await expect(page.locator('[data-card-editor]')).toBeVisible();
  expect(errors).toEqual([]);
});

test("a Block's chat: its bubble in the header, and holding its name starts one", async ({ page }) => {
  const errors = watch(page);
  await calm(page, seen);
  await start(page, (w) => { w.rows.push(message(840100, 'Could this sort by house?', 1, { thread_key: 'block:units' }), message(840101, 'Seconded.', 1, { thread_key: 'block:units', author_id: KESTREL })); });
  await page.goto(`/g/${GAME}/units`);
  const talk = page.locator('[data-block-talk]').first();
  await expect(talk).toHaveText('2');
  await shoot(page, 'ways-block');
  await talk.click();
  const title = (await talk.getAttribute('aria-label'))!.replace(/ discussion.*/, '');
  await sheetSays(page, title, 'Could this sort by house?');
  await page.goBack();
  await hold(page, page.locator('#units [data-block-head] h2'));
  await expect(menu(page).getByRole('button')).toHaveText(['Discussion (2)', 'Add', 'Share']);
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the quiet bubble shows clearly in every skin, on an entry and a Block', async ({ page }) => {
  await calm(page, seen);
  await start(page, (w) => { w.rows = w.rows.filter((r) => !r.thread_key?.startsWith('card:')); });
  for (const skin of ['plain', 'pixel', 'fantasy']) {
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [skinKey(GAME), JSON.stringify(skin)]);
    await page.goto(UNIT);
    if (skin !== 'plain') await expect(page.locator(`[data-skin="${skin}"]`).first()).toBeAttached();
    const quiet = card(page).getByRole('button', { name: 'Start a chat', exact: true });
    // The page opens on the first character until it has read the address.
    await expect(card(page).getByRole('heading', { level: 2 }).first()).toHaveText('Eshmel');
    await expect(quiet).toBeVisible();
    // An outline: nothing inside, and a line that shows.
    const look = await quiet.evaluate((el) => { const p = getComputedStyle([...el.querySelectorAll('path')].find((x) => getComputedStyle(x).display !== 'none')!); return [p.fill, p.stroke, p.strokeWidth]; });
    expect(look[0], skin).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    expect(look[1], skin).not.toMatch(/none|rgba\(0, 0, 0, 0\)/);
    await corner(page);
    await shoot(page, `ways-quiet-${skin}`);
  }
});

test('the bubble and the pencil look different side by side in every skin', async ({ page }) => {
  await calm(page, seen);
  await start(page);
  for (const skin of ['plain', 'pixel', 'fantasy']) {
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [skinKey(GAME), JSON.stringify(skin)]);
    await page.goto(UNIT);
    if (skin !== 'plain') await expect(page.locator(`[data-skin="${skin}"]`).first()).toBeAttached();
    await expect(icon(page).first()).toBeVisible();
    const look = await card(page).evaluate((el) => {
      const pencil = el.querySelector('[data-tool="fix"]')!, talk = el.querySelector('[data-ghost-talk]')!;
      const shown = [...talk.querySelectorAll('path')].find((p) => getComputedStyle(p).display !== 'none')!;
      return { pencil: getComputedStyle(pencil).backgroundColor, behind: getComputedStyle(talk).backgroundColor, bubble: getComputedStyle(shown).fill };
    });
    expect(look.behind, skin).toBe('rgba(0, 0, 0, 0)');
    expect(look.bubble, skin).not.toBe(look.pencil);
    await corner(page);
    await shoot(page, `ways-skin-${skin}`);
  }
});

test("the icon's hint: one bounce, twice at most, and never again after a tap", async ({ page }) => {
  await calm(page);
  await start(page);
  const count = () => page.evaluate(() => JSON.parse(localStorage.getItem('village:hints') ?? '{}')['entry-chat']);
  await page.goto(UNIT);
  await icon(page).first().scrollIntoViewIfNeeded();
  await expect(icon(page).first()).toHaveAttribute('data-hint', '');
  await expect(icon(page).first()).not.toHaveAttribute('data-hint', '');
  expect((await count()).shown).toBe(1);
  await icon(page).first().click();
  await sheetSays(page, 'Eshmel', 'Is her chapter 3 line right?');
  await expect.poll(async () => (await count()).done).toBe(true);
  await page.goto(UNIT);
  await icon(page).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(4000);
  expect((await count()).shown).toBe(1);
});

test('after two showings the hint stops by itself', async ({ page }) => {
  await calm(page, { 'entry-chat': { shown: 1, done: false } });
  await start(page);
  const count = () => page.evaluate(() => JSON.parse(localStorage.getItem('village:hints')!)['entry-chat'].shown);
  await page.goto(UNIT);
  await icon(page).first().scrollIntoViewIfNeeded();
  await expect.poll(count).toBe(2);
  await page.reload();
  await icon(page).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(4000);
  expect(await count()).toBe(2);
  await expect(icon(page).first()).not.toHaveAttribute('data-hint', '');
});
