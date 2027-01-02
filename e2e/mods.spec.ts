import { test, expect, type Page } from '@playwright/test';
import { ask, GAME, KESTREL, ME, message, NAME, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 51 (docs/staff.md): the mod team, tagging the mods, 1-hour bans and their review, the log, and the message to the
// reporter. Who may do what, and who's told, is decided in the database and checked in supabase/tests/mod-team-check.mjs;
// the stand-in here answers as it does. On a phone 390 px wide.
const OOT = 'ocarina-of-time', RUDE = 850001, TALK = 850002;
const ANA = { id: '66666666-6666-4666-8666-666666666666', username: 'ana_oot', display_name: 'Ana' };
type Role = 'admin' | 'archmod' | 'mod' | 'starter' | 'none';
interface Call { name: string; args: Record<string, unknown> }
interface Member { profile_id: string; name: string; username: string; game_id: string | null; role: string; since: string; by_name: string | null; can_remove: boolean }
interface Ban { id: number; made: number; reason: string; game_id: string | null; open: boolean }
interface Team extends World { calls: Call[]; team: Member[]; bans: Ban[]; log: Record<string, unknown>[]; trouble: Record<string, unknown>[]; games: { id: string; status: string }[]; /** The database's clock, ahead of ours by this. */ ahead: number }

async function staff(page: Page, role: Role): Promise<Team> {
  const base = supabaseUrl(), village = role === 'admin' || role === 'archmod', onTeam = village || role === 'mod';
  const since = new Date().toISOString();
  const w: Team = { ...await world(), staff: role !== 'none', calls: [], bans: [], log: [], trouble: [], games: [], ahead: 0, team: [
    { profile_id: 'f', name: 'Matt', username: 'matt', game_id: null, role: 'admin', since, by_name: null, can_remove: false },
    { profile_id: KESTREL, name: 'Kestrel', username: 'kestrel_fw', game_id: GAME, role: 'starter', since, by_name: null, can_remove: village },
  ] };
  w.rows.push(message(RUDE, 'You are all terrible at this game', 1, { thread_key: 'post:800001' }), message(TALK, 'Nobody asked for your map', 1, { scope: 'talk', game_id: null, thread_key: 'post:800006' }));
  if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 });
  await fakeSignIn(page, 30);
  await stand(page, w);
  const rows = { admin: [{ game_id: null, appointed_at: null }], archmod: [{ game_id: null, appointed_at: since }], mod: [{ game_id: GAME, appointed_at: since }], starter: [{ game_id: GAME, appointed_at: null }], none: [] }[role];
  await page.route(`${base}/rest/v1/moderators*`, (r) => json(r, rows));
  if (role === 'admin') await page.route(`${base}/rest/v1/profiles?*id=eq.${ME}*`, (r) => {
    const p = { id: ME, username: 'newcomer', display_name: 'Newcomer', is_founder: true, created_at: since };
    return json(r, r.request().headers().accept?.includes('vnd.pgrst.object') ? p : [p]);
  });
  // The site's server asks the database who this is, and it knows no made-up Admin: what a real one is told off the live site.
  if (role === 'admin') await page.route('**/api/pushes', (r) => json(r, { pushes: null }));
  await page.route(`${base}/rest/v1/profiles?*or=*`, (r) => json(r, [ANA]));
  await page.route(`${base}/rest/v1/staff_messages*`, (r) => json(r, []));
  const rpc = (name: string, answer: (a: Record<string, unknown>) => unknown) => page.route(`${base}/rest/v1/rpc/${name}*`, (r) => {
    const args = (r.request().postDataJSON() ?? {}) as Record<string, unknown>, got = answer(args);
    return typeof got === 'string' ? json(r, { code: 'P0001', message: got }, 400) : json(r, got);
  });
  const did = (name: string, args: Record<string, unknown>, line: Record<string, unknown>) => {
    w.calls.push({ name, args });
    w.log.unshift({ id: w.log.length + 1, at: new Date().toISOString(), actor: ME, actor_name: 'Newcomer', game_id: null, target: KESTREL, target_name: 'Kestrel', message_id: null, draft_id: null, subject: null, reason: null, wants_update: null, ...line });
  };
  const denied = 'The Staff room is for moderators.';
  w.games.push({ id: GAME, status: 'live' }, { id: OOT, status: 'prelaunch' });
  const standing = (id: string) => w.games.find((g) => g.id === id)!;
  await rpc('take_down_game', (a) => { standing(a.gid as string).status = 'archived'; did('down', a, { action: 'game_taken_down', game_id: a.gid, target: null, target_name: null, subject: 'Ocarina of Time', reason: a.why }); return null; });
  await rpc('restore_game', (a) => { standing(a.gid as string).status = 'prelaunch'; did('back', a, { action: 'game_restored', game_id: a.gid, target: null, target_name: null, subject: 'Ocarina of Time', reason: a.why }); return null; }); // The real one answers with its new state; here a word would be a refusal.
  await rpc('staff_stats', () => (onTeam ? { villagers: 2, new_this_week: 0, active_this_week: 1, games_live: 2, games_building: 0, published_this_week: 0,
    games: [{ id: GAME, title: NAME, status: standing(GAME).status, mine: true, waiting: 0, flags: 1, notices: 0 }, { id: OOT, title: 'Ocarina of Time', status: standing(OOT).status, mine: village, waiting: 0, flags: 0, notices: 0 }] } : denied));
  await rpc('staff_feed', () => []);
  await rpc('villager_mutes', () => []);
  // One report in a game, one in Village talk: a game's mod reads both, and acts on their own game's.
  await rpc('staff_reports', () => (onTeam ? [[RUDE, GAME, 'rude', true], [TALK, null, 'spam', false]].map(([id, g, reason, wants], i) => {
    const m = w.rows.find((x) => x.id === id)!, act = village || g === GAME;
    return { id: 50 + i, at: m.created_at, reason, note: null, game_id: g, reporter_id: act ? 'r' : null, reporter_name: act ? 'Robin' : null, can_act: act, message_id: id, draft_id: null, question_id: null, video_id: null,
      tier_placement_id: null, community_id: null, body: m.body, spoiler: false, hidden: false, attachments: [], author_id: m.author_id, author_name: 'Kestrel', wants_update: wants };
  }) : denied));
  await rpc('staff_team', () => (onTeam ? w.team : denied));
  await rpc('appoint_moderator', (a) => {
    if (a.g === null && role !== 'admin') return 'Only the Admin appoints ArchMods.';
    did('appoint', a, { action: a.g ? 'mod_added' : 'archmod_added', game_id: a.g, target_name: a.who === ANA.id ? 'Ana' : 'Kestrel' });
    const had = w.team.find((m) => m.profile_id === a.who && m.game_id === a.g);
    if (had) had.role = 'mod';
    else w.team.push({ profile_id: ANA.id, name: 'Ana', username: ANA.username, game_id: a.g as string | null, role: a.g ? 'mod' : 'archmod', since, by_name: 'Newcomer', can_remove: true });
    return null;
  });
  await rpc('remove_moderator', (a) => {
    did('remove', a, { action: a.g ? 'mod_removed' : 'archmod_removed', game_id: a.g, target_name: 'Ana' });
    w.team = w.team.filter((m) => m.profile_id !== a.who || m.game_id !== a.g);
    return null;
  });
  const now = () => Date.now() + w.ahead;
  await rpc('ban_villager', (a) => {
    if (!village && a.g !== GAME) return 'Only a moderator can mute someone here.';
    const id = 70 + w.bans.length;
    w.bans.push({ id, made: now(), reason: a.why as string, game_id: a.g as string | null, open: true });
    did('ban', a, { action: 'banned', game_id: a.g, subject: '1 hour', reason: a.why });
    return id;
  });
  await rpc('mute_villager', (a) => { did('mute', a, { action: 'muted', game_id: a.g, subject: `${a.days} days`, reason: a.why }); return 1; });
  await rpc('staff_bans', () => (onTeam ? w.bans.filter((b) => b.open).map((b) => ({ id: b.id, at: new Date(b.made - w.ahead).toISOString(), who: KESTREL, who_name: 'Kestrel', game_id: b.game_id, reason: b.reason,
    until: new Date(b.made + 3600000).toISOString(), in_force: b.made + 3600000 > now(), lifted_at: null, by_name: 'Newcomer', earlier: 0, can_review: village })) : denied));
  await rpc('review_ban', (a) => {
    if (!village) return 'Only ArchMods and the Admin review bans.';
    const b = w.bans.find((x) => x.id === a.p_ban)!;
    b.open = false;
    did('review', a, { action: { extend: 'ban_extended', keep: 'ban_kept', retract: 'ban_retracted' }[a.p_decision as string], game_id: b.game_id, subject: a.p_days ? `${a.p_days} days` : null, reason: a.p_note });
    return null;
  });
  await rpc('staff_trouble', () => (village ? w.trouble : 'This list is for the ArchMods and the Admin.'));
  await rpc('staff_log', (a) => (onTeam ? w.log.filter((l) => (!a.p_game || l.game_id === a.p_game) && (!a.p_before || Number(l.id) < Number(a.p_before))) : denied));
  return w;
}

const desktop = () => test.info().project.name === 'desktop';
const box = (page: Page) => page.getByRole('combobox', { name: 'Reply' });
const offered = (page: Page) => page.getByRole('listbox', { name: 'Mention someone' }).getByRole('option');
const send = (page: Page) => page.getByRole('button', { name: 'Send', exact: true }).last();
const bans = (page: Page) => page.getByRole('region', { name: 'Bans to review' });
const report = (page: Page, id: number) => page.getByRole('region', { name: 'Open reports' }).locator(`[data-report="${id}"]`);
const team = (page: Page) => page.getByRole('region', { name: 'Mod team' });
const openTab = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('"@" alone offers the mods: this game’s first in a game, the ArchMods first in Village talk; a game’s name narrows it', async ({ page }) => {
  const errors = watch(page);
  await staff(page, 'none');
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  await box(page).click();
  await page.keyboard.type('@');
  await expect(offered(page).nth(0)).toContainText('@fe-mods');
  await expect(offered(page).nth(1)).toContainText('@archmods');
  await expect(offered(page).nth(2)).toContainText('@oot-mods');
  // People in the chat come after.
  await expect(offered(page).filter({ hasText: '@Kestrel' })).toHaveCount(1);
  await fits(page);
  await shoot(page, 'mods-tags-game');
  await page.goto('/talk?chat=post:800006');
  await box(page).click();
  await page.keyboard.type('@');
  await expect(offered(page).nth(0)).toContainText('@archmods');
  // Every game's, however many there are now.
  await expect(offered(page).filter({ hasText: '@fe-mods' })).toHaveCount(1);
  await expect(offered(page).filter({ hasText: '@oot-mods' })).toHaveCount(1);
  await shoot(page, 'mods-tags-talk');
  await page.keyboard.type('zelda');
  await expect(offered(page).filter({ hasText: '-mods' })).toHaveCount(1);
  await expect(offered(page).nth(0)).toContainText('@oot-mods');
  expect(errors).toEqual([]);
});

test('a picked tag, and "@mods" typed by hand, are sent as the group and read as its name', async ({ page }) => {
  const errors = watch(page), w = await staff(page, 'none');
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  await box(page).click();
  await page.keyboard.type('Help @oot');
  await offered(page).filter({ hasText: '@oot-mods' }).click();
  await expect(box(page)).toHaveValue('Help @oot-mods ');
  await send(page).click();
  await expect.poll(() => w.rows.at(-1)!.body).toBe(`Help <@mods:${OOT}>`);
  await expect(page.locator('[data-message]').last()).toContainText('Help @oot-mods');
  await box(page).fill('@mods this is urgent');
  await send(page).click();
  await expect.poll(() => w.rows.at(-1)!.body).toBe(`<@mods:${GAME}> this is urgent`);
  await expect(page.locator('[data-message]').last().locator('[data-mod-tag]')).toHaveText('@fe-mods');
  expect(errors).toEqual([]);
});

test('someone the tag reaches has it in their inbox and marked in the chat', async ({ page }) => {
  const errors = watch(page), w = await staff(page, 'mod');
  w.rows.push(message(850010, `<@mods:${GAME}> please look`, 0.1, { thread_key: 'post:800001' }));
  await page.route(`${supabaseUrl()}/rest/v1/chat_mentions*`, (r) => json(r, r.request().method() === 'GET' ? [{ message_id: 850010, why: 'mods', scope: 'game', game_id: GAME, thread_key: 'post:800001', read_at: null, created_at: new Date().toISOString() }] : []));
  await page.goto('/inbox');
  const item = page.getByRole('listitem').filter({ hasText: 'called the mods' });
  await expect(item).toContainText('@mods please look');
  await item.getByRole('link').click();
  await expect(page.locator('#msg-850010')).toBeInViewport();
  await expect(page.locator('#msg-850010')).toHaveCSS('box-shadow', /inset/);
  expect(errors).toEqual([]);
});

for (const role of ['archmod', 'admin'] as const) {
  test(`${role === 'admin' ? 'the Admin' : 'an ArchMod'} chooses and removes a game mod${role === 'admin' ? ', and ArchMods' : ', but no ArchMods'}`, async ({ page }) => {
    const errors = watch(page), w = await staff(page, role);
    await page.goto('/staff');
    if (!desktop()) await openTab(page, 'Tools');
    await expect(team(page).locator('[data-team="admin"]')).toContainText('Matt');
    const add = async (as: string) => {
      await team(page).getByRole('button', { name: 'Add a mod' }).click();
      await team(page).getByLabel('Who').fill('ana');
      await team(page).getByRole('button', { name: /^Ana/ }).click();
      await team(page).getByLabel('Looks after').selectOption({ label: as });
      await team(page).getByRole('button', { name: 'Add to the team' }).click();
    };
    await team(page).getByRole('button', { name: 'Add a mod' }).click();
    await expect(team(page).getByRole('option', { name: /ArchMod/ })).toHaveCount(role === 'admin' ? 1 : 0);
    await team(page).getByRole('button', { name: 'Cancel' }).click();
    await add('Ocarina of Time');
    await expect(team(page).getByRole('status')).toContainText('Ana is a mod of Ocarina of Time now.');
    await expect(team(page).locator(`[data-team="${OOT}"]`)).toContainText('Ana');
    await fits(page);
    await shoot(page, `mods-team-${role}`);
    await team(page).getByRole('button', { name: 'Remove Ana' }).click();
    await team(page).getByRole('button', { name: 'Remove Ana' }).click();
    await expect(team(page).locator(`[data-team="${OOT}"]`)).toHaveCount(0);
    // Someone who only started a game, with one press.
    await team(page).getByRole('button', { name: 'Make a mod' }).click();
    await expect(team(page).getByRole('status')).toContainText(`Kestrel is a mod of ${NAME} now.`);
    const want: Call[] = [{ name: 'appoint', args: { who: ANA.id, g: OOT } }, { name: 'remove', args: { who: ANA.id, g: OOT } }, { name: 'appoint', args: { who: KESTREL, g: GAME } }];
    if (role === 'admin') {
      await add('Every game (ArchMod)');
      await expect(team(page).locator('[data-team="archmod"]')).toContainText('Ana');
      want.push({ name: 'appoint', args: { who: ANA.id, g: null } });
    }
    expect(w.calls).toEqual(want);
    expect(errors).toEqual([]);
  });
}

test('a game mod is in the Staff room, bans for 1 hour in their own game only, and leaves the review to an ArchMod', async ({ page }) => {
  const errors = watch(page), w = await staff(page, 'mod');
  await page.goto('/staff');
  await expect(page.getByRole('region', { name: 'Open reports' }).locator('[data-report]')).toHaveCount(2);
  // Another place's report: to read, with nobody named, and nothing to press.
  await expect(report(page, 51)).toContainText('ArchMods can act on this one');
  await expect(report(page, 51)).not.toContainText('Robin');
  await expect(report(page, 51).getByRole('button')).toHaveCount(0);
  const r = report(page, 50);
  await r.getByRole('button', { name: 'Ban Kestrel for 1 hour' }).click();
  // Only their game to choose, and only the hour.
  await expect(r.getByLabel('Where').getByRole('option')).toHaveText([NAME]);
  await expect(r.getByRole('button', { name: '30 days' })).toHaveCount(0);
  await r.getByLabel(/^Why/).fill('Insulting other players');
  await fits(page);
  await shoot(page, 'mods-ban');
  await r.getByRole('button', { name: 'Ban for 1 hour', exact: true }).click();
  await expect(r.getByRole('status')).toContainText(`Kestrel is banned in ${NAME} for 1 hour. An ArchMod will review it.`);
  expect(w.calls).toEqual([{ name: 'ban', args: { who: KESTREL, g: GAME, why: 'Insulting other players' } }]);
  await expect(bans(page)).toContainText('Insulting other players');
  await expect(bans(page)).toContainText('An ArchMod will extend, keep or retract it.');
  await expect(bans(page).getByRole('button')).toHaveCount(0);
  if (!desktop()) await openTab(page, 'Tools');
  await expect(team(page)).toContainText('Kestrel');
  await expect(team(page).getByRole('button')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('an ArchMod extends, keeps and retracts bans, also once the hour is over, and each is in the log', async ({ page }) => {
  const errors = watch(page), w = await staff(page, 'archmod');
  w.bans.push(...['Spam', 'Rude', 'By mistake'].map((reason, i) => ({ id: 70 + i, made: Date.now(), reason, game_id: i ? GAME : null, open: true })));
  await page.goto('/staff');
  const ban = (id: number) => bans(page).locator(`[data-ban="${id}"]`);
  await expect(ban(70)).toContainText(/Everywhere · by Newcomer · now · ends at \d/);
  await ban(70).getByRole('button', { name: 'Extend' }).click();
  await ban(70).getByRole('button', { name: '7 days' }).click();
  await ban(70).getByLabel(/^Why/).fill('Third time');
  await fits(page);
  await shoot(page, 'mods-review');
  await ban(70).getByRole('button', { name: 'Extend it' }).click();
  await expect(ban(70)).toHaveCount(0);
  // An hour later, by the database's clock.
  w.ahead = 61 * 60_000;
  await page.reload();
  await expect(ban(71)).toContainText('its hour is over');
  await ban(71).getByRole('button', { name: 'Keep' }).click();
  await ban(71).getByRole('button', { name: 'Keep it' }).click();
  await expect(ban(71)).toHaveCount(0);
  await ban(72).getByRole('button', { name: 'Retract' }).click();
  await ban(72).getByRole('button', { name: 'Retract it' }).click();
  await expect(bans(page)).toHaveCount(0);
  expect(w.calls.map((c) => c.args)).toEqual([
    { p_ban: 70, p_decision: 'extend', p_days: 7, p_note: 'Third time' }, { p_ban: 71, p_decision: 'keep', p_days: null, p_note: null }, { p_ban: 72, p_decision: 'retract', p_days: null, p_note: null },
  ]);
  await openTab(page, 'Mod log');
  const lines = page.getByRole('region', { name: 'Mod log' }).locator('[data-action]');
  await expect(lines).toHaveText([/Newcomer retracted the ban on Kestrel/, /Newcomer kept the 1-hour ban on Kestrel/, /Newcomer extended the ban on Kestrel: 7 days.*“Third time”.*The village · now/]);
  await page.getByRole('region', { name: 'Mod log' }).getByLabel('Which game').selectOption({ label: NAME });
  await expect(lines).toHaveCount(2);
  await fits(page);
  await shoot(page, 'mods-log');
  expect(errors).toEqual([]);
});

test('a ban from the message itself, in its chat', async ({ page }) => {
  const errors = watch(page), w = await staff(page, 'mod');
  await page.goto(`/g/${GAME}/forum?msg=${RUDE}`);
  const row = page.locator(`#msg-${RUDE}`);
  await expect(row).toBeInViewport();
  if (desktop()) { await row.hover(); await row.getByRole('button', { name: 'Message options' }).click(); } else {
    await row.getByRole('button', { name: 'Message options' }).focus();
    await page.keyboard.press('Enter');
  }
  await page.getByRole('button', { name: 'Ban for 1 hour' }).click();
  const form = row.getByRole('form', { name: 'Ban Kestrel' });
  await form.getByLabel(/^Why/).fill('Insulting other players');
  await shoot(page, 'mods-ban-chat');
  await form.getByRole('button', { name: 'Ban for 1 hour' }).click();
  await expect(row.getByRole('status')).toContainText('is banned in');
  expect(w.calls).toEqual([{ name: 'ban', args: { who: KESTREL, g: GAME, why: 'Insulting other players' } }]);
  expect(errors).toEqual([]);
});

test('an ArchMod takes a launched game down and puts it back, each with why, and it’s in the log', async ({ page }) => {
  const errors = watch(page), w = await staff(page, 'archmod');
  await page.goto('/staff');
  if (!desktop()) await openTab(page, 'Tools');
  const row = page.locator(`[data-game="${OOT}"]`);
  await row.getByRole('button', { name: 'Take Ocarina of Time down' }).click();
  const down = row.getByRole('form', { name: 'Take Ocarina of Time down' });
  await expect(down).toContainText('Nothing is deleted, and you can put it back.');
  await expect(down.getByRole('button', { name: 'Take it down' })).toBeDisabled();
  await down.getByLabel(/^Why/).fill('Its makers asked');
  await fits(page);
  await shoot(page, 'mods-take-down');
  await down.getByRole('button', { name: 'Take it down' }).click();
  await expect(row).toContainText('taken down');
  // Its own pages are gone, so the list no longer goes there.
  await expect(row.getByRole('link')).toHaveCount(0);
  await row.getByRole('button', { name: 'Put it back' }).click();
  const back = row.getByRole('form', { name: 'Put Ocarina of Time back' });
  await back.getByLabel(/^Why/).fill('They said yes');
  await fits(page);
  await back.getByRole('button', { name: 'Put it back' }).click();
  await expect(row).not.toContainText('taken down');
  await expect(row.getByRole('link')).toHaveCount(2);
  expect(w.calls).toEqual([{ name: 'down', args: { gid: OOT, why: 'Its makers asked' } }, { name: 'back', args: { gid: OOT, why: 'They said yes' } }]);
  await openTab(page, 'Mod log');
  await expect(page.getByRole('region', { name: 'Mod log' }).locator('[data-action]')).toHaveText([/Newcomer put back Ocarina of Time.*“They said yes”/, /Newcomer took down Ocarina of Time.*“Its makers asked”/]);
  expect(errors).toEqual([]);
});

test('a game’s mod isn’t offered to take one down', async ({ page }) => {
  await staff(page, 'mod');
  await page.goto('/staff');
  if (!desktop()) await openTab(page, 'Tools');
  await expect(page.locator(`[data-game="${GAME}"]`).getByRole('link')).toHaveCount(2);
  await expect(page.locator('[data-game]').getByRole('button')).toHaveCount(0);
});

test('what broke on the site is one line in the Staff room, for ArchMods only, and opens to a list', async ({ page }) => {
  const errors = watch(page), w = await staff(page, 'archmod'), mins = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
  const broke = (id: number, o: Record<string, unknown>) => ({ id, browser: true, name: 'TypeError', line: "Cannot read properties of undefined (reading 'name')", stack: 'go src/a.js:1:2', path: '/g/fortunes-weave/items', build: 'abc1234', first_at: mins(900), last_at: mins(12), times: 1240, ...o });
  w.trouble = [broke(1, {}), broke(2, { browser: false, line: 'It broke', stack: '', path: `/g/${'a'.repeat(100)}`, build: '', last_at: mins(300), times: 1 })];
  await page.goto('/staff');
  if (!desktop()) await openTab(page, 'Tools');
  const list = page.getByRole('region', { name: 'Trouble' }), rows = list.getByRole('listitem');
  await expect(list).toContainText('2 errors in 14 days · latest: 12 min');
  await expect(rows).toHaveCount(0);
  await list.getByRole('button', { name: /Trouble/ }).click();
  await expect(rows.nth(0)).toContainText("Cannot read properties of undefined (reading 'name')In a browser, on /g/fortunes-weave/items1,240 times · last: 12 min · deploy abc1234");
  await expect(rows.nth(1)).toContainText('Once · last: 5 h · deploy unknown');
  await expect(rows.nth(0).getByText('go src/a.js:1:2')).toBeHidden();
  await rows.nth(0).getByText('For a fix').click();
  await expect(rows.nth(0).getByText('go src/a.js:1:2')).toBeVisible();
  await fits(page);
  await shoot(page, 'staff-trouble');
  expect(errors).toEqual([]);
});

test('what broke while the Staff room was open is there on coming back to it, and no all-clear stands over it', async ({ page }) => {
  const errors = watch(page), w = await staff(page, 'archmod'), asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/rpc/staff_trouble') && r.method() === 'POST') asked.push(r.url()); });
  await page.route('**/rest/v1/rpc/staff_stats*', (r) => json(r, { villagers: 2, new_this_week: 0, active_this_week: 1, games_live: 1, games_building: 0, published_this_week: 0, games: [] }));
  await page.goto('/staff');
  if (!desktop()) await openTab(page, 'Tools');
  const list = page.getByRole('region', { name: 'Trouble' }), clear = page.getByText('Nothing waiting in your games.', { exact: true });
  await expect(clear).toBeVisible();
  await expect(list).toHaveCount(0);
  const now = new Date().toISOString(), broke = (id: number) => ({ id, browser: false, name: 'Error', line: `It broke ${id}`, stack: '', path: '/', build: 'abc1234', first_at: now, last_at: now, times: 1 });
  const sight = (to: string) => page.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, to);
  w.trouble = [broke(1)];
  const before = asked.length;
  await sight('hidden');
  await page.waitForTimeout(300);
  expect(asked).toHaveLength(before);
  await sight('visible');
  await expect(list).toContainText('1 error in 14 days');
  await expect(clear).toHaveCount(0);
  await shoot(page, 'staff-trouble-back');
  if (!desktop()) {
    w.trouble = [broke(2), broke(1)];
    await openTab(page, 'Staff chat');
    await openTab(page, 'Tools');
    await expect(list).toContainText('2 errors in 14 days');
  }
  expect(errors).toEqual([]);
});

test('a game’s mod isn’t shown what broke, and with nothing broken there is no line', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/rpc/staff_trouble')) asked.push(r.url()); });
  await staff(page, 'mod');
  await page.goto('/staff');
  if (!desktop()) await openTab(page, 'Tools');
  await expect(team(page)).toBeVisible();
  expect(asked).toEqual([]);
  await expect(page.getByRole('region', { name: 'Trouble' })).toHaveCount(0);
});

test('the Admin is told when phone alerts aren’t working, and why; nothing while both do', async ({ page }) => {
  const errors = watch(page), alerts = page.getByRole('list', { name: 'Phone alerts' });
  let pushes: Record<string, unknown> | null = { errors: 'off', reports: 404 }, asked = 0;
  await staff(page, 'admin');
  await page.route('**/api/pushes', (r) => { asked += 1; return r.fulfill({ json: { pushes } }); });
  const open = async () => { const was = asked; await page.goto('/staff'); if (!desktop()) await openTab(page, 'Tools'); await expect(team(page)).toBeVisible(); await expect.poll(() => asked).toBeGreaterThan(was); };
  await open();
  await expect(alerts.getByRole('listitem')).toHaveText(['Phone alerts for errors are off: the site has no Discord link (ERRORS_DISCORD_WEBHOOK).',
    'Phone alerts for serious reports are off: Discord doesn’t know the link any more (404, REPORTS_DISCORD_WEBHOOK).']);
  await alerts.scrollIntoViewIfNeeded();
  await fits(page);
  await shoot(page, 'staff-phone-alerts');
  pushes = { errors: null, reports: null };
  await open();
  await page.waitForTimeout(500);
  await expect(alerts).toHaveCount(0);
  // A copy of the site that isn't the live one has nothing to say.
  pushes = null;
  await open();
  await page.waitForTimeout(500);
  await expect(alerts).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('an ArchMod’s page doesn’t ask about phone alerts', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/pushes')) asked.push(r.url()); });
  await staff(page, 'archmod');
  await page.goto('/staff');
  if (!desktop()) await openTab(page, 'Tools');
  await expect(team(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
});

test('whether phone alerts work is told to nobody else: signed out and a villager are refused', async ({ page }) => {
  const ask = async () => { const r = await page.request.get('/api/pushes'); return [r.status(), r.headers()['cache-control'], await r.json()]; };
  const refused = [403, 'no-store', { pushes: null }];
  expect(await ask()).toEqual(refused);
  // The cookie of a made-up sign-in, which the database refuses: with one it takes, push-check.test.ts.
  await staff(page, 'none');
  expect(await ask()).toEqual(refused);
});

test('someone who only started a game isn’t in the Staff room', async ({ page }) => {
  await staff(page, 'starter');
  await page.goto('/staff');
  await expect(page.getByRole('heading', { name: 'The Staff room is for the mod team' })).toBeVisible();
  await expect(team(page)).toHaveCount(0);
});

test('the reporter is asked whether they want an update, and their answer is on the report', async ({ page }) => {
  const errors = watch(page), base = supabaseUrl(), said: unknown[] = [];
  await staff(page, 'none');
  const row = { id: 95, profile_id: ME, game_id: GAME, type: 'report_sent', read_at: null as string | null, created_at: new Date().toISOString(), payload: { flag: 50, reason: 'rude', where: `${NAME} › Help`, title: 'Your report was sent',
    body: `Your report of 'Rude or hurtful' on ${NAME} › Help was sent to the Village Staff. They will review it and follow up when able.` } as Record<string, unknown> };
  await page.route(`${base}/rest/v1/inbox*`, (r) => {
    if (r.request().method() === 'PATCH') { row.read_at = new Date().toISOString(); return r.fulfill({ status: 204 }); }
    return json(r, ask(r.request().url(), [row]));
  });
  await page.route(`${base}/rest/v1/rpc/answer_report*`, (r) => { const a = r.request().postDataJSON(); said.push(a); row.payload.answer = a.p_wants; return json(r, null); });
  await page.goto('/inbox');
  const item = page.getByRole('listitem').filter({ hasText: 'Your report was sent' });
  await expect(item).toContainText(`Your report of 'Rude or hurtful' on ${NAME} › Help was sent to the Village Staff. They will review it and follow up when able.`);
  await expect(item).toContainText('Do you require an update from the staff team?');
  await expect(item).toContainText('Certain details may not be shared with the reporter, and the individual reported will never know who reported them.');
  await fits(page);
  await item.getByRole('button', { name: 'Yes' }).click();
  await expect(item.getByRole('button', { name: 'Yes' })).toHaveAttribute('aria-pressed', 'true');
  await shoot(page, 'mods-reporter');
  await page.reload();
  await expect(item.getByRole('button', { name: 'Yes' })).toHaveAttribute('aria-pressed', 'true');
  await item.getByRole('button', { name: 'No' }).click();
  await expect(item.getByRole('status')).toContainText('no update needed');
  expect(said).toEqual([{ p_flag: 50, p_wants: true }, { p_flag: 50, p_wants: false }]);
  expect(errors).toEqual([]);
});

test('staff see the reporter’s answer on the report', async ({ page }) => {
  await staff(page, 'archmod');
  await page.goto('/staff');
  await expect(report(page, 50).locator('[data-wants-update="true"]')).toHaveText('Robin wants an update');
  await expect(report(page, 51).locator('[data-wants-update="false"]')).toHaveText('Robin doesn’t need an update');
  await expect(page.getByRole('region', { name: 'Open reports' }).getByRole('button', { name: 'Ban or mute Kestrel' })).toHaveCount(2);
  await shoot(page, 'mods-reports');
});
