import { test, expect, type Browser, type Page } from '@playwright/test';
import { GAME, KESTREL, ME, message, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';
import { LiveLine } from './live-line';
import { SIGNALS } from '../src/lib/live-signals';

// Build 35 (docs/forums.md, "Alive"): here now, live dots, typing, and the colors of names. The live line is stood in
// (live-line.ts), so none of this shows to anyone on the real site.
const WREN = '55555555-5555-4555-8555-555555555555', ROBIN = '66666666-6666-4666-8666-666666666666';
const FORUM = `/g/${GAME}/forum`, CHAT = `${FORUM}?chat=post:800001`;
const here = (page: Page) => page.locator('[data-here-now]:visible');
const row = (page: Page, id: number) => page.locator(`[data-chat-row="post:${id}"]:visible`);
const typing = (page: Page) => page.locator('.typing-line[data-typing]:visible');

/** Another person's browser, of the same shape. */
async function second(browser: Browser, page: Page, w: World, line: LiveLine) {
  const context = await browser.newContext({ viewport: page.viewportSize(), baseURL: test.info().project.use.baseURL });
  const other = await context.newPage();
  await line.serve(other);
  await stand(other, w);
  // The one signed in is a newcomer to them.
  await other.route(`${supabaseUrl()}/rest/v1/profiles*`, (r) => json(r, { id: ME, username: 'newcomer', display_name: 'DekuNutDealer' }));
  return other;
}

test('here now shows at three, in the forum and its chats together, and goes at two', async ({ page, browser }) => {
  const errors = watch(page), w = await world(), line = new LiveLine();
  await page.clock.install();
  // Signed out, a game's list holds no line (below).
  await fakeSignIn(page, 30);
  await line.serve(page);
  await stand(page, w);
  await page.goto(FORUM);
  await expect.poll(() => line.topics().filter((t) => t.startsWith('here:'))).toEqual([`here:${GAME}`]);
  line.arrive(GAME, 'someone');
  await page.waitForTimeout(400);
  await expect(here(page), 'never "2 here now"').toHaveCount(0);
  // The third reads a chat of the same forum, on the same line.
  const other = await second(browser, page, w, line);
  await other.goto(CHAT);
  await expect(other.locator('#msg-800001')).toBeVisible();
  await expect(here(page)).toHaveText('3 here now');
  expect(line.topics().filter((t) => t.startsWith('here:'))).toEqual([`here:${GAME}`, `here:${GAME}`]);
  await page.waitForTimeout(400);
  await shoot(page, 'forum-here-now');
  // They leave: still counted for two minutes, then not.
  await other.context().close();
  await page.waitForTimeout(400);
  await expect(here(page)).toHaveText('3 here now');
  await page.clock.fastForward(121_000);
  await expect(here(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

// Build 91, slice 1 (docs/database-use.md, "Signed out").
const show = (page: Page, state: string) => page.evaluate((s) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
  document.dispatchEvent(new Event('visibilitychange'));
}, state);
const eshmel = (w: World) => `card:${w.card}`;

test('signed out, a game’s list holds no line, a chat opened from it is live, and back at the list there is none again', async ({ page }) => {
  const errors = watch(page), w = await world(), line = new LiveLine();
  await line.serve(page);
  await stand(page, w);
  for (const who of ['a', 'b', 'c']) line.arrive(GAME, who);
  await page.goto(FORUM);
  await expect(row(page, 800001)).toBeVisible();
  await page.waitForTimeout(1500);
  expect(line.topics()).toEqual([]);
  // A post's chat: its own lines and who's here, not the list's.
  await row(page, 800001).getByRole('link').click();
  await expect(page.locator('#msg-800002')).toBeVisible();
  await expect.poll(() => line.topics().some((t) => t.startsWith('chat:') && t.endsWith(':post:800001'))).toBe(true);
  await expect.poll(() => line.topics()).toContain(`here:${GAME}`);
  const said = message(800051, 'Said while you read.', 0, { thread_key: 'post:800001' });
  w.rows.push(said);
  line.say(said);
  await expect(page.locator('#msg-800051')).toBeVisible();
  expect(line.topics().filter((t) => t.startsWith('forum:') || t.startsWith('workshop:'))).toEqual([]);
  await page.goBack();
  await expect(row(page, 800001)).toBeVisible();
  await expect(here(page), 'not for the moment its line is still up').toHaveCount(0);
  await expect.poll(() => line.topics()).toEqual([]);
  // An entry's chat is the Workshop's: that line.
  const card = page.locator(`[data-chat-row="${eshmel(w)}"]:visible`), missed = message(800052, 'Said before you opened it.', 0, { thread_key: eshmel(w) });
  await expect(card).toBeVisible();
  w.rows.push(missed);
  await page.evaluate((to) => { const a = document.querySelector<HTMLAnchorElement>(`[data-chat-row="${to}"] a[href*="chat="]`); a!.click(); }, eshmel(w));
  await expect(page.locator('[data-open-chat]:visible')).toBeVisible();
  await expect(page.locator('#msg-800052:visible'), 'what the list missed').toBeVisible();
  await expect.poll(() => line.topics()).toContain(`workshop:${GAME}`);
  await page.waitForTimeout(300);
  line.say(message(800053, 'And this just now.', 0, { thread_key: eshmel(w) }));
  await expect(page.locator('#msg-800053:visible')).toBeVisible();
  await page.goBack();
  await expect(card).toContainText('And this just now.');
  await expect.poll(() => line.topics()).toEqual([]);
  expect(errors).toEqual([]);
});

test('signed out, a game’s list is read again on coming back to it after a minute, and nothing is asked before', async ({ page }) => {
  const errors = watch(page), w = await world(), line = new LiveLine();
  await page.clock.install();
  await line.serve(page);
  await stand(page, w);
  await page.goto(FORUM);
  await expect(row(page, 800001)).toBeVisible();
  await page.clock.runFor(3000);
  await page.waitForTimeout(500);
  const asked: string[] = [];
  page.on('request', (r) => { if (/rest\/v1\/(rpc\/forum_list|chat_messages|drafts)/.test(r.url())) asked.push(r.url()); });
  w.rows.push(message(800054, 'Said while you were away.', 0, { thread_key: 'post:800001' }), message(800055, 'On her card, too.', 0, { thread_key: eshmel(w) }));
  await show(page, 'hidden'); await show(page, 'visible');
  await page.waitForTimeout(500);
  expect(asked, 'a glance away').toEqual([]);
  await show(page, 'hidden');
  await page.clock.runFor(61_000);
  expect(asked, 'nobody is reading').toEqual([]);
  await show(page, 'visible');
  await expect(row(page, 800001)).toContainText('2 replies');
  await expect(page.locator(`[data-chat-row="${eshmel(w)}"]:visible`)).toContainText('On her card, too.');
  // A chat left open longer than that: the list behind it is read again when it's back.
  await row(page, 800001).getByRole('link').click();
  await expect(page.locator('#msg-800054')).toBeVisible();
  await page.clock.runFor(61_000);
  w.rows.push(message(800056, 'And once more.', 0, { thread_key: 'post:800001' }));
  await page.goBack();
  await expect(row(page, 800001)).toContainText('3 replies');
  expect(line.topics().filter((t) => t.startsWith('forum:') || t.startsWith('workshop:'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('signed out, no chat of a game’s list is read until it’s pointed at; signing in makes the list live', async ({ page }) => {
  const w = await world(), line = new LiveLine();
  await line.serve(page);
  await stand(page, w);
  const ahead: string[] = [];
  page.on('request', (r) => { const u = decodeURIComponent(r.url()); if (u.includes('/chat_messages') && u.includes('thread_key=in.')) ahead.push(u); });
  await page.goto(FORUM);
  await expect(row(page, 800001)).toBeVisible();
  await page.waitForTimeout(2000);
  expect(ahead).toEqual([]);
  await row(page, 800001).dispatchEvent('pointerover');
  await expect.poll(() => ahead.length).toBe(1);
  expect(ahead[0]).toContain('post:800001');
  expect(ahead[0]).not.toContain('post:800003');
  // Signed in from another tab: this one looks again as it's come back to.
  await fakeSignIn(page, 30);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  for (const t of ['forum', 'workshop', 'here']) await expect.poll(() => line.topics(), t).toContain(`${t}:${GAME}`);
});

test('a hidden tab leaves, and a program’s browser never joins', async ({ page }) => {
  const line = new LiveLine();
  await line.serve(page);
  await stand(page, await world());
  await page.goto('/forum');
  await expect.poll(() => line.topics()).toContain('here:_site');
  const show = (state: string) => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
  await show('hidden');
  await expect.poll(() => line.topics()).not.toContain('here:_site');
  await show('visible');
  await expect.poll(() => line.topics()).toContain('here:_site');
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => true }));
  await page.goto('/talk');
  await expect.poll(() => line.topics().some((t) => t.startsWith('forum:'))).toBe(true);
  await page.waitForTimeout(500);
  expect(line.topics().filter((t) => t.startsWith('here:'))).toEqual([]);
});

test('a new message gives its post a dot: pulsing for a minute, still until five, then gone', async ({ page }) => {
  const errors = watch(page), w = await world(), line = new LiveLine();
  await page.clock.install();
  await fakeSignIn(page, 30);
  await line.serve(page);
  await stand(page, w);
  await page.goto(FORUM);
  await expect(row(page, 800001)).toBeVisible();
  await expect.poll(() => line.topics()).toContain(`forum:${GAME}`);
  await expect(row(page, 800001).locator('[data-live-dot]')).toHaveCount(0);
  const fresh = message(800050, 'Found it, thank you!', 0, { thread_key: 'post:800001' });
  w.rows.push(fresh);
  line.say(fresh);
  await page.clock.runFor(1000);
  const dot = row(page, 800001).locator('[data-live-dot]');
  await expect(dot).toHaveAttribute('data-live-dot', 'pulse');
  await expect(dot).toHaveCSS('animation-name', 'live-dot');
  await expect(page.locator('[data-live-dot]:visible'), 'only that post').toHaveCount(1);
  for (const who of ['a', 'b', 'c', 'd']) line.arrive(GAME, who);
  await expect(here(page)).toHaveText('5 here now');
  await page.waitForTimeout(400);
  await shoot(page, 'forum-live-dots');
  await page.clock.fastForward(61_000);
  await expect(dot).toHaveAttribute('data-live-dot', 'still');
  await expect(dot).toHaveCSS('animation-name', 'none');
  await page.clock.fastForward(241_000);
  await expect(dot).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Rising has the dot too, and reduced motion keeps every dot still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const w = await world(), line = new LiveLine();
  w.rows.push(message(800050, 'Found it, thank you!', 0, { thread_key: 'post:800001' }));
  await line.serve(page);
  await stand(page, w);
  await page.goto('/forum');
  const dot = page.getByRole('region', { name: 'Rising' }).locator('[data-chat-row="post:800001"] [data-live-dot]');
  await expect(dot).toBeVisible();
  await expect(dot).toHaveCSS('animation-name', 'none');
  await shoot(page, 'forum-rising-dot');
});

test('typing shows in another browser, then clears by itself or on send', async ({ page, browser }) => {
  const errors = watch(page), w = await world(), line = new LiveLine();
  await fakeSignIn(page, 30);
  await line.serve(page);
  await stand(page, w);
  const other = await second(browser, page, w, line), theirs = watch(other);
  await Promise.all([page.goto(CHAT), other.goto(CHAT)]);
  // Its private line for signals, beside the one messages come on.
  const chats = () => line.topics().filter((t) => t.startsWith('signals:') && t.endsWith(':post:800001')).length;
  await expect.poll(chats).toBe(2);
  const box = page.locator('[data-open-chat]:visible').getByRole('combobox', { name: 'Reply' });
  await box.pressSequentially('Behind the third waterfall, left of the statue, up', { delay: 100 });
  await expect(typing(other)).toContainText('DekuNutDealer is typing…');
  await expect(typing(page), 'never your own').toHaveCount(0);
  const last = Date.now();
  await other.waitForTimeout(250);
  await shoot(other, 'chat-typing');
  const said = line.notes.filter((n) => n.event === 'typing' && !n.payload.stop);
  expect(said.length).toBeGreaterThan(1);
  for (let i = 1; i < said.length; i++) expect(said[i].at - said[i - 1].at).toBeGreaterThan(1900);
  expect(said[0].payload, 'who and where, no words').toEqual({ by: ME, in: 'post:800001' });
  // The newest message is still in view above the line, and the line above the box.
  await expect(other.locator('#msg-800002')).toBeInViewport();
  await expect(typing(other)).toHaveCount(0, { timeout: 6000 });
  expect(Date.now() - last).toBeGreaterThan(3000);
  await box.press('End');
  await box.pressSequentially('!!');
  await expect(typing(other)).toHaveCount(1);
  await page.locator('[data-open-chat]:visible').getByRole('button', { name: 'Send', exact: true }).click();
  await expect(typing(other), 'gone at once').toHaveCount(0, { timeout: 1500 });
  expect([...errors, ...theirs]).toEqual([]);
});

test('two typing are counted, another chat’s and made-up names aren’t shown, and visitors never send', async ({ page }) => {
  const w = await world(), line = new LiveLine();
  await line.serve(page);
  await stand(page, w);
  await page.route(`${supabaseUrl()}/rest/v1/profiles*`, (r) => json(r, { id: WREN, username: 'wren', display_name: 'Wren' }));
  await page.goto(CHAT);
  await expect.poll(() => line.topics().some((t) => t.startsWith('signals:') && t.endsWith(':post:800001'))).toBe(true);
  // The line carries whatever anyone sends.
  const tell = (payload: object) => line.relay(':post:800001', payload);
  tell({ by: KESTREL, in: 'post:800003' });
  tell({ by: 'Buy my stuff', in: 'post:800001' });
  tell({ by: '5eed0000-0000-4000-8000-000000000001', in: 'post:800001' });
  await page.waitForTimeout(500);
  await expect(typing(page)).toHaveCount(0);
  tell({ by: KESTREL, in: 'post:800001' });
  await expect(typing(page)).toContainText('Kestrel is typing…');
  tell({ by: WREN, in: 'post:800001' });
  await expect(typing(page)).toContainText('2 people are typing…');
  // Signed out there's no box to type in, so nothing was sent.
  await expect(page.locator('[data-open-chat]:visible').getByRole('combobox')).toHaveCount(0);
  expect(line.notes.filter((n) => n.event === 'typing')).toEqual([]);
});

test('a flood of "read again" signals is one reading, and only the private line is listened to', async ({ page }) => {
  const w = await world(), line = new LiveLine();
  // The page's clock is held still and moved by hand: a slow computer can't run into the next reading's turn.
  await page.clock.install();
  await line.serve(page);
  await stand(page, w);
  await page.route(`${supabaseUrl()}/rest/v1/profiles*`, (r) => json(r, { id: WREN, username: 'wren', display_name: 'Wren' }));
  await page.goto(CHAT);
  const on = (start: string) => line.topics().find((t) => t.startsWith(start) && t.endsWith(':post:800001'));
  await expect.poll(() => Boolean(on('signals:chat:') && on('chat:'))).toBe(true);
  await expect(page.locator('#msg-800001')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  let reads = 0;
  page.on('request', (r) => { if (/rest\/v1\/chat_messages\?/.test(r.url())) reads++; });
  // Signals arrive in the order they're sent, so once a typing note shows, everything sent before it has been heard.
  const heard = async (by: string, says: string) => {
    line.relay(on('signals:')!, { by, in: 'post:800001' });
    await expect(typing(page)).toContainText(says);
  };
  // The open line, where anyone could send one.
  line.relay(on('chat:')!, {}, 'refresh', true);
  await heard(KESTREL, 'Kestrel is typing…');
  await page.clock.runFor(SIGNALS.settleMs + 100);
  await page.waitForTimeout(300);
  expect(reads, 'the open line is ignored').toBe(0);

  const flood = () => { for (let i = 0; i < 30; i++) line.relay(on('signals:')!, {}, 'refresh'); };
  flood();
  await heard(WREN, '2 people are typing…');
  await page.clock.runFor(SIGNALS.settleMs);
  await expect.poll(() => reads, { message: 'the first is acted on' }).toBe(1);
  // More of them, all through the wait: none is acted on before its time.
  for (let gone = 0; gone < SIGNALS.refreshMs - 200; gone += 600) { flood(); await page.clock.runFor(600); }
  await page.waitForTimeout(300);
  expect(reads, 'the rest wait their turn').toBe(1);
  await page.clock.runFor(400);
  await expect.poll(() => reads, { message: 'the last one still counts' }).toBe(2);
});

for (const look of ['clean', 'pixel', 'fantasy']) {
  test(`a moderator's and a builder's names have their colors (${look})`, async ({ page }) => {
    const errors = watch(page), w = await world(), line = new LiveLine();
    const people: Record<string, string> = { [KESTREL]: 'Kestrel', [WREN]: 'Wren', [ROBIN]: 'Robin' };
    w.rows.push(message(800051, 'I checked it too.', 2, { thread_key: 'post:800001', author_id: WREN }), message(800052, 'Same here.', 1, { thread_key: 'post:800001', author_id: ROBIN }));
    await fakeSignIn(page, 30);
    await line.serve(page);
    await stand(page, w, (id) => (people[id] ? { id, username: people[id].toLowerCase(), display_name: people[id] } : null));
    await page.addInitScript(([g, s]) => localStorage.setItem(`village:${g}:skin`, JSON.stringify(s)), [GAME, look]);
    await page.route('**/api/builders', (r) => json(r, {}));
    // Kestrel moderates this game, Wren built one entry in it, Robin only elsewhere.
    await page.route('**/api/highlights', (r) => json(r, { [KESTREL]: { [GAME]: [2, 0, 0, 0, 1] }, [WREN]: { [GAME]: [1, 0, 0, 0] }, [ROBIN]: { 'ocarina-of-time': [9, 0, 0, 0] } }));
    await page.goto(CHAT);
    const name = (id: number) => page.locator(`#msg-${id} .chat-name`);
    const [mod, builder] = { clean: ['rgb(124, 75, 192)', 'rgb(12, 116, 120)'], pixel: ['rgb(139, 47, 107)', 'rgb(58, 107, 31)'], fantasy: ['rgb(163, 48, 106)', 'rgb(23, 112, 106)'] }[look]!;
    await expect(name(800001)).toHaveCSS('color', mod);
    await expect(name(800051)).toHaveCSS('color', builder);
    await expect(name(800052)).toHaveCSS('color', 'rgb(21, 23, 28)');
    await shoot(page, `chat-names-${look}`);
    await page.locator('#msg-800051 [data-avatar]').click();
    await expect(page.locator('[data-avatar-card] .chat-name')).toHaveCSS('color', builder);
    expect(errors).toEqual([]);
  });
}
