// Run with: npm test
// The words of the Village's own lines in a game's forum (docs/forums.md, "System lines").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { busyLine, milestoneLine, thanks, whatWentLive } from './forum-lines.ts';
import { buildStream, isForumLine } from './threads.ts';
import type { FieldDef } from '../data/pages/types.ts';

const units = { type: 'characters' as const, fields: [
  { key: '@stats', label: 'Base stats', kind: 'chart' }, { key: 'growths', label: 'Growths', kind: 'chart' }, { key: 'Where', label: 'Where to find', kind: 'text' },
] as FieldDef[] };

test('a win says what went live', () => {
  const fix = (...parts: string[]) => whatWentLive('Anna', { action: 'edit', isNew: false, parts }, units);
  assert.equal(whatWentLive('Anna', { action: 'edit', isNew: true, parts: [] }, units), 'Anna');
  assert.equal(fix('stats:growths.hp', 'stats:growths.str'), "Anna's growths");
  assert.equal(fix('stats:hp'), "Anna's base stats");
  assert.equal(fix('icon', 'iconFrame'), "Anna's picture");
  assert.equal(fix('sections:Where'), "Anna's where to find");
  assert.equal(fix('icon', 'stats:hp'), "Anna's update");
  assert.equal(fix(), "Anna's update");
  assert.equal(whatWentLive('Units', { action: 'setup' }, null), "Units's new setup");
  assert.equal(whatWentLive('Shops', { action: 'add_block', isNew: true }, null), 'Shops');
});

test('builders are named, up to three', () => {
  const say = (names: string[]) => { const t = thanks(names.length); return t.before.map((b, i) => b + names[i]).join('') + t.after; };
  assert.equal(say(['Ash']), 'thanks to Ash');
  assert.equal(say(['Ash', 'Mira']), 'thanks to 2 builders: Ash and Mira');
  assert.equal(say(['Ash', 'Mira', 'Kai']), 'thanks to 3 builders: Ash, Mira and Kai');
  assert.equal(say(['Ash', 'Mira', 'Kai', 'Bo', 'Cy']), 'thanks to 5 builders: Ash, Mira, Kai and 2 more');
  assert.equal(say([]), '');
});

test('a busy comment says whose chat it is in, never a spoiler\'s name', () => {
  assert.equal(busyLine({ id: 5, key: 'card:1', chat: 'Kokiri Sword' }), "A comment in Kokiri Sword's chat is getting attention");
  assert.equal(busyLine({ id: 5, key: 'card:1', chat: 'A spoiler entry', hidden: true }), "A comment in a spoiler entry's chat is getting attention");
  assert.equal(busyLine({ id: 5, key: 'post:2', chat: 'Best route' }), 'A comment in “Best route” is getting attention');
  assert.equal(busyLine({ id: 5, key: 'post:5', chat: 'Best route' }), '“Best route” is getting attention');
  assert.equal(busyLine({ id: 5, key: null, chat: 'Workshop chat' }), 'A comment in the Workshop chat is getting attention');
  assert.equal(milestoneLine(1000, 'OoT'), '1,000 entries live. OoT is turning into a proper village.');
});

test('the lines never show in the Workshop\'s chat', () => {
  const line = { id: 1, threadKey: 'line:4', draftId: null, createdAt: '2026-12-23T10:00:00Z', kind: 'system' as const, event: { type: 'win' } };
  assert.equal(isForumLine(line), true);
  assert.equal(isForumLine({ kind: 'chat', threadKey: 'line:4' }), false);
  assert.equal(isForumLine({ kind: 'system', threadKey: 'card:1' }), false);
  assert.deepEqual(buildStream([line, { ...line, id: 2, event: { type: 'published' } }], new Map()), []);
});
