import { test, expect, type Page } from '@playwright/test';
import { GAME, KESTREL, message, stand, world, type World } from './forum-world';
import { skinKey } from '../src/lib/skins';
import { blockMore, blockTool, fakeSignIn, shoot, watch } from './helpers';

// Build 36 (docs/forums.md, "Ways in"): the small bubble on entries and Blocks that
// have a chat, the press-and-hold menu a new one starts from, the wordless pencil, and the icon's hint. Chats are stood in
// (forum-world.ts): Eshmel's has one message, everything else none.
const UNIT = `/g/${GAME}/units?e=units.eshmel`;
const phone = () => test.info().project.name === 'phone';
const card = (page: Page) => page.locator('#units [data-capture]').filter({ has: page.getByRole('heading', { level: 2 }) }).first();
/** An entry's bubble with a number on it. */
const icon = (page: Page) => page.locator('[data-ghost-talk]:not([data-quiet])');
const menu = (page: Page) => page.locator('[data-hold-menu]');
/** Hints that would move something else, already seen. */
const calm = (page: Page, more: object = {}) => page.addInitScript((h) => { if (!localStorage.getItem('village:hints')) localStorage.setItem('village:hints', JSON.stringify(h)); }, { 'chat-bubble': { shown: 1, done: true }, ...more });
const seen = { 'my-play': { shown: 2, done: true }, 'entry-chat': { shown: 2, done: true } };

/** The card's corner in the middle of the screen, still, for a picture. */
const corner = async (page: Page) => { await card(page).locator('[data-ghost-talk]').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(400); };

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
  // The Block's own: in its header on a computer, behind "…" on a phone (Build 63).
  await expect(page.locator('[data-block-talk]').first()).toHaveAttribute('aria-label', /^Start a chat about /);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await corner(page);
  await shoot(page, 'ways-quiet');
  await quiet.click();
  await sheetSays(page, 'Eshmel', 'Start the thread');
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Discussion: Eshmel' })).toHaveCount(0);
  await hold(page, card(page).getByRole('heading', { level: 2 }).first());
  await expect(menu(page).getByRole('switch')).toHaveText(['I have it']);
  await expect(menu(page).getByRole('button')).toHaveText([/^In my party/, 'Use with…', 'Start a chat', 'Fix', 'Share', 'Report a concern']);
  await shoot(page, 'ways-hold');
  await menu(page).getByRole('button', { name: 'Start a chat' }).click();
  const sheet = await sheetSays(page, 'Eshmel', 'Start the thread');
  await sheet.getByRole('combobox').fill('First here.');
  await sheet.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(sheet).toContainText('First here.');
  await sheet.getByRole('button', { name: 'Close discussion' }).click();
  await expect(card(page).getByRole('button', { name: 'Discussion (1)' })).toBeVisible();
  // My play's rows are on top (Build 73), the card's own under them. The menu's Fix is the pencil.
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
  // In the header on a computer; on a phone its number is on the "…" and its row is inside (Build 63).
  const talk = page.locator('[data-block-talk]').first(), more = blockMore(page, 'units'), phone = (page.viewportSize()?.width ?? 1280) < 640;
  if (phone) await expect(more.locator('xpath=..').locator('[data-more-count]')).toHaveText('2');
  else await expect(talk).toHaveText('2');
  await shoot(page, 'ways-block');
  await blockTool(page, 'units', 'Chat');
  const title = (await talk.getAttribute('aria-label'))!.replace(/ discussion.*/, '');
  await sheetSays(page, title, 'Could this sort by house?');
  await page.goBack();
  // On a phone with several Blocks its name is its tab (Build 71).
  const tab = page.locator('[data-chip="units"]:visible');
  await hold(page, phone && await tab.count() ? tab : page.locator('#units [data-block-head] h2'));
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
