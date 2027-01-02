// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatHolds, holdsOf, restOf, sayVideos, wordsBeside } from './post-holds.ts';

const HOSTS = ['village.test'], CARD = '<#g:card:1b2c>', YT = 'https://youtu.be/dQw4w9WgXcQ';
const of = (body: string, pictures = 0, poll = false) => holdsOf({ body, pictures, poll }, HOSTS);
const kinds = (body: string, pictures = 0, poll = false) => of(body, pictures, poll).map((h) => h.kind);

test('each kind is found, and the first in reading order is the one drawn', () => {
  assert.deepEqual(kinds('Which first?', 0, true), ['poll']);
  assert.deepEqual(kinds('Look', 2), ['picture', 'picture']);
  assert.deepEqual(of('Title\n\n<yt:dQw4w9WgXcQ:90>\n<pic:2>\nwords', 2), [{ kind: 'video', video: { id: 'dQw4w9WgXcQ', start: 90 } }, { kind: 'picture', at: 1 }, { kind: 'picture', at: 0 }]);
  assert.deepEqual(of(`Worth it? ${CARD} and ${CARD}`), [{ kind: 'card', ref: { game: 'g', key: 'card:1b2c' }, chat: false, said: CARD }]);
  assert.deepEqual(of('See https://village.test/g/g/units/eshmel').map((h) => h.kind === 'card' && h.ref), [{ game: 'g', page: 'units', item: 'eshmel' }]);
  assert.deepEqual(kinds('Only words, and https://example.com/x'), []);
  // A picture the message doesn't have draws nothing.
  assert.deepEqual(kinds('<pic:3>\nhm', 1), ['picture']);
});
test('a plain YouTube link is drawn only without a card, as in the chat', () => {
  assert.deepEqual(of(`Watch ${YT}?t=5`), [{ kind: 'video', video: { id: 'dQw4w9WgXcQ', start: 5 }, url: `${YT}?t=5` }]);
  assert.deepEqual(kinds(`Watch ${YT} about ${CARD}`), ['card']);
});
test('what’s left is said only when there’s more to see; other cards are in the words', () => {
  assert.equal(restOf(of('x', 1)), null);
  assert.equal(restOf(of('x', 3)), 'See all 3 pictures');
  assert.equal(restOf(of('x', 1, true)), 'See the rest');
  assert.equal(restOf(of(`${CARD} <#g:card:2>`)), null);
});
test('the words beside it don’t say it again, and a name inside a sentence stays', () => {
  const words = (body: string, pictures = 0) => wordsBeside(body, of(body, pictures)[0]);
  assert.equal(words(`He keeps missing. ${CARD}`), 'He keeps missing.');
  assert.equal(words(CARD), '');
  assert.equal(words(`Is ${CARD} worth it?`), `Is ${CARD} worth it?`);
  assert.equal(words(`I like ${CARD}`), `I like ${CARD}`);
  assert.equal(words(`Watch this:\n${YT}`), 'Watch this:');
  assert.equal(words('Before\n<pic:1>\nafter', 1), 'Before\nafter');
});
test('a video’s address isn’t words', () => {
  assert.equal(sayVideos(`so ${YT} helped`), 'so a video helped');
  assert.equal(sayVideos(YT), 'A video');
  assert.equal(sayVideos('see https://example.com/x'), 'see https://example.com/x');
});

test('in an entry’s chat the poll or the picture is what’s drawn, whatever else the message holds', () => {
  const card = { kind: 'card' } as never, video = { kind: 'video' } as never, poll = { kind: 'poll' } as const, pic = { kind: 'picture', at: 0 } as const;
  assert.deepEqual([chatHolds([video, pic, card]), chatHolds([poll, pic]), chatHolds([card])], [[pic, video, card], [poll, pic], []]);
});
