// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultViewOf, viewsOf } from './block-views.ts';

const stats = [{ key: 'might', label: 'Might', better: 'high' as const }];
const chart = [{ key: '@stats', label: 'Stats', kind: 'chart' as const }];
const ids = (b: Parameters<typeof viewsOf>[0]) => viewsOf(b).map((v) => v.id);

test('only Blocks with more than one view have a choice', () => {
  assert.deepEqual(ids({ type: 'characters' }), ['profiles', 'grid', 'list']);
  assert.deepEqual(ids({ type: 'classes', fields: chart, stats }), ['ladder', 'list', 'compare']);
  assert.deepEqual(ids({ type: 'items', fields: chart, stats }), ['list', 'table']);
  for (const type of ['guide', 'tierlist', 'checklist', 'timeline', 'collection'] as const) assert.deepEqual(ids({ type }), []);
});

test('a default counts only while the Block still has that view', () => {
  assert.equal(defaultViewOf({ type: 'characters', defaultView: 'list' }), 'list');
  assert.equal(defaultViewOf({ type: 'characters' }), undefined);
  assert.equal(defaultViewOf({ type: 'items', fields: chart, stats, defaultView: 'table' }), 'table');
  // Its numbers were taken away since.
  assert.equal(defaultViewOf({ type: 'items', defaultView: 'table' }), undefined);
  assert.equal(defaultViewOf({ type: 'characters', defaultView: 'table' }), undefined);
});
