import { test, expect, type Page } from '@playwright/test';
import { GAME, KESTREL, ME, message, NAME, stand, world, type World } from './forum-world';
import { fakeSignIn, homeLinks, json, shoot, supabaseUrl, watch } from './helpers';

// Build 52 (docs/staff.md, "Concerns"): a quick concern blurs a picture for whoever raised it, and Undo; a picture that's blurred,
// taken down or swapped for everyone; the full form without an account; the Staff Room's decisions; what the uploader is told.
// Who may do what, the count and the limits are the database's, checked in supabase/tests/concerns-check.mjs; the stand-in here
// answers as it does. On a phone 390 px wide.
const FILE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp', PATH = `${GAME}/${KESTREL}/${FILE}`, REF = `chat-images/${PATH}`, MSG = 870001;
const phone = () => test.info().project.name === 'phone';
/** Cloudflare's check, standing in for it: it goes through at once, or can't be loaded. Each one drawn gives its own token. */
async function humanCheck(page: Page, works = true) {
  await page.route('https://challenges.cloudflare.com/**', (r) => (works ? r.fulfill({
    contentType: 'text/javascript',
    body: `let n = 0; window.turnstile = { render(box, o) { n += 1; box.textContent = 'Check ' + n; setTimeout(() => o.callback('tok-' + n)); return String(n); }, remove() {} };`,
  }) : r.abort()));
}
interface Call { name: string; args: Record<string, unknown> }
interface Village extends World { calls: Call[]; /** Files moved: from bucket/key to bucket/key. */ moves: string[]; out: [string, string][]; mine: { id: number; ref: string | null; card_id: string | null; reason: string | null; status: string }[]; concerns: Record<string, unknown>[] }

async function open(page: Page, { staff = false, signedIn = true, refuse = '' } = {}): Promise<Village> {
  const base = supabaseUrl();
  const v: Village = { ...await world(), staff, calls: [], moves: [], out: [], mine: [], concerns: [] };
  v.rows.push(message(MSG, 'Look what I drew', 1, { thread_key: 'post:800001', attachments: [{ path: PATH, w: 640, h: 400 }] }));
  if (phone()) await page.setViewportSize({ width: 390, height: 844 });
  if (signedIn) await fakeSignIn(page, 30);
  await stand(page, v);
  if (staff) await page.route(`${base}/rest/v1/moderators*`, (r) => json(r, [{ game_id: null, appointed_at: new Date().toISOString() }]));
  const draw = (r: import('@playwright/test').Route) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#3a7"/><circle cx="320" cy="200" r="120" fill="#fc3"/></svg>' });
  await page.route(`${base}/storage/v1/object/public/chat-images/**`, draw);
  await page.route(/\/_next\/image\?url=[^&]*chat-images/, draw);
  await page.route(`${base}/storage/v1/object/move`, (r) => {
    const b = r.request().postDataJSON();
    v.moves.push(`${b.bucketId}/${b.sourceKey} > ${b.destinationBucket}/${b.destinationKey}`);
    return json(r, { message: 'Successfully moved' });
  });
  await page.route('**/api/pictures-out', (r) => json(r, v.out));
  const rpc = (name: string, answer: (a: Record<string, unknown>) => unknown) => page.route(`${base}/rest/v1/rpc/${name}*`, (r) => {
    const args = (r.request().postDataJSON() ?? {}) as Record<string, unknown>, got = answer(args);
    if (!['my_concerns', 'staff_concerns'].includes(name)) v.calls.push({ name, args });
    return typeof got === 'string' ? json(r, { code: 'P0001', message: got }, 400) : json(r, got);
  });
  await rpc('my_concerns', () => v.mine);
  await rpc('pictures_out', () => v.out.map(([ref, state]) => ({ ref, state })));
  await rpc('raise_concern', (a) => {
    if (refuse) return refuse;
    v.mine.push({ id: 31, ref: a.p_ref as string | null, card_id: a.p_card as string | null, reason: null, status: 'open' });
    return { id: 31, blurred: false };
  });
  await rpc('concern_reason', () => null);
  await rpc('undo_concern', () => { v.mine = []; return null; });
  await rpc('blur_picture', () => { v.out = [[REF, 'blurred']]; return 32; });
  await rpc('raise_rights_concern', (a) => refuse || { id: 33, blurred: Boolean(a.p_ref) });
  // A visitor's form goes to the site's server, which has the check looked at (src/lib/human-check.test.ts) and asks the database.
  await page.route('**/api/concern', (r) => {
    const b = r.request().postDataJSON() as Record<string, unknown>;
    v.calls.push({ name: 'api/concern', args: b });
    if (!b.token) return json(r, { error: 'The check above Send didn’t go through.' }, 400);
    return refuse ? json(r, { error: refuse }, 400) : json(r, { blurred: Boolean(b.ref) });
  });
  await rpc('staff_concerns', (a) => v.concerns.filter((c) => (a.p_done ? c.decision : !c.decision)));
  await rpc('decide_concern', (a) => {
    const state = { restore: 'shown', remove: 'removed', swap: 'swapped', close: null }[a.p_decision as string];
    for (const c of v.concerns) Object.assign(c, { decision: a.p_decision, state, decided_at: new Date().toISOString(), decided_name: 'Newcomer' });
    v.out = state && state !== 'shown' ? [[REF, state]] : [];
    return null;
  });
  if (staff) {
    await rpc('staff_stats', () => ({ villagers: 2, new_this_week: 0, active_this_week: 1, games_live: 1, games_building: 0, published_this_week: 0, games: [{ id: GAME, title: NAME, status: 'live', mine: true, waiting: 0, flags: 0, notices: 0 }] }));
    for (const n of ['staff_feed', 'staff_reports', 'staff_team', 'staff_bans', 'staff_log', 'staff_trouble', 'villager_mutes']) await rpc(n, () => []);
    await page.route(`${base}/rest/v1/staff_messages*`, (r) => json(r, []));
  }
  return v;
}

const row = (page: Page) => page.locator(`#msg-${MSG}`);
const picture = (page: Page) => row(page).locator(`img[src*="${FILE}"]`);
const desk = (page: Page) => page.locator('[data-concern-desk]');
const filter = (page: Page) => picture(page).evaluate((e) => getComputedStyle(e).filter);
const called = (v: Village, name: string) => v.calls.filter((c) => c.name === name);
async function menu(page: Page) {
  const more = row(page).getByRole('button', { name: 'Message options' });
  if (phone()) { await more.focus(); await page.keyboard.press('Enter'); } else { await row(page).hover(); await more.click(); }
  return page.getByRole('dialog', { name: 'Message options' });
}
const inForum = async (page: Page) => { await page.goto(`/g/${GAME}/forum?msg=${MSG}`); await expect(picture(page)).toBeVisible(); };

test('a quick concern blurs the picture for whoever raised it, at once, and Undo shows it again', async ({ page }) => {
  const errors = watch(page), v = await open(page);
  await inForum(page);
  const size = (await picture(page).boundingBox())!;
  const m = await menu(page);
  await expect(m.getByRole('button', { name: 'Report', exact: true })).toBeVisible();
  await expect(m.getByRole('button', { name: 'Blur for everyone' })).toHaveCount(0);
  await m.getByRole('button', { name: 'Report a concern' }).click();
  await expect.poll(() => filter(page)).toContain('blur');
  const now = (await picture(page).boundingBox())!;
  expect([Math.round(now.width), Math.round(now.height)]).toEqual([Math.round(size.width), Math.round(size.height)]);
  await expect(row(page).getByText('You reported this')).toBeVisible();
  await expect(desk(page)).toContainText('Thanks. Staff will look at it.');
  expect(called(v, 'raise_concern')[0].args).toMatchObject({ p_ref: REF, p_message: MSG });
  // Saying why is a tap, and never needed.
  await desk(page).getByRole('button', { name: 'Personal info' }).click();
  await expect(desk(page).getByRole('button', { name: 'Personal info' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => called(v, 'concern_reason')[0]?.args).toEqual({ p_id: 31, p_reason: 'personal' });
  await shoot(page, 'concern-quick');
  // Still so after coming back, from the first thing drawn.
  await page.reload();
  await expect(row(page).getByText('You reported this')).toBeVisible();
  await row(page).getByText('You reported this').scrollIntoViewIfNeeded();
  await row(page).getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => filter(page)).toBe('none');
  expect(called(v, 'undo_concern')[0].args).toEqual({ p_id: 31 });
  expect(errors).toEqual([]);
});

test('one that couldn’t be sent says so, and the picture comes back', async ({ page }) => {
  await open(page, { refuse: 'Slow down a little.' });
  await inForum(page);
  await (await menu(page)).getByRole('button', { name: 'Report a concern' }).click();
  await expect(desk(page)).toContainText('Slow down a little.');
  await expect.poll(() => filter(page)).toBe('none');
});

test('for everyone: blurred with "Under review", taken down, or a placeholder in its place', async ({ page }) => {
  const errors = watch(page), v = await open(page, { signedIn: false });
  v.out = [[REF, 'blurred']];
  await inForum(page);
  await expect.poll(() => filter(page)).toContain('blur');
  await expect(row(page).getByText('Under review')).toBeVisible();
  // It doesn't open.
  await expect(row(page).getByRole('button', { name: /picture/i })).toHaveCount(0);
  await shoot(page, 'concern-under-review');
  v.out = [[REF, 'swapped']];
  await page.reload();
  await expect.poll(() => picture(page).evaluate((e) => getComputedStyle(e).content)).toContain('data:image/svg+xml');
  v.out = [[REF, 'removed']];
  await page.reload();
  await expect(row(page).getByText('Picture removed')).toBeVisible();
  expect(errors).toEqual([]);
});

test('signed out, a concern opens the full form, filled in from the picture; sending it needs the statement', async ({ page }) => {
  const errors = watch(page), v = await open(page, { signedIn: false });
  await humanCheck(page);
  await inForum(page);
  await (await menu(page)).getByRole('button', { name: 'Report a concern' }).click();
  await expect(page).toHaveURL(/\/concern\?/);
  await expect(page.getByRole('heading', { name: 'Report a concern' })).toBeVisible();
  await expect(page.getByLabel('Where it shows on Village')).toHaveValue('A message by Kestrel');
  await expect(page.getByRole('img', { name: 'The picture this is about' })).toBeVisible();
  await page.getByLabel('Your name').fill('Rita');
  await page.getByLabel('Your email').fill('rita@example.test');
  await page.getByLabel('What’s yours').fill('My drawing of a sun');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await send.click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Tick the box');
  expect(called(v, 'api/concern')).toEqual([]);
  await expect(page.locator('[data-human-check]')).toHaveText('Check 1');
  await page.getByRole('checkbox').check();
  await shoot(page, 'concern-form');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await send.click();
  await expect(page.getByRole('status').filter({ hasText: 'It’s sent.' })).toContainText('blurred for everyone while staff look');
  const { args } = called(v, 'api/concern')[0];
  expect(args).toMatchObject({ name: 'Rita', email: 'rita@example.test', work: 'My drawing of a sun', place: 'A message by Kestrel', ref: REF, message: MSG, token: 'tok-1' });
  expect(args.device).toMatch(/^[0-9a-f-]{36}$/);
  expect(called(v, 'raise_rights_concern')).toEqual([]);
  expect(errors).toEqual([]);
});

const fill = async (page: Page) => {
  for (const [label, words] of [['Your name', 'Rita'], ['Your email', 'rita@example.test'], ['What’s yours', 'A photo'], ['Where it shows on Village', 'The Items page']]) await page.getByLabel(label).fill(words);
  await page.getByRole('checkbox').check();
};

test('signed in, the form has no check and goes as it did', async ({ page }) => {
  const errors = watch(page), v = await open(page);
  let asked = 0;
  await page.route('https://challenges.cloudflare.com/**', (r) => { asked += 1; return r.abort(); });
  await page.goto('/concern');
  await fill(page);
  await expect(page.locator('[data-human-check]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'It’s sent.' })).toContainText('Staff have it now');
  expect(called(v, 'raise_rights_concern')[0].args).toMatchObject({ p_name: 'Rita', p_place: 'The Items page', p_ref: null });
  expect(called(v, 'api/concern')).toEqual([]);
  expect(asked).toBe(0);
  expect(errors).toEqual([]);
});

test('the check can’t load: the form says so, offers signing in, and keeps what they wrote', async ({ page }) => {
  await open(page, { signedIn: false });
  await humanCheck(page, false);
  await page.goto('/concern');
  await fill(page);
  const alert = page.getByRole('main').getByRole('alert');
  // Till it's known that it can't, Send says to wait.
  await expect(async () => { await page.getByRole('button', { name: 'Send', exact: true }).click(); await expect(alert).toContainText('sign in', { timeout: 500 }); }).toPass();
  await expect(page.getByLabel('What’s yours')).toHaveValue('A photo');
});

test('the form from the front page’s links, on its own; too many are refused in plain words', async ({ page }) => {
  const v = await open(page, { signedIn: false, refuse: 'You’ve sent 5 forms today.' });
  await humanCheck(page);
  await page.goto('/');
  await (await homeLinks(page)).getByRole('link', { name: 'Report a concern' }).click();
  await expect(page).toHaveURL(/\/concern$/);
  await fill(page);
  await expect(page.locator('[data-human-check]')).toHaveText('Check 1');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('5 forms today');
  // What they wrote is still there.
  await expect(page.getByLabel('What’s yours')).toHaveValue('A photo');
  // A check is good for one form: the next try has its own.
  await expect(page.locator('[data-human-check]')).toHaveText('Check 2');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => called(v, 'api/concern').map((c) => c.args.token)).toEqual(['tok-1', 'tok-2']);
});

test('an entry’s menu has it too, apart from the rest', async ({ page }) => {
  const errors = watch(page), v = await open(page);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  const name = page.getByRole('heading', { name: 'Eshmel' }).first();
  await expect(name).toBeVisible();
  await expect(async () => {
    await name.dispatchEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 300 });
    await expect(page.getByRole('dialog', { name: / options$/ })).toBeVisible({ timeout: 1500 });
  }).toPass();
  await page.getByRole('dialog', { name: / options$/ }).getByRole('button', { name: 'Report a concern' }).click();
  // Of several things to be about, it asks which.
  const pick = page.getByRole('dialog', { name: 'Which one?' });
  await expect(desk(page).or(pick).first()).toBeVisible();
  if (await pick.isVisible()) await pick.getByRole('listitem').first().getByRole('button').click();
  await expect(desk(page)).toContainText('Thanks. Staff will look at it.');
  expect(called(v, 'raise_concern')).toHaveLength(1);
  expect(errors).toEqual([]);
});

const concern = (id: number, more: Record<string, unknown> = {}) => ({ id, at: new Date().toISOString(), kind: 'quick', ref: REF, state: 'blurred', game_id: GAME, card_id: null, message_id: MSG, place: `a message, in ${NAME}`, page: null, reason: 'copyright',
  reporter_id: 'r', reporter_name: 'Robin', owner_id: KESTREL, owner_name: 'Kestrel', contact_name: null, contact_email: null, work: null, described: null, statement: null, can_act: true, decision: null, decided_at: null, decided_name: null, decision_note: null, put_away: false, ...more });

test('staff blur a picture from its message, for everyone', async ({ page }) => {
  const v = await open(page, { staff: true });
  await inForum(page);
  await (await menu(page)).getByRole('button', { name: 'Blur for everyone' }).click();
  await expect(desk(page)).toContainText('Blurred for everyone');
  await expect(row(page).getByText('Under review')).toBeVisible();
  expect(called(v, 'blur_picture')[0].args).toMatchObject({ p_ref: REF, p_message: MSG });
});

for (const [words, decision, move] of [['Restore', 'restore', null], ['Remove', 'remove', `chat-images/${PATH} > held-pictures/${REF}`], ['Swap for placeholder', 'swap', `chat-images/${PATH} > held-pictures/${REF}`]] as const) {
  test(`the Staff Room: ${words} is one tap, and can be changed later`, async ({ page }) => {
    const errors = watch(page), v = await open(page, { staff: true });
    v.out = [[REF, 'blurred']];
    v.concerns = [concern(41), concern(42, { kind: 'form', reason: null, reporter_id: null, reporter_name: null, contact_name: 'Rita', contact_email: 'rita@example.test', work: 'My drawing of a sun', described: 'In a chat' })];
    await page.goto('/staff');
    const c = page.getByRole('region', { name: 'Concerns' }).locator('[data-concern]');
    // Two about one picture are one thing to decide.
    await expect(c).toHaveCount(1);
    for (const w of ['Rights holder’s form', 'Copyrighted art', 'Robin', 'My drawing of a sun', 'rita@example.test', 'blurred for everyone']) await expect(c).toContainText(w);
    await expect(c.locator('img')).toHaveCount(0);
    await c.getByRole('button', { name: 'See the picture' }).click();
    await expect(c.getByRole('img', { name: 'The picture this is about' })).toHaveCSS('filter', 'none');
    if (decision === 'restore') await shoot(page, 'concern-staff');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await c.getByRole('button', { name: words }).click();
    await expect(page.getByRole('region', { name: 'Concerns' })).toHaveCount(0);
    expect(called(v, 'decide_concern').map((x) => x.args)).toEqual([{ p_id: 41, p_decision: decision, p_note: null }]);
    await expect.poll(() => v.moves).toEqual(move ? [move] : []);
    if (move) {
      v.concerns.forEach((x) => { x.put_away = true; });
      const fold = page.getByRole('button', { name: /^Concerns decided/ });
      if (phone()) await page.getByRole('button', { name: 'Tools' }).or(page.getByRole('tab', { name: 'Tools' })).first().click();
      await fold.click();
      await page.locator('[data-concern]').getByRole('button', { name: 'Restore' }).click();
      await expect.poll(() => v.moves[1]).toBe(`held-pictures/${REF} > chat-images/${PATH}`);
    }
    expect(errors).toEqual([]);
  });
}

test('one that isn’t yours to decide is only there to read', async ({ page }) => {
  const v = await open(page, { staff: true });
  v.concerns = [concern(41, { can_act: false, reporter_id: null, reporter_name: null })];
  await page.goto('/staff');
  const c = page.getByRole('region', { name: 'Concerns' }).locator('[data-concern]');
  await expect(c).toContainText('can decide this one');
  await expect(c.getByRole('button')).toHaveCount(0);
});

test('the uploader’s note is calm: which picture, and that nothing is deleted', async ({ page }) => {
  await open(page);
  await page.route(`${supabaseUrl()}/rest/v1/inbox*`, (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 204 }) : json(r, [{ id: 5, profile_id: ME, game_id: GAME, type: 'concern_blurred', read_at: null, created_at: new Date().toISOString(),
    payload: { ref: REF, state: 'blurred', message: MSG, title: 'A picture you added is being looked at', body: 'It’s blurred while staff look. Nothing is deleted, and you don’t need to do anything.' } }])));
  await page.goto('/inbox');
  await expect(page.getByText('A picture you added is being looked at')).toBeVisible();
  await expect(page.getByText(/Nothing is deleted/)).toBeVisible();
  await shoot(page, 'concern-note');
});
