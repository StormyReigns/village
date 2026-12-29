// Checks 20270111000000_walkthroughs.sql on an in-memory Postgres: a walkthrough may be 60 KB, however it's sent, and nothing else
// may be more than before; and a "#" that points at a step is found by its guide's name.
// Every check goes in the way the browser does, straight at the tables and functions: as anon, a stranger and a new game's starter.
// Usage: node supabase/tests/walkthroughs-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const check = (good, m, extra) => { console.log(good ? '  ok   ' + m : `  FAIL ${m} ${extra === undefined ? '' : JSON.stringify(extra)}`); if (!good) process.exitCode = 1; };
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);
const run = async (f) => { try { return await db.exec(readFileSync(join(dir, f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
const mine = files.find((f) => f.includes('_walkthroughs'));
for (const f of files.filter((x) => x < mine)) await run(f);

const u = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`, [WRITER, STRANGER, STARTER] = [1, 2, 3].map(u), GUIDE = u(7);
await db.exec(`
  insert into auth.users (id) values ('${WRITER}'), ('${STRANGER}'), ('${STARTER}');
  update public.profiles set created_at = now() - interval '30 days';
  insert into public.games (id, title, status, preset) values ('fw', 'FW', 'live', 'tactics-rpg'), ('other', 'Other', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id, appointed_at) values ('${STARTER}', 'other', null);
  insert into public.game_blocks (game_id, block_key, title, type) values ('fw', 'how-to', 'How to', 'guide');
  insert into public.cards (id, game_id, block_key, slug) values ('${GUIDE}', 'fw', 'how-to', 'water-temple');
  insert into public.card_revisions (card_id, content, summary) values ('${GUIDE}', '{"name":"Water Temple","sections":[],"categories":{}}', 'Added');
  insert into public.card_pointers (card_id, channel, revision_id) select card_id, 'stable', id from public.card_revisions;
`);
const as = async (who, sql, args) => {
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', false);`);
  try { return (await db.query(sql, args)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (what, go) => { try { const r = await go(); check(true, what); return r; } catch (e) { check(false, what, e.message); } };
const refused = async (what, how, go) => { let m = null; try { await go(); } catch (e) { m = e.message; } check(m !== null && how.test(m), what + ' (refused)', m); };

const guide = (bytes, first = '[walkthrough]') => ({ name: 'Water Temple', categories: {}, sections: [{ label: 'Steps', text: `${first}\n## The lobby {ab12cd}\n${'x'.repeat(bytes)}` }] });
const send = (who, content, more = {}) => {
  const cols = { game_id: 'fw', block_key: 'how-to', kind: 'fact', title: 'Water Temple', content: JSON.stringify(content), author_id: who ?? WRITER, status: 'open', ...more };
  const keys = Object.keys(cols);
  return as(who, `insert into public.drafts (${keys.join()}) values (${keys.map((_, i) => `$${i + 1}`).join()}) returning id`, Object.values(cols));
};
const replace = (who, id, content) => as(who, `select public.own_draft($1, 'replace', $2)`, [id, JSON.stringify(content)]);
const sheet = (who, content) => as(who, `select public.send_batch('fw', 'how-to', 'Guides', 'My own notes', $1) as id`, [JSON.stringify([{ content }])]);

await refused('before: a walkthrough over 20 KB', /too long/, () => send(WRITER, guide(25000)));
const out = await run(mine), again = await run(mine), says = again.at(-1).rows[0];
check(Object.values(out.at(-1).rows[0]).every((v) => v === true) && Object.values(says).every((v) => v === true), `the SQL runs twice, and all ${Object.keys(says).length} lines of its readout are true`, says);

// Sent as an update
const [{ id }] = await works('a walkthrough of 59 KB is sent', () => send(WRITER, guide(59000)));
await refused('one over 60 KB', /too long/, () => send(WRITER, guide(60000)));
await refused('ordinary steps over 20 KB', /too long/, () => send(WRITER, guide(20000, 'Talk to them')));
await refused('the mark further down doesn\'t count', /too long/, () => send(WRITER, guide(20000, 'Talk to them\n[walkthrough]')));
await refused('nor in the description', /too long/, () => send(WRITER, { name: 'X', description: `[walkthrough]${'x'.repeat(20000)}`, sections: [] }));
await works('an ordinary guide of 19 KB, as before', () => send(WRITER, guide(19000, 'Talk to them')));
for (const sections of ['[walkthrough]', { text: 5 }, [null, 7, { text: null }], null]) await works(`odd sections are still only weighed: ${JSON.stringify(sections)}`, () => send(WRITER, { name: 'Odd', sections }));

// A new version of it
await works('its writer replaces it with another long one', () => replace(WRITER, id, guide(58000)));
await refused('...but not over 60 KB', /too long/, () => replace(WRITER, id, guide(60000)));
await refused('...nor with long ordinary steps', /too long/, () => replace(WRITER, id, guide(20000, 'Talk to them')));
await refused('a stranger replaces it', /Only the player who sent/, () => replace(STRANGER, id, guide(100)));
await refused('another game\'s starter replaces it', /Only the player who sent/, () => replace(STARTER, id, guide(100)));
await refused('signed out, nothing is replaced', /permission/, () => replace(null, id, guide(100)));

// In a sheet
await works('a sheet may hold a long walkthrough', () => sheet(WRITER, guide(59000)));
await refused('...not one over 60 KB', /too long/, () => sheet(WRITER, guide(60000)));
await refused('...nor long ordinary steps', /too long/, () => sheet(WRITER, guide(20000, 'Talk to them')));
await refused('signed out, no sheet', /permission/, () => sheet(null, guide(100)));

// Straight at the table
await refused('signed out, no update', /permission|row-level/, () => send(null, guide(100)));
await refused('sent in someone else\'s name', /row-level/, () => send(STRANGER, guide(100), { author_id: WRITER }));
await refused('a waiting update\'s text changed at the table', /./, async () => {
  const n = await as(WRITER, `update public.drafts set content = $1 where id = $2 returning id`, [JSON.stringify(guide(59000)), id]);
  if (!n.length) throw new Error('no row');
});
await refused('the table itself holds the line, whoever writes', /drafts_content_size/, () => db.query(`update public.drafts set content = $1 where id = $2`, [JSON.stringify(guide(70000)), id]));
await refused('signed out, the size rule can\'t be called', /permission/, () => as(null, `select public.draft_room('edit', '{}')`));

// Publishing a long one
await db.exec(`select set_config('request.jwt.claim.sub', '', false)`);
await works('a long walkthrough can be kept as a version of its entry', () => db.query(`insert into public.card_revisions (card_id, content, summary) values ($1, $2, 'Longer')`, [GUIDE, JSON.stringify(guide(59000))]));

// "#" cards
const say = (body) => db.query(`insert into public.chat_messages (game_id, author_id, body) values ('fw', $1, $2) returning id`, [WRITER, body]);
const [{ id: step }] = (await say(`Look here <#fw:card:${GUIDE}~ab12cd>`)).rows, [{ id: whole }] = (await say(`And here <#fw:card:${GUIDE}>`)).rows;
const found = (await as(STRANGER, `select id from public.search_chats('water temple', 'fw')`)).map((r) => Number(r.id));
check(found.includes(Number(step)) && found.includes(Number(whole)), 'a "#" to a step, and one to the whole guide, are both found by the guide\'s name', found);
const cards = (await as(STRANGER, `select id from public.search_chats('look', 'fw', p_things => true)`)).map((r) => Number(r.id));
check(cards.includes(Number(step)), '"Has a card" finds the step\'s message', cards);
