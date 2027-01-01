import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test, expect, type Page } from '@playwright/test';
import { GAME, ME, message, NAME, post, stand, world, type World } from './forum-world';
import { LiveLine } from './live-line';
import { bubble, inSite, mark, open, panel, reach, says, wayIn } from './reach-world';
import { aheadTo, backTo, follow, header, toForum, wherePath } from './where';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 62 (docs/forums.md, "The forum home"): the front door to every chat. Yours, Busy now and the forums, the ways in, the way
// up from everywhere, and the switcher under a forum's name. Chats are stood in (reach-world.ts).
const OTHER = 'ocarina-of-time', HOME = `/g/${GAME}/forums`, POST = `/g/${GAME}/forum?chat=post:800001`, TITLE = 'Where do I find the second key?';
const phone = () => test.info().project.name === 'phone';
const mine = (page: Page) => panel(page).locator('[data-your-chat]');
const busy = (page: Page) => panel(page).locator('[data-busy-chat]');
const starters = (page: Page) => panel(page).locator('[data-starter]');
const forums = (page: Page) => panel(page).locator('[data-forum-row]').evaluateAll((l) => l.map((x) => x.getAttribute('data-forum-row')));
const switcher = (page: Page) => page.getByRole('dialog', { name: 'Switch forums' });
const y = (page: Page) => page.evaluate(() => Math.round(scrollY));
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const gamesOf = (page: Page, games: string[]) => page.addInitScript((g) => localStorage.setItem('village:recent-games', JSON.stringify(g)), games);
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('village:hints', JSON.stringify({ 'chat-bubble': { shown: 1, done: true }, 'chat-back': { shown: 9, done: true } }))));

/** Six posts in the game, each busier than the last, one in the other game, and answers in the site's and Village talk. */
const busier = (w: World) => {
  for (let i = 0; i < 6; i++) {
    w.rows.push(post(840000 + i * 10, `Busy post ${i}`, 'Words.', 5, 'help'));
    for (let n = 0; n <= i; n++) w.rows.push(message(840001 + i * 10 + n, `Reply ${n}`, n === i && i === 5 ? 0 : 2, { thread_key: `post:${840000 + i * 10}` }));
  }
};
/** Nobody has said a thing for a week. */
const quiet = (w: World) => { for (const r of w.rows) r.created_at = new Date(Date.parse(r.created_at) - 21 * 86400000).toISOString(); };
const pins = (page: Page, list: [number, string, string | null, string][]) => page.route(`${supabaseUrl()}/rest/v1/pinned_posts*`, (r) => json(r, r.request().url().includes('scope=eq.') ? [] : list.map(([id, scope, game_id, title]) => ({ message_id: id, scope, game_id, message: { body: `${title}\n\nWords.`, removed_at: null, topic: { key: 'help', name: 'Help' } } }))));

test('the bubble and the Forum button open the forum home, a page of its own that Back leaves', async ({ page }) => {
  const errors = watch(page);
  await reach(page);
  await page.goto('/builders');
  await expect(bubble(page)).toHaveAttribute('href', '/forums');
  await open(page);
  await expect(page).toHaveURL(/\/forums$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await wherePath(page, ['Village', 'Forums']);
  await page.goBack();
  await expect(page).toHaveURL(/\/builders$/);
  // In a game: the Forum tab along the bottom, or the Forum link beside its Pages. On a computer the bubble too.
  await page.goto(`/g/${GAME}/units`);
  const button = phone() ? wayIn(page) : page.getByRole('link', { name: 'Forum', exact: true });
  await expect(button).toHaveAttribute('href', HOME);
  if (!phone()) await expect(bubble(page)).toHaveAttribute('href', HOME);
  await expect(async () => { await button.click({ timeout: 1000 }); await expect(panel(page)).toBeVisible({ timeout: 3000 }); }).toPass();
  await expect(page).toHaveURL(new RegExp(`${HOME}$`));
  // This game's forum is one tap in.
  await panel(page).locator('[data-forum-row]').first().click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  expect(errors).toEqual([]);
});

test('Yours: a chat that tags you is first, then what is new; the chips narrow it', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  // The tag is the oldest of the three.
  says(w, message(820000, `<@${ME}> see this?`, 5, { scope: 'talk', game_id: null, thread_key: 'post:800006' }), 'tag');
  says(w, inSite(820001, 'Hades, again.', 1));
  w.marks.push(mark('post:800005', { follow: 'self' }), mark('post:800001', { scope: 'game', game_id: GAME, last_read_id: 800002 }));
  await page.goto(HOME);
  await expect(mine(page)).toHaveCount(3);
  await expect(mine(page).nth(0)).toContainText('The map jumps when I zoom');
  await expect(mine(page).nth(0)).toContainText('you were tagged');
  await expect(mine(page).nth(1)).toContainText('What are you playing this week?');
  await expect(mine(page).nth(2)).toContainText(TITLE);
  // Yours leads: over the rest on a phone, at its left on a computer.
  const box = async (name: string) => (await panel(page).getByRole('region', { name, exact: true }).boundingBox())!;
  const [a, b, c] = [await box('Yours'), (await panel(page).locator('[data-busy-now]').boundingBox())!, await box('Forums')];
  if (phone()) { expect(b.y).toBeGreaterThan(a.y + a.height - 1); expect(c.y).toBeGreaterThan(b.y + b.height - 1); }
  else { expect(b.x).toBeGreaterThan(a.x + a.width - 1); expect(Math.abs(b.y - a.y)).toBeLessThan(2); expect(c.x).toBe(b.x); expect(c.y).toBeGreaterThan(b.y + b.height - 1); }
  await fits(page);
  await shoot(page, 'forums-home');
  await panel(page).getByRole('button', { name: /^Unread/ }).click();
  await expect(mine(page)).toHaveCount(2);
  await panel(page).getByRole('button', { name: 'Tagged' }).click();
  await expect(panel(page).locator('[data-tagged]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Busy now: the busiest of every forum with a live dot and who is here, none of them yours already', async ({ page }) => {
  const errors = watch(page), line = new LiveLine();
  await line.serve(page);
  const w = await reach(page);
  busier(w);
  says(w, inSite(850000, 'Hades.', 1));
  w.rows.push({ ...post(850010, 'Water Temple, again', 'Help.', 5, 'help'), game_id: OTHER }, message(850011, 'Boots.', 1, { game_id: OTHER, thread_key: 'post:850010' }));
  w.marks.push(mark('post:840040', { scope: 'game', game_id: GAME, last_read_id: 899999 }));
  await page.goto('/forums');
  await expect(busy(page)).toHaveCount(5);
  await expect(busy(page).first()).toContainText('Busy post 5');
  await expect(busy(page).first().locator('[data-live-dot]')).toHaveCount(1);
  await expect(busy(page).nth(1).locator('[data-live-dot]')).toHaveCount(0);
  await expect(busy(page).filter({ hasText: 'Busy post 4' }), 'it is in Yours').toHaveCount(0);
  await expect.poll(() => line.topics()).toContain(`here:${GAME}`);
  for (const who of ['a', 'b', 'c', 'd']) line.arrive(GAME, who);
  await expect(busy(page).first().locator('[data-here-now]')).toHaveText('4 here now');
  await expect(busy(page).locator('[data-here-now]'), 'once a forum').toHaveCount(1);
  await expect(panel(page).locator(`[data-forum-row="${GAME}"] [data-here-now]`)).toHaveText('4 here now');
  await shoot(page, 'forums-home-busy');
  expect(errors).toEqual([]);
});

test('busy in more than one place: the site forum, Village talk and other games are in it', async ({ page }) => {
  const w = await reach(page);
  says(w, inSite(850000, 'Hades.', 1));
  w.rows.push(message(850001, 'Same here.', 1, { scope: 'talk', game_id: null, thread_key: 'post:800006' }), { ...post(850010, 'Water Temple, again', 'Help.', 5, 'help'), game_id: OTHER }, message(850011, 'Boots.', 1, { game_id: OTHER, thread_key: 'post:850010' }));
  await page.goto('/forums');
  for (const words of ['Village forum › General', 'Village talk › Bugs', 'Ocarina of Time › Help', `${NAME} › Help`]) await expect(busy(page).filter({ hasText: words })).toHaveCount(1);
});

const LONG = 'You have just pulled the sword out of the stone and the whole kingdom is watching you. Where do you go first, who comes along, and what do you leave behind for later?';
test('nothing busy: pinned starters instead, the game you came from first', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  quiet(w);
  await pins(page, [[900001, 'site', null, LONG], [900002, 'game', OTHER, 'Which temple first?'], [900003, 'game', GAME, 'Whose path first?'], [900004, 'game', GAME, 'Who would you never bench?']]);
  await page.goto(HOME);
  await expect(panel(page)).toContainText('Quiet right now.');
  await expect(panel(page).getByRole('heading', { name: 'Start a chat' })).toBeVisible();
  await expect(panel(page).getByRole('heading', { name: 'Busy now' })).toHaveCount(0);
  await expect(busy(page)).toHaveCount(0);
  await expect(starters(page)).toHaveCount(4);
  await expect(starters(page).first()).toContainText('Whose path first?');
  // One of each forum before a second of any.
  await expect(starters(page).last()).toContainText('Who would you never bench?');
  await shoot(page, 'forums-home-quiet');
  // A long title has a second line before it's cut.
  const [long, short] = await Promise.all([LONG, 'Whose path first?'].map((t) => starters(page).filter({ hasText: t }).locator('[data-title]').evaluate((el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))));
  expect([Math.round(long), Math.round(short)]).toEqual([2, 1]);
  await expect(starters(page).first()).toHaveAttribute('href', `/g/${GAME}/forum?chat=post:900003`);
  expect(errors).toEqual([]);
});

test('Forums: the game you came from, your games, Village talk, the site, then the rest', async ({ page }) => {
  await gamesOf(page, [OTHER]);
  await reach(page);
  await page.goto(HOME);
  await expect.poll(() => forums(page)).toEqual([GAME, OTHER, '_talk', '_site']);
  await expect(panel(page).locator('[data-forum-row]').first()).toContainText("This game's forum");
  await expect(panel(page).locator('[data-forum-row="_site"] time')).toHaveCount(1);
  await page.goto(`/g/${OTHER}/forums`);
  await expect.poll(async () => (await forums(page))[0]).toBe(OTHER);
});

test('with no games of your own every other game is under More games', async ({ page }) => {
  await reach(page);
  await page.goto('/forums');
  await expect.poll(async () => (await forums(page)).slice(0, 2)).toEqual(['_talk', '_site']);
  await expect(panel(page).getByRole('list', { name: 'More games' }).locator(`[data-forum-row="${GAME}"]`)).toHaveCount(1);
});

test('every level of the path goes up, to the forum home', async ({ page }) => {
  const errors = watch(page);
  await reach(page);
  await page.goto(POST);
  await wherePath(page, ['Forums', NAME, 'Help', TITLE]);
  await shoot(page, 'forums-path');
  await follow(page, 'Help');
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?topic=help$`));
  await toForum(page);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  await wherePath(page, ['Forums', NAME]);
  await follow(page, 'Forums');
  await expect(page).toHaveURL(new RegExp(`${HOME}$`));
  // The home is above the game's forum, whichever game it was come to from.
  await wherePath(page, ['Village', 'Forums']);
  await follow(page, 'Village');
  await expect(page).toHaveURL(/:\d+\/$/);
  for (const [at, parts] of [['/forum', ['Forums', 'Village forum']], ['/talk?chat=post:800006', ['Forums', 'Village talk', 'Bugs', 'The map jumps when I zoom']]] as const) {
    await page.goto(at);
    await wherePath(page, [...parts]);
    await follow(page, 'Forums');
    await expect(page).toHaveURL(/:\d+\/forums$/);
  }
  expect(errors).toEqual([]);
});

test("the switcher: a forum's name opens your forums, and jumps to Village talk", async ({ page }) => {
  const errors = watch(page);
  await gamesOf(page, [GAME, OTHER]);
  await reach(page);
  await page.goto(POST);
  // From a chat the name goes up to the forum; the arrow beside it opens the list, where there's room for one.
  if (phone()) await toForum(page); else await expect(header(page).getByRole('button', { name: 'Switch forums', exact: true })).toBeVisible();
  await expect(async () => { if (!await switcher(page).isVisible()) await header(page).locator('.bar-game button').click({ timeout: 1000 }); await expect(switcher(page)).toBeVisible({ timeout: 1000 }); }).toPass();
  await expect(switcher(page).getByRole('list', { name: 'Forums' }).getByRole('link')).toHaveText([new RegExp(NAME), /Ocarina of Time/, /Village talk/, /Village forum/]);
  await page.waitForTimeout(300);
  await shoot(page, 'forums-switcher');
  const box = (await switcher(page).boundingBox())!, size = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(size.width);
  await page.keyboard.press('Escape');
  await expect(switcher(page)).toHaveCount(0);
  await header(page).locator('.bar-game button').click();
  await switcher(page).getByRole('link', { name: 'Village talk' }).click();
  await expect(page).toHaveURL(/\/talk$/);
  await expect(switcher(page)).toHaveCount(0);
  await wherePath(page, ['Forums', 'Village talk']);
  // Across again, from there.
  await header(page).locator('.bar-game button').click();
  await switcher(page).getByRole('link', { name: /Ocarina of Time/ }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${OTHER}/forum$`));
  expect(errors).toEqual([]);
});

test('Back from a thread is the forum home at the same spot, the same chip, the same order', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  for (let i = 0; i < 24; i++) {
    w.rows.push(post(841000 + i, `Followed post ${i}`, 'Words.', 30 + i, 'help'), message(842000 + i, 'News.', 10 + i, { thread_key: `post:${841000 + i}` }));
    w.marks.push(mark(`post:${841000 + i}`, { scope: 'game', game_id: GAME, follow: 'self', last_read_id: 841000 + i }));
  }
  await page.goto(HOME);
  await panel(page).getByRole('button', { name: /^Unread/ }).click();
  await panel(page).getByRole('button', { name: 'Show all 24' }).click();
  await expect(mine(page)).toHaveCount(24);
  const row = mine(page).filter({ hasText: 'Followed post 15' });
  // By hand: until a touch or the wheel, a list just changed holds the spot it was at.
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 200);
  await row.evaluate((el) => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top - 300, behavior: 'instant' }));
  await page.waitForTimeout(300);
  const was = await y(page), names = await mine(page).allInnerTexts().then((l) => l.map((t) => /Followed post \d+/.exec(t)![0]));
  expect(was).toBeGreaterThan(300);
  await row.click();
  await expect(page.locator('#msg-842015')).toBeVisible();
  await expect.poll(() => w.marks.find((m) => m.thread_key === 'post:841015')!.last_read_id).toBe(842015);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${HOME}\\?show=unread&all=1$`));
  await expect(mine(page)).toHaveCount(24);
  await expect.poll(async () => Math.abs(await y(page) - was)).toBeLessThanOrEqual(2);
  // Read now, and still where it was.
  await expect(row).not.toContainText('new');
  await page.waitForTimeout(600);
  expect(await mine(page).allInnerTexts().then((l) => l.map((t) => /Followed post \d+/.exec(t)![0]))).toEqual(names);
  expect(Math.abs(await y(page) - was)).toBeLessThanOrEqual(2);
  // The header's own arrows take the same steps.
  await aheadTo(page).click();
  await expect(page.locator('#msg-842015')).toBeVisible();
  await expect(backTo(page)).toHaveAccessibleName('Back to Forums');
  await backTo(page).click();
  await expect.poll(async () => Math.abs(await y(page) - was)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('signed out: one line in place of Yours, the rest as normal', async ({ page }) => {
  const errors = watch(page), w = await world();
  busier(w);
  await stand(page, w);
  await page.goto(HOME);
  const line = panel(page).getByRole('region', { name: 'Yours' });
  await expect(line).toContainText("Sign in to follow chats and see what's new for you.");
  await expect(line.getByRole('button', { name: 'Unread' })).toHaveCount(0);
  await expect(busy(page)).toHaveCount(5);
  await expect.poll(async () => (await forums(page))[0]).toBe(GAME);
  await fits(page);
  await shoot(page, 'forums-home-signed-out');
  await busy(page).first().click();
  await expect(page).toHaveURL(/chat=post:840050$/);
  await expect(page.locator('#msg-840050')).toBeVisible();
  expect(errors).toEqual([]);
});

test("the chat header's swipe goes back to the forum home, and to the chat again", async ({ page }) => {
  test.skip(!phone(), 'a finger');
  const w = await world();
  busier(w);
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(HOME);
  await busy(page).first().click();
  await expect(page.locator('#msg-840050')).toBeVisible();
  await expect(backTo(page)).toHaveAccessibleName('Back to Forums');
  const swipe = async (dx: number) => {
    const b = (await page.locator('[data-chat-header]:visible').first().boundingBox())!, cdp = await page.context().newCDPSession(page), x = dx > 0 ? 90 : 300;
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + at, y: b.y + b.height / 2 }] });
    await send('touchStart');
    for (let i = 1; i <= 8; i++) { await page.waitForTimeout(20); await send('touchMove', (dx * i) / 8); }
    await send('touchEnd');
  };
  await swipe(180);
  await expect(page).toHaveURL(new RegExp(`${HOME}$`));
  await expect(busy(page).first()).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/chat=post:840050$/);
  await expect(page.locator('#msg-840050')).toBeVisible();
});

test('on an iPhone in Chrome: the ways in, the path, the switcher and Back', async ({ baseURL }) => {
  test.skip(!phone(), 'once is enough');
  const { stdout } = await promisify(execFile)(process.execPath, ['scripts/check-forums-iphone.mjs', baseURL!], { timeout: 80_000 });
  expect(stdout).toContain('ok');
});
