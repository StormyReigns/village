import { test, expect, type Page } from '@playwright/test';
import { at, GAME, KESTREL, ME, message, post, stand, world, type World } from './forum-world';
import { mentionToken } from '../src/lib/refs';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 30 (docs/chat.md, "Press and hold"): a message's menu, by a finger's hold on a phone and by a right-click or the
// "…" on a computer; the forum's own quick picks; Reply, the copies, Report, and Edit and Remove on your own; and the
// hint. Touches are the browser's own (sent through its debugger), so scrolling and cancelling are real.
const SITE = '/forum?chat=post:800005';
const MINE = 830050, THEIRS = 830051, LINE = (i: number) => 830000 + i;

type Reacted = { message_id: number; emoji: string; profile_id: string; created_at: string; scope: string };
interface Calls { report: Record<string, unknown>[]; react: Record<string, unknown>[] }

/** The site post with a long talk that ends in a message of mine and one of Kestrel's. */
async function talk(page: Page, { reactions = [] as string[], signedIn = true } = {}): Promise<World & Calls> {
  const w = { ...(await world()), report: [], react: [] } as World & Calls, site = { scope: 'site', game_id: null, thread_key: 'post:800005' };
  for (let i = 0; i < 40; i++) w.rows.push(message(LINE(i), `Site line ${i}, with a few words in it.`, 7 - i / 10, site));
  w.rows.push(message(MINE, 'My own words here', 1, { ...site, author_id: ME }), message(THEIRS, `Ask ${mentionToken(ME)} about the second key`, 0.5, site));
  if (signedIn) await fakeSignIn(page, 30);
  await stand(page, w);
  const base = supabaseUrl();
  const given: Reacted[] = reactions.map((emoji, i) => ({ message_id: LINE(0), emoji, profile_id: `p-${i}`, created_at: at(6), scope: 'site' }));
  w.reactions = given;
  await page.route(`${base}/rest/v1/chat_reactions*`, (r) => {
    if (r.request().method() === 'POST') { w.react.push(r.request().postDataJSON()); return r.fulfill({ status: 201 }); }
    const url = new URL(r.request().url());
    if (url.searchParams.get('select')?.startsWith('emoji')) return json(r, url.searchParams.get('message.scope') === 'eq.site' ? given.map(({ emoji }) => ({ emoji })) : []);
    return json(r, []);
  });
  await page.route(`${base}/rest/v1/flags*`, (r) => {
    if (r.request().method() === 'POST') { w.report.push(r.request().postDataJSON()); return r.fulfill({ status: 201 }); }
    return json(r, []);
  });
  // The nudge to other open chats goes over plain HTTP while the live socket isn't up; the real one refuses a made-up sign-in.
  await page.route(`${base}/realtime/v1/api/broadcast/**`, (r) => r.fulfill({ status: 202 }));
  // As the database's own functions do (supabase/tests/own-messages-check.mjs checks the real ones).
  await page.route(`${base}/rest/v1/rpc/edit_message*`, (r) => {
    const { mid, words } = r.request().postDataJSON(), row = w.rows.find((x) => x.id === mid)!;
    Object.assign(row, { body: words, edited_at: new Date().toISOString() });
    return r.fulfill({ status: 204 });
  });
  await page.route(`${base}/rest/v1/rpc/remove_message*`, (r) => {
    const { mid } = r.request().postDataJSON();
    if (w.rows.some((x) => x.thread_key === `post:${mid}` && x.id !== mid && x.author_id !== ME)) return json(r, { code: 'P0001', message: 'Others have replied, so this post stays. You can still edit it.' }, 400);
    w.rows.splice(w.rows.findIndex((x) => x.id === mid), 1);
    return r.fulfill({ status: 204 });
  });
  return w;
}
const row = (page: Page, id: number) => page.locator(`#msg-${id}`);
const menu = (page: Page) => page.getByRole('dialog', { name: 'Message options' });
const pick = (page: Page, name: string) => menu(page).getByRole('button', { name, exact: true });
/** The chat at its newest message, still. */
async function open(page: Page, path = SITE) {
  await page.goto(path);
  await expect(row(page, THEIRS)).toBeInViewport();
  // The development badge sits over the corner the menu opens in.
  await page.addStyleTag({ content: 'nextjs-portal { display: none; }' });
  await page.waitForTimeout(300);
}
const quick = (page: Page) => menu(page).locator('[data-reaction-row] > div').first().getByRole('button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')!.replace('React with ', '')));

// The same things on both, opened each one's own way.
async function openMenu(page: Page, id: number) {
  if (test.info().project.name === 'phone') await hold(page, id);
  else await row(page, id).locator('.whitespace-pre-wrap').first().click({ button: 'right', position: { x: 10, y: 8 } });
  await expect(menu(page)).toBeVisible();
}
/** A finger on a message for `ms`, then up. */
async function hold(page: Page, id: number, ms = 600) {
  const f = await finger(page, await spot(page, id));
  await page.waitForTimeout(ms);
  await f.up();
}
/** On the message's words, once it's in view and still. */
const spot = async (page: Page, id: number) => {
  await row(page, id).locator('.whitespace-pre-wrap').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const b = (await row(page, id).locator('.whitespace-pre-wrap').first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function finger(page: Page, from: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', p = from) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [p] });
  await send('touchStart');
  return {
    move: async (dx: number, dy: number, steps = 6) => { for (let i = 1; i <= steps; i++) { await send('touchMove', { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps }); await page.waitForTimeout(12); } },
    up: () => send('touchEnd'),
  };
}

test("the forum's quick picks, reacting, and Reply", async ({ page }) => {
  const errors = watch(page);
  const w = await talk(page, { reactions: ['🔥', '🔥', '🔥', '🐉', '🐉', '😂'] });
  await open(page);
  await openMenu(page, THEIRS);
  await expect.poll(() => quick(page)).toEqual(['🔥', '🐉', '😂', '👍', '👎', '❤️', 'Every reaction']);
  // Drawn from our own pictures, and they load.
  await expect.poll(() => pick(page, 'React with 🔥').locator('img').evaluate((i: HTMLImageElement) => [i.naturalWidth > 0, new URL(i.src).pathname])).toEqual([true, '/reactions/1f525.svg']);
  await pick(page, 'React with 🐉').click();
  await expect(menu(page)).toHaveCount(0);
  await expect(row(page, THEIRS).locator('[data-reactions] img')).toHaveAttribute('alt', '🐉');
  expect(w.react).toEqual([expect.objectContaining({ message_id: THEIRS, emoji: '🐉' })]);

  await openMenu(page, THEIRS);
  await expect(pick(page, 'React with 🐉')).toHaveAttribute('aria-pressed', 'true');
  await pick(page, 'Every reaction').click();
  await menu(page).getByLabel('Search reactions').fill('crown');
  await expect(menu(page).getByRole('button', { name: 'React with 👑' })).toBeInViewport();
  await page.goBack();
  await expect(menu(page), 'Back closes the menu').toHaveCount(0);
  await expect(page).toHaveURL(/chat=post:800005$/);

  // A touch while the page still settles only stops it, as after any scroll.
  await page.waitForTimeout(300);
  await openMenu(page, THEIRS);
  await pick(page, 'Reply').click();
  await expect(menu(page)).toHaveCount(0);
  await expect(page.getByText(/^Replying to/)).toBeVisible();
  await page.locator('textarea:visible').fill('Behind the statue');
  // Enter is a new line on a phone.
  if (test.info().project.name === 'phone') await page.getByRole('button', { name: 'Send', exact: true }).click(); else await page.keyboard.press('Enter');
  await expect.poll(() => w.rows.at(-1)).toMatchObject({ body: 'Behind the statue', reply_to: THEIRS });
  expect(errors).toEqual([]);
});

test('Copy link opens at that message, Copy text gives its words', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = watch(page);
  await talk(page);
  await open(page);
  await openMenu(page, THEIRS);
  await pick(page, 'Copy text').click();
  await expect(page.getByText('Text copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Ask @Newcomer about the second key');
  await row(page, LINE(8)).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await openMenu(page, LINE(8));
  await pick(page, 'Copy link').click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link.startsWith(new URL(baseURL!).origin)).toBe(true);
  await page.goto(link);
  await expect(row(page, LINE(8))).toBeInViewport();
  expect(errors).toEqual([]);
});

test('Report on theirs; Edit and Remove on your own', async ({ page }) => {
  const errors = watch(page);
  const w = await talk(page);
  await open(page);
  await openMenu(page, THEIRS);
  await expect(pick(page, 'Edit')).toHaveCount(0);
  await expect(pick(page, 'Remove')).toHaveCount(0);
  await pick(page, 'Report').click();
  await expect(page.getByText('What’s wrong with it?')).toBeInViewport();
  await page.getByRole('radiogroup', { name: 'Reason' }).getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(() => w.report.length).toBe(1);
  // It says so, in view, long enough to read, then goes by itself.
  const thanks = page.getByText('Sent. The moderators will look at it.');
  await expect(thanks).toBeInViewport();
  await page.waitForTimeout(3000);
  await expect(thanks).toBeVisible();
  await shoot(page, 'report-sent');
  await expect(thanks).toHaveCount(0);
  await openMenu(page, THEIRS);
  await expect(page.getByText('You reported this')).toBeVisible();
  await page.keyboard.press('Escape');

  await row(page, MINE).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await openMenu(page, MINE);
  await expect(pick(page, 'Report')).toHaveCount(0);
  await shoot(page, 'message-menu-own');
  await pick(page, 'Edit').click();
  const box = row(page, MINE).getByLabel('Edit your message');
  await expect(box).toHaveValue('My own words here');
  await expect(box).toBeFocused();
  await box.fill('');
  await expect(row(page, MINE).getByRole('button', { name: 'Save' })).toBeDisabled();
  await box.fill('My better words');
  await shoot(page, 'message-edit');
  await row(page, MINE).getByRole('button', { name: 'Save' }).click();
  await expect(row(page, MINE)).toContainText('My better words');
  await expect(row(page, MINE).getByText('edited', { exact: true })).toBeVisible();

  await openMenu(page, MINE);
  await pick(page, 'Remove').click();
  await expect(row(page, MINE), 'one tap is not enough').toHaveCount(1);
  await menu(page).getByRole('button', { name: /Tap again/ }).click();
  await expect(row(page, MINE)).toHaveCount(0);
  await expect(row(page, THEIRS)).toBeVisible();
  expect(w.rows.some((r) => r.id === MINE)).toBe(false);
  expect(errors).toEqual([]);
});

test('a serious report says who reads it and what happens; the writer’s name can be reported from their message', async ({ page }) => {
  const errors = watch(page);
  const w = await talk(page);
  await open(page);
  await openMenu(page, THEIRS);
  await pick(page, 'Report').click();
  const reason = (name: string) => page.getByRole('radio', { name, exact: true }), form = page.locator('form', { has: page.getByRole('radiogroup', { name: 'Reason' }) });
  await expect(page.getByRole('radio')).toHaveCount(10);
  await reason('Private information').click();
  await expect(form).toContainText('Only the people who run the village see this one, and it comes first. The message may be hidden until they’ve read it.');
  await shoot(page, 'report-may-be-hidden');
  await reason('Spam').click();
  await expect(form).not.toContainText('Only the people who run');
  await reason('Someone may hurt themselves').click();
  await expect(form.getByRole('note')).toContainText('call your local emergency number');
  await expect(page.getByRole('button', { name: 'Send report' })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'report-serious');
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(() => w.report[0]).toMatchObject({ message_id: THEIRS, reason: 'self_harm', note: null });
  // The line with help stays; the other thank-yous go by themselves.
  await page.waitForTimeout(6500);
  await expect(page.getByRole('status').filter({ hasText: 'call your local emergency number' })).toBeVisible();

  const other = LINE(39);
  await openMenu(page, other);
  await pick(page, 'Report').click();
  await reason('Their name or picture').click();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(() => w.report[1]).toMatchObject({ profile_id: KESTREL, reason: 'rude' });
  expect(w.report[1]).not.toHaveProperty('message_id');
  expect(errors).toEqual([]);
});

test('your own post: the title is its own line; with a reply it stays', async ({ page }) => {
  const w = await talk(page);
  w.rows.push({ ...post(830060, 'A post of mine', 'First words.', 2, 'help'), author_id: ME }, message(830061, 'A reply', 1, { thread_key: 'post:830060', author_id: KESTREL }));
  await page.goto(`/g/${GAME}/forum?chat=post:830060`);
  await expect(row(page, 830061)).toBeVisible();
  await page.waitForTimeout(400);
  await openMenu(page, 830060);
  await pick(page, 'Edit').click();
  await row(page, 830060).getByLabel('Title', { exact: true }).fill('A better title');
  await row(page, 830060).getByRole('button', { name: 'Save' }).click();
  await expect(row(page, 830060).getByRole('heading', { name: 'A better title' })).toBeVisible();
  expect(w.rows.find((r) => r.id === 830060)!.body).toBe('A better title\n\nFirst words.');
  await openMenu(page, 830060);
  await pick(page, 'Remove').click();
  await menu(page).getByRole('button', { name: /Tap again/ }).click();
  await expect(page.getByText('Others have replied, so this post stays.')).toBeVisible();
});

test('a moderator reads the earlier wording of an edited message', async ({ page }) => {
  const errors = watch(page);
  const w = await talk(page);
  w.rows.find((r) => r.id === THEIRS)!.edited_at = at(0.2);
  await page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => json(r, [{ game_id: null, profile_id: ME }]));
  await page.route(`${supabaseUrl()}/rest/v1/chat_message_edits*`, (r) => json(r, [{ body: 'Something rude', replaced_at: at(0.2) }]));
  await open(page);
  await openMenu(page, THEIRS);
  await expect(pick(page, 'Edit'), 'never the words of others').toHaveCount(0);
  await pick(page, 'Earlier wording').click();
  await expect(row(page, THEIRS).getByRole('region', { name: 'Earlier wording' })).toContainText('Something rude');
  expect(errors).toEqual([]);
});

test('signed out: the copies and Report, which opens the form with the message in it', async ({ page }) => {
  const errors = watch(page), sent: Record<string, unknown>[] = [];
  await talk(page, { signedIn: false });
  let fails = true;
  // Cloudflare's check, standing in for it: it goes through at once.
  await page.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "window.turnstile = { render(box, o) { setTimeout(() => o.callback('tok')); return '1'; }, remove() {} };" }));
  await page.route('**/api/report', (r) => { sent.push(r.request().postDataJSON()); return fails ? json(r, { error: 'It couldn’t be sent. What you wrote is still here: try again in a moment, or sign in to send it.' }, 503) : json(r, { sent: true }); });
  // A visitor who has read this chat before, so it opens at its newest (a first visit starts at the question).
  await page.addInitScript(() => localStorage.setItem('village:read-marks', JSON.stringify({ who: '', at: { 'site||post:800005': 1e12 } })));
  await open(page);
  await openMenu(page, THEIRS);
  await expect(menu(page).getByRole('button')).toHaveText(['Copy link', 'Copy text', 'Report']);
  await shoot(page, 'message-menu-signed-out');
  await pick(page, 'Report').click();
  await expect(page).toHaveURL(new RegExp(`/concern\\?message=${THEIRS}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Report this message' })).toBeVisible();
  await expect(page.locator('[data-reported]')).toContainText('about the second key');
  const go = page.getByRole('button', { name: 'Send report' });
  await go.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Pick what’s wrong' })).toBeVisible();
  await page.getByRole('radio', { name: 'Private details' }).click();
  await expect(page.getByRole('status')).toHaveText('Only the people who run the village see this one, and it comes first.');
  await page.getByRole('radio', { name: 'Mean or hateful' }).click();
  await page.getByLabel(/Anything to add/).fill('He means me');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'report-signed-out');
  // While the database can't take it (its SQL waits for Matt), what was written stays.
  await go.click();
  await expect(page.getByRole('alert').filter({ hasText: 'What you wrote is still here' })).toBeVisible();
  await expect(page.getByLabel(/Anything to add/)).toHaveValue('He means me');
  fails = false;
  await go.click();
  await expect(page.getByRole('status')).toContainText('The moderators will look at it.');
  expect(sent[1]).toMatchObject({ message: THEIRS, reason: 'rude', note: 'He means me', email: '' });
  await page.getByRole('link', { name: 'Back to the chat' }).click();
  await expect(row(page, THEIRS)).toBeVisible();
  expect(errors.filter((e) => !/503/.test(e))).toEqual([]);
});

// The people who run the village are told at once of a serious one, and only once it's in (src/lib/call-staff.ts).
test('signed out, a serious report calls the staff once it’s in, and another kind doesn’t', async ({ page }) => {
  const errors = watch(page), order: string[] = [];
  let fails = true;
  await talk(page, { signedIn: false });
  await page.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'text/javascript',
    body: "window.turnstile = { render(box, o) { setTimeout(() => o.callback('tok')); return '1'; }, remove() {} };" }));
  await page.route('**/api/report', (r) => { order.push(`report ${r.request().postDataJSON().reason}`); return fails ? json(r, { error: 'Not now.' }, 503) : json(r, { sent: true }); });
  await page.route('**/api/serious', (r) => { order.push('staff'); return r.fulfill({ status: 204 }); });
  const go = page.getByRole('button', { name: 'Send report' });
  await page.goto(`/concern?message=${THEIRS}`);
  await page.getByRole('radio', { name: 'Private details' }).click();
  await go.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Not now.' })).toBeVisible();
  fails = false;
  await go.click();
  await expect(page.getByRole('status')).toContainText('The people who run the village will look at it.');
  await expect.poll(() => order).toEqual(['report private', 'report private', 'staff']);
  await page.goto(`/concern?message=${THEIRS}`);
  await page.getByRole('radio', { name: 'Spam' }).click();
  await go.click();
  await expect(page.getByRole('status')).toContainText('The moderators will look at it.');
  expect(order).toEqual(['report private', 'report private', 'staff', 'report spam']);
  expect(errors.filter((e) => !/503/.test(e))).toEqual([]);
});

test.describe('on a phone', () => {
  test.beforeEach(({}, info) => { test.skip(info.project.name !== 'phone', 'touch only'); });

  test('a hold lifts the message over a dimmed page; outside or Back closes it', async ({ page }) => {
    const errors = watch(page);
    await talk(page);
    await open(page);
    await expect(row(page, THEIRS)).toHaveCSS('user-select', 'none');
    const f = await finger(page, await spot(page, THEIRS));
    await page.waitForTimeout(250);
    await expect(menu(page), 'not yet').toHaveCount(0);
    await expect(menu(page)).toBeVisible({ timeout: 1000 });
    await f.up();
    await expect(menu(page), 'lifting the finger leaves it open').toBeVisible();
    await expect(page.locator('[data-held-message]')).toContainText('about the second key');
    await page.waitForTimeout(300);
    await shoot(page, 'message-menu');
    const m = (await menu(page).boundingBox())!, h = (await page.locator('[data-held-message]').boundingBox())!, v = page.viewportSize()!;
    expect(h.y + h.height, 'the message clears its menu').toBeLessThanOrEqual(m.y);
    expect(m.y + m.height).toBeLessThanOrEqual(v.height);
    await page.touchscreen.tap(v.width / 2, 30);
    await expect(menu(page)).toHaveCount(0);
    await hold(page, THEIRS);
    await expect(menu(page)).toBeVisible();
    await page.goBack();
    await expect(menu(page)).toHaveCount(0);
    await expect(row(page, THEIRS)).toBeInViewport();
    await expect(page).toHaveURL(/chat=post:800005$/);
    expect(errors).toEqual([]);
  });

  test('one motion, there and back: it sinks, lifts off its place, and returns; no words are picked', async ({ page }) => {
    const errors = watch(page);
    await talk(page);
    await open(page);
    const picks = () => page.evaluate(() => getComputedStyle(document.documentElement).userSelect);
    const it = row(page, THEIRS), home = (await it.boundingBox())!, at = await spot(page, THEIRS);
    // Let go early: it settles back.
    const early = await finger(page, at);
    await expect(it).toHaveAttribute('data-pressing', '');
    expect(await picks(), 'under a resting finger').toBe('none');
    await early.up();
    await expect(it).not.toHaveAttribute('data-pressing', '');
    expect(await picks()).not.toBe('none');
    await page.waitForTimeout(400);
    await expect(it).not.toHaveAttribute('data-released', '');
    expect(await it.boundingBox()).toEqual(home);
    await expect(menu(page)).toHaveCount(0);
    // Held: its picture is the only one of it, and the menu's own words can't be picked.
    const f = await finger(page, at);
    await expect(menu(page)).toBeVisible();
    await expect(it).toHaveCSS('opacity', '0');
    await expect(menu(page)).toHaveCSS('user-select', 'none');
    expect(await menu(page).evaluate((el) => !el.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true }))), 'picking is refused').toBe(true);
    await f.up();
    await page.waitForTimeout(400);
    // Gone at once for whoever taps next; what fades is a picture.
    await page.evaluate(() => {
      const w = window as unknown as { faded: number };
      w.faded = 0;
      new MutationObserver(() => { w.faded = Math.max(w.faded, document.querySelector('[data-closing] .msg-lift')?.getAnimations().length ?? 0); }).observe(document.body, { childList: true });
    });
    await page.touchscreen.tap(page.viewportSize()!.width / 2, 30);
    await expect(menu(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { faded: number }).faded), 'it goes back in one motion').toBe(1);
    await expect(page.locator('[data-closing]')).toHaveCount(0);
    await expect(it).toHaveCSS('opacity', '1');
    expect(await it.boundingBox()).toEqual(home);
    expect(errors).toEqual([]);
  });

  test('a moved finger, a scroll or a short tap opens nothing', async ({ page }) => {
    await talk(page);
    await open(page);
    const sideways = await finger(page, await spot(page, THEIRS));
    await sideways.move(30, 0);
    await page.waitForTimeout(600);
    await expect(menu(page)).toHaveCount(0);
    await sideways.up();
    const list = row(page, THEIRS).locator('xpath=..'), top = await list.evaluate((el) => el.scrollTop);
    const drag = await finger(page, await spot(page, MINE));
    await drag.move(0, 120);
    await page.waitForTimeout(600);
    await expect(menu(page)).toHaveCount(0);
    await drag.up();
    expect(await list.evaluate((el) => el.scrollTop), 'it scrolled instead').toBeLessThan(top - 60);
    // The list moving by itself under a still finger.
    await page.waitForTimeout(500);
    const still = await finger(page, { x: 200, y: 400 });
    await page.waitForTimeout(150);
    await list.evaluate((el) => { el.scrollTop -= 80; });
    await page.waitForTimeout(600);
    await expect(menu(page)).toHaveCount(0);
    await still.up();
    await hold(page, LINE(38), 150);
    await page.waitForTimeout(600);
    await expect(menu(page)).toHaveCount(0);
  });

  const hint = (page: Page) => page.locator('[data-peek]');
  const counted = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('village:hints') ?? '{}')['message-hold'] ?? null);

  test('the hint: a message gives a little and says it can be held, and stops once the menu was opened', async ({ page }) => {
    const errors = watch(page);
    await talk(page);
    await open(page);
    const tall = (await row(page, THEIRS).boundingBox())!.height;
    await expect(hint(page)).toHaveCount(1, { timeout: 8000 });
    expect(Math.abs((await hint(page).boundingBox())!.height - tall), 'the row keeps its height').toBeLessThanOrEqual(1);
    // Held at the middle of its motion, whatever the test's own timing.
    const moved = await hint(page).evaluate((el) => {
      for (const a of el.getAnimations({ subtree: true })) { a.pause(); a.currentTime = 400; }
      const size = new DOMMatrix(getComputedStyle(el.querySelector(':scope > .min-w-0')!).transform).a, says = el.querySelector('.msg-peek')!;
      return { size, seen: Number(getComputedStyle(says).opacity), says: says.textContent };
    });
    expect(moved.size).toBeLessThan(1);
    expect(moved).toMatchObject({ seen: 1, says: 'Hold a message for more' });
    await shoot(page, 'message-hint-peek');
    await expect(hint(page)).toHaveCount(0);
    expect(await counted(page)).toEqual({ shown: 1, done: false });
    await hold(page, THEIRS);
    await expect(menu(page)).toBeVisible();
    expect(await counted(page)).toEqual({ shown: 1, done: true });
    await page.reload();
    await expect(row(page, THEIRS)).toBeInViewport();
    await page.waitForTimeout(4000);
    expect(await counted(page)).toEqual({ shown: 1, done: true });
    expect(errors).toEqual([]);
  });

  test('signed out it teaches too; with reduced motion its words show and nothing moves', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await talk(page, { signedIn: false });
    await page.goto(SITE);
    await expect(page.locator('.msg-peek')).toHaveText('Hold a message for more', { timeout: 15000 });
    expect(await hint(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  });

  for (const [why, set] of [['after two showings', { shown: 2, done: false }]] as const) {
    test(`no hint ${why}`, async ({ page }) => {
      await talk(page);
      await page.addInitScript((s) => localStorage.setItem('village:hints', JSON.stringify({ 'message-hold': s })), set);
      await open(page);
      for (let i = 0; i < 8; i++) { await page.waitForTimeout(500); expect(await hint(page).count()).toBe(0); }
      expect(await counted(page)).toEqual(set);
    });
  }
});

test.describe('on a computer', () => {
  test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'mouse only'); });

  test('right-click opens it at the pointer; "…" shows on hover and focus and opens the same one', async ({ page }) => {
    const errors = watch(page);
    await talk(page);
    await open(page);
    const more = row(page, THEIRS).getByRole('button', { name: 'Message options' }), tools = row(page, THEIRS).locator('[data-message-tools]');
    await page.mouse.move(5, 5);
    await expect(tools).toHaveCSS('opacity', '0');
    await page.keyboard.press('Tab');
    await more.focus();
    await expect(tools).toHaveCSS('opacity', '1');
    await page.keyboard.press('Enter');
    await expect(menu(page)).toBeVisible();
    const items = await menu(page).getByRole('button').allInnerTexts();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
    const b = (await row(page, THEIRS).locator('.whitespace-pre-wrap').boundingBox())!, x = b.x + 10, y = b.y + 8;
    await page.mouse.click(x, y, { button: 'right' });
    await expect(menu(page)).toBeVisible();
    expect(await menu(page).getByRole('button').allInnerTexts()).toEqual(items);
    const m = (await menu(page).boundingBox())!;
    expect(Math.abs(m.x - x)).toBeLessThanOrEqual(4);
    expect(Math.min(Math.abs(m.y - y), Math.abs(m.y + m.height - y))).toBeLessThanOrEqual(6);
    await shoot(page, 'message-menu');
    await page.mouse.click(5, 300);
    await expect(menu(page)).toHaveCount(0);
    await row(page, THEIRS).hover();
    await expect(tools).toHaveCSS('opacity', '1');
    await more.click();
    await expect(menu(page)).toBeVisible();
    await page.goBack();
    await expect(menu(page)).toHaveCount(0);
    await page.waitForTimeout(3500);
    await expect(page.locator('[data-peek]'), 'no hint with a mouse').toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
