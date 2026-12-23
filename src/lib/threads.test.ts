// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStream, draftThread, entryThread, marketDayOf, threadOf } from './threads.ts';

const drafts = new Map([
  ['d-new', { id: 'd-new', cardId: null }],
  ['d-fix', { id: 'd-fix', cardId: 'c-eshmel' }],
  ['d-shipped', { id: 'd-shipped', cardId: 'c-rosado' }],
]);
const msg = (id: number, at: string, threadKey: string | null = null, draftId: string | null = null) =>
  ({ id, createdAt: `2026-11-01T10:${at}:00Z`, threadKey, draftId });

test('threads are named by the thing, not its name', () => {
  assert.equal(entryThread('characters', { id: 'eshmel', ref: { card: 'c-eshmel' } }), 'card:c-eshmel');
  assert.equal(entryThread('characters', { id: 'eshmel' }), 'entry:characters.eshmel');
  assert.equal(draftThread({ id: 'd-new', cardId: null }), 'draft:d-new');
});

test("a Block has one chat: its setup Drafts' talk is the Block's, a suggested Block's only once it's published", () => {
  const setup = { id: 'd-set', cardId: null, action: 'setup', status: 'open', blockKey: 'items' };
  assert.equal(draftThread(setup), 'block:items');
  assert.equal(threadOf(msg(1, '00', 'draft:d-set'), new Map([['d-set', setup]])), 'block:items');
  const idea = { id: 'd-add', cardId: null, action: 'add_block', status: 'open', blockKey: 'items' };
  assert.equal(draftThread(idea), 'draft:d-add');
  assert.equal(draftThread({ ...idea, status: 'stable' }), 'block:items');
});

test("a fix's Discuss messages join the entry's thread, and a published Draft's move to its card", () => {
  assert.equal(threadOf(msg(1, '00', null, 'd-fix'), drafts), 'card:c-eshmel');
  assert.equal(threadOf(msg(2, '00', 'draft:d-shipped'), drafts), 'card:c-rosado');
  assert.equal(threadOf(msg(3, '00', 'draft:d-new'), drafts), 'draft:d-new');
  assert.equal(threadOf(msg(4, '00'), drafts), null);
});

test('a publish note is its own line in the chat; a decline note stays in its thread', () => {
  const published = { ...msg(2, '02', 'card:c-eshmel'), kind: 'system' as const, event: { type: 'published' } };
  const declined = { ...msg(3, '03', 'card:c-eshmel'), kind: 'system' as const, event: { type: 'declined' } };
  const stream = buildStream([msg(1, '01'), published, declined, msg(4, '04', 'card:c-eshmel')], drafts);
  assert.deepEqual(stream.map((x) => ('m' in x ? `${x.kind}:${x.m.id}` : x.kind === 'thread' ? x.key : x.kind)), ['message:1', 'system:2', 'card:c-eshmel']);
  const card = stream[2];
  assert.equal(card.kind === 'thread' && card.messages.length, 1);
});

test('one card per thread, at its newest message', () => {
  const stream = buildStream([
    msg(1, '01'), msg(2, '02', 'card:c-eshmel'), msg(3, '03'), msg(4, '04', null, 'd-fix'), msg(5, '05'),
  ], drafts);
  assert.deepEqual(stream.map((x) => ('m' in x ? x.m.id : x.kind === 'thread' ? x.key : x.kind)), [1, 3, 'card:c-eshmel', 5]);
  const card = stream[2];
  assert.equal(card.kind === 'thread' && card.messages.length, 2);
});

test("a week's update notices roll into one line, placed at the newest", () => {
  const note = (id: number, at: string) => ({ ...msg(id, at), kind: 'system' as const, event: { type: 'published' } });
  const weekOf = (iso: string) => (iso < '2026-11-01T10:05' ? 'w1' : 'w2');
  const stream = buildStream([note(1, '01'), msg(2, '02'), note(3, '03'), note(4, '06'), msg(5, '07')], drafts, weekOf);
  assert.deepEqual(stream.map((x) => ('m' in x ? `${x.kind}:${x.m.id}` : x.kind === 'week' ? `week:${x.notes.length}` : x.key)), ['message:2', 'week:2', 'system:4', 'message:5']);
});

test('Market Day is the Sunday that ends the week', () => {
  // Noon, so the reader's time zone can't move the day.
  assert.equal(marketDayOf('2026-12-10T12:00:00'), '2026-12-13'); // a Thursday
  assert.equal(marketDayOf('2026-12-13T12:00:00'), '2026-12-13'); // the Sunday itself
  assert.equal(marketDayOf('2026-12-14T12:00:00'), '2026-12-20'); // the Monday after
});
