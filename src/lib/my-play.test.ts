import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Block, Page } from '../data/pages/types.ts';
import { haveKey, markWords, partyMarks, partyPlaces, runsFor, setInIndex, setInPlan, setInSaved, type PartyPlace } from './my-play.ts';

const recruit = [{ key: 'Recruit', label: 'How to recruit', kind: 'longtext' as const }];
const block = (type: Block['type'], more: Partial<Block> = {}): Block => ({ id: 'b', type, title: 'B', icon: 'Users', entries: [], ...more });
const routes = [{ key: 'cai', label: 'Cai' }, { key: 'theodora', label: 'Theodora' }] as { key: never; label: string }[];
const place: PartyPlace = { planner: 'party', page: 'party', href: '/g/x/party', roster: 'units', size: 2, byRoute: true };

test('"I have it" is the tick that was there before; a Checklist keeps its box, and a guide has none', () => {
  assert.equal(haveKey(block('items'), 'sword'), 'got:b.sword');
  assert.equal(haveKey(block('characters', { fields: recruit }), 'anna'), 'recruited:b.anna');
  assert.equal(haveKey(block('characters', { fields: [{ key: 'Job', label: 'Job', kind: 'tag' }] }), 'anna'), undefined);
  assert.equal(haveKey(block('checklist'), 'x'), undefined);
  assert.equal(haveKey(block('guide'), 'x'), undefined);
});

test('the parties of a game: each Planner with a roster, and none for one without', () => {
  const units = block('characters', { id: 'units' });
  const page = (id: string, blocks: Block[]) => ({ id, title: id, short: id, icon: 'Users', tint: 'sky', blurb: '', blocks }) as Page;
  const pages = [page('units', [units]), page('party', [block('planner', { id: 'party', byRoute: true, planSetup: { roster: 'units', size: 2 } }), block('planner', { id: 'bare' })])];
  assert.deepEqual(partyPlaces('x', pages), [place]);
});

test('whose party: the picked route, every route it joins on with All, and one party without routes', () => {
  const all = { routes: undefined }, one = { routes: ['cai'] as never[] };
  assert.deepEqual(runsFor(place, all, 'cai' as never, routes).map((r) => r.key), ['cai']);
  assert.deepEqual(runsFor(place, all, 'all', routes).map((r) => r.key), ['cai', 'theodora']);
  assert.deepEqual(runsFor(place, one, 'theodora' as never, routes).map((r) => r.key), ['cai']);
  assert.deepEqual(runsFor({ ...place, byRoute: false }, all, 'all', routes), [{ key: '' }]);
  assert.deepEqual(runsFor(place, { header: true } as never, 'all', routes), []);
});

test('in and out of a plan: the rest is left alone, and putting someone back brings their place and build', () => {
  const plan = { party: ['anna', 'leda'], builds: { anna: { path: [], gear: { w: ['sword'] } }, gone: { path: [], gear: {} } } } as never as Parameters<typeof setInPlan>[0];
  const out = setInPlan(plan, 'anna', false, 2);
  assert.deepEqual(out.plan.party, ['leda']);
  const back = setInPlan(out.plan, 'anna', true, 2, out.left);
  assert.deepEqual(back.plan.party, ['anna', 'leda']);
  assert.deepEqual(back.plan.builds?.anna, plan.builds?.anna);
  assert.equal(setInPlan(plan, 'kit', true, 2).full, true);
  assert.equal(setInPlan(plan, 'anna', true, 2).plan, plan, 'already in');
});

test("the account's copy keeps what it holds for everyone else", () => {
  const party = [{ card: '1', path: ['x'] }, { card: '2' }];
  const out = setInSaved(party, '1', false, 2);
  assert.deepEqual(out.party, [{ card: '2' }]);
  assert.deepEqual(setInSaved(out.party, '1', true, 2, out.left).party, party);
  assert.equal(setInSaved(party, '3', true, 2).full, true);
});

test('the marks follow at once: their gear stops saying "With Anna", and comes back with her', () => {
  const index = { href: '/g/x/party', byRoute: { cai: { members: ['units.anna'], items: { 'w.sword': ['Anna', 'Leda'], 'w.bow': ['Anna'] }, bands: {} } } };
  const out = setInIndex(index, place.href, 'cai', 'units.anna', 'Anna', false);
  assert.deepEqual(out.index.byRoute.cai, { members: [], items: { 'w.sword': ['Leda'] }, bands: {} });
  const back = setInIndex(out.index, place.href, 'cai', 'units.anna', 'Anna', true, { at: 0, ...out.left });
  assert.deepEqual(back.index.byRoute.cai.members, ['units.anna']);
  assert.deepEqual(back.index.byRoute.cai.items['w.bow'], ['Anna']);
  assert.deepEqual(setInIndex(null, place.href, '', 'units.anna', 'Anna', true).index.byRoute[''].members, ['units.anna']);
});

test('a mark says whose run with All picked, and only the picked run otherwise', () => {
  const index = { href: '/p', byRoute: { cai: { members: ['units.anna'], items: { 'w.bow': ['Anna'] }, bands: {} } } };
  assert.deepEqual(partyMarks(index, 'units.anna', 'all', routes).party, ['Cai']);
  assert.deepEqual(partyMarks(index, 'units.anna', 'theodora' as never, routes).party, []);
  assert.deepEqual(partyMarks(index, 'w.bow', 'cai' as never, routes).who, ['Anna']);
  assert.deepEqual(markWords({ have: true, joins: true, party: ['Cai'], who: [] }).map((w) => w.text), ['You have it', 'In your party (Cai)']);
  assert.deepEqual(markWords({ joins: false, party: [], who: ['Anna'] }).map((w) => w.text), ['With Anna']);
});
