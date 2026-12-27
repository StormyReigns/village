import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readBuilds, readVideos } from './home-read.ts';

type Answer = { data: unknown; error: { code: string } | null };
const slow: Answer = { data: null, error: { code: '57014' } };
const good = (data: unknown): Answer => ({ data, error: null });
/** A database that gives each table's answers in turn (the last one from then on), and counts the asking. */
function fakeDb(answers: Record<string, Answer[]>) {
  const asked: Record<string, number> = {}, signals = new Set<unknown>();
  const db = { from(table: string) {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'in', 'eq', 'order', 'limit']) q[m] = () => q;
    // Each asking needs a signal of its own, or Next gives the first reply again.
    q.abortSignal = (s: unknown) => { assert.ok(s instanceof AbortSignal && !signals.has(s)); signals.add(s); q.signed = true; return q; };
    q.then = (ok: (a: Answer) => unknown) => { assert.ok(q.signed, 'asked without a signal'); const n = asked[table] = (asked[table] ?? 0) + 1; return Promise.resolve(answers[table][Math.min(n, answers[table].length) - 1]).then(ok); };
    return q;
  } };
  return { db: db as unknown as SupabaseClient, asked };
}
const draft = { id: 'd1', game_id: 'g', action: 'edit', block_key: 'b', decided_at: '2026-12-26', base_revision_id: null, card: { slug: 'x' }, author: null };
const content = { name: 'X', sections: [], categories: {} };

test('Just built: a failed answer is asked for again', async () => {
  const { db, asked } = fakeDb({ drafts: [slow, good([draft])], card_revisions: [good([{ draft_id: 'd1', content }])] });
  assert.deepEqual(await readBuilds(db, ['g'], 0), { ok: true, data: [{ ...draft, after: content }] });
  assert.equal(asked.drafts, 2);
});

test('Just built: failing twice is not the same as nothing built', async () => {
  assert.deepEqual(await readBuilds(fakeDb({ drafts: [slow] }).db, ['g'], 0), { ok: false, data: [] });
  assert.deepEqual(await readBuilds(fakeDb({ drafts: [good([])] }).db, ['g'], 0), { ok: true, data: [] });
});

test("Just built: rows show without what changed, but aren't kept long", async () => {
  assert.deepEqual(await readBuilds(fakeDb({ drafts: [good([draft])], card_revisions: [slow] }).db, ['g'], 0), { ok: false, data: [draft] });
});

const video = (id: string, yt: string) => ({ id, youtube_id: yt, start_seconds: null, card_id: 'c' });
const known = () => new Response(JSON.stringify({ title: 'A guide', author_name: 'Someone' }), { status: 200 });
const tube = (by: Record<string, (() => Response)[]>) => (async (url: string) => {
  const id = Object.keys(by).find((k) => String(url).includes(k))!;
  return (by[id].length > 1 ? by[id].shift()! : by[id][0])();
}) as unknown as typeof fetch;
const A = 'aaaaaaaaaaa', B = 'bbbbbbbbbbb';

test('videos: a failed list is asked for again, and failing twice says so', async () => {
  const again = await readVideos(fakeDb({ videos: [slow, good([video('1', A)])] }).db, ['g'], 12, tube({ [A]: [known] }), 0);
  assert.equal(again.ok, true);
  assert.deepEqual(again.data.map((v) => v.id), ['1']);
  assert.deepEqual(await readVideos(fakeDb({ videos: [slow] }).db, ['g'], 12, tube({}), 0), { ok: false, data: [] });
});

test("videos: one YouTube no longer knows is left out for good; one it couldn't answer about is asked again soon", async () => {
  const list = good([video('1', A), video('2', B)]), busy = () => new Response('', { status: 503 }), gone = () => new Response('', { status: 404 });
  const ask = async (b: (() => Response)[]) => { const r = await readVideos(fakeDb({ videos: [list] }).db, ['g'], 12, tube({ [A]: [known], [B]: b }), 0); return [r.ok, r.data.map((v) => v.id).join()]; };
  assert.deepEqual(await ask([gone]), [true, '1']);
  assert.deepEqual(await ask([busy, known]), [true, '1,2']);
  assert.deepEqual(await ask([busy]), [false, '1']);
  assert.deepEqual(await ask([() => { throw new Error('offline'); }]), [false, '1']);
});
