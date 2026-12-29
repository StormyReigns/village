// My map's rules with real accounts, over the real API of the database on this PC (docs/blocks/world.md, "My map"). The same rules are
// checked on an in-memory Postgres (supabase/tests/my-map-check.mjs); this is the sign-in, the grants and PostgREST as a browser meets
// them. The game's map has a picture, so it needs no setting (20270108000000_map_overlay.sql). Puts everything back as it was.
//   npm run db:start, then: node scripts/check-my-map.mjs
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { onlyLocal } from './local/only-local.mjs';

const env = readFileSync('.env.local', 'utf8'), of = (k) => new RegExp(`^${k}=(\\S+)`, 'm').exec(env)?.[1];
const url = of('NEXT_PUBLIC_SUPABASE_URL'), key = of('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), secret = of('SUPABASE_SECRET_KEY');
onlyLocal(url, 'This check');
const GAME = 'fortunes-weave', opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secret, opts), visitor = createClient(url, key, opts);
let bad = 0;
const ok = (is, what, more = '') => { console.log(`${is ? 'ok  ' : 'BAD '} ${what}${is ? '' : ` ${JSON.stringify(more)}`}`); if (!is) bad++; };
async function signIn(email) {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw error;
  const db = createClient(url, key, opts);
  const { error: e } = await db.auth.verifyOtp({ type: 'magiclink', token_hash: data.properties.hashed_token });
  if (e) throw e;
  return db;
}
const must = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

const [owner, other] = [await signIn('clover@example.com'), await signIn('fennel@example.com')];
const me = (await owner.auth.getUser()).data.user.id;
if ((await must(owner.from('player_maps').select('id').eq('game_id', GAME))).length) throw new Error('This account already has a map here: not touching it.');
const cards = await must(visitor.from('cards').select('id').eq('game_id', GAME).limit(3));
const place = (i, x, y, more = {}) => ({ x, y, card: cards[i].id, ...more });
const save = (db, pins) => db.rpc('save_my_map', { g: GAME, p: { pins } });
try {
  ok(!(await save(owner, [place(0, 10, 10, { label: 'My farm' }), place(1, 50, 50)])).error, 'the owner saves two pins');
  ok(!(await save(owner, [place(0, 30.26, 12, { label: 'My farm' }), place(1, 50, 50), place(2, 70, 70)])).error, 'moves one and adds another');
  ok(!(await save(owner, [place(0, 30.26, 12, { label: 'My farm' }), place(2, 70, 70)])).error, 'and removes one');
  const [mine] = await must(owner.from('player_maps').select('id, layout, shared').eq('game_id', GAME));
  ok(mine?.layout.pins.length === 2 && mine.layout.pins[0].x === 30.3 && mine.layout.pins[0].label === 'My farm' && !mine.shared, 'and reads back what was saved, private', mine);

  for (const [who, db] of [['another account', other], ['signed out', visitor]]) {
    const r = await db.from('player_maps').select('id').eq('game_id', GAME);
    ok(!r.data?.length, `private: ${who} can't see the row`, r);
    ok((await db.rpc('shared_map', { p_map: mine.id })).data === null, `private: its link shows ${who} nothing`);
    for (const [how, q] of [['change', db.from('player_maps').update({ shared: true }).eq('id', mine.id).select()], ['delete', db.from('player_maps').delete().eq('id', mine.id).select()],
      ['add', db.from('player_maps').insert({ game_id: GAME, profile_id: me, layout: { pins: [] } }).select()]]) {
      const { data, error } = await q;
      ok(error || !data?.length, `${who} can't ${how} it directly`, data);
    }
  }
  ok((await owner.from('player_maps').update({ layout: { pins: [] } }).eq('id', mine.id).select()).error, 'even the owner only saves through the function');
  ok((await save(visitor, [place(0, 1, 1)])).error, 'signed out: saving is refused');

  const { block_key: map } = await must(visitor.from('game_blocks').select('block_key').eq('game_id', GAME).eq('look', 'map').limit(1).single());
  ok(!(await save(owner, [{ x: 5, y: 5, note: 'Locked door', on: map }, place(0, 30.26, 12, { label: 'My farm', on: map }), place(2, 70, 70)])).error, 'the owner adds a note over the community map');
  ok(/80 characters/.test((await save(owner, [{ x: 5, y: 5, note: 'x'.repeat(81), on: map }])).error?.message), 'a note has 80 characters at most');
  ok((await visitor.rpc('my_map_on', { g: GAME })).error && (await owner.rpc('my_map_on', { g: GAME })).error, 'nobody calls the inside function');
  const id = await must(owner.rpc('share_my_map', { g: GAME, on_off: true }));
  ok(id === mine.id, 'sharing gives the link');
  for (const [who, db] of [['another account', other], ['signed out', visitor]]) {
    const { data } = await db.rpc('shared_map', { p_map: id });
    ok(data?.pins.length === 2 && data.game === GAME, `shared: ${who} opens it by its link`, data);
    ok(!JSON.stringify(data).includes('My farm') && !JSON.stringify(data).includes(me), `shared: ${who} gets no label and no account id`);
    ok(!JSON.stringify(data).includes('Locked') && data.pins[0].on === map, `shared: ${who} gets no note, and knows which map a pin is on`, data);
    ok(!(await db.from('player_maps').select('id').eq('id', id)).data?.length, `shared: ${who} still can't read the row`);
  }
  ok(!(await save(other, [place(0, 5, 5)])).error, 'another account saving makes a map of its own');
  ok((await must(owner.from('player_maps').select('layout').eq('game_id', GAME)))[0].layout.pins.length === 3, 'and leaves the owner’s alone');
  await must(owner.rpc('share_my_map', { g: GAME, on_off: false }));
  ok((await visitor.rpc('shared_map', { p_map: id })).data === null, 'private again: the link stops at once');
} finally {
  // Only what this check made: neither account's map was there before it.
  const ids = [me, (await other.auth.getUser()).data.user.id];
  await must(admin.from('player_maps').delete().eq('game_id', GAME).in('profile_id', ids));
}
console.log(bad ? `${bad} failed` : 'All fine, and put back as it was.');
process.exit(bad ? 1 : 0);
