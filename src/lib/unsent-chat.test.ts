import test from 'node:test';
import assert from 'node:assert/strict';
import { addWords, forget, recall, remember } from './unsent-chat.ts';

const box = (texts: string[], media: unknown[] = []) => ({ text: texts.join('\n'), picked: [], spoiler: false, rest: { texts, media, poll: null, hours: 24 } });

test('words put in a chat’s box wait there, in an empty one', () => {
  addWords('a', '@mods Could it come back?');
  assert.equal(recall(['a'])?.text, '@mods Could it come back?');
});

test('what was already written there stays, above them, and the same words are never put in twice', () => {
  remember(['b'], box(['Where is the key?']), false);
  addWords('b', '@mods Hello');
  addWords('b', '@mods Hello');
  assert.equal(recall(['b'])?.text, 'Where is the key?\n@mods Hello');
  assert.deepEqual((recall(['b'])?.rest as { texts: string[] }).texts, ['Where is the key?\n@mods Hello']);
});

test('pictures and videos already placed there keep their places', () => {
  remember(['c'], box(['Look', 'and this'], ['picture']), false);
  addWords('c', '@mods Hello');
  const rest = recall(['c'])?.rest as { texts: string[]; media: unknown[] };
  assert.deepEqual(rest.texts, ['Look', 'and this\n@mods Hello']);
  assert.deepEqual(rest.media, ['picture']);
  forget(['a', 'b', 'c']);
});
