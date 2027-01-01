import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeText, breathes, breathScale, nextBreath } from './chat-bubble.ts';
import { filterChats, joinSame, listChats, peopleFor, staleMentions, toMention, type Mention, yoursFirst } from './my-chats.ts';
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
  ref: { place: SITE, thread }, follow: null, following: false, posted: true, lastReadId: 10, unread: 0, lastId: 10, lastAt: '2026-12-20T00:00:00Z', fresh: 0, tagged: false, freshFrom: null,
  says: { looked: false, home: null, title: null, page: null, root: null, last: null, names: null }, ...more,
});
const mention = (messageId: number, thread: string, more: Partial<Mention> = {}): Mention =>
  ({ messageId, why: 'tag', ref: { place: SITE, thread }, read: false, at: '2026-12-21T00:00:00Z', ...more });

test('a chat you follow counts everything new; one you only posted in, tags and replies', () => {
  const [a, b] = listChats([chat('post:1', { following: true, unread: 3 }), chat('post:2', { unread: 5, fresh: 1, freshFrom: 14, lastAt: '2026-12-19T00:00:00Z' })]);
  assert.deepEqual([a.unread, a.aimed, a.openAt], [3, 3, 10]);
  assert.deepEqual([b.unread, b.aimed], [5, 1]);
});

test('a chat you are only tagged in is listed, opening at the tag', () => {
  const [c, ...rest] = listChats([chat('post:1'), chat('post:9', { posted: false, lastReadId: 0, lastId: 22, lastAt: '2026-12-21T00:00:00Z', fresh: 2, tagged: true, freshFrom: 20 })]);
  assert.equal(rest.length, 1);
  assert.deepEqual([c.ref.thread, c.unread, c.aimed, c.openAt, c.lastId], ['post:9', 2, 2, 20, 22]);
});

test('the chips', () => {
  const list = listChats([chat('post:1', { unread: 1 }), chat('post:2')]);
  assert.deepEqual(filterChats(list, 'all').length, 2);
  assert.deepEqual(filterChats(list, 'unread').map((c) => c.ref.thread), ['post:1']);
});

test("a setup's older chat joins its Block's", () => {
  const place = gamePlace('oot');
  const list = listChats([chat('draft:a', { ref: { place, thread: 'draft:a' }, unread: 1, lastReadId: 4 }), chat('block:units', { ref: { place, thread: 'block:units' }, following: true, unread: 2, lastId: 30 })]);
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

test('yours: tagged first, then new, then the rest; one you just read keeps its place', () => {
  const c = (id: number, unread: number, tagged = false, lastId = id) => ({ ref: { place: { scope: 'site' as const }, thread: `post:${id}` }, unread, tagged, lastId });
  const ids = (l: ReturnType<typeof c>[]) => l.map((x) => x.ref.thread.slice(5)).join(' ');
  const first = yoursFirst([c(1, 0), c(2, 3), c(3, 1, true), c(4, 0)]);
  assert.equal(ids(first), '3 2 1 4');
  assert.equal(ids(yoursFirst([c(1, 0), c(2, 3), c(3, 0), c(4, 0)], first)), '3 2 1 4');
  assert.equal(ids(yoursFirst([c(4, 2, false, 40), c(1, 0), c(2, 3), c(3, 0)], first)), '4 3 2 1');
});
