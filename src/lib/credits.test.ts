import { test } from 'node:test';
import assert from 'node:assert/strict';
import { builtByWords, cardBuilders, creatorKey, creatorNote, creatorsOf, gameBuilders, marketDayWords, thankedPeople, thanksToShow } from './credits.ts';

const row = (author_id: string, name: string, decided_at: string, action: string | null = 'edit') =>
  ({ author_id, action, decided_at, author: { display_name: name, username: name.toLowerCase() } });

test('an entry credits everyone who built it, the latest first, each once', () => {
  const got = cardBuilders([
    row('a', 'Ana', '2026-12-01'), row('b', 'Ben', '2026-12-05'), row('a', 'Ana', '2026-12-07'), row('c', 'Cai', '2026-12-08', 'remove'),
  ]);
  assert.deepEqual(got.map((c) => c.name), ['Ana', 'Ben']);
  assert.equal(got[0].username, 'ana');
});

test('a builder without a profile name is "a villager", with no profile link', () => {
  assert.deepEqual(cardBuilders([{ author_id: 'x', decided_at: '2026-12-01', author: null }]), [{ id: 'x', name: 'a villager' }]);
});

test('credit words: one, two, three names, then "and N more"', () => {
  const p = (...n: string[]) => n.map((name) => ({ name }));
  assert.equal(builtByWords([]), '');
  assert.equal(builtByWords(p('Ana')), 'Ana');
  assert.equal(builtByWords(p('Ana', 'Ben')), 'Ana and Ben');
  assert.equal(builtByWords(p('Ana', 'Ben', 'Cai')), 'Ana, Ben and Cai'); // never "and 1 more"
  assert.equal(builtByWords(p('Ana', 'Ben', 'Cai', 'Dee')), 'Ana, Ben and 2 more');
});

test('a game’s builders: most changes first, then whoever started first, with Founding numbers', () => {
  const got = gameBuilders([
    row('a', 'Ana', '2026-12-03'), row('b', 'Ben', '2026-12-01'), row('c', 'Cai', '2026-12-02'), row('a', 'Ana', '2026-12-04'),
  ], new Map([['b', 7]]));
  assert.deepEqual(got.map((b) => [b.name, b.changes]), [['Ana', 2], ['Ben', 1], ['Cai', 1]]);
  assert.equal(got[1].founding, 7);
  assert.equal(got[0].founding, undefined);
});

test('a creator’s anchor comes from their handle, else their name', () => {
  assert.equal(creatorKey('Some Creator', 'https://www.youtube.com/@SomeCreator'), 'creator-somecreator');
  assert.equal(creatorKey('Some Creator', 'https://www.youtube.com/channel/UCabc123/'), 'creator-ucabc123');
  assert.equal(creatorKey('Ünï Côde Guy', null), 'creator-uni-code-guy');
  assert.equal(creatorKey('!!!', null), 'creator-unnamed');
});

const vid = (youtubeId: string, channel: string, entry?: string) =>
  ({ youtubeId, title: `Video ${youtubeId}`, channel, channelUrl: `https://www.youtube.com/@${channel.toLowerCase()}`, ...(entry ? { entry: { name: entry, href: `/g/fw/units?e=units.${entry}` } } : {}) });

test('creators are grouped, most videos first, then A to Z', () => {
  const got = creatorsOf([vid('1', 'Zed', 'Ash'), vid('2', 'Amy', 'Ash'), vid('3', 'Zed', 'Lir'), vid('4', 'Bo'), vid('1', 'Zed', 'Ash')]);
  assert.deepEqual(got.map((c) => [c.channel, c.videos.length]), [['Zed', 2], ['Amy', 1], ['Bo', 1]]);
});

test('the note to a creator says where they’re credited and how to opt out', () => {
  const [one] = creatorsOf([vid('1', 'Amy', 'Ash')]);
  const note = creatorNote({ creator: one, game: 'Fortune’s Weave', url: 'https://village.example/g/fw/credits#creator-amy' });
  assert.match(note, /^Hi Amy!/);
  assert.match(note, /Your video “Video 1” is featured on Ash in the Fortune’s Weave app/);
  assert.match(note, /credits#creator-amy/);
  assert.match(note, /take it down/);
  const [two] = creatorsOf([vid('1', 'Zed', 'Ash'), vid('3', 'Zed', 'Lir')]);
  assert.match(creatorNote({ creator: two, game: 'FW', url: 'u' }), /2 of your videos are featured in the FW app/);
});

test('the front page thanks the newest Market Day, unless it’s more than three weeks old', () => {
  const b = { id: 'a', name: 'Ana', game: 'FW', changes: 2, place: 1 };
  const days = [{ day: '2026-11-29', builders: [b] }, { day: '2026-12-06', builders: [b] }];
  assert.equal(thanksToShow(days, '2026-12-12')?.day, '2026-12-06');
  assert.equal(thanksToShow(days, '2026-12-27')?.day, '2026-12-06');
  assert.equal(thanksToShow(days, '2026-12-28'), null);
  assert.equal(thanksToShow([], '2026-12-12'), null);
});

test('someone thanked in two games is one person, their changes added up', () => {
  const got = thankedPeople([
    { id: 'a', name: 'Ana', game: 'FW', changes: 1, place: 2 },
    { id: 'b', name: 'Ben', game: 'FW', changes: 3, place: 1 },
    { id: 'a', name: 'Ana', game: 'Ocarina', changes: 4, place: 1, founding: 2 },
  ]);
  assert.deepEqual(got.map((p) => [p.name, p.changes, p.games]), [['Ana', 5, ['Ocarina', 'FW']], ['Ben', 3, ['FW']]]);
});

test('a Market Day reads as its Sunday, wherever the reader is', () => {
  assert.equal(marketDayWords('2026-12-13'), 'Sunday, Dec 13');
});
