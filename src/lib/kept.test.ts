import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missOf, pinOf, routeFilter, sift, type KeptFilter } from './kept.ts';

const ROUTES = [{ key: 'cai', label: 'Cai' }, { key: 'leda', label: 'Leda' }, { key: 'dietrich', label: 'Dietrich' }] as const;
interface Unit { name: string; routes?: ('cai' | 'leda' | 'dietrich')[]; spoiler?: boolean }
const units: Unit[] = [{ name: 'Anna' }, { name: 'Castor', routes: ['cai'] }, { name: 'Maria', routes: ['leda'] }, { name: 'Sha Lan', routes: ['dietrich', 'leda'] }];
const onCai = (clear = () => {}) => routeFilter('cai', [...ROUTES], 'Flame Lord', clear)!;

test('All is no filter, so no chip', () => assert.equal(routeFilter('all', [...ROUTES], 'Route', () => {}), null));

test('the chip names the route in the game\'s own word', () => assert.equal(onCai().label, 'Flame Lord: Cai'));

test('what a route leaves out, and where it is', () => {
  const { shown, out } = sift<Unit>(units, [onCai()]);
  assert.deepEqual(shown.map((u) => u.name), ['Anna', 'Castor']);
  assert.equal(missOf(out, [onCai()])!.line, 'Also on 2 other routes: Maria and Sha Lan');
  assert.equal(missOf([units[2]], [onCai()])!.line, 'Also on 1 other route: Maria');
});

test('nothing left out: nothing to say', () => assert.equal(missOf([], [onCai()]), null));

test('long lists name a few and count the rest; spoilers are counted, never named', () => {
  const many = ['A', 'B', 'C', 'D', 'E'].map((name): Unit => ({ name, routes: ['leda'] }));
  assert.equal(missOf(many, [onCai()])!.line, 'Also on 1 other route: A, B, C and 2 more');
  const secret: Unit = { name: 'Gaitz', routes: ['dietrich'], spoiler: true };
  const hide = (u: Unit) => Boolean(u.spoiler);
  assert.equal(missOf([units[2], secret], [onCai()], hide)!.line, 'Also on 2 other routes: Maria and 1 more');
  assert.equal(missOf([secret], [onCai()], hide)!.line, 'Also on 1 other route: 1 spoiler');
});

test('Show all clears every filter that hides something, and only those', () => {
  const cleared: string[] = [];
  const f = (id: string, passes: (u: Unit) => boolean): KeptFilter<Unit> => ({ id, label: id, passes, where: (o) => `${o.length} by ${id}`, clear: () => cleared.push(id) });
  const miss = missOf([units[2]], [f('a', () => false), f('b', () => true), f('c', () => false)])!;
  assert.equal(miss.line, 'Also 1 by a, and 1 by c: Maria');
  miss.clear();
  assert.deepEqual(cleared, ['a', 'c']);
});

test('the pinned chip is short, and says all it clears', () => {
  assert.equal(pinOf([]), null);
  assert.deepEqual(pinOf([onCai()]), { words: 'Cai', says: 'Flame Lord: Cai' });
  assert.deepEqual(pinOf([onCai(), { label: 'Job: Burn', short: 'Burn' }]), { words: 'Cai +1', says: 'Flame Lord: Cai and Job: Burn' });
});
