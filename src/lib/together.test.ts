import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gearOf, goWith, inRun, likely, linkFrom, linkId, linkOf, readLinks, withWhom, type Pickable } from './together.ts';
import type { PartyPlace } from './my-play.ts';

const anna = { key: 'units.anna', name: 'Anna' }, sword = { key: 'gear.sword', name: 'Sword' }, knight = { key: 'jobs.knight', name: 'Knight' };
const place = { uses: ['units', 'jobs', 'gear'] } as PartyPlace;

test('one pair is one thing, from either side, and comes back from its id', () => {
  const l = linkOf(anna, sword, 'cai');
  assert.deepEqual(l, linkOf(sword, anna, 'cai'));
  assert.deepEqual(l, { a: 'gear.sword', b: 'units.anna', an: 'Sword', bn: 'Anna', run: 'cai' });
  assert.deepEqual(linkFrom(linkId(l)), { a: l.a, b: l.b, run: 'cai' });
  assert.equal(linkFrom(linkId(linkOf(anna, sword, ''))).run, '');
});

test('what is read: the account may answer in the other order; what is not a link is left out', () => {
  const l = linkOf(anna, sword, '');
  const got = readLinks([{ a: 'units.anna', an: 'Anna', b: 'gear.sword', bn: 'Sword', run: '' }, l, null, 'x', { a: 'gear.sword' }, { a: 'x.y', b: 'x.y' }, { a: 'x', b: 'y' }]);
  assert.deepEqual([...got.values()], [l]);
  assert.equal(readLinks({}).size, 0);
});

test('with whom, from both sides: every run always counts, another run only with All picked', () => {
  const links = [linkOf(anna, sword, 'cai'), linkOf(anna, knight, ''), linkOf(anna, sword, 'leda')];
  assert.deepEqual(withWhom(links, 'cai' as never).get('units.anna'), [sword, knight]);
  assert.deepEqual(withWhom(links, 'theodora' as never).get('units.anna'), [knight]);
  assert.equal(withWhom(links, 'theodora' as never).get('gear.sword'), undefined);
  assert.deepEqual(withWhom(links, 'all').get('gear.sword'), [anna], 'once, though it is saved for two runs');
  assert.ok(inRun('', 'cai' as never) && !inRun('leda', 'cai' as never));
});

test('what goes with what: the other Blocks of the same Planner', () => {
  assert.deepEqual(goWith([place], 'gear'), ['units', 'jobs']);
  assert.deepEqual(goWith([place, { uses: ['units', 'rings'] } as PartyPlace], 'units'), ['jobs', 'gear', 'rings']);
  assert.deepEqual(goWith([place], 'towns'), []);
});

test("a member's planned gear, by name; one kept before names were is left for the Party Page to say", () => {
  const index = { href: '/g/x/party', byRoute: { cai: { members: [], items: { 'gear.sword': ['Anna', 'Leda'], 'gear.old': ['Anna'] }, names: { 'gear.sword': 'Sword' } }, leda: { members: [], items: { 'gear.sword': ['Anna'] }, names: { 'gear.sword': 'Sword' } } } };
  assert.deepEqual(gearOf(index, ['cai', 'leda']).get('Anna'), [sword]);
  assert.equal(gearOf(null, ['cai']).size, 0);
});

test("the likely ones first: the party, what you have, the rest; other routes' last", () => {
  const p = (name: string, more: Partial<Pickable> = {}): Pickable => ({ name, party: false, have: false, here: true, ...more });
  const all = [p('B'), p('A'), p('Off', { here: false, party: true }), p('Have', { have: true }), p('In', { party: true })];
  assert.deepEqual(all.sort(likely).map((x) => x.name), ['In', 'Have', 'A', 'B', 'Off']);
});
