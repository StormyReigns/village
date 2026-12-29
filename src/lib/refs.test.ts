// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeRefs, dropPick, encodeRefs, stillIn, insertPick, mentionsIn, mentionToken, modsIn, modToken, plainRefs, refsIn, refToken, splitRefs, typedMark } from './refs.ts';

const eshmel = { game: 'fortunes-weave', key: 'card:1b2c' };
const ana = '5f3a0000-0000-4000-8000-000000000001';

test('typing #esh or @an is noticed only right before the cursor', () => {
  assert.deepEqual(typedMark('ask #esh', 8), { mark: '#', start: 4, query: 'esh' });
  assert.deepEqual(typedMark('#', 1), { mark: '#', start: 0, query: '' });
  assert.deepEqual(typedMark('hey @an', 7), { mark: '@', start: 4, query: 'an' });
  // A "#" name can have spaces, but not a sentence mark, a new line, or a space straight after the "#".
  assert.deepEqual(typedMark('play #song of ti', 16), { mark: '#', start: 5, query: 'song of ti' });
  for (const t of ['ask #esh?', '#esh\nnext', '# a heading', 'hey @an about']) assert.equal(typedMark(t, t.length), null);
  // Words after a name already picked aren't more of it; the same letters typed again are a new one.
  assert.equal(typedMark('#Beth is great', 14, ['Beth']), null);
  assert.equal(typedMark('#Beth ', 6, ['Beth']), null);
  assert.equal(typedMark('#Beth and #Beth', 15, ['Beth'])?.start, 10);
  assert.equal(typedMark('#Bethany', 8, ['Beth'])?.query, 'Bethany');
  assert.equal(typedMark('issue#3', 7), null);
  assert.equal(typedMark('mail me@home', 12), null);
});

test('picking writes the name, and sending writes the code', () => {
  assert.deepEqual(insertPick('ask #esh', 4, 8, 'Eshmel'), { text: 'ask #Eshmel ', caret: 12 });
  assert.deepEqual(insertPick('hey @an', 4, 7, 'Ana', '@'), { text: 'hey @Ana ', caret: 9 });
  const sent = encodeRefs('@Ana see #Eshmel', [{ label: 'Eshmel', mark: '#', token: refToken(eshmel) }, { label: 'Ana', mark: '@', token: mentionToken(ana) }]);
  assert.equal(sent, `<@${ana}> see <#fortunes-weave:card:1b2c>`);
});

test('two Beths in one message: each keeps its own code, and closing one leaves the other', () => {
  const here = { label: 'Beth', mark: '#' as const, token: '<#weave:card:1>' }, there = { label: 'Beth (Ocarina)', mark: '#' as const, token: '<#oot:card:2>' };
  assert.equal(encodeRefs('#Beth or #Beth (Ocarina) ', [here, there]), '<#weave:card:1> or <#oot:card:2> ');
  assert.deepEqual(stillIn('#Beth or #Beth (Ocarina) ', [here, there]), [here, there]);
  assert.deepEqual(stillIn('#Beth (Ocarina) ', [here, there]), [there]);
  assert.equal(dropPick('#Beth or #Beth (Ocarina) ', there), '#Beth or ');
});

test('editing shows names and saves the same codes; an unknown or doubled name stays a code', () => {
  const ben = '5f3a0000-0000-4000-8000-000000000002';
  const body = `Ask ${mentionToken(ana)} about ${refToken(eshmel)}, not ${mentionToken(ben)}`;
  const names = decodeRefs(body, () => 'Eshmel', (id) => (id === ana ? 'Ana' : null));
  assert.equal(names.text, `Ask @Ana about #Eshmel, not ${mentionToken(ben)}`);
  assert.equal(encodeRefs(names.text, names.picked), body);
  const same = decodeRefs(body, () => 'Eshmel', () => 'Ana');
  assert.equal(same.text, `Ask @Ana about #Eshmel, not ${mentionToken(ben)}`);
  assert.equal(encodeRefs(same.text, same.picked), body);
});

test('a message reads back with its references and mentions', () => {
  const body = `see <#fortunes-weave:card:1b2c>, <@${ana}>`;
  assert.deepEqual(splitRefs(body), [{ text: 'see ' }, { ref: eshmel }, { text: ', ' }, { mention: ana }]);
  assert.deepEqual(refsIn(body), [eshmel]);
  assert.deepEqual(mentionsIn(body), [ana]);
  assert.equal(plainRefs(body, () => 'Eshmel', () => 'Ana'), 'see #Eshmel, @Ana');
  assert.deepEqual(splitRefs('no codes, <#nope> <@nope>'), [{ text: 'no codes, <#nope> <@nope>' }]);
});

test('a tag for the mods is a code of its own, and comes back as its name to edit', () => {
  const body = `${modToken('ocarina-of-time')} and ${modToken(null)}, see <@${ana}>`;
  assert.equal(body, `<@mods:ocarina-of-time> and <@archmods>, see <@${ana}>`);
  assert.deepEqual(modsIn(body), ['ocarina-of-time', null]);
  assert.deepEqual(mentionsIn(body), [ana]);
  assert.equal(plainRefs(body, () => '', () => 'Ana'), '@mods and @ArchMods, see @Ana');
  const back = decodeRefs(body, () => null, () => 'Ana', (g) => (g ? 'oot-mods' : 'archmods'));
  assert.equal(back.text, '@oot-mods and @archmods, see @Ana');
  assert.equal(encodeRefs(back.text, back.picked), body);
});

test('a shared map is a "#" of its own', () => {
  const map = { game: 'pokopia', key: 'map:5f3a0000-0000-4000-8000-000000000001' };
  assert.deepEqual(splitRefs(`my place: ${refToken(map)}!`), [{ text: 'my place: ' }, { ref: map }, { text: '!' }]);
});
