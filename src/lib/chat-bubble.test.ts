import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeText, breathes, breathScale, nextBreath } from './chat-bubble.ts';
import { filterChats, joinSame, listChats, peopleFor, staleMentions, toMention, type Mention } from './my-chats.ts';
import { gamePlace, SITE, type MyChat } from './chat-data.ts';

test('the number on the bubble', () => {
  assert.deepEqual([0, 1, 99, 100, 4000].map(badgeText), ['', '1', '99', '99+', '99+']);
});

test('it breathes every 20 to 40 seconds, by a few percent, and never with reduced motion', () => {
  assert.equal(nextBreath(0), 20_000);
  assert.equal(nextBreath(1), 40_000);
  for (const way of [0, 0.9]) for (const far of [0, 1]) {
    const off = Math.abs(breathScale(way, far) - 1);
    assert.ok(off >= 0.029 && off <= 0.071);
  }
  assert.equal(breathes(0, false, 'always'), true);
  assert.equal(breathes(0, false, 'when_new'), false);
  assert.equal(breathes(2, false, 'when_new'), true);
  assert.equal(breathes(2, true, 'always'), false);
});

const chat = (thread: string, more: Partial<MyChat> = {}): MyChat => ({
  ref: { place: SITE, thread }, follow: null, following: false, posted: true, lastReadId: 10, unread: 0, lastId: 10, lastAt: '2026-12-20T00:00:00Z', ...more,
});
const mention = (messageId: number, thread: string, more: Partial<Mention> = {}): Mention =>
  ({ messageId, why: 'tag', ref: { place: SITE, thread }, read: false, at: '2026-12-21T00:00:00Z', ...more });

test('a chat you follow counts everything new; one you only posted in, tags and replies', () => {
  const [a, b] = listChats([chat('post:1', { following: true, unread: 3 }), chat('post:2', { unread: 5, lastAt: '2026-12-19T00:00:00Z' })], [mention(14, 'post:2', { why: 'reply' })]);
  assert.deepEqual([a.unread, a.aimed, a.openAt], [3, 3, 10]);
  assert.deepEqual([b.unread, b.aimed, b.tagged], [5, 1, false]);
});

test('a chat you are only tagged in is listed, opening at the tag', () => {
  const [c, ...rest] = listChats([chat('post:1')], [mention(22, 'post:9'), mention(20, 'post:9')]);
  assert.equal(rest.length, 1);
  assert.deepEqual([c.ref.thread, c.unread, c.aimed, c.openAt, c.lastId], ['post:9', 2, 2, 20, 22]);
});

test('the chips', () => {
  const list = listChats([chat('post:1', { unread: 1 }), chat('post:2')], [mention(5, 'post:2', { read: true })]);
  assert.deepEqual(filterChats(list, 'all').length, 2);
  assert.deepEqual(filterChats(list, 'unread').map((c) => c.ref.thread), ['post:1']);
  assert.deepEqual(filterChats(list, 'tagged').map((c) => c.ref.thread), ['post:2']);
});

test("a setup's older chat joins its Block's", () => {
  const place = gamePlace('oot');
  const list = listChats([chat('draft:a', { ref: { place, thread: 'draft:a' }, unread: 1, lastReadId: 4 }), chat('block:units', { ref: { place, thread: 'block:units' }, following: true, unread: 2, lastId: 30 })], []);
  const [one, ...rest] = joinSame(list, (r) => (r.thread === 'draft:a' ? { place, thread: 'block:units' } : r));
  assert.equal(rest.length, 0);
  assert.deepEqual([one.unread, one.lastId, one.openAt, one.following], [3, 30, 4, true]);
});

test('a tag your own message passed is cleared, unless an older one waits elsewhere', () => {
  const here = { place: SITE, thread: 'post:1' };
  assert.equal(staleMentions([mention(8, 'post:1')], here, 10), 8);
  assert.equal(staleMentions([mention(12, 'post:1')], here, 10), null);
  assert.equal(staleMentions([mention(8, 'post:1'), mention(3, 'post:2')], here, 10), null);
  assert.equal(staleMentions([mention(8, 'post:1'), mention(3, 'post:2', { read: true }), mention(9, 'post:2')], here, 10), 8);
});

test('"@" offers people in the chat first, once each, never you', () => {
  const p = (id: string) => ({ id });
  assert.deepEqual(peopleFor([p('a'), p('me')], [p('b'), p('a'), p('c')], 'me').map((x) => x.id), ['a', 'b', 'c']);
});

test('a mention row that names no real place is left out', () => {
  assert.equal(toMention({ scope: 'game', game_id: null, message_id: 1, why: 'tag' }), null);
});
