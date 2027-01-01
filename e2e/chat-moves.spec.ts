import { test, expect, type Page } from '@playwright/test';
import { GAME, message, NAME, stand, world, type World } from './forum-world';
import { fakeSignIn, shoot, watch } from './helpers';
import { aheadTo, backTo } from './where';

// Build 28 (docs/forums.md, "Moving between chats"): every jump between chats is a step in the history that returns to
// the exact message; the chat header's swipe and its faint labels; and the hint that shows it. Touches are the browser's
// own (sent through its debugger), so what the page may and may not claim is real.
const SITE = '/forum?chat=post:800005';
const POST = 'What are you playing this week?';
/** The line a swipe is for: the header's strip, or in a sheet over the page the chat's own. */
const head = (page: Page) => page.locator('[data-chat-header].ch:visible, [data-page-line]:visible').last();
const back = backTo, ahead = aheadTo;
const thread = (page: Page, title: string) => page.getByRole('region', { name: `Thread: ${title}` });

/** The site post with a long talk and, in the middle of it, a link to Eshmel's own long chat. */
async function talk(page: Page, baseURL: string, signedIn = true): Promise<World> {
  const w = await world(), site = new URL(baseURL).origin;
  for (let i = 0; i < 40; i++) {
    w.rows.push(message(810000 + i, i === 20 ? `Have a look: ${site}/g/${GAME}/forum?msg=800004` : `Site line ${i}.`, 7 - i / 10, { scope: 'site', game_id: null, thread_key: 'post:800005' }));
    w.rows.push(message(820000 + i, `Eshmel line ${i}.`, 2 - i / 30, { thread_key: `card:${w.card}` }));
  }
  if (signedIn) await fakeSignIn(page, 30);
  await stand(page, w);
  return w;
}
/** Where a message sits in its chat's list (the header over it is a line taller once there's a way forward). */
const topOf = (page: Page, id: number) => page.locator(`#msg-${id}`).evaluate((el) => el.getBoundingClientRect().top - el.closest('ul')!.getBoundingClientRect().top);
/** Scrolls the open chat so the linked message is in view, and says where it sits. */
async function toTheLink(page: Page) {
  await expect(page.locator('#msg-810039')).toBeVisible();
  const card = page.locator('#msg-810020 [data-link-card="message"]');
  await page.locator('#msg-810020').evaluate((el) => { const l = el.closest('ul')!; l.scrollTop += el.getBoundingClientRect().top - l.getBoundingClientRect().top - 90; });
  await expect(card).toBeVisible();
  await page.waitForTimeout(200);
  return { card, top: await topOf(page, 810020) };
}
/** From the site chat to Eshmel's, by the link in it. Where the link sat. */
async function jump(page: Page) {
  const { card, top } = await toTheLink(page);
  await card.click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=card:`));
  await expect(thread(page, 'Eshmel')).toBeVisible();
  await expect(back(page)).toHaveAccessibleName(`Back to ${POST}`);
  return top;
}
const atTheLink = async (page: Page, top: number) => {
  await expect(page).toHaveURL(/\/forum\?chat=post:800005$/);
  await expect.poll(async () => Math.abs(await topOf(page, 810020) - top), { message: 'back at the exact spot' }).toBeLessThanOrEqual(2);
};

/** A finger on the screen, from a point along a line, over `ms`. `hold`: stays down (lift it with the function returned). */
async function swipe(page: Page, from: { x: number; y: number }, dx: number, { dy = 0, ms = 160, hold = false } = {}) {
  const cdp = await page.context().newCDPSession(page), steps = 8;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', i: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps }] });
  await send('touchStart', 0);
  for (let i = 1; i <= steps; i++) { await page.waitForTimeout(ms / steps); await send('touchMove', i); }
  const lift = () => send('touchEnd', steps);
  if (!hold) await lift();
  return lift;
}
/** A spot in the header: on its path, away from the screen's edges. */
const onHeader = async (page: Page, x = 190) => { const b = (await head(page).boundingBox())!; return { x, y: b.y + b.height - 14 }; };

test('site chat, entry chat and back: the exact message, with the words in the box kept', async ({ page, baseURL }) => {
  const errors = watch(page);
  await talk(page, baseURL!);
  await page.goto(SITE);
  await expect(back(page)).toHaveCount(0);
  await toTheLink(page);
  await page.getByRole('combobox', { name: 'Reply' }).fill('Half a thought about ');
  const top = await jump(page);
  await page.getByRole('combobox', { name: 'Message about Eshmel' }).fill('And one here');
  // The browser's own Back, as a phone's edge swipe does.
  await page.goBack();
  await atTheLink(page, top);
  await expect(page.getByRole('combobox', { name: 'Reply' })).toHaveValue('Half a thought about ');
  await expect(ahead(page)).toHaveAccessibleName('Forward to Eshmel');
  await page.goForward();
  await expect(page.getByRole('combobox', { name: 'Message about Eshmel' })).toHaveValue('And one here');
  // The label does the same; a refresh too.
  await back(page).click();
  await atTheLink(page, top);
  await page.reload();
  await atTheLink(page, top);
  await expect(page.getByRole('combobox', { name: 'Reply' })).toHaveValue('Half a thought about ');
  // Sent words don't come back.
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Reply' })).toHaveValue('');
  await page.reload();
  await expect(page.locator('#msg-810020')).toBeAttached();
  await expect(page.getByRole('combobox', { name: 'Reply' })).toHaveValue('');
  expect(errors).toEqual([]);
});

test('a page opened from a chat closes first, then the chat before it; the header goes one stop at a time', async ({ page, baseURL }) => {
  const errors = watch(page);
  await talk(page, baseURL!);
  await page.goto(SITE);
  const top = await jump(page);
  await page.locator('[id^="msg-82"]').getByRole('button', { name: 'Kestrel', exact: true }).first().click();
  await page.locator('[data-avatar-card]').click();
  await expect(page).toHaveURL(/\/u\/kestrel_fw/);
  await page.goBack();
  await expect(thread(page, 'Eshmel')).toBeVisible();
  // On through the entry in the app to its chat's sheet: the header there goes back to the entry first, a stop of its own.
  await page.getByRole('region', { name: 'About: Eshmel' }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/units/);
  await page.locator('[data-ghost-talk]').first().click();
  const sheet = page.getByRole('dialog', { name: 'Discussion: Eshmel' });
  await expect(sheet.getByRole('button', { name: 'Back to Units' })).toBeVisible();
  // To the game's forum from the sheet, and Back opens the sheet again.
  await sheet.getByRole('navigation', { name: 'Where this is' }).getByRole('link', { name: NAME }).click();
  await expect(page.getByRole('list', { name: 'Chats' })).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Back to Units' }).click();
  await expect(sheet).toHaveCount(0);
  // The entry's card is what the link opened (Build 85); closed, its Page's header still goes back to the chat.
  await page.getByRole('dialog', { name: 'Eshmel', exact: true }).getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const line = page.locator('[data-page-line]:visible');
  await line.getByRole('button', { name: 'Back to Eshmel' }).click();
  await expect(thread(page, 'Eshmel')).toBeVisible();
  await back(page).click();
  await atTheLink(page, top);
  expect(errors).toEqual([]);
});

test('the arrow on a profile returns to the exact message too, and Back closes a picture before its chat', async ({ page, baseURL }) => {
  const errors = watch(page), w = await talk(page, baseURL!);
  w.rows.find((r) => r.id === 820010)!.attachments = [{ path: 'fortunes-weave/x/a.png', w: 64, h: 64 }];
  await page.route('**/storage/v1/object/**', (r) => r.fulfill({ path: 'src/app/icon.png' }));
  await page.goto(`/g/${GAME}/forum?chat=card:${w.card}`);
  await expect(page.locator('#msg-820039')).toBeVisible();
  const picture = page.locator('#msg-820010').getByRole('button', { name: /Open the picture/ });
  await page.locator('#msg-820010').evaluate((el) => { const l = el.closest('ul')!; l.scrollTop += el.getBoundingClientRect().top - l.getBoundingClientRect().top - 40; });
  await page.waitForTimeout(200);
  const top = await topOf(page, 820010), stays = () => expect.poll(async () => Math.abs(await topOf(page, 820010) - top)).toBeLessThanOrEqual(2);
  await picture.click();
  const box = page.getByRole('dialog', { name: /Picture shared by/ });
  await expect(box).toBeVisible();
  await page.goBack();
  await expect(box).toHaveCount(0);
  await expect(page).toHaveURL(/chat=card:/);
  await stays();
  await picture.click();
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(box).toHaveCount(0);
  await page.locator('[id^="msg-820"]').getByRole('button', { name: 'Kestrel', exact: true }).first().evaluate((el: HTMLElement) => el.click());
  await page.locator('[data-avatar-card]').evaluate((el: HTMLElement) => el.click());
  await expect(page).toHaveURL(/\/u\/kestrel_fw/);
  await back(page).click();
  await expect(page).toHaveURL(/chat=card:/);
  await stays();
  expect(errors).toEqual([]);
});

test('from a forum list and back: the same place in the list', async ({ page, baseURL }) => {
  const errors = watch(page), w = await talk(page, baseURL!, false);
  for (let i = 0; i < 25; i++) w.rows.push(message(830000 + i, `Post number ${i}\n\nWords.`, 40 + i, { thread_key: `post:${830000 + i}`, topic_id: 't-game-help' }));
  await page.goto(`/g/${GAME}/forum`);
  const card = page.locator('[data-chat-row="post:830015"]');
  await card.evaluate((el) => window.scrollTo(0, scrollY + el.getBoundingClientRect().top - 220));
  await page.waitForTimeout(200);
  const top = await card.evaluate((el) => el.getBoundingClientRect().top);
  await card.getByRole('link').click();
  await expect(back(page)).toHaveAccessibleName(`Back to ${NAME} forum`);
  await back(page).click();
  await expect(page.getByRole('list', { name: 'Chats' })).toBeVisible();
  await expect.poll(async () => Math.abs(await card.evaluate((el) => el.getBoundingClientRect().top) - top)).toBeLessThanOrEqual(2);
  await expect(ahead(page)).toHaveAccessibleName('Forward to Post number 15');
  expect(errors).toEqual([]);
});

test('threads in the Workshop are steps too', async ({ page, baseURL }) => {
  const errors = watch(page);
  await talk(page, baseURL!);
  await page.goto(`/g/${GAME}/workshop?tab=chat`);
  await page.getByRole('region', { name: 'Chat', exact: true }).getByRole('button', { name: /Eshmel.*replies/ }).click();
  await expect(thread(page, 'Eshmel')).toBeVisible();
  await page.goBack();
  await expect(thread(page, 'Eshmel')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Chat', exact: true })).toBeVisible();
  await page.goForward();
  await expect(thread(page, 'Eshmel')).toBeVisible();
  // On a computer the page's own arrows are the one pair; on a phone the chat is the page.
  await page.getByRole('button', { name: 'Back to Workshop' }).click();
  await expect(thread(page, 'Eshmel')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('an older browser, which does not name its steps, still goes back and forward', async ({ page, baseURL }) => {
  const errors = watch(page);
  await page.addInitScript(() => Object.defineProperty(window, 'navigation', { value: undefined, configurable: true }));
  await talk(page, baseURL!);
  await page.goto(SITE);
  const top = await jump(page);
  await back(page).click();
  await atTheLink(page, top);
  await ahead(page).click();
  await expect(thread(page, 'Eshmel')).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('with a finger', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'phone', 'phones only'); });

  test('a swipe on the header goes back and forward; one on a message, at the edge or too short does not', async ({ page, baseURL }) => {
    const errors = watch(page);
    await talk(page, baseURL!);
    await page.goto(SITE);
    const top = await jump(page), here = page.url();
    const stays = async () => { await page.waitForTimeout(400); expect(page.url()).toBe(here); };
    const m = (await page.locator('[data-chat-list]:visible').boundingBox())!;
    await swipe(page, { x: 120, y: m.y + m.height / 2 }, 160);
    await stays();
    await swipe(page, await onHeader(page, 12), 160); // the phone's own edge
    await stays();
    await swipe(page, await onHeader(page), 30, { ms: 400 });
    await stays();
    await swipe(page, await onHeader(page), -120); // nothing ahead yet
    await stays();
    // Following the finger, the label turns clear.
    const lift = await swipe(page, await onHeader(page, 130), 90, { hold: true });
    expect(await head(page).evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeGreaterThan(4);
    await expect(page.locator('.tip'), 'a swipe over the title is not a tap on it').toHaveCount(0);
    await shoot(page, 'chat-header-swipe');
    await lift();
    await atTheLink(page, top);
    await swipe(page, await onHeader(page, 260), -120);
    await expect(thread(page, 'Eshmel')).toBeVisible();
    await expect(page).toHaveURL(here);
    expect(errors).toEqual([]);
  });

  const hinted = (page: Page) => page.locator('[data-page-line][data-hint]');
  /** Watches the header from now on: how far it moved, and whether the hint showed. */
  const spy = (page: Page) => page.evaluate(() => {
    const seen = { shown: false, moved: 0 };
    (window as unknown as { seen: typeof seen }).seen = seen;
    const look = () => {
      for (const el of document.querySelectorAll<HTMLElement>('[data-page-line]')) {
        if (el.dataset.hint !== undefined) seen.shown = true;
        seen.moved = Math.max(seen.moved, Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41));
      }
      requestAnimationFrame(look);
    };
    look();
  });
  const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: { shown: boolean; moved: number } }).seen);
  const counted = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('village:hints') ?? '{}')['chat-back'] ?? null);

  test('the hint shows after a pause, not on opening, and stops after the first swipe', async ({ page, baseURL }) => {
    const errors = watch(page);
    await talk(page, baseURL!, false);
    await page.goto(SITE);
    await toTheLink(page);
    await page.waitForTimeout(2600);
    expect(await counted(page), 'no chat before this one: no hint').toBeNull();
    await jump(page);
    await shoot(page, 'chat-header-faint');
    await expect(hinted(page)).toHaveCount(0);
    await expect(hinted(page)).toHaveCount(1, { timeout: 6000 });
    // Held at the middle of its motion, whatever the test's own timing.
    expect(await hinted(page).evaluate((el) => {
      for (const a of el.getAnimations({ subtree: true })) { a.pause(); a.currentTime = 700; }
      return new DOMMatrix(getComputedStyle(el).transform).m41;
    })).toBeGreaterThan(4);
    await shoot(page, 'chat-header-nudge');
    await expect(hinted(page)).toHaveCount(0);
    expect(await counted(page)).toEqual({ shown: 1, done: false });
    await swipe(page, await onHeader(page), 120);
    await expect(page).toHaveURL(/chat=post:800005$/);
    expect(await counted(page)).toEqual({ shown: 1, done: true });
    await jump(page);
    await spy(page);
    await page.waitForTimeout(3000);
    expect((await seen(page)).shown).toBe(false);
    expect(errors).toEqual([]);
  });

  test('the hint stops after three showings', async ({ page, baseURL }) => {
    await talk(page, baseURL!, false);
    await page.addInitScript(() => { if (!localStorage.getItem('village:hints')) localStorage.setItem('village:hints', JSON.stringify({ 'chat-back': { shown: 2, done: false } })); });
    await page.goto(SITE);
    await jump(page);
    await expect(hinted(page)).toHaveCount(1, { timeout: 6000 });
    expect(await counted(page)).toEqual({ shown: 3, done: false });
    await page.goBack();
    await jump(page);
    await spy(page);
    await page.waitForTimeout(3000);
    expect((await seen(page)).shown).toBe(false);
  });

  test('reduced motion: the label shows clearly and nothing moves', async ({ page, baseURL }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await talk(page, baseURL!, false);
    await page.goto(SITE);
    await jump(page);
    await spy(page);
    const faint = await back(page).evaluate((el) => getComputedStyle(el).color);
    await expect(hinted(page)).toHaveCount(1, { timeout: 6000 });
    await expect.poll(() => back(page).evaluate((el) => getComputedStyle(el).color)).not.toBe(faint);
    await expect(hinted(page)).toHaveCount(0);
    expect(await seen(page)).toEqual({ shown: true, moved: 0 });
    // Tapping the label counts as having learned it.
    await back(page).tap();
    await expect(page).toHaveURL(/chat=post:800005$/);
    expect((await counted(page)).done).toBe(true);
  });
});

test('a refresh draws the header with room for the way back: the path never moves under a press', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  // Where the path's second part sits, in every frame from the first.
  await page.addInitScript(() => {
    const seen: string[] = (window as unknown as { seen: string[] }).seen = [];
    const look = () => {
      const a = document.querySelector('.top-bar .game-name'), r = a?.getBoundingClientRect();
      const at = r?.width ? `${Math.round(r.x)},${Math.round(r.y + scrollY)}` : null;
      if (at && seen.at(-1) !== at) seen.push(at);
      requestAnimationFrame(look);
    };
    look();
  });
  const chat = w.rows.find((r) => r.thread_key?.startsWith('post:') && r.game_id === GAME)!.thread_key;
  await page.goto(`/g/${GAME}/forum`);
  await expect(page.getByRole('list', { name: 'Chats' })).toBeVisible();
  for (const step of [() => page.goto(`/g/${GAME}/forum?chat=${chat}`), () => page.reload()]) {
    await step();
    await expect(page.getByRole('button', { name: /^Back to / })).toBeVisible();
    await page.waitForTimeout(500);
    // On a phone "Forums" folds into "…" as the title arrives, so the name moves up to it, once. A press then is held (chat-fast).
    const spots = (await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).length;
    if (test.info().project.name === 'phone') expect(spots).toBeLessThanOrEqual(2);
    else expect(spots).toBe(1);
  }
  expect(errors).toEqual([]);
});
