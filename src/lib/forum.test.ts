// Run with: npm test
// The forums' rules (docs/forums.md): titles, addresses, the path, Rising, and which Workshop chats show under All.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { busyElsewhere, busyNow, crumbs, emptyLine, forumHref, forumOrder, isQuiet, joinPost, ownPictures, pictureFolder, pinnedFirst, rising, risingScore, showsInAll, splitPost, TITLE_MAX, workshopChats, workshopInAll, whereSaid } from './forum.ts';
import { gamePlace, SITE, TALK } from './chat-data.ts';

test('only the pictures a message’s author put there are ever deleted with it', () => {
  const f = 'aaaaaaaa-1111-4111-8111-111111111111.webp';
  assert.deepEqual(ownPictures([`fw/ana/${f}`, `fw/ben/${f}`, `oot/ana/${f}`, `fw/ana/../ben/${f}`, `fw/ana/${f}/x`, 'fw/ana/', 'fw', ''], 'ana', ['fw']), [`fw/ana/${f}`]);
  assert.deepEqual(ownPictures([`_talk/ana/${f}`], 'ana', ['_site', '_talk']), [`_talk/ana/${f}`]);
  assert.deepEqual(ownPictures([`fw//${f}`, `fw/undefined/${f}`], undefined, ['fw']), []);
});

test('pictures outside a game go in a folder no game can be named', () => {
  assert.equal(pictureFolder(gamePlace('fw')), 'fw');
  assert.deepEqual([pictureFolder(SITE), pictureFolder(TALK)], ['_site', '_talk']);
});

test('a title is the first line, and comes back the same', () => {
  const body = joinPost('  Best Kokiri\nSword route ', ' From the hole.\n\nThen left. ');
  assert.equal(body, 'Best Kokiri Sword route\n\nFrom the hole.\n\nThen left.');
  assert.deepEqual(splitPost(body), { title: 'Best Kokiri Sword route', rest: 'From the hole.\n\nThen left.' });
  assert.deepEqual(splitPost(joinPost('Only a title', '')), { title: 'Only a title', rest: '' });
  assert.equal(joinPost('x'.repeat(300), '').length, TITLE_MAX);
});

test('each part of the path opens its own level', () => {
  const oot = gamePlace('oot');
  assert.deepEqual(crumbs(oot, 'OoT', { key: 'help', name: 'Help' }, { key: 'post:5', title: 'Best route' }), [
    { label: 'Forums', href: '/g/oot/forums' }, { label: 'OoT', href: '/g/oot/forum' },
    { label: 'Help', href: '/g/oot/forum?topic=help' }, { label: 'Best route', href: '/g/oot/forum?chat=post:5' },
  ]);
  assert.deepEqual(crumbs(oot, 'OoT', null, { key: 'card:1', title: 'Kokiri Sword' }).map((c) => c.label), ['Forums', 'OoT', 'Kokiri Sword']);
  assert.deepEqual(crumbs(TALK, null, { key: 'bugs', name: 'Bugs' }).map((c) => c.href), ['/forums', '/talk', '/talk?topic=bugs']);
  assert.deepEqual(crumbs(SITE, null), [{ label: 'Forums', href: '/forums' }, { label: 'Village forum', href: '/forum' }]);
  assert.deepEqual(whereSaid(oot, 'OoT', { key: 'help', name: 'Help' }), ['OoT', 'Help']);
  assert.equal(forumHref(oot, { topic: 'all', chat: 'post:5', msg: 9 }), '/g/oot/forum?chat=post:5&msg=9');
});

const at = (h: number) => new Date(Date.UTC(2026, 11, 22, h)).toISOString();
const msg = (id: number, h: number, threadKey: string | null, more = {}) => ({ id, threadKey, draftId: null, createdAt: at(h), kind: 'chat' as const, ...more });

test('rising: replies weigh most, and quiet posts fade', () => {
  const now = Date.UTC(2026, 11, 22, 12);
  const busy = { replies: 5, reactions: 0, lastAt: at(11) }, liked = { replies: 0, reactions: 5, lastAt: at(11) };
  const old = { replies: 5, reactions: 0, lastAt: new Date(Date.UTC(2026, 11, 14)).toISOString() };
  assert.ok(risingScore(busy, now) > risingScore(liked, now));
  assert.ok(risingScore(liked, now) > risingScore(old, now));
  assert.deepEqual(rising([old, liked, busy], 2, now), [busy, liked]);
});

test('Workshop chats: threads, the main chat and waiting updates, newest first; notices and removed words are not talk', () => {
  const drafts = [
    { id: 'a', cardId: '1', status: 'open', createdAt: at(5) }, { id: 'b', cardId: null, status: 'checking', createdAt: at(1) },
    { id: 'c', cardId: '9', status: 'stable', createdAt: at(1) },
  ];
  const chats = workshopChats([
    msg(1, 2, null), msg(2, 3, 'card:2'), msg(3, 4, 'draft:b'), msg(4, 8, 'card:7', { kind: 'system' }), msg(5, 9, 'card:2', { removed: true }),
  ], drafts);
  assert.deepEqual(chats.map((c) => [c.key, c.messages.length, c.waiting.length, c.replies]), [
    ['card:1', 0, 1, 0], ['draft:b', 1, 1, 1], ['card:2', 1, 0, 0], [null, 1, 0, 0],
  ]);
});

test('the setting: right away, or once someone replies', () => {
  const quiet = workshopChats([msg(1, 1, 'card:2')], [])[0], answered = workshopChats([msg(1, 1, 'card:2'), msg(2, 2, 'card:2')], [])[0];
  assert.equal(showsInAll(quiet, 'immediate'), true);
  assert.equal(showsInAll(quiet, 'after_first_reply'), false);
  assert.equal(showsInAll(answered, 'after_first_reply'), true);
  assert.equal(workshopInAll('after_first_reply'), 'after_first_reply');
  assert.equal(workshopInAll('nonsense'), workshopInAll(null));
});

test('every topic has a friendly line, a new one too', () => {
  for (const t of ['all', 'help', 'speedruns']) assert.ok(emptyLine('game', t).length > 10);
});

test('busy now: every listed forum, the site and Village talk, only what people answered in the last 3 days', () => {
  const now = Date.UTC(2026, 11, 24);
  const p = (id: string, place: ReturnType<typeof gamePlace> | typeof SITE | typeof TALK, replies: number, h = 1) => ({ id, place, replies, reactions: 0, lastAt: new Date(now - h * 3600000).toISOString() });
  const posts = [p('a', gamePlace('oot'), 1), p('b', gamePlace('fw'), 9), p('site', SITE, 5), p('talk', TALK, 3), p('hidden', gamePlace('hidden'), 50), p('alone', SITE, 0), p('old', gamePlace('oot'), 80, 24 * 3 + 1)];
  const ids = (max?: number) => busyNow(posts, ['oot', 'fw'], max, now).map((x) => x.id);
  assert.deepEqual(ids(), ['b', 'site', 'talk', 'a']);
  assert.deepEqual(ids(2), ['b', 'site']);
  // With nothing that lately, the last two weeks; never one nobody answered.
  assert.deepEqual(busyNow([posts[5], posts[6]], ['oot'], 5, now).map((x) => x.id), ['old']);
  assert.deepEqual(busyNow([posts[5], p('older', gamePlace('oot'), 80, 24 * 14 + 1)], ['oot'], 5, now), []);
});

test('the forums in order: where you came from, yours, Village talk, the site, then the rest by last word', () => {
  const at = { a: '2026-12-01', b: '2026-12-20', c: null, d: '2026-12-24' };
  const ids = (from: string | null, yours: string[]) => { const o = forumOrder(from, yours, ['a', 'b', 'c', 'd'], at), id = (p: { scope: string; game?: string }) => p.game ?? p.scope; return [o.near.map(id), o.others.map(id)]; };
  assert.deepEqual(ids('c', ['a', 'c']), [['c', 'a', 'talk', 'site'], ['d', 'b']]);
  assert.deepEqual(ids(null, []), [['talk', 'site'], ['d', 'b', 'a', 'c']]);
  assert.deepEqual(ids(null, ['gone']), [['talk', 'site'], ['d', 'b', 'a', 'c']]);
});

test('a forum is quiet under 5 posts with a word in the last 3 days', () => {
  const now = Date.parse('2026-12-25T12:00:00Z'), at = (h: number) => ({ lastAt: new Date(now - h * 3600000).toISOString() });
  assert.equal(isQuiet([], now), true);
  assert.equal(isQuiet([at(1), at(2), at(3), at(71), at(73), at(900)], now), true);
  assert.equal(isQuiet([at(1), at(2), at(3), at(71), at(71.9)], now), false);
});

test('busy elsewhere: the site and other listed games, answered lately, three at most', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  const p = (id: string, place: ReturnType<typeof gamePlace> | typeof SITE, replies: number, h = 1) => ({ id, place, replies, reactions: 0, lastAt: new Date(now - h * 3600000).toISOString() });
  const posts = [p('here', gamePlace('fw'), 90), p('a', gamePlace('oot'), 2), p('site', SITE, 9), p('talk', TALK, 50), p('hidden', gamePlace('hidden'), 50), p('alone', SITE, 0), p('old', SITE, 80, 24 * 20)];
  const ids = (list: typeof posts) => busyElsewhere(list, 'fw', ['fw', 'oot'], now).map((x) => x.id);
  assert.deepEqual(ids(posts), ['site', 'a']);
  assert.deepEqual(ids([...posts, p('b', SITE, 5), p('c', SITE, 4)]), ['site', 'b', 'c']);
});

test('pins go on top, the newest pin first; the rest keep their order', () => {
  assert.deepEqual(pinnedFirst([{ id: 1 }, { id: 2, pinned: '2026-12-01' }, { id: 3 }, { id: 4, pinned: '2026-12-02' }]).map((p) => p.id), [4, 2, 1, 3]);
});

test('a starter nobody has answered is under all talk; answered it counts as a pin; a pin someone made still leads', () => {
  const order = (posts: Parameters<typeof pinnedFirst<{ id: string; pinned?: string; starter?: boolean; replies: number }>>[0]) => pinnedFirst(posts).map((p) => p.id);
  const start = (id: string, day: number, replies = 0) => ({ id, pinned: `2026-12-0${day}`, starter: true, replies });
  assert.deepEqual(order([start('a', 1), start('b', 2), start('c', 3), { id: 'talk', replies: 3 }]), ['talk', 'a', 'b', 'c']);
  assert.deepEqual(order([start('a', 1), start('b', 2, 1), { id: 'asked', replies: 0 }, { id: 'talk', replies: 3 }]), ['b', 'asked', 'talk', 'a']);
  assert.deepEqual(order([start('a', 3), { id: 'theirs', pinned: '2026-12-01', replies: 0 }, { id: 'talk', replies: 3 }]), ['theirs', 'talk', 'a']);
});
