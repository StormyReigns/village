// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { againText, cleanOwn, countText, embedUrl, formatTime, parseTime, parseVideoLink, rankVideos, sayTime, smallThumb, subscribeUrl, watchUrl, withRelated } from './videos.ts';

const ID = 'dQw4w9WgXcQ';

test('reads every kind of YouTube link', () => {
  assert.deepEqual(parseVideoLink(`https://www.youtube.com/watch?v=${ID}`), { id: ID, start: 0 });
  assert.deepEqual(parseVideoLink(`youtube.com/watch?v=${ID}&t=272s`), { id: ID, start: 272 });
  assert.deepEqual(parseVideoLink(`https://youtu.be/${ID}?t=90`), { id: ID, start: 90 });
  assert.deepEqual(parseVideoLink(`https://youtube.com/shorts/${ID}`), { id: ID, start: 0 });
  assert.deepEqual(parseVideoLink(`https://m.youtube.com/watch?v=${ID}&t=1m5s`), { id: ID, start: 65 });
  assert.deepEqual(parseVideoLink(`https://www.youtube-nocookie.com/embed/${ID}?start=30`), { id: ID, start: 30 });
  assert.deepEqual(parseVideoLink(`https://www.youtube.com/live/${ID}`), { id: ID, start: 0 });
  assert.deepEqual(parseVideoLink(`  https://www.youtube.com/watch?v=${ID}#t=4:32 `), { id: ID, start: 272 });
});

test('turns away links that are not one YouTube video', () => {
  assert.equal(parseVideoLink(''), null);
  assert.equal(parseVideoLink('https://vimeo.com/123'), null);
  assert.equal(parseVideoLink('https://www.youtube.com/@somechannel'), null);
  assert.equal(parseVideoLink('https://www.youtube.com/watch?v=short'), null);
  assert.equal(parseVideoLink(`https://evil.example/watch?v=${ID}`), null);
  assert.equal(parseVideoLink(`https://youtube.com.evil.example/watch?v=${ID}`), null);
  assert.equal(parseVideoLink('not a link at all'), null);
});

test('reads start times in the ways people write them', () => {
  assert.equal(parseTime('272'), 272);
  assert.equal(parseTime('4:32'), 272);
  assert.equal(parseTime('1:02:03'), 3723);
  assert.equal(parseTime('1h2m3s'), 3723);
  assert.equal(parseTime('4:75'), null);
  assert.equal(parseTime('soon'), null);
  assert.equal(parseTime(''), null);
  assert.equal(parseTime('999999'), null);
});

test('writes times the way YouTube does', () => {
  assert.equal(formatTime(272), '4:32');
  assert.equal(formatTime(5), '0:05');
  assert.equal(formatTime(3723), '1:02:03');
});

test('says a start time back in words', () => {
  for (const [typed, said] of [['4:32', '4 minutes 32'], ['1:02:03', '1 hour 2 minutes 3'], ['272', '4 minutes 32'], ['45', '45 seconds'], ['1:01', '1 minute 1'], ['4:00', '4 minutes'], ['1:00:01', '1 hour 1 second'], ['0:00', 'the beginning']]) {
    assert.equal(sayTime(parseTime(typed)!), said, typed);
  }
});

test('plays in the privacy-enhanced player, at the moment', () => {
  assert.equal(embedUrl(ID, 272), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&playsinline=1&start=272`);
  assert.equal(embedUrl(ID), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&playsinline=1`);
  assert.equal(watchUrl(ID, 90), `https://www.youtube.com/watch?v=${ID}&t=90s`);
});

test('counts read short, and one nobody gave is left off, never 0', () => {
  assert.equal(countText(5234, 'view'), '5.2K views');
  assert.equal(countText(1, 'like'), '1 like');
  assert.equal(countText(0, 'view'), '0 views');
  assert.equal(countText(null, 'like'), null);
  assert.equal(subscribeUrl('UC_x5XG1OV2P6uZZ5FSM9Ttw'), 'https://www.youtube.com/channel/UC_x5XG1OV2P6uZZ5FSM9Ttw?sub_confirmation=1');
});

const film = (youtubeId: string, score: number, more: { pinned?: number; day?: number } = {}) => ({ youtubeId, score, pinned: more.pinned ?? null, createdAt: `2026-12-0${more.day ?? 1}T12:00:00Z` });

test('pinned videos come first in their order, then the best score, then the newest', () => {
  const ranked = rankVideos([film('c', 900), film('e', 100), film('b', 0, { pinned: 2 }), film('d', 100, { day: 5 }), film('a', 10, { pinned: 1 })]);
  assert.deepEqual(ranked.map((x) => x.youtubeId), ['a', 'b', 'c', 'd', 'e']);
});

test('a guide shows its own first, then the related ones, each video once', () => {
  const own = [film('own2', 5, { pinned: 2 }), film('own1', 1, { pinned: 1 }), film('player', 300)];
  // A pin belongs to the entry it's on, so it counts for nothing here.
  const related = [film('r-low', 200, { pinned: 1 }), film('own2', 999), film('r-top', 800), film('r-top', 700)];
  assert.deepEqual(withRelated(own, related).map((x) => x.youtubeId), ['own1', 'own2', 'player', 'r-top', 'r-low']);
  // Added by someone who didn't build the guide: last, best first, whatever its score.
  const passing = [film('p-low', 10, { day: 9 }), film('p-top', 1000), film('r-top', 1000)].map((v) => ({ ...v, passing: true }));
  assert.deepEqual(withRelated([...passing, ...own], related).map((x) => x.youtubeId), ['own1', 'own2', 'player', 'r-top', 'r-low', 'p-top', 'p-low']);
  assert.deepEqual(withRelated([], related.slice(2)).map((x) => x.youtubeId), ['r-top']);
});

test('tidies a guide\'s own videos', () => {
  assert.deepEqual(cleanOwn([{ id: ID, start: 272 }, { id: ID, start: 0 }, { id: 'nope', start: 0 }, null, { id: 'abcdefghijk', start: -4 }]), [{ id: ID, start: 272 }, { id: 'abcdefghijk', start: 0 }]);
  assert.equal(cleanOwn([]), undefined);
  assert.equal(cleanOwn('x'), undefined);
  assert.equal(cleanOwn(Array.from({ length: 20 }, (_, i) => ({ id: `video${String(i).padStart(6, '0')}`, start: 0 })))!.length, 12);
});

test('the row uses YouTube\'s smaller picture', () => {
  assert.equal(smallThumb(null, ID), `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`);
  assert.equal(smallThumb(`https://i.ytimg.com/vi/${ID}/hqdefault_live.jpg`, ID), `https://i.ytimg.com/vi/${ID}/mqdefault_live.jpg`);
});

test('says in the player\'s own time when a new account can add again', () => {
  const now = new Date(2026, 11, 19, 10, 0);
  const at = (d: Date) => 'again:' + d.toISOString();
  assert.match(againText(at(new Date(2026, 11, 19, 16, 15)), now), /^You can add another at 4:15\sPM\.$/i);
  assert.match(againText(at(new Date(2026, 11, 20, 9, 2)), now), /^You can add another tomorrow at 9:02\sAM\.$/i);
  assert.match(againText(at(new Date(2026, 11, 22, 9, 2)), now), /^You can add another on Tuesday at 9:02\sAM\.$/i);
  assert.equal(againText(null, now), 'You can add more tomorrow.');
});

test('whoever added a video can delete it for its first hour', async () => {
  const { deleteMinutesLeft } = await import('./videos.ts');
  const added = '2026-11-08T12:00:00Z', t = Date.parse(added);
  assert.equal(deleteMinutesLeft(added, t), 60);
  assert.equal(deleteMinutesLeft(added, t + 59.5 * 60000), 1);
  assert.equal(deleteMinutesLeft(added, t + 60 * 60000), 0);
  assert.equal(deleteMinutesLeft(added, t + 3 * 3600000), 0);
});
