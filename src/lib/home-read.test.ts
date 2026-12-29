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
  const db = { from(name: string) {
    // The two questions about builds are told apart by what they ask for.
    let table = name;
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'in', 'is', 'eq', 'order', 'limit']) q[m] = () => q;
    if (name === 'games') q.select = (what: string) => { table = what.includes('draft_batches') ? 'batches' : 'singles'; return q; };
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
  const { db, asked } = fakeDb({ singles: [slow, good([{ id: 'g', drafts: [draft] }])], batches: [good([])], card_revisions: [good([{ draft_id: 'd1', content }])] });
  assert.deepEqual(await readBuilds(db, ['g'], 0), { ok: true, data: [{ ...draft, after: content }] });
  assert.equal(asked.singles, 2);
});

test('Just built: failing twice is not the same as nothing built', async () => {
  assert.deepEqual(await readBuilds(fakeDb({ singles: [slow], batches: [slow] }).db, ['g'], 0), { ok: false, data: [] });
  assert.deepEqual(await readBuilds(fakeDb({ singles: [good([])], batches: [good([])] }).db, ['g'], 0), { ok: true, data: [] });
});

test("Just built: rows show without what changed, but aren't kept long", async () => {
  assert.deepEqual(await readBuilds(fakeDb({ singles: [good([{ id: 'g', drafts: [draft] }])], batches: [good([])], card_revisions: [slow] }).db, ['g'], 0), { ok: false, data: [draft] });
});

test('Just built: single changes and batches come together, newest first, and one failing keeps the other', async () => {
  const at = (id: string, game: string, day: string) => ({ ...draft, id, game_id: game, decided_at: day });
  const singles = good([{ id: 'g', drafts: [at('old', 'g', '2026-12-20'), at('older', 'g', '2026-12-14')] }, { id: 'h', drafts: [] }]);
  const batches = good([{ id: 'g', draft_batches: [] }, { id: 'h', draft_batches: [{ id: 'b1', drafts: [at('new', 'h', '2026-12-27')] }, { id: 'b2', drafts: [at('mid', 'h', '2026-12-16')] }] }]);
  const ids = (r: { data: { id: string }[] }) => r.data.map((x) => x.id);
  const both = await readBuilds(fakeDb({ singles: [singles], batches: [batches], card_revisions: [good([])] }).db, ['g', 'h'], 0);
  assert.deepEqual([ids(both), both.ok], [['new', 'old', 'mid', 'older'], true]);
  const half = await readBuilds(fakeDb({ singles: [singles], batches: [slow], card_revisions: [good([])] }).db, ['g', 'h'], 0);
  assert.deepEqual([ids(half), half.ok], [['old', 'older'], false]);
});

const video = (id: string, yt: string) => ({ id, youtube_id: yt, start_seconds: null, card_id: 'c' });
const saved = (yt: string, more: object = {}) => ({ youtube_id: yt, state: 'ok', title: 'A guide', channel: { id: 'UC1', name: 'Someone', handle: '@someone' }, ...more });
const A = 'aaaaaaaaaaa', B = 'bbbbbbbbbbb';

test('videos: a failed list is asked for again, and failing twice says so', async () => {
  const again = await readVideos(fakeDb({ videos: [slow, good([video('1', A)])], youtube_videos: [good([saved(A)])] }).db, ['g'], 12, 0);
  assert.equal(again.ok, true);
  assert.deepEqual(again.data.map((v) => v.id), ['1']);
  assert.deepEqual(await readVideos(fakeDb({ videos: [slow] }).db, ['g'], 12, 0), { ok: false, data: [] });
});

test('videos: credited from what was saved; one players can\'t watch, or not filled in yet, is left out', async () => {
  const list = good([video('1', A), video('2', B)]);
  const ask = async (...details: Answer[]) => { const r = await readVideos(fakeDb({ videos: [list], youtube_videos: details }).db, ['g'], 12, 0); return [r.ok, r.data.map((v) => v.id).join()]; };
  assert.deepEqual(await ask(good([saved(A), saved(B)])), [true, '1,2']);
  assert.deepEqual(await ask(good([saved(A), saved(B, { state: 'gone', title: null, channel: null })])), [true, '1']);
  assert.deepEqual(await ask(good([saved(A)])), [true, '1']);
  assert.deepEqual(await ask(slow, good([saved(A), saved(B)])), [true, '1,2']);
  assert.deepEqual(await ask(slow), [false, '']);
  const { data } = await readVideos(fakeDb({ videos: [list], youtube_videos: [good([saved(A)])] }).db, ['g'], 12, 0);
  assert.deepEqual([data[0].channel, data[0].channelUrl], ['Someone', 'https://www.youtube.com/@someone']);
});
