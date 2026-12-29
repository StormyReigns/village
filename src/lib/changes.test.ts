// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changesBetween } from './changes.ts';

const block = { type: 'items' as const, fields: [{ key: 'Map', label: 'Where it is', kind: 'picture' as const }] };
const with_ = (text?: string) => ({ name: 'Brass key', categories: {}, sections: text ? [{ label: 'Map', text }] : [] });

test('a Picture field changes in words, never as its address', () => {
  const says = (a?: string, b?: string) => changesBetween(with_(a), with_(b), block, []).map(({ key, label, before, after }) => ({ key, label, before, after }));
  assert.deepEqual(says(undefined, '[picture:a]'), [{ key: 'section:Map', label: 'Where it is', before: undefined, after: 'A picture' }]);
  assert.deepEqual(says('[picture:a]', '[picture:b]'), [{ key: 'section:Map', label: 'Where it is', before: 'A picture', after: 'A new picture' }]);
  assert.deepEqual(says('[picture:a]', undefined), [{ key: 'section:Map', label: 'Where it is', before: 'A picture', after: undefined }]);
  assert.deepEqual(says('[picture:a]', '[picture:a]'), []);
});

test('a guide\'s own videos change as links to check, order included', () => {
  const of = (videos?: { id: string; start: number }[]) => ({ name: 'Win', categories: {}, sections: [], videos });
  const a = { id: 'aaaaaaaaaaa', start: 0 }, b = { id: 'bbbbbbbbbbb', start: 90 };
  const says = (x?: { id: string; start: number }[], y?: { id: string; start: number }[]) => changesBetween(of(x), of(y), { type: 'guide' }, []);
  assert.deepEqual(says(undefined, [a, b]), [{ key: 'videos', label: 'Videos', before: undefined, after: '1. youtu.be/aaaaaaaaaaa\n2. youtu.be/bbbbbbbbbbb from 1:30' }]);
  assert.equal(says([a, b], [b, a]).length, 1);
  assert.deepEqual(says([a], [a]), []);
});
