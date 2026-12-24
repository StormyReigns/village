// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEED, homeFeed } from './home-feed.ts';
import { homeHref, homeRewrites } from './home-switch.ts';

const now = Date.parse('2026-12-24T12:00:00Z');
const ago = (h: number) => new Date(now - h * 3600000).toISOString();
const thread = (id: string, game: string, h: number, replies = 0) => ({ id, place: { scope: 'game', game }, lastAt: ago(h), replies, reactions: 0 });
const build = (id: string, game: string, h: number) => ({ id, game, at: ago(h) });
const ids = (rows: { item: { id: string } }[]) => rows.map((r) => r.item.id);
const games = ['a', 'b'];

test('the feed mixes threads and builds, newest first', () => {
  const rows = homeFeed([thread('t1', 'a', 1), thread('t2', 'b', 5)], [build('b1', 'a', 3), build('b2', 'b', 0.5)], [], games, now);
  assert.deepEqual(ids(rows), ['b2', 't1', 'b1', 't2']);
});

test('your games come first, then the newest', () => {
  const rows = homeFeed([thread('t1', 'a', 1), thread('t2', 'b', 5)], [build('b1', 'a', 3), build('b2', 'b', 9)], ['b'], games, now);
  assert.deepEqual(ids(rows), ['t2', 'b2', 't1', 'b1']);
});

test('ten rows: six threads when there is plenty of both, and either fills in for the other', () => {
  const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
  const threads = many(20, (i) => thread(`t${i}`, 'a', i + 1)), builds = many(20, (i) => build(`b${i}`, 'a', i + 1));
  const count = (rows: { kind: string }[]) => [rows.filter((r) => r.kind === 'thread').length, rows.filter((r) => r.kind === 'build').length];
  assert.deepEqual(count(homeFeed(threads, builds, [], games, now)), [FEED.threads, FEED.rows - FEED.threads]);
  assert.deepEqual(count(homeFeed(threads, builds.slice(0, 1), [], games, now)), [9, 1]);
  assert.deepEqual(count(homeFeed(threads.slice(0, 2), builds, [], games, now)), [2, 8]);
  assert.deepEqual(homeFeed([], [], [], games, now), []);
});

test('the busiest threads are picked, and quiet, unlisted and site ones left out', () => {
  const quiet = Array.from({ length: 8 }, (_, i) => thread(`q${i}`, 'a', 40));
  const builds = Array.from({ length: 8 }, (_, i) => build(`b${i}`, 'a', i));
  const site = { id: 'site', place: { scope: 'site' }, lastAt: ago(0), replies: 50, reactions: 0 };
  const rows = homeFeed([...quiet, thread('busy', 'a', 41, 30), thread('old', 'a', 15 * 24, 99), thread('hidden', 'c', 0, 9), site], builds, [], games, now);
  assert.ok(ids(rows).includes('busy'));
  for (const id of ['old', 'hidden', 'site']) assert.ok(!ids(rows).includes(id), id);
});

test('the switch: the standard home has the plain address, and the rewrites follow it', () => {
  assert.deepEqual([homeHref('old', 'old'), homeHref('new', 'old'), homeHref('old', 'new'), homeHref('new', 'new')], ['/', '/?home=new', '/?home=old', '/']);
  const [asked, chosen] = homeRewrites('old');
  assert.deepEqual(asked.has, [{ type: 'query', key: 'home', value: 'new' }]);
  assert.deepEqual(chosen.has, [{ type: 'cookie', key: 'village-home', value: 'new' }]);
  // Once swapped, everyone gets the new one unless they ask for the old.
  assert.equal(homeRewrites('new')[1].has, undefined);
  assert.equal(homeRewrites('new')[1].missing?.length, 2);
});
