// The farm plan, end to end, on Pokopia's real entries and with real accounts in the database on this PC (docs/blocks/planner.md,
// "Sheets"): 20 Pokémon picked by hand, Purpose and Which farm added and tapped, grouped by farm, shared, an entry fixed, another account
// and a visitor at the door. Puts everything back as it was. Pictures go to test-results/sheets/. About a minute.
//   npm run db:start, node scripts/local/pokopia.ts, a site on this PC, then:  SITE=http://localhost:3000 node scripts/check-sheets.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { onlyLocal } from './local/only-local.mjs';

const env = readFileSync('.env.local', 'utf8'), of = (k) => new RegExp(`^${k}=(\\S+)`, 'm').exec(env)?.[1];
const url = of('NEXT_PUBLIC_SUPABASE_URL'), key = of('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), secret = of('SUPABASE_SECRET_KEY'), site = process.env.SITE ?? 'http://localhost:3000';
onlyLocal(url, 'This check'); onlyLocal(site, 'This check');
const GAME = 'pokopia', SHOTS = 'test-results/sheets', opts = { auth: { persistSession: false, autoRefreshToken: false } };
mkdirSync(SHOTS, { recursive: true });
const admin = createClient(url, secret, opts), visitor = createClient(url, key, opts);
let bad = 0;
const ok = (is, what, more = '') => { console.log(`${is ? 'ok  ' : 'BAD '} ${what}${is ? '' : ` ${JSON.stringify(more)}`}`); if (!is) bad++; };
const must = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
async function signIn(email) {
  const link = await must(admin.auth.admin.generateLink({ type: 'magiclink', email }));
  const db = createClient(url, key, opts), { session, user } = await must(db.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token }));
  return { db, id: user.id, cookie: { name: `sb-${new URL(url).hostname.split('.')[0]}-auth-token`, value: `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`, url: site } };
}

/** Who's on the farm: what for, and where. */
const FARM = { 'North farm': { Bulbasaur: 'Grow', Oddish: 'Grow', Bellsprout: 'Grow', Tangela: 'Grow', Squirtle: 'Water', Poliwag: 'Water', Diglett: 'Dig' },
  'Beach farm': { Psyduck: 'Water', Slowpoke: 'Water', Magikarp: 'Water', Lapras: 'Water', Geodude: 'Dig', Exeggcute: 'Grow', Cubone: 'Dig' },
  Indoors: { Charmander: 'Cook', Vulpix: 'Cook', Growlithe: 'Cook', Meowth: 'Store', Eevee: 'Store', Snorlax: 'Store' } };
const names = Object.values(FARM).flatMap((f) => Object.keys(f));

const [owner, other] = [await signIn('clover@example.com'), await signIn('fennel@example.com')];
if ((await must(owner.db.from('player_sheets').select('id').eq('game_id', GAME))).length) throw new Error('This account already has a sheet here: not touching it.');
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' }, DESK = { viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' };
const said = [];
async function open(size, who) {
  const c = await browser.newContext(size);
  if (who) await c.addCookies([who.cookie]);
  const p = await c.newPage();
  p.setDefaultTimeout(8_000);
  p.on('console', (m) => { if (m.type() === 'error') said.push(m.text().slice(0, 300)); });
  p.on('pageerror', (e) => said.push(e.message));
  return p;
}
/** Every row is in: the ones past the screen follow a moment after the first. */
const whole = (p) => p.waitForFunction(() => document.querySelector('[data-row]') && !document.querySelector('[data-waiting]'));
const row = (p, name) => p.locator(`[data-row="${name}"]`).first();
let fixed;
try {
  const p = await open(PHONE, owner);
  await p.goto(`${site}/g/${GAME}/planner`);
  // With no sheet yet the Block opens on its fullest list; any other is behind "Something else". With one, "New sheet" asks which.
  await p.getByRole('button', { name: /Something else|^New sheet$/ }).first().click();
  await p.getByRole('dialog', { name: 'What do you want to look at?' }).getByRole('button', { name: /Pokemon/ }).click();
  const picker = p.getByRole('dialog', { name: 'Pick Pokemon' });
  await picker.getByRole('button', { name: 'Bulbasaur', exact: true }).waitFor();
  await p.screenshot({ path: `${SHOTS}/phone-picker.png` });
  for (const n of names) { await picker.getByRole('searchbox').fill(n); await picker.getByRole('button', { name: n, exact: true }).click(); }
  ok(await picker.getByText('20 picked').isVisible(), '20 Pokémon picked');
  await picker.getByRole('button', { name: 'Done' }).click();
  ok(await p.locator('[data-row]').count() === 20, 'a row each, nothing typed into it');
  for (const [name, chips] of [['Purpose', 'Grow, Water, Dig, Cook, Store'], ['Which farm', 'North farm, Beach farm, Indoors']]) {
    await p.getByRole('button', { name: 'Column', exact: true }).click();
    const d = p.getByRole('dialog', { name: 'A column of your own' });
    await d.getByLabel('Name').fill(name);
    await d.getByLabel('New chip').fill(chips);
    if (name === 'Purpose') await p.screenshot({ path: `${SHOTS}/phone-column.png` });
    await d.getByRole('button', { name: 'Add column' }).click();
  }
  for (const [farm, who] of Object.entries(FARM)) for (const [n, job] of Object.entries(who)) {
    await row(p, n).getByRole('button', { name: job, exact: true }).click();
    await row(p, n).getByRole('button', { name: farm, exact: true }).click();
  }
  await p.getByLabel('Group by').selectOption({ label: 'By Which farm' });
  await whole(p);
  const groups = await p.locator('[data-group]').evaluateAll((l) => l.map((g) => g.textContent));
  ok(JSON.stringify(groups) === JSON.stringify(['North farm7', 'Beach farm7', 'Indoors6']), 'grouped by Which farm', groups);
  await p.locator('[data-save="saved"]').waitFor();
  await p.locator('[data-own-sheet]').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70));
  await p.screenshot({ path: `${SHOTS}/phone-farm.png` });
  const match = row(p, 'Bulbasaur').locator('[data-match]').first(), value = await match.getAttribute('data-match');
  await match.click();
  const shares = p.locator('[data-shares] li');
  const listed = await shares.allTextContents();
  ok(listed.length > 1 && listed.some((t) => t.includes('Bulbasaur')), `tapping "${value}" lists who shares it`, listed);
  await p.screenshot({ path: `${SHOTS}/phone-shares.png` });
  await p.keyboard.press('Escape');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on a 390 px phone');
  const link = new URL(p.url()), id = link.searchParams.get('sheet');
  const [kept] = await must(owner.db.from('player_sheets').select('sheet, shared, title').eq('id', id));
  ok(kept?.sheet.rows.length === 20 && !kept.shared, 'saved to the account, private');

  // Another account and a visitor, private.
  const { db: b } = other, publicUrl = `${site}/g/${GAME}/sheets/${id}`;
  for (const [who, db] of [['another account', b], ['signed out', visitor]]) {
    ok(!(await db.from('player_sheets').select('id').eq('id', id)).data?.length, `private: ${who} can't read it`);
    ok((await db.rpc('shared_sheet', { p_id: id })).data === null, `private: its link gives ${who} nothing`);
  }
  const guest = await open(DESK);
  await guest.goto(publicUrl);
  ok(await guest.getByText('This sheet isn\'t shared').isVisible(), 'private: the page says it isn’t shared');

  // The computer, signed in: a table with its heads in place.
  const d = await open(DESK, owner);
  await d.goto(link.href);
  await whole(d);
  ok(await d.locator('[data-sheet="table"] [data-row]').count() === 20, 'on a computer it’s a table with the same 20');
  await d.locator('[data-own-sheet]').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 80));
  await d.waitForTimeout(600);
  await d.screenshot({ path: `${SHOTS}/desktop-farm.png` });
  const box = d.locator('[data-sheet="table"]'), top = await d.getByRole('columnheader', { name: /^Name/ }).boundingBox();
  await box.evaluate((e) => e.scrollTo(200, 500));
  const after = await d.getByRole('columnheader', { name: /^Name/ }).boundingBox();
  ok(Math.abs(top.y - after.y) < 1 && Math.abs(top.x - after.x) < 1, 'its heads and names stay put while it scrolls', { top, after });
  await d.screenshot({ path: `${SHOTS}/desktop-scrolled.png` });

  // Shared: anyone looks, nobody else changes.
  await must(owner.db.rpc('share_sheet', { p_id: id, on_off: true }));
  for (const [who, db] of [['another account', b], ['signed out', visitor]]) {
    const got = (await db.rpc('shared_sheet', { p_id: id })).data;
    ok(got?.sheet.rows.length === 20 && !JSON.stringify(got).includes(owner.id), `shared: ${who} gets it by its link, without the account's id`);
    ok(!(await db.from('player_sheets').select('id').eq('id', id)).data?.length, `shared: ${who} still can't read the table`);
    const v = await db.rpc('save_sheet', { p_id: id, g: GAME, b: 'pokemon', p: { title: 'Mine now', rows: [] } });
    const w = await db.from('player_sheets').update({ title: 'Mine now' }).eq('id', id).select(), x = await db.from('player_sheets').delete().eq('id', id).select();
    ok(v.error && !w.data?.length && !x.data?.length, `shared: ${who} can't save over it, change it or delete it`, { v, w, x });
  }
  await guest.goto(publicUrl);
  await whole(guest);
  ok(await guest.locator('[data-shared-sheet] [data-row]').count() === 20 && await guest.locator('[data-own-chip]').count() === 0, 'shared: a visitor sees the 20 rows and nothing to tap to change them');
  await guest.screenshot({ path: `${SHOTS}/desktop-shared.png` });
  const phone = await open(PHONE, other);
  await phone.goto(publicUrl);
  await whole(phone);
  ok(await phone.locator('[data-shared-sheet] [data-row]').count() === 20, 'shared: another account on a phone too');
  await phone.screenshot({ path: `${SHOTS}/phone-shared.png` });

  // An entry is fixed in the app, as players do it: another account sends it, a moderator publishes it. The sheet says so by itself.
  const [card] = await must(admin.from('cards').select('id, card_pointers(revision_id)').eq('game_id', GAME).eq('slug', 'bulbasaur'));
  const [{ revision_id }] = card.card_pointers;
  const { content } = await must(admin.from('card_revisions').select('content').eq('id', revision_id).single());
  const [draft] = await must(b.from('drafts').insert({ game_id: GAME, block_key: 'pokemon', kind: 'fact', title: 'Bulbasaur', source: 'I saw it in my game', author_id: other.id, card_id: card.id, base_revision_id: revision_id,
    content: { ...content, categories: { ...content.categories, 'Ideal habitat': 'Moonlit' } } }).select('id'));
  fixed = { card: card.id, was: revision_id, draft: draft.id };
  const mod = await open(DESK, await signIn('juniper@example.com'));
  await mod.goto(`${site}/g/${GAME}/workshop?draft=${draft.id}`);
  await mod.getByRole('button', { name: 'Approve and publish' }).last().click();
  await mod.getByText('Published to the app.').first().waitFor().catch(() => {});
  let shown = false;
  for (let i = 0; i < 6 && !shown; i++) { await d.waitForTimeout(3000); await d.goto(link.href); await row(d, 'Bulbasaur').waitFor(); shown = (await row(d, 'Bulbasaur').textContent()).includes('Moonlit'); }
  ok(shown, 'an entry is fixed: the sheet shows the fix, untouched itself');
  await must(owner.db.rpc('share_sheet', { p_id: id, on_off: false }));
  ok((await visitor.rpc('shared_sheet', { p_id: id })).data === null, 'private again: the link stops at once');
  ok(!said.filter((t) => !/404|Failed to load resource/.test(t)).length, 'no errors in the browser', said);
} finally {
  if (fixed) {
    await admin.from('card_pointers').update({ revision_id: fixed.was }).eq('card_id', fixed.card);
    await admin.from('card_revisions').delete().eq('draft_id', fixed.draft);
    await admin.from('drafts').delete().eq('id', fixed.draft);
  }
  // Only what this check made: neither account had a sheet here before it.
  await admin.from('player_sheets').delete().eq('game_id', GAME).in('profile_id', [owner.id, other.id]);
  await browser.close();
}
console.log(bad ? `${bad} failed` : 'All fine, and put back as it was.');
process.exit(bad ? 1 : 0);
