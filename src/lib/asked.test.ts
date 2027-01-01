import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASKED, askedOf, askedPath, countTalk, keeper } from './asked.ts';

/** A database that answers each table with these rows, and notes what was asked of it. */
function stand(tables: Record<string, { data?: unknown; error?: unknown }>) {
  const asked: string[] = [];
  const from = (table: string) => {
    asked.push(table);
    const answer = { data: null, error: null, ...tables[table] };
    const q: unknown = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: (v: unknown) => void) => ok(answer) : () => q) });
    return q;
  };
  return { db: { from, rpc: (fn: string) => from(fn) } as never, asked };
}

test('the same Blocks are the same address, whatever order they come in', () => {
  assert.equal(askedPath('talk', { game: 'g', blocks: ['b', 'a', 'b'] }), askedPath('talk', { game: 'g', blocks: ['a', 'b'] }));
  assert.equal(askedPath('forums', {}), '/api/asked/forums');
});
test('a message kept under a setup or an entry’s update counts in the chat it belongs to', async () => {
  const { db } = stand({
    drafts: { data: [{ id: 'setup', card_id: null, block_key: 'units', action: 'setup', status: 'open' }] },
    chat_messages: { data: [{ thread_key: 'block:units' }, { thread_key: 'draft:setup' }, { thread_key: 'draft:fix' }, { thread_key: null, linked_draft_id: 'fix' }, { thread_key: 'card:other' }] },
  });
  assert.deepEqual(Object.fromEntries(await countTalk(db, 'g', new Map([['block:units', []], ['card:x', ['fix']], ['block:quiet', []]]))), { 'block:units': 2, 'card:x': 2, 'block:quiet': 0 });
});
test('a question the database can’t answer throws its own error, so nothing half-read is handed out', async () => {
  const error = { code: '42P01', message: 'relation "questions" does not exist' };
  await assert.rejects(ASKED.questions(stand({ questions: { error } }).db, { game: 'g', blocks: [] }), (e) => e === error);
});
test('nobody’s own votes are asked for with the waiting updates', async () => {
  const { db, asked } = stand({ drafts: { data: [{ id: 'd1' }] }, draft_scores: { data: [{ draft_id: 'd1', ups: 3 }] } });
  assert.deepEqual((await ASKED.waiting(db, { game: 'g', blocks: ['units'] })).votes, { d1: { ups: 3, downs: 0, countedUps: 0, countedDowns: 0 } });
  assert.deepEqual(asked, ['drafts', 'draft_scores']);
});
test('only the one way of writing an address is answered', () => {
  const at = (path: string) => { const [p, q] = path.split('?'); return askedOf(p.split('/').pop()!, q ? `?${q}` : ''); };
  for (const [what, about] of [['forums', {}], ['wanted', {}], ['spoken', { game: 'g' }], ['talk', { game: 'g', blocks: ['b', 'a'] }], ['tiers', { game: 'g', blocks: ['a'] }], ['waiting', { game: 'g', blocks: ['a b'] }]] as const) {
    assert.equal(at(askedPath(what, { ...about, blocks: [...('blocks' in about ? about.blocks : [])] }))?.what, what);
  }
  for (const bad of ['forums?x=1', 'forums?game=g', 'wanted?game=g', 'spoken', 'spoken?game=g&x=1', 'spoken?x=1&game=g', 'spoken?game=g&game=g', 'spoken?game=g&', 'spoken?game=%67', 'spoken?game=g&block=a', 'talk?game=g',
    'talk?game=g&block=b&block=a', 'talk?game=g&block=a&block=a', 'talk?block=a&game=g', 'tiers?game=g&block=a&block=b', 'toString?game=g', 'constructor']) assert.equal(at(`/api/asked/${bad}`), null, bad);
});
test('an answer is never kept past a minute old, counting its wait at the edge', async () => {
  let clock = 1000, asks = 0, age: string | null = '50', status = 200;
  const ask = keeper(async () => { asks++; return new Response(status === 200 ? String(asks) : null, { status, headers: age ? { age } : {} }); }, () => clock);
  assert.equal(await ask('spoken', { game: 'g' }), 1);
  clock += 9_000;
  assert.equal(await ask('spoken', { game: 'g' }), 1);
  clock += 2_000;
  age = null;
  assert.equal(await ask('spoken', { game: 'g' }), 2);
  clock += 59_000;
  assert.equal(await ask('spoken', { game: 'g' }), 2);
  clock += 2_000;
  status = 204;
  assert.equal(await ask('spoken', { game: 'g' }), undefined);
  await ask('spoken', { game: 'g' });
  assert.equal(asks, 4, 'none to be had is asked for again');
});
test('two parts asking at once share one trip', async () => {
  let asks = 0;
  const ask = keeper(async () => { asks++; return Response.json([]); }, () => 0);
  await Promise.all([ask('built', { game: 'g' }), ask('built', { game: 'g' })]);
  assert.equal(asks, 1);
});
test('votes that can’t be read fail the whole answer: nobody’s votes are ever shown as none', async () => {
  const error = { message: 'down' };
  await assert.rejects(ASKED.communities(stand({ communities: { data: [{ id: 'c' }] }, community_tallies: { error } }).db, { game: 'g', blocks: [] }), (e) => e === error);
  await assert.rejects(ASKED.waiting(stand({ drafts: { data: [{ id: 'd' }] }, draft_scores: { error } }).db, { game: 'g', blocks: ['a'] }), (e) => e === error);
});
