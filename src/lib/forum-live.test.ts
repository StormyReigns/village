import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Around, dotAt, hereLine, LIVE, readNote, Typers, typingLine, TypingPace } from './forum-live.ts';

const T = 1_800_000_000_000;
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';

test('here now: shown from three, nothing below', () => {
  assert.equal(hereLine(0), '');
  assert.equal(hereLine(1), '');
  assert.equal(hereLine(2), '');
  assert.equal(hereLine(3), '3 here now');
  assert.equal(hereLine(1204), '1,204 here now');
});

test('someone who left counts for two minutes more, and coming back is not a second person', () => {
  const a = new Around();
  a.sync(['x', 'y', 'z'], T);
  assert.equal(a.count(T), 3);
  assert.equal(a.next(T), null);
  a.sync(['x', 'y'], T + 1000);
  assert.equal(a.next(T + 1000), LIVE.hereMs);
  assert.equal(a.count(T + LIVE.hereMs), 3);
  a.sync(['x', 'y', 'z'], T + LIVE.hereMs);
  assert.equal(a.count(T + 5 * LIVE.hereMs), 3);
  a.sync(['x', 'y'], T + 5 * LIVE.hereMs);
  assert.equal(a.count(T + 6 * LIVE.hereMs), 2);
});

test('a dot pulses for a minute, stays still until five, then goes', () => {
  const at = new Date(T).toISOString();
  assert.deepEqual(dotAt(at, T), { dot: 'pulse', next: 60_000 });
  assert.deepEqual(dotAt(at, T + 59_999), { dot: 'pulse', next: 1 });
  assert.deepEqual(dotAt(at, T + 60_000), { dot: 'still', next: 240_000 });
  assert.deepEqual(dotAt(at, T + 300_000), { dot: null, next: null });
});

test('typing is said at most every two seconds', () => {
  const p = new TypingPace();
  const said = Array.from({ length: 50 }, (_, i) => i * 100).filter((ms) => p.key(T + ms));
  assert.deepEqual(said, [0, 2000, 4000]);
});

test('who is typing: only in that chat, gone on stop, and let go if the stop never comes', () => {
  const t = new Typers();
  t.hear({ by: A, in: 'post:1' }, 'Ana', T);
  t.hear({ by: B, in: 'post:2' }, 'Ben', T);
  assert.deepEqual(t.names('post:1', T), ['Ana']);
  t.hear({ by: B, in: 'post:1' }, 'Ben', T + 10);
  assert.equal(typingLine(t.names('post:1', T + 10)), '2 people are typing…');
  t.hear({ by: B, in: 'post:1', stop: true }, 'Ben', T + 20);
  assert.equal(typingLine(t.names('post:1', T + 20)), 'Ana is typing…');
  assert.deepEqual(t.names('post:1', T + LIVE.typingEveryMs + LIVE.typingClearMs), []);
  assert.equal(t.tidy(T + LIVE.typingEveryMs + LIVE.typingClearMs), null);
  assert.equal(typingLine([]), '');
});

test('a note is an id and a chat, never words of its own', () => {
  assert.deepEqual(readNote({ by: A, in: 'post:1', name: 'Rude words' }), { by: A, in: 'post:1' });
  for (const bad of [null, 'x', {}, { by: 'Rude words', in: 'post:1' }, { by: A }, { by: A, in: 'x'.repeat(201) }]) assert.equal(readNote(bad), null);
});
