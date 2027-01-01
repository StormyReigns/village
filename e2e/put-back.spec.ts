import { test, expect, type Page } from '@playwright/test';
import { fakeSignIn, json, shoot, supabaseKey, supabaseUrl, watch } from './helpers';

// Putting an entry back and undoing a sheet (docs/workshop.md, "Earlier versions"). Who may, and what it does to the entries, is the
// database's part: supabase/tests/put-back-check.mjs. Its two functions are stood in for here, so nothing is changed.
const GAME = 'fortunes-weave', ME = '99999999-9999-4999-8999-999999999999', SHEET = '00000000-0000-4000-8000-0000000000b1', ROW = '00000000-0000-4000-8000-0000000000b2';
const PERSON = { username: 'juniper', display_name: 'Juniper' };
type Content = { name: string; description?: string };

test.beforeEach(async ({ page }) => { if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 }); });

async function eshmel() {
  const res = await fetch(`${supabaseUrl()}/rest/v1/card_pointers?select=card:cards!inner(id,slug,block_key,game_id),revision:card_revisions(id,content)&channel=eq.stable&card.game_id=eq.${GAME}&card.block_key=eq.units&card.slug=eq.eshmel`, { headers: { apikey: supabaseKey() } });
  const [row] = await res.json() as { card: { id: string }; revision: { id: number; content: Content } }[];
  return { card: row.card.id, live: row.revision.id, content: row.revision.content };
}

/** Signs in as a moderator of the game, or as a player, with Eshmel's two versions and the two functions stood in. */
async function stand(page: Page, mod: boolean, answer: (name: string, args: Record<string, unknown>) => unknown) {
  const base = supabaseUrl(), e = await eshmel(), calls: { name: string; args: Record<string, unknown> }[] = [];
  await fakeSignIn(page, 30);
  if (mod) await page.route(`${base}/rest/v1/moderators*`, (r) => json(r, [{ game_id: GAME, appointed_at: null }]));
  await page.route(`${base}/rest/v1/card_revisions*`, (r) => {
    const q = new URL(r.request().url()).searchParams;
    if (q.get('draft_id') === `eq.${ROW}`) return json(r, [{ id: 77 }]);
    if (q.get('card_id') !== `eq.${e.card}`) return r.fallback();
    const made = (id: number, summary: string, content: Content) => ({ id, summary, content, created_at: new Date(Date.now() - 86400000 * 9).toISOString(), draft_id: null, by: PERSON });
    return json(r, [made(e.live, 'Eshmel: a wrong line', e.content), made(1, 'Eshmel', { ...e.content, description: 'The line it had before.' })]);
  });
  await page.route(`${base}/rest/v1/card_pointers*`, (r) => (new URL(r.request().url()).searchParams.get('card_id') === `eq.${e.card}` ? json(r, [{ revision_id: e.live }]) : r.fallback()));
  for (const name of ['revert_entry', 'undo_batch']) await page.route(`${base}/rest/v1/rpc/${name}`, (r) => {
    const args = r.request().postDataJSON() as Record<string, unknown>, got = answer(name, args);
    calls.push({ name, args });
    return typeof got === 'string' ? json(r, { code: 'P0001', message: got }, 400) : json(r, got);
  });
  return { ...e, calls };
}

const editor = (page: Page) => page.locator('[data-card-editor]');
async function fix(page: Page) {
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  const card = page.locator('[role="dialog"][data-capture]').filter({ has: page.getByRole('heading', { level: 2, name: /^Eshmel/ }) }).first();
  await card.getByRole('link', { name: 'Fix', exact: true }).click();
  await expect(editor(page)).toBeVisible();
}

test('a moderator puts an entry back: Fix, Earlier versions, the version, Put this version back', async ({ page }) => {
  let refuse = true;
  const { card, live, calls } = await stand(page, true, () => (refuse ? 'It changed while you were looking. Look at it again first.' : 78));
  await fix(page);
  const list = editor(page).locator('[data-earlier-versions]');
  await list.getByRole('button', { name: 'Earlier versions' }).click();
  await expect(list).toContainText('in the app now');
  await list.getByRole('button', { name: /^Eshmel Juniper/ }).click();
  await expect(list).toContainText('What changes in the app');
  await expect(list).toContainText('The line it had before.');
  await shoot(page, 'put-back-version');
  await list.getByLabel(/^Why/).fill('That line was made up');
  await list.getByRole('button', { name: 'Put this version back' }).click();
  await expect(list).toContainText('It changed while you were looking');
  // Nothing written is lost by a refusal, and Enter in the box puts it back without sending the entry's form.
  refuse = false;
  await list.getByLabel(/^Why/).press('Enter');
  await expect(editor(page)).toHaveCount(0);
  expect(calls.map((c) => c.args)).toEqual(Array(2).fill({ card, to_revision: 1, seen: live, why: 'That line was made up' }));
});

test('a player has no Earlier versions', async ({ page }) => {
  await stand(page, false, () => null);
  await fix(page);
  await expect(editor(page).getByRole('button', { name: /Ask to remove it/ })).toBeVisible();
  await expect(page.locator('[data-earlier-versions]')).toHaveCount(0);
});

test('a moderator undoes a published sheet, and brings one entry back', async ({ page }) => {
  const errors = watch(page), base = supabaseUrl();
  let undone: string | null = null;
  const { calls } = await stand(page, true, (name) => {
    if (name === 'revert_entry') return 79;
    undone = new Date().toISOString();
    return { back: 3, out: 1, left: 1, already: 0, names: ['Cai'] };
  });
  await page.route(`${base}/rest/v1/draft_batches*`, (r) => (r.request().url().includes('batch_votes') ? json(r, []) : json(r, [{ id: SHEET, block_key: 'units', title: 'A wrong column', source: 'A spreadsheet', status: 'stable',
    decline_reason: null, created_at: new Date().toISOString(), undone_at: undone, author_id: ME, author: PERSON }])));
  await page.route(`${base}/rest/v1/batch_*`, (r) => json(r, []));
  await page.route(`${base}/rest/v1/drafts*`, (r) => (new URL(r.request().url()).searchParams.get('batch_id') === `eq.${SHEET}`
    ? json(r, [{ id: ROW, title: 'Nobody', content: { name: 'Nobody' }, card_id: '00000000-0000-4000-8000-0000000000b3', base_revision_id: null, status: 'stable' }]) : r.fallback()));
  await page.goto(`/g/${GAME}/workshop?page=units`);
  await page.getByRole('button', { name: /^Drafts/ }).or(page.getByRole('tab', { name: /^Drafts/ })).first().click();
  await page.getByLabel('Sort Drafts').selectOption('shipped');
  const sheet = page.getByRole('listitem').filter({ hasText: 'A wrong column' }).first();
  await sheet.getByRole('button', { name: 'Undo this sheet' }).click();
  await expect(sheet.getByRole('button', { name: 'Undo it' })).toBeDisabled();
  await sheet.getByLabel('Why undo it?').fill('Wrong column');
  await shoot(page, 'undo-sheet');
  await sheet.getByRole('button', { name: 'Undo it' }).click();
  await expect(sheet.getByRole('status')).toHaveText('3 put back, 1 taken out. 1 left as it is, because it changed since: Cai.');
  await expect(sheet).toContainText('undone');
  await expect(sheet.getByRole('button', { name: 'Undo this sheet' })).toHaveCount(0);
  await sheet.getByRole('button', { name: /A wrong column/ }).click();
  await sheet.getByRole('button', { name: /Nobody/ }).click();
  await sheet.getByRole('button', { name: 'Bring back' }).click();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls).toEqual([{ name: 'undo_batch', args: { batch: SHEET, why: 'Wrong column' } },
    { name: 'revert_entry', args: { card: '00000000-0000-4000-8000-0000000000b3', to_revision: 77, seen: null, why: null } }]);
  expect(errors).toEqual([]);
});
