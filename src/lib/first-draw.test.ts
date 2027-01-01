import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import type { Page } from '@/data/pages';
import { comesUp, forumsScript, homeScript, YOURS_KEPT } from './first-draw.ts';
import { YOURS_NONE } from './whose.ts';

/** Runs a script as the page would, on a device that has these things. */
function marks(code: string, has: Record<string, unknown>, cookie = '') {
  const dataset: Record<string, string> = {}, style: Record<string, string> = {};
  vm.runInNewContext(code, {
    document: { cookie, currentScript: { parentElement: { dataset, style: { setProperty: (k: string, v: string) => { style[k] = v; } } } } }, innerWidth: 412,
    localStorage: { getItem: (k: string) => (k in has ? (typeof has[k] === 'string' ? has[k] : JSON.stringify(has[k])) : null) },
  });
  return { on: Object.keys(dataset).sort().join(' '), style };
}
const IN = 'sb-abc-auth-token.0=base64-x', opened = (n: number) => Array.from({ length: n }, () => ({}));

test("a game's home knows who has been here, before its code runs", () => {
  const of = (has: Record<string, unknown>, cookie?: string) => marks(homeScript('hades'), has, cookie).on;
  assert.equal(of({}), '');
  assert.equal(of({ 'village:hades:recent': opened(2) }), 'recent');
  assert.equal(of({ 'village:hades:recent': opened(3) }), 'back recent');
  assert.equal(of({ 'village:hades:prefs': { route: 'all', spoilers: true } }), '');
  assert.equal(of({ 'village:hades:prefs': { route: 'leda' } }), 'back picked');
  assert.equal(of({ 'village:hades:ticks': ['a.b'] }), 'back');
  assert.equal(of({ 'village:hades:new-here-hidden': true }), 'back');
  assert.equal(of({ 'village:other:recent': opened(5) }), '', 'another game says nothing');
  assert.equal(of({ 'village:hades:ticks@me': ['a.b'], 'village:whose': 'me' }, IN), 'back', 'their own marks');
  assert.equal(of({ 'village:hades:ticks@me': ['a.b'], 'village:whose': 'me' }), '', "nobody else's");
  assert.equal(of({ 'village:hades:recent': 'not a list', 'village:hades:prefs': { route: 'leda' } }), 'back picked', 'something broken is as good as nothing');
});
test('the forum home knows who is signed in, and how tall Yours was', () => {
  assert.equal(marks(forumsScript, {}).on, '');
  assert.equal(marks(forumsScript, {}, IN).on, 'in');
  assert.equal(marks(forumsScript, { 'village:view-as': 'visitor' }, IN).on, '');
  assert.deepEqual(marks(forumsScript, { [YOURS_KEPT]: { w: 412, h: 300 } }, IN).style, { '--yours-tall': '300px' });
  assert.deepEqual(marks(forumsScript, { [YOURS_KEPT]: { w: 900, h: 300 } }, IN).style, {}, 'another width, another height');
  assert.deepEqual(marks(forumsScript, { [YOURS_KEPT]: { w: 412, h: 300 } }).style, {});
  assert.deepEqual(marks(forumsScript, { [YOURS_NONE]: '1' }, IN).style, { '--yours-tall': '7.375rem' }, 'no chats: its one line');
  assert.deepEqual(marks(forumsScript, { [YOURS_NONE]: '1', [YOURS_KEPT]: { w: 412, h: 300 } }, IN).style, { '--yours-tall': '300px' }, 'what was seen comes first');
  assert.deepEqual(marks(forumsScript, {}, IN).style, {});
});
test('a place is only held for what someone could have', () => {
  const page = (...blocks: object[]) => [{ id: 'p', blocks: blocks.map((b) => ({ id: 'b', entries: [], ...b })) }] as unknown as Page[];
  const late = { id: 'e', name: 'E', sections: [{ label: 'Before', text: 'Chapter 8' }] };
  assert.deepEqual(comesUp(page()), { chance: false, party: null });
  assert.deepEqual(comesUp(page({ type: 'checklist', entries: [late] })), { chance: true, party: null });
  assert.deepEqual(comesUp(page({ type: 'checklist', entries: [{ id: 'e', name: 'E', sections: [] }] }, { type: 'items', entries: [late] })), { chance: false, party: null });
  assert.deepEqual(comesUp(page({ type: 'planner', planSetup: { roster: 'x' } })), { chance: false, party: 'always' });
  assert.deepEqual(comesUp(page({ type: 'planner', byRoute: true, planSetup: { roster: 'x' } })), { chance: false, party: 'picked' });
});
