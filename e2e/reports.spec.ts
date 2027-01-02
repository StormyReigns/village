import { test, expect, type Page } from '@playwright/test';
import { ask, at, author, GAME, KESTREL, ME, message, stand, world, type World } from './forum-world';
import { asksItself, fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Reports reach staff (docs/staff.md, "Reports"): the red number and notice, the Staff room's block, Open at the message,
// and the red outline only moderators see. Who the database tells, and what it lets each person read, is checked in
// supabase/tests/reports-check.mjs and who-closes-reports-check.mjs; the stand-in here answers as it does.
const RUDE = 840001, TALK = 840002, HIDDEN = 840003;
interface Flag extends Record<string, unknown> { id: number; message_id: number; game_id: string | null; reason: string; status: string; created_at: string }
interface Notice extends Record<string, unknown> { id: number; profile_id: string; game_id: string | null; type: string; payload: Record<string, unknown>; read_at: string | null; created_at: string }
interface Desk extends World { flags: Flag[]; notices: Notice[]; handled: Record<string, unknown>[] }

async function desk(page: Page, { staff = true, reports = [RUDE, TALK, HIDDEN], moderates = null as string | null, chosen = false } = {}): Promise<Desk> {
  const base = supabaseUrl(), w: Desk = { ...await world(), staff, flags: [], notices: [], handled: [] };
  // Someone who only started the game is told of no report and reads none: only what was reported there.
  const starter = Boolean(moderates) && !chosen;
  // Enough talk above and below that landing on the message means scrolling to it.
  const line = (i: number) => message(841000 + i, `Line ${i}, a few words long.`, 5 - i / 20, { thread_key: 'post:800001' });
  w.rows.push(...Array.from({ length: 40 }, (_, i) => line(i)));
  w.rows.push(
    message(RUDE, 'You are all terrible at this game', 4.01, { thread_key: 'post:800001' }),
    message(TALK, 'Nobody asked for your map', 2, { scope: 'talk', game_id: null, thread_key: 'post:800006' }),
    message(HIDDEN, 'Something already hidden', 1, { thread_key: 'post:800003', removed_at: at(0.5) }),
  );
  reports.forEach((id, i) => {
    const m = w.rows.find((r) => r.id === id)!, created_at = at(0.4 + i / 10);
    w.flags.push({ id: 50 + i, message_id: id, game_id: m.game_id, reason: i ? 'spam' : 'rude', status: 'open', created_at });
    if (!starter) w.notices.push({ id: 90 + i, profile_id: ME, game_id: m.game_id, type: 'report_new', payload: { flag: 50 + i, message: id, reason: i ? 'spam' : 'rude' }, read_at: null, created_at });
  });
  await fakeSignIn(page, 30);
  await stand(page, w);
  if (staff) await page.route(`${base}/rest/v1/moderators*`, (r) => json(r, [{ game_id: moderates, appointed_at: chosen ? at(30) : null }]));
  // Only staff are given others' reports.
  await page.route(`${base}/rest/v1/flags*`, (r) => json(r, staff && !starter && !r.request().url().includes('reporter_id=')
    ? ask(r.request().url(), w.flags).map((f) => { const m = w.rows.find((x) => x.id === f.message_id)!; return { ...f, reporter: author(KESTREL), message: { ...m, author: author(m.author_id) } }; }) : []));
  await page.route(`${base}/rest/v1/inbox*`, (r) => {
    const mine = staff ? ask(r.request().url(), w.notices) : [];
    if (r.request().method() === 'PATCH') { mine.forEach((n) => Object.assign(n, r.request().postDataJSON())); return r.fulfill({ status: 204 }); }
    return json(r, mine);
  });
  await page.route(`${base}/rest/v1/staff_messages*`, (r) => json(r, []));
  const rpc = (name: string, answer: (a: Record<string, unknown>) => unknown) => page.route(`${base}/rest/v1/rpc/${name}*`, (r) => json(r, answer(r.request().postDataJSON() ?? {})));
  await rpc('staff_stats', () => ({ villagers: 2, new_villagers: 0, active_this_week: 1, published_this_week: 0, games: [{ id: GAME, title: "Fortune's Weave", moderate: true, drafts: 0, flags: 1 }] }));
  const open = () => w.flags.filter((f) => f.status === 'open');
  await rpc('staff_feed', () => open().map((f) => ({ at: f.created_at, kind: 'flag', game_id: f.game_id, who: KESTREL, who_name: 'Robin', title: f.reason, detail: null, draft_id: null, card_id: null, block_key: null, message_id: f.message_id, ref_id: f.id })));
  await rpc('staff_reports', () => open().map((f) => {
    const m = w.rows.find((r) => r.id === f.message_id)!;
    return {
      id: f.id, at: f.created_at, reason: f.reason, note: null, game_id: f.game_id, reporter_id: 'r', reporter_name: 'Robin', can_act: true, message_id: f.message_id,
      draft_id: null, question_id: null, video_id: null, tier_placement_id: null, community_id: null, body: m.body, spoiler: false, hidden: Boolean(m.removed_at), attachments: [],
      author_id: m.author_id, author_name: author(m.author_id).display_name,
    };
  }));
  await rpc('reported_here', ({ g }) => (staff ? open().filter((f) => f.game_id === g && !w.rows.find((m) => m.id === f.message_id)?.removed_at) : [])
    .map((f) => ({ message_id: f.message_id, draft_id: null, question_id: null, video_id: null, tier_placement_id: null, community_id: null })));
  // The rest of the Staff room is mods.spec.ts's.
  await rpc('staff_trouble', () => []);
  await rpc('staff_bans', () => []);
  await rpc('staff_team', () => []);
  await rpc('discord_hook_status', () => []);
  await rpc('handle_report', (a) => {
    w.handled.push(a);
    const f = w.flags.find((x) => x.id === a.p_flag)!;
    f.status = 'resolved';
    w.notices.filter((n) => n.payload.flag === f.id).forEach((n) => { n.read_at = new Date().toISOString(); });
    if (a.p_hide) w.rows.find((r) => r.id === f.message_id)!.removed_at = new Date().toISOString();
    return null;
  });
  // Nothing here reaches the real site's readers.
  await page.route(`${base}/realtime/v1/api/broadcast/**`, (r) => r.fulfill({ status: 202 }));
  return w;
}

const badge = (page: Page) => page.locator('.chat-bubble:visible [data-badge]');
const block = (page: Page) => page.getByRole('region', { name: 'Open reports' });
const report = (page: Page, id: number) => block(page).locator(`[data-report="${id}"]`);
const row = (page: Page, id: number) => page.locator(`#msg-${id}`);
const RED = 'rgb(207, 42, 36)';

test('a report turns the number red, shows on top of the Staff room, and Open lands on the message', async ({ page }) => {
  const errors = watch(page);
  const w = await desk(page);
  await page.goto('/staff');
  await expect(badge(page)).toHaveText('3');
  await expect(badge(page)).toHaveCSS('background-color', RED);
  await expect(page.locator('.chat-bubble:visible')).toHaveAccessibleName('Chats, 3 reports');
  const r = report(page, 50);
  await expect(block(page).locator('[data-report]')).toHaveCount(3);
  await expect(block(page).locator('[data-report]').first()).toHaveAttribute('data-report', '50');
  for (const words of ['Rude or hurtful', 'You are all terrible at this game', 'Where do I find the second key?', 'Reported by Robin']) await expect(r).toContainText(words);
  // Above the chat, the feed and the phone's tabs.
  const top = (await block(page).boundingBox())!;
  const chat = (await page.getByRole('region', { name: 'Staff chat' }).boundingBox())!;
  expect(top.y + top.height).toBeLessThanOrEqual(chat.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'reports-staff-room');
  await r.getByRole('link', { name: 'Open', exact: true }).click();
  await expect(row(page, RUDE)).toBeInViewport();
  await expect(row(page, RUDE)).toHaveAttribute('data-found', /.*/);
  await expect(row(page, RUDE)).toHaveAttribute('data-flagged', '');
  await expect(row(page, RUDE)).toContainText('Reported · only moderators see this');
  await expect(page.locator('[data-flagged]')).toHaveCount(1);
  await shoot(page, 'reports-message');
  // Opened, so its notice is read; the others wait.
  await expect(badge(page)).toHaveText('2');
  expect(w.notices.map((n) => Boolean(n.read_at))).toEqual([true, false, false]);
  expect(errors).toEqual([]);
});

test('Open works for Village talk and for a hidden message, and the feed links to the message', async ({ page }) => {
  await desk(page);
  await page.goto('/staff');
  await report(page, 51).getByRole('link', { name: 'Open', exact: true }).click();
  await expect(page).toHaveURL(/\/talk\?/);
  await expect(row(page, TALK)).toBeInViewport();
  await expect(row(page, TALK)).toHaveAttribute('data-flagged', '');
  // Tapping the report itself does the same.
  await page.goto('/staff');
  await report(page, 50).getByText('You are all terrible at this game').click();
  await expect(row(page, RUDE)).toBeInViewport();
  await page.goto('/staff');
  await expect(report(page, 52)).toContainText('Already hidden');
  await report(page, 52).getByRole('link', { name: 'Open', exact: true }).click();
  await expect(row(page, HIDDEN)).toBeInViewport();
  await expect(row(page, HIDDEN)).toContainText('Removed · only moderators see it');
  await expect(page.getByText('That message is no longer available.')).toHaveCount(0);
  await page.goto('/staff');
  if (test.info().project.name === 'phone') await page.getByRole('button', { name: 'Site feed' }).click();
  const lines = page.locator('[data-kind="flag"] a');
  await expect(lines).toHaveCount(3);
  expect(await lines.evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual([`/g/${GAME}/forum?msg=${RUDE}`, `/forum?msg=${TALK}`, `/g/${GAME}/forum?msg=${HIDDEN}`]);
});

test('Handled, with a reason, and Hide message close a report and its notice', async ({ page }) => {
  const errors = watch(page);
  const w = await desk(page);
  await page.goto('/staff');
  await expect(badge(page)).toHaveText('3');
  await report(page, 50).getByRole('button', { name: 'Handled' }).click();
  await report(page, 50).getByLabel(/^Why/).fill('Talked to them');
  await report(page, 50).getByRole('button', { name: 'Mark handled' }).click();
  await expect(report(page, 50)).toHaveCount(0);
  await expect(badge(page)).toHaveText('2');
  await report(page, 51).getByRole('button', { name: 'Hide message' }).click();
  await report(page, 51).getByRole('button', { name: 'Hide it and close' }).click();
  await expect(report(page, 51)).toHaveCount(0);
  await expect(badge(page)).toHaveText('1');
  // One that's hidden already can't be hidden again.
  await expect(report(page, 52).getByRole('button', { name: 'Hide message' })).toHaveCount(0);
  expect(w.handled).toEqual([{ p_flag: 50, p_hide: false, p_why: 'Talked to them' }, { p_flag: 51, p_hide: true, p_why: null }]);
  expect(errors).toEqual([]);
});

test('an urgent report comes first, and its message waits for a decision; a villager’s name is reset from the report', async ({ page }) => {
  const errors = watch(page);
  const w = await desk(page), base = supabaseUrl(), resets: unknown[] = [];
  const more = (id: number, over: Record<string, unknown>) => ({
    id, at: at(3), reason: 'rude', note: null, game_id: null, reporter_id: 'r', reporter_name: 'Robin', can_act: true, message_id: null, draft_id: null, question_id: null, video_id: null,
    tier_placement_id: null, community_id: null, body: null, spoiler: false, hidden: false, attachments: [], author_id: KESTREL, author_name: 'Rude Name', author_username: 'kestrel', urgent: false, held: false, profile_id: null, ...over,
  });
  // The test's own database has no such message: where its pictures go is checked in src/lib/put-away.test.ts.
  const settled: unknown[] = [];
  await page.route('**/api/put-away', (r) => { settled.push(r.request().postDataJSON()); return json(r, { ok: true }); });
  let list = [more(50, { at: at(0.1), message_id: RUDE, game_id: GAME, body: 'An everyday one' }),
    more(61, { reason: 'private', message_id: HIDDEN, game_id: GAME, body: 'Something already hidden', hidden: true, held: true, urgent: true }),
    // As urgent, from someone staff don't know yet: its message stays (20270202000000_whose_report_hides.sql).
    more(63, { at: at(4), reason: 'child', message_id: TALK, body: 'Nobody asked for your map', urgent: true }), more(62, { profile_id: KESTREL, body: 'Rude Name · kestrel' })];
  await page.route(`${base}/rest/v1/rpc/staff_reports*`, (r) => json(r, list));
  await page.route(`${base}/rest/v1/rpc/handle_report*`, (r) => { const a = r.request().postDataJSON(); w.handled.push(a); list = list.filter((x) => x.id !== a.p_flag); return json(r, null); });
  await page.route(`${base}/rest/v1/rpc/reset_name*`, (r) => { resets.push(r.request().postDataJSON()); return json(r, 'Villager 2'); });
  await page.goto('/staff');
  const first = block(page).locator('[data-report]').first();
  await expect(first).toHaveAttribute('data-report', '61');
  for (const words of ['Urgent', 'Private information', 'Hidden until you decide', 'Something already hidden']) await expect(first).toContainText(words);
  await expect(first).not.toContainText('Still in its chat');
  const stays = report(page, 63);
  for (const words of ['Urgent', 'A child’s safety', 'Still in its chat', 'Nobody asked for your map']) await expect(stays).toContainText(words);
  await expect(stays.getByRole('button', { name: 'Hide message' })).toBeVisible();
  await expect(report(page, 50)).not.toContainText('Still in its chat');
  await expect(block(page).locator('[data-urgent]')).toHaveCount(2);
  await shoot(page, 'reports-urgent');
  await first.getByRole('button', { name: 'Keep it hidden' }).click();
  await first.getByRole('button', { name: 'Keep it hidden and close' }).click();
  await expect(report(page, 61)).toHaveCount(0);
  // Looked at as the Staff room opens, and again once it's decided.
  await expect.poll(() => settled.length).toBeGreaterThanOrEqual(2);
  expect(settled.every((b) => (b as { message: number }).message === HIDDEN)).toBe(true);

  const person = report(page, 62);
  await expect(person).toContainText('Reported as “Rude Name · kestrel”');
  await expect(person.getByRole('link', { name: 'Open', exact: true })).toHaveAttribute('href', '/u/kestrel');
  await person.getByRole('button', { name: 'Reset name' }).click();
  await expect(person.getByRole('button', { name: 'Reset and close' })).toBeDisabled();
  await person.getByLabel(/^Why/).fill('That name is hurtful');
  await shoot(page, 'reports-reset-name');
  await person.getByRole('button', { name: 'Reset and close' }).click();
  await expect(person).toHaveCount(0);
  expect(resets).toEqual([{ who: KESTREL, what: 'both', why: 'That name is hurtful' }]);
  expect(w.handled).toEqual([{ p_flag: 61, p_hide: true, p_why: null }, { p_flag: 62, p_hide: false, p_why: 'That name is hurtful' }]);
  expect(errors).toEqual([]);
});

test('a villager is reported from their page; someone signed out is asked in first', async ({ page }) => {
  const errors = watch(page), base = supabaseUrl(), sent: Record<string, unknown>[] = [];
  await desk(page, { staff: false });
  await page.route(`${base}/rest/v1/profiles*`, (r) => (r.request().url().includes('username=eq.kestrel')
    ? json(r, r.request().headers().accept?.includes('object') ? { ...author(KESTREL), username: 'kestrel', created_at: at(900) } : [{ ...author(KESTREL), username: 'kestrel', created_at: at(900) }]) : r.fallback()));
  await page.route(`${base}/rest/v1/flags*`, (r) => { if (r.request().method() !== 'POST') return json(r, []); sent.push(r.request().postDataJSON()); return r.fulfill({ status: 201 }); });
  await page.goto('/u/kestrel');
  await page.getByRole('button', { name: 'Report', exact: true }).click();
  await expect(page.getByText('What’s wrong with their name or picture?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset name' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Pretends to be someone else' }).click();
  await shoot(page, 'report-person');
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Sent. The moderators will look at it.')).toBeVisible();
  expect(sent).toEqual([{ profile_id: KESTREL, reason: 'wrong', note: null, reporter_id: ME }]);
  expect(errors).toEqual([]);
});

const SERIOUS = ['Threat or harassment', 'Someone may hurt themselves', 'A child’s safety', 'Private information'];
/** Signed in, with the reports that are sent kept here. */
async function reporter(page: Page) {
  const sent: Record<string, unknown>[] = [];
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/flags*`, (r) => { if (r.request().method() !== 'POST') return json(r, []); sent.push(r.request().postDataJSON()); return r.fulfill({ status: 201 }); });
  return sent;
}

test('a question can be reported for a serious reason', async ({ page }) => {
  const errors = watch(page), sent = await reporter(page), calls: (string | null)[] = [];
  // The server is asked to tell the staff's channel, and told nothing of the report itself.
  await page.route('**/api/serious', (r) => { calls.push(r.request().postData()); return r.fulfill({ status: 204 }); });
  const ask1 = (id: string, body: string) => ({ id, game_id: GAME, page_key: 'units', card_id: null, body, spoiler: false, note: null, asked_by: KESTREL, status: 'open', reply: null,
    answer_card_id: null, answer_draft_id: null, answered_by: null, answered_at: null, created_at: at(30), question_askers: [] });
  await asksItself(page);
  await page.route(`${supabaseUrl()}/rest/v1/questions*`, (r) => json(r, [ask1('00000000-0000-4000-8000-0000000000d1', 'Who lives at this address?'), ask1('00000000-0000-4000-8000-0000000000d2', 'Is anyone there tonight?')]));
  await page.goto('/g/fortunes-weave/guides');
  const line = (words: string) => page.locator('#questions li').filter({ hasText: words });
  await line('Who lives at this address?').getByRole('button', { name: 'Report this question' }).click();
  for (const name of SERIOUS) await expect(line('Who lives').getByRole('button', { name, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'report-question');
  await line('Who lives').getByRole('button', { name: 'Private information' }).click();
  await expect(line('Who lives').getByRole('status')).toHaveText('Thanks. It went straight to the people who run the village.');
  await line('Is anyone there').getByRole('button', { name: 'Report this question' }).click();
  await line('Is anyone there').getByRole('button', { name: 'Someone may hurt themselves' }).click();
  await expect(line('Is anyone there').getByRole('status')).toContainText('call your local emergency number');
  expect(sent).toMatchObject([{ question_id: '00000000-0000-4000-8000-0000000000d1', reason: 'private', reporter_id: ME }, { question_id: '00000000-0000-4000-8000-0000000000d2', reason: 'self_harm', reporter_id: ME }]);
  expect(calls).toEqual([null, null]);
  await line('Who lives').getByRole('button', { name: 'Report this question' }).click();
  await line('Who lives').getByRole('button', { name: 'Spam', exact: true }).click();
  await expect(line('Who lives').getByRole('status')).toHaveText('Thanks. A moderator will take a look.');
  expect(calls).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('a reason on a tier list can be reported for a serious reason', async ({ page }) => {
  const errors = watch(page), sent = await reporter(page), ID = '00000000-0000-4000-8000-0000000000e1';
  await page.route(`${supabaseUrl()}/rest/v1/tier_lists*`, (r) => json(r, []));
  await page.route(`${supabaseUrl()}/rest/v1/rpc/tier_reasons*`, (r) => json(r, [{ id: ID, tier_key: 's', reason: 'Vote for this or else', mine: false }, { id: '00000000-0000-4000-8000-0000000000e2', tier_key: 's', reason: 'My own words', mine: true }]));
  await page.goto('/g/fortunes-weave/units/unit-tiers?t=unit-tiers.eshmel');
  const line = page.getByRole('listitem').filter({ hasText: 'Vote for this or else' }).last();
  await line.getByRole('button', { name: 'Report this reason' }).click();
  await expect(page.getByRole('button', { name: 'Report this reason' })).toHaveCount(1);
  for (const name of SERIOUS) await expect(line.getByRole('button', { name, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'report-tier-reason');
  await line.getByRole('button', { name: 'Threat or harassment' }).click();
  await expect(line.getByRole('status')).toHaveText('Thanks. It went straight to the people who run the village.');
  expect(sent).toEqual([{ tier_placement_id: ID, reason: 'threat', reporter_id: ME }]);
  expect(errors).toEqual([]);
});

test('whoever decides about a waiting message sees its pictures behind a tap', async ({ page }) => {
  const errors = watch(page), asked: unknown[] = [], HELD = 840009;
  const w = await desk(page);
  w.rows.push(message(HELD, 'Look where they live', 0.4, { thread_key: 'post:800003', author_id: KESTREL, removed_at: at(0.3), held_at: at(0.3),
    attachments: [{ path: `${GAME}/${KESTREL}/10000000-0000-4000-8000-000000000000.webp`, w: 40, h: 30 }] }));
  await page.route('**/api/put-away', (r) => { const b = r.request().postDataJSON(); asked.push(b); return json(r, b.see ? { ok: true, pictures: ['/icon.png'] } : { ok: true }); });
  await page.goto(`/g/${GAME}/forum?msg=${HELD}`);
  const held = row(page, HELD);
  await expect(held).toContainText('Look where they live');
  await expect(held).toContainText('Hidden until its report is decided');
  await expect(held.locator('img[alt^="Picture"]')).toHaveCount(0);
  await shoot(page, 'report-held-message');
  await held.getByRole('button', { name: 'See its picture' }).click();
  await expect(held.getByRole('img', { name: 'Picture 1 of the message' })).toBeVisible();
  expect(asked).toContainEqual({ message: HELD, see: true });
  expect(errors).toEqual([]);
});

test('a report’s author can be muted from it, where and how long, and a refusal is shown', async ({ page }) => {
  const errors = watch(page), sent: Record<string, unknown>[] = [];
  await desk(page);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/mute_villager*`, (r) => {
    sent.push(r.request().postDataJSON());
    return sent.length === 1 ? json(r, 1) : json(r, { code: 'P0001', message: 'You can\'t mute another moderator.' }, 400);
  });
  await page.goto('/staff');
  const r = report(page, 50);
  await r.getByRole('button', { name: /^Ban or mute / }).click();
  // It starts on the game the message is in.
  await expect(r.getByLabel('Where')).toHaveValue(GAME);
  // An hour's ban unless they choose longer.
  await expect(r.getByRole('button', { name: 'Ban for 1 hour', exact: true })).toBeDisabled();
  await r.getByRole('button', { name: '30 days' }).click();
  await expect(r.getByRole('button', { name: 'Mute', exact: true })).toBeDisabled();
  await r.getByLabel(/^Why/).fill('Insulting other players');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'reports-mute');
  await r.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(r.getByRole('status')).toContainText('is muted in');
  await r.getByRole('button', { name: /^Ban or mute / }).click();
  await r.getByLabel('Where').selectOption({ label: 'Everywhere' });
  await r.getByRole('button', { name: 'Until lifted' }).click();
  await r.getByLabel(/^Why/).fill('Again');
  expect(errors).toEqual([]);
  await r.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(r.getByRole('alert')).toHaveText('You can\'t mute another moderator.');
  expect(sent.map(({ g, days, why }) => ({ g, days, why }))).toEqual([{ g: GAME, days: 30, why: 'Insulting other players' }, { g: null, days: null, why: 'Again' }]);
});

test('the inbox shows a report in red, and looking at it is not opening it', async ({ page }) => {
  const errors = watch(page);
  const w = await desk(page, { reports: [RUDE] });
  await page.goto('/inbox');
  const item = page.locator('li[data-report]');
  await expect(item).toContainText('Reported: Rude or hurtful');
  await expect(item).toContainText('You are all terrible at this game');
  await expect(badge(page)).toHaveText('1');
  await page.waitForTimeout(1000);
  expect(w.notices[0].read_at).toBeNull();
  await shoot(page, 'reports-inbox');
  await item.getByRole('link', { name: 'open it' }).click();
  await expect(row(page, RUDE)).toBeInViewport();
  await expect(badge(page)).toHaveCount(0);
  expect(w.notices[0].read_at).not.toBeNull();
  expect(errors).toEqual([]);
});

test('someone who started a game sees what was reported on its Notice Board, and nothing about the report', async ({ page }) => {
  const errors = watch(page);
  await desk(page, { reports: [RUDE], moderates: GAME });
  await page.goto('/staff');
  await expect(page.getByRole('heading', { name: 'The Staff room is for the mod team' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Staff chat' })).toHaveCount(0);
  await expect(block(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Notice Board$/ })).toHaveAttribute('href', `/g/${GAME}/workshop?tab=notices`);
  await shoot(page, 'reports-game-moderator');
  // Their menu's moderator part has no Staff room (the path under the header names this page, so look only there).
  await page.getByRole('button', { name: /^Signed in as/ }).click();
  const powers = page.getByText('See the site as', { exact: true }).locator('..');
  await expect(powers).toContainText('A visitor');
  await expect(powers.getByRole('link', { name: 'Staff room' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(badge(page)).toHaveCount(0);
  await page.getByRole('link', { name: /Notice Board$/ }).click();
  await expect(page.getByRole('heading', { name: 'Notice Board' })).toBeVisible();
  const card = page.getByRole('listitem').filter({ hasText: 'A message here was reported' });
  await expect(card).toContainText('You are all terrible at this game');
  for (const words of ['Rude or hurtful', 'Robin', '1 report']) await expect(card).not.toContainText(words);
  await expect(card.getByRole('button')).toHaveText(['Remove message', 'Mark as spoiler']);
  await shoot(page, 'reports-notice-board-starter');
  expect(errors).toEqual([]);
});

test('a mod chosen for a game reads and closes its reports on the Notice Board', async ({ page }) => {
  await desk(page, { reports: [RUDE], moderates: GAME, chosen: true });
  await page.goto(`/g/${GAME}/workshop?tab=notices`);
  const card = page.getByRole('listitem').filter({ hasText: 'You are all terrible at this game' });
  await expect(card).toContainText('1 report');
  await expect(card).toContainText('Rude or hurtful');
  await expect(card.getByRole('button')).toHaveText(['Remove message', 'Mark as spoiler', 'It’s fine, dismiss']);
  await shoot(page, 'reports-notice-board');
});

test('players see no sign of a report', async ({ page }) => {
  await desk(page, { staff: false });
  await page.goto(`/g/${GAME}/forum?msg=${RUDE}`);
  await expect(row(page, RUDE)).toBeInViewport();
  await page.waitForTimeout(1000);
  await expect(page.locator('[data-flagged]')).toHaveCount(0);
  await expect(page.getByText('only moderators see this')).toHaveCount(0);
  await expect(badge(page)).toHaveCount(0);
});

test('a moderator seeing the site as a villager has no red number or outline', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('village:view-as', 'villager'));
  await desk(page);
  await page.goto(`/g/${GAME}/forum?msg=${RUDE}`);
  await expect(row(page, RUDE)).toBeInViewport();
  await page.waitForTimeout(1000);
  await expect(page.locator('[data-flagged]')).toHaveCount(0);
  await expect(badge(page)).toHaveCount(0);
});

test('a report sent without an account says so in the Staff room, with where to answer', async ({ page }) => {
  const errors = watch(page), w = await desk(page);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/staff_reports*`, (r) => json(r, [{
    id: 50, at: at(0.4), reason: 'rude', note: 'He means me', game_id: GAME, reporter_id: null, reporter_name: null, can_act: true, message_id: RUDE, draft_id: null, question_id: null, video_id: null,
    tier_placement_id: null, community_id: null, body: w.rows.find((m) => m.id === RUDE)!.body, spoiler: false, hidden: false, attachments: [], author_id: KESTREL, author_name: 'Kestrel', visitor: true, contact_email: 'jo@example.com' }]));
  await page.goto('/staff');
  await expect(report(page, 50)).toContainText('Reported without an account, answer to jo@example.com');
  await expect(report(page, 50)).toContainText('He means me');
  await expect(report(page, 50)).not.toContainText('Reported by');
  expect(errors).toEqual([]);
});
