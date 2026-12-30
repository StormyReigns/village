// Deleting a Block, end to end, with real accounts in the database on this PC (docs/workshop.md, "Deleting a Block"): a second Planner is
// added to Fortune's Weave, a builder on a phone asks for it to go, a moderator approves, brings it back. Puts everything back.
// Pictures: test-results/delete-block/.   npm run dev, then:  node scripts/check-delete-block.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { onlyLocal } from './local/only-local.mjs';

const env = readFileSync('.env.local', 'utf8'), of = (k) => new RegExp(`^${k}=(\\S+)`, 'm').exec(env)?.[1];
const url = of('NEXT_PUBLIC_SUPABASE_URL'), key = of('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), secret = of('SUPABASE_SECRET_KEY'), site = process.env.SITE ?? 'http://localhost:3000';
onlyLocal(url, 'This check'); onlyLocal(site, 'This check');
const GAME = 'fortunes-weave', NAME = 'Planner (check)', KEY = 'planner-check', SHOTS = 'test-results/delete-block', opts = { auth: { persistSession: false, autoRefreshToken: false } };
mkdirSync(SHOTS, { recursive: true });
const admin = createClient(url, secret, opts);
const must = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
let bad = 0;
const ok = (is, what, more = '') => { console.log(`${is ? 'ok  ' : 'BAD '} ${what}${is ? '' : ` ${JSON.stringify(more)}`}`); if (!is) bad++; };
async function signIn(email) {
  const link = await must(admin.auth.admin.generateLink({ type: 'magiclink', email }));
  const db = createClient(url, key, opts), { session, user } = await must(db.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token }));
  return { db, id: user.id, cookie: { name: `sb-${new URL(url).hostname.split('.')[0]}-auth-token`, value: `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`, url: site } };
}
const block = async () => (await must(admin.from('game_blocks').select('page_key').eq('game_id', GAME).eq('block_key', KEY)))[0];
if (await block()) throw new Error('A Block from an earlier check is still there: not touching it.');
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const open = async (size, who) => { const c = await browser.newContext({ ...size, serviceWorkers: 'block' }); await c.addCookies([who.cookie]); const p = await c.newPage(); p.setDefaultTimeout(20_000); p.on('pageerror', (e) => ok(false, 'page error', e.message)); return p; };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, DESK = { viewport: { width: 1440, height: 900 } };
const until = async (f, n = 24) => { for (let i = 0; i < n; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 500)); } return false; };
const builder = await signIn('clover@example.com'), barley = await signIn('barley@example.com');
let draft;
try {
  // Added as a moderator does, twice by mistake.
  const mod = await open(DESK, barley);
  await mod.goto(`${site}/g/${GAME}/workshop?page=party`);
  await mod.getByRole('button', { name: 'Add Block' }).first().click();
  await mod.getByRole('listbox', { name: 'Block types' }).getByRole('option').filter({ hasText: /^Planner/ }).click();
  await mod.getByPlaceholder(/or your game's word/).fill(NAME);
  await mod.getByRole('dialog', { name: 'Add a Block' }).getByRole('button', { name: 'Add Block', exact: true }).click();
  ok(await until(block), 'a moderator adds a second Planner');
  const p = await open(PHONE, builder);
  const tools = p.getByRole('button', { name: `Builder tools for ${NAME}` });
  const list = async () => { await p.goto(`${site}/g/${GAME}/workshop?page=party`); await p.getByRole('button', { name: /^In the app/ }).or(p.getByRole('tab', { name: /^In the app/ })).first().click(); return tools.waitFor({ timeout: 4000 }).then(() => true, () => false); };
  ok(await until(list, 6), 'the Workshop lists the extra Planner');
  await tools.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
  await tools.click(); await p.getByRole('menuitem', { name: /^Delete/ }).waitFor();
  await p.screenshot({ path: `${SHOTS}/tools.png` });
  await p.getByRole('menuitem', { name: /^Delete/ }).click();
  const ask = p.getByRole('dialog', { name: `Delete ${NAME}` });
  await ask.getByLabel('Why should it go?').fill('Added twice by mistake');
  await p.screenshot({ path: `${SHOTS}/ask.png` });
  await ask.getByRole('button', { name: 'Send', exact: true }).click();
  ok(await until(async () => { [draft] = await must(admin.from('drafts').select('id, status').eq('game_id', GAME).eq('block_key', KEY).eq('action', 'remove_block')); return draft; }), 'a builder on a phone sends it as a suggestion');
  ok((await block())?.page_key === 'party', 'and it stays in the app until it’s approved');
  await mod.goto(`${site}/g/${GAME}/workshop?draft=${draft.id}`);
  const card = mod.getByRole('dialog', { name: `Delete ${NAME}` });
  await card.getByText('Added twice by mistake').waitFor();
  await mod.screenshot({ path: `${SHOTS}/draft.png` });
  ok(await card.getByRole('button', { name: 'Delete it' }).isVisible() && await card.getByRole('button', { name: 'Keep it' }).isVisible(), 'others vote Delete it or Keep it');
  await card.getByRole('button', { name: 'Approve and delete' }).click();
  ok(await until(async () => (await block())?.page_key === null), 'a moderator approves it, and it leaves its Page');
  await card.getByText('Deleted from the app.').waitFor();
  await mod.screenshot({ path: `${SHOTS}/deleted.png` });
  const shown = async () => { await p.goto(`${site}/g/${GAME}/party`); await p.getByText('Your sheets').first().waitFor(); return p.getByText(NAME).count(); };
  ok(await until(async () => (await shown()) === 0, 6), 'it’s gone from the app');
  ok(await p.getByRole('region', { name: 'Your sheets' }).count() === 1, 'sheets are there once, in their own Block');
  await p.screenshot({ path: `${SHOTS}/party.png`, fullPage: true });
  await card.getByRole('button', { name: 'Bring back' }).click();
  ok(await until(async () => (await block())?.page_key === 'party'), 'and a moderator can bring it back');
  await card.getByText('Brought back to the app.').waitFor().then(() => ok(true, 'its card says so'), () => ok(false, 'its card says so'));
} finally {
  await browser.close();
  await must(admin.from('game_blocks').delete().eq('game_id', GAME).eq('block_key', KEY));
  if (draft) { await admin.from('chat_messages').delete().eq('linked_draft_id', draft.id); await admin.from('inbox').delete().eq('profile_id', builder.id).contains('payload', { draft: draft.id }); await must(admin.from('drafts').delete().eq('id', draft.id)); }
}
ok(!(await block()), 'put back as it was');
console.log(bad ? `${bad} wrong` : 'All fine.');
process.exitCode = bad ? 1 : 0;
