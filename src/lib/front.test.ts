// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frontPart, frontPath, trimFeed } from './front.ts';
import { FEED, feedCandidates, homeChat } from './home-feed.ts';

const now = Date.parse('2027-01-01T12:00:00Z'), ago = (h: number) => new Date(now - h * 3600000).toISOString();
const row = (id: number, h: number, by: string, more = {}) => ({ id, thread_key: 'post:1', created_at: ago(h), author_id: by, author: { username: by, bio: 'long' }, body: `m${id}`, kind: 'chat', spoiler: false, attachments: [], poll: null, votes: [], ...more });

test('a chat is cut to its post, the latest replies and who spoke lately, and a person to their name and picture', () => {
  const rows = [...Array.from({ length: 9 }, (_, i) => row(20 - i, 1 + i / 10, 'a')), row(5, 20, 'b'), row(4, 30, 'c'), row(1, 90, 'd')];
  const kept = trimFeed(rows, now);
  assert.deepEqual(kept.map((r) => r.id), [20, 19, 18, 17, 16, 5, 1]);
  assert.deepEqual(kept[0].author, { username: 'a', display_name: undefined, avatar_url: undefined });
});
test('a spoiler’s words never go along, and it takes no reply’s place', () => {
  const kept = trimFeed([row(9, 1, 'x', { spoiler: true, body: 'the king dies', attachments: [{ path: 'p' }], votes: [{}] }), ...Array.from({ length: 5 }, (_, i) => row(8 - i, 2, 'a')), row(1, 9, 'b')], now);
  assert.equal(kept.length, 7);
  assert.ok(!JSON.stringify(kept).includes('king'));
  assert.deepEqual([kept[0].attachments, kept[0].votes], [[], []]);
});
test('whichever games are yours, your feed starts the same from the candidates as from every post', () => {
  const games = ['a', 'b', 'c', 'd'];
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let round = 0; round < 300; round++) {
    const threads = Array.from({ length: rnd(40) }, (_, i) => ({ id: i, title: `T${rnd(6)}`, author: { id: rnd(9) ? 'x' : '5eed0000-0000-4000-8000-000000000001' }, place: { scope: 'game', game: games[rnd(4)] }, lastAt: ago(rnd(3) ? rnd(200) : rnd(3000)), replies: rnd(3) ? rnd(8) : 0, reactions: rnd(4) }));
    const pins = threads.filter(() => !rnd(5)).map((t) => t.id), some = feedCandidates(threads, pins, games, now);
    for (let m = 0; m < 16; m++) {
      const yours = games.filter((_, i) => m & (1 << i));
      const [a, b] = [some, threads].map((list) => homeChat(list, pins, yours, games, now));
      assert.deepEqual([a.rows.slice(0, FEED.rows), a.quiet], [b.rows.slice(0, FEED.rows), b.quiet]);
    }
  }
});
test('a part of the list has one address, and any other way to write it is refused', () => {
  const at = (p?: Parameters<typeof frontPath>[0]) => frontPart(frontPath(p).slice('/api/asked/front'.length));
  assert.equal(at(), undefined);
  assert.deepEqual([at({ page: 3 }), at({ game: 'a', page: 1 })], [{ game: undefined, page: 3 }, { game: 'a', page: 1 }]);
  for (const bad of ['?page=0', '?page=51', '?page=1.5', '?page=01', '?page=1&page=1', '?page=1&game=a', '?game=a', '?page=1&x=1', '?', '?game=&page=1']) assert.ok(frontPart(bad) === null, bad);
});
