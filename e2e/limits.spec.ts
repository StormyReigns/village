import { test, expect, type Page } from '@playwright/test';
import { GAME, ME, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// The settings ArchMods and the Admin change (docs/staff.md, "Settings"): limits by role, for the village and for one game. Who may
// change what, and that it's enforced, is checked in supabase/tests/limit-settings-check.mjs; the stand-in answers as the database does.
type Amounts = Record<string, number | null>;
interface Row { kind: string; section: string; title: string; note: string | null; per_game: boolean; single?: boolean; low?: number; high?: number; normal: Amounts; village: Amounts; here: Record<string, Amounts> }
const normal = (n: number, staff: number | null = n): Amounts => ({ new: n, villager: n, starter: n, mod: n, archmod: staff, admin: staff });

async function settings(page: Page, role: 'admin' | 'archmod' | 'mod') {
  const base = supabaseUrl(), since = new Date().toISOString();
  const rows: Row[] = [
    { kind: 'message', section: 'Chat and forum', title: 'Messages a minute', note: null, per_game: true, normal: { ...normal(10), new: 5 }, village: {}, here: {} },
    { kind: 'video', section: 'Videos', title: 'Videos an hour', note: 'For videos, an account is new for its first 7 days.', per_game: true, normal: normal(10, null), village: {}, here: {} },
    { kind: 'vote', section: 'Votes and communities', title: 'Votes an hour', note: null, per_game: false, normal: normal(120), village: {}, here: {} },
  ];
  if (role === 'admin') rows.push({ kind: 'video_rank_new', section: 'Which video comes first', title: 'Village\'s share for a new video, in percent', note: null, per_game: false, single: true, low: 0, high: 100, normal: normal(30), village: {}, here: {} });
  const sent: Record<string, unknown>[] = [];
  if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 });
  await fakeSignIn(page, 30);
  await stand(page, { ...await world(), staff: true });
  await page.route(`${base}/rest/v1/moderators*`, (r) => json(r, [{ game_id: role === 'mod' ? GAME : null, appointed_at: since }]));
  if (role === 'admin') await page.route(`${base}/rest/v1/profiles?*id=eq.${ME}*`, (r) => {
    const p = { id: ME, username: 'newcomer', display_name: 'Newcomer', is_founder: true, created_at: since };
    return json(r, r.request().headers().accept?.includes('vnd.pgrst.object') ? p : [p]);
  });
  await page.route(`${base}/rest/v1/rpc/staff_limits*`, (r) => {
    const g = (r.request().postDataJSON() as { p_game: string | null }).p_game;
    return json(r, rows.filter((x) => !g || x.per_game).map(({ here, ...x }) => ({ ...x, games: Object.keys(here), game: g ? here[g] ?? {} : {} })));
  });
  await page.route(`${base}/rest/v1/rpc/set_limit*`, (r) => {
    const a = r.request().postDataJSON() as { p_kind: string; p_game: string | null; p_amounts: Record<string, number | null | 'normal'> };
    sent.push(a);
    const row = rows.find((x) => x.kind === a.p_kind)!, to = a.p_game ? (row.here[a.p_game] ??= {}) : row.village;
    for (const [k, v] of Object.entries(a.p_amounts)) if (v === 'normal') delete to[k]; else to[k] = v;
    if (a.p_game && !Object.keys(to).length) delete row.here[a.p_game];
    return json(r, null);
  });
  return sent;
}
const limit = (page: Page, kind: string) => page.locator(`[data-limit="${kind}"]`);
const role = (page: Page, kind: string, r: string) => limit(page, kind).locator(`[data-role="${r}"]`);
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('a single number, such as a ranking weight, is one box', async ({ page }) => {
  const errors = watch(page), sent = await settings(page, 'admin'), row = limit(page, 'video_rank_new');
  await page.goto('/staff/settings');
  await row.getByRole('button', { name: /share for a new video/ }).click();
  await expect(row.getByRole('textbox')).toHaveCount(1);
  await expect(row.getByRole('button', { name: /^(Off|No limit)$/ })).toHaveCount(0);
  await row.getByRole('textbox').fill('101');
  await expect(row.getByRole('alert')).toHaveText('Use a whole number from 0 to 100.');
  await row.getByRole('textbox').fill('45');
  await shoot(page, 'limits-single');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(row).toContainText('45');
  expect(sent).toEqual([{ p_kind: 'video_rank_new', p_game: null, p_amounts: { villager: 45 } }]);
  expect(errors).toEqual([]);
});

test('the Admin changes a limit for some roles, sees what holds, and puts it back', async ({ page }) => {
  const errors = watch(page), sent = await settings(page, 'admin');
  await page.goto('/staff/settings');
  await expect(limit(page, 'video')).toContainText('New accounts, Villagers, Starters and Game mods 10 · ArchMods and Admin no limit');
  await shoot(page, 'limits-list');
  await limit(page, 'video').getByRole('button', { name: /Videos an hour/ }).click();
  const save = limit(page, 'video').getByRole('button', { name: 'Save' });
  await expect(save).toBeDisabled();
  // Only the people chosen by hand can go without a limit.
  await expect(role(page, 'video', 'villager').getByRole('button', { name: 'No limit' })).toHaveCount(0);
  await role(page, 'video', 'villager').getByRole('textbox').fill('2000');
  await expect(limit(page, 'video').getByRole('alert')).toHaveText('Villagers: a whole number from 0 to 1000.');
  await expect(save).toBeDisabled();
  await role(page, 'video', 'villager').getByRole('textbox').fill('4');
  await role(page, 'video', 'new').getByRole('button', { name: 'Off' }).click();
  await role(page, 'video', 'mod').getByRole('button', { name: 'No limit' }).click();
  await role(page, 'video', 'admin').getByRole('textbox').fill('30');
  await fits(page);
  await shoot(page, 'limits-editing');
  await save.click();
  await expect(limit(page, 'video').getByRole('status')).toHaveText('Saved. It counts from now on.');
  expect(sent).toEqual([{ p_kind: 'video', p_game: null, p_amounts: { new: 0, villager: 4, mod: null, admin: 30 } }]);
  await expect(limit(page, 'video')).toContainText('New accounts off · Villagers 4 · Starters 10 · Game mods and ArchMods no limit · Admin 30');
  await expect(limit(page, 'video')).toContainText('Changed');
  await limit(page, 'video').getByRole('button', { name: /Videos an hour/ }).click();
  await limit(page, 'video').getByRole('button', { name: 'Back to normal' }).click();
  await save.click();
  await expect(limit(page, 'video').getByRole('status')).toBeVisible();
  expect(sent[1].p_amounts).toEqual({ new: 'normal', villager: 'normal', mod: 'normal', admin: 'normal' });
  await expect(limit(page, 'video')).not.toContainText('Changed');
  expect(errors).toEqual([]);
});

test('one game gets its own; the village says where it differs; an ArchMod leaves the Admin’s alone', async ({ page }) => {
  const errors = watch(page), sent = await settings(page, 'archmod');
  await page.goto(`/staff/settings?game=${GAME}`);
  await expect(page.getByRole('combobox', { name: 'Where' })).toHaveValue(GAME);
  // What can't differ by game isn't offered.
  await expect(limit(page, 'message')).toBeVisible();
  await expect(limit(page, 'vote')).toHaveCount(0);
  await limit(page, 'message').getByRole('button', { name: /Messages a minute/ }).click();
  await expect(role(page, 'message', 'admin')).toContainText('only the Admin changes this');
  await role(page, 'message', 'villager').getByRole('textbox').fill('2');
  await fits(page);
  await limit(page, 'message').getByRole('button', { name: 'Save' }).click();
  await expect(limit(page, 'message').getByRole('status')).toBeVisible();
  expect(sent).toEqual([{ p_kind: 'message', p_game: GAME, p_amounts: { villager: 2 } }]);
  await page.getByRole('combobox', { name: 'Where' }).selectOption({ label: 'The whole village' });
  await expect(limit(page, 'vote')).toBeVisible();
  await expect(limit(page, 'message')).toContainText('Villagers, Starters, Game mods, ArchMods and Admin 10');
  await expect(limit(page, 'message')).toContainText('Different in');
  await expect(page).toHaveURL(/\/staff\/settings$/);
  expect(errors).toEqual([]);
});

test('a game mod is told whose settings these are', async ({ page }) => {
  await settings(page, 'mod');
  await page.goto('/staff/settings');
  await expect(page.getByRole('heading', { name: 'Settings are for ArchMods and the Admin' })).toBeVisible();
  await expect(page.locator('[data-limit]')).toHaveCount(0);
});
