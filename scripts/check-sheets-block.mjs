// Sheets as a Block, end to end, with real accounts in the database on this PC (docs/blocks/planner.md, "Sheets"): a builder suggests it in
// a game without a Planner, a moderator publishes it, and the builder makes a sheet there. Puts everything back. Pictures: test-results/sheets/.
//   npm run dev, then:  node scripts/check-sheets-block.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { onlyLocal } from './local/only-local.mjs';

const env = readFileSync('.env.local', 'utf8'), of = (k) => new RegExp(`^${k}=(\\S+)`, 'm').exec(env)?.[1];
const url = of('NEXT_PUBLIC_SUPABASE_URL'), key = of('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), secret = of('SUPABASE_SECRET_KEY'), site = process.env.SITE ?? 'http://localhost:3000';
onlyLocal(url, 'This check'); onlyLocal(site, 'This check');
const GAME = 'ocarina-of-time', NAME = 'Quest sheets (check)', SHOTS = 'test-results/sheets', opts = { auth: { persistSession: false, autoRefreshToken: false } };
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
const blocks = () => must(admin.from('game_blocks').select('block_key, page_key, type, plan_setup').eq('game_id', GAME).eq('title', NAME));
if ((await blocks()).length) throw new Error('A Block from an earlier check is still there: not touching it.');
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const open = async (size, who) => { const c = await browser.newContext({ ...size, serviceWorkers: 'block' }); await c.addCookies([who.cookie]); const p = await c.newPage(); p.setDefaultTimeout(20_000); return p; };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, DESK = { viewport: { width: 1440, height: 900 } };
let draft, sheet;
const builder = await signIn('clover@example.com');
try {
  const p = await open(PHONE, builder);
  await p.goto(`${site}/g/${GAME}/workshop?page=items`);
  await p.getByRole('button', { name: 'Add Block' }).first().click();
  await p.getByRole('listbox', { name: 'Block types' }).getByRole('option').filter({ hasText: 'Sheets' }).click();
  await p.getByPlaceholder(/or your game's word/).fill(NAME);
  await p.getByRole('button', { name: 'Send', exact: true }).click();
  for (let i = 0; i < 20 && !draft; i++) { await p.waitForTimeout(500); [draft] = await must(admin.from('drafts').select('id, status, content').eq('game_id', GAME).eq('author_id', builder.id).like('title', `${NAME}%`)); }
  ok(draft?.content.block.sheets === true, 'a builder on a phone sends Sheets as a suggestion', draft);
  ok(!(await blocks()).length, 'and nothing changes in the app yet');
  const mod = await open(DESK, await signIn('juniper@example.com'));
  await mod.goto(`${site}/g/${GAME}/workshop?draft=${draft.id}`);
  await mod.getByText('Adds a Sheets Block').first().waitFor();
  await mod.screenshot({ path: `${SHOTS}/block-draft.png` });
  await mod.getByRole('dialog').getByRole('button', { name: 'Approve and add' }).first().click();
  let made = [];
  for (let i = 0; i < 20 && !made.length; i++) { await mod.waitForTimeout(500); made = await blocks(); }
  ok(made[0]?.type === 'planner' && JSON.stringify(made[0].plan_setup) === '{"sheets":true}', 'a moderator publishes it', made);
  let there = false;
  for (let i = 0; i < 8 && !there; i++) { await p.goto(`${site}/g/${GAME}/items`); there = await p.getByRole('button', { name: 'New sheet' }).first().waitFor({ timeout: 4000 }).then(() => true, () => false); }
  ok(there, 'it’s on the game’s Page');
  await p.getByRole('button', { name: /Something else|^New sheet$/ }).first().click();
  await p.getByRole('dialog').getByRole('button', { name: /Items/ }).first().click();
  await p.waitForURL(/sheet=/);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${SHOTS}/block-first-sheet.png` });
  sheet = new URL(p.url()).searchParams.get('sheet');
  ok(Boolean(sheet), 'and the builder starts a sheet of Items there');
} finally {
  await browser.close();
  if (sheet) await must(admin.from('player_sheets').delete().eq('id', sheet).eq('profile_id', builder.id));
  await must(admin.from('game_blocks').delete().eq('game_id', GAME).eq('title', NAME));
  if (draft) { await admin.from('chat_messages').delete().eq('linked_draft_id', draft.id); await must(admin.from('drafts').delete().eq('id', draft.id)); }
}
ok(!(await blocks()).length, 'put back as it was');
console.log(bad ? `${bad} wrong` : 'All fine.');
process.exitCode = bad ? 1 : 0;
