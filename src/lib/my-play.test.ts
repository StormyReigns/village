import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Block, Page } from '../data/pages/types.ts';
import type { Plan } from './planner.ts';
import { classInPlan, classInSaved, gearInPlan, gearInSaved, haveKey, holds, holdWords, itemInIndex, marked, markWords, partyMarks, partyPlaces, runsFor, setInIndex, setInPlan, setInSaved, slotsFor, type Marks, type PartyPlace } from './my-play.ts';

const recruit = [{ key: 'Recruit', label: 'How to recruit', kind: 'longtext' as const }];
const block = (type: Block['type'], more: Partial<Block> = {}): Block => ({ id: 'b', type, title: 'B', icon: 'Users', entries: [], ...more });
const routes = [{ key: 'cai', label: 'Cai' }, { key: 'theodora', label: 'Theodora' }] as { key: never; label: string }[];
const place: PartyPlace = { planner: 'party', page: 'party', href: '/g/x/party', roster: 'units', size: 2, byRoute: true, uses: ['units'], slots: [] };
const none: Marks = { joins: false, party: [], who: [], uses: false, ties: [] };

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
  // Put back after a builder removed a slot: without what was in it, which the account would refuse.
  const two = { at: 0, member: { card: '9', gear: [{ slot: 'arms', cards: ['a'] }, { slot: 'ring', cards: ['b'] }] } };
  assert.deepEqual(setInSaved([], '9', true, 2, two, [{ key: 'arms', from: 'items', count: 1 }]).party, [{ card: '9', gear: [{ slot: 'arms', cards: ['a'] }] }]);
  assert.deepEqual(setInSaved([], '9', true, 2, two, []).party, [{ card: '9' }]);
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
  assert.deepEqual(markWords({ ...none, have: true, joins: true, party: ['Cai'], who: [] }).map((w) => w.text), ['You have it', 'In your party (Cai)']);
  assert.deepEqual(markWords({ ...none, joins: false, party: [], who: ['Anna'] }).map((w) => w.text), ['With Anna']);
});

test("a Planner's other Blocks: its classes and what its gear comes from, only those that are there", () => {
  const page = (id: string, blocks: Block[]) => ({ id, title: id, short: id, icon: 'Users', tint: 'sky', blurb: '', blocks }) as Page;
  const setup = { roster: 'units', classes: 'jobs', slots: [{ key: 'w', label: 'Weapon', from: 'gear', tag: { key: 'Type', values: ['Sword'] }, count: 3 }, { key: 'r', label: 'Ring', from: 'gone' }] };
  const [p] = partyPlaces('x', [page('all', [block('characters', { id: 'units' }), block('classes', { id: 'jobs' }), block('items', { id: 'gear' })]), page('party', [block('planner', { id: 'party', planSetup: setup })])]);
  assert.deepEqual(p.uses, ['units', 'jobs', 'gear']);
  assert.deepEqual(p.slots, [{ key: 'w', from: 'gear', count: 3, tag: { key: 'Type', values: ['Sword'] } }]);
  assert.equal(slotsFor(p, 'gear', { categories: { Type: 'Axe\nSword' } }).length, 1);
  assert.equal(slotsFor(p, 'gear', { categories: { Type: 'Axe' } }).length, 0);
  assert.equal(slotsFor(p, 'jobs', { categories: {} }).length, 0);
});

test('gear for a member: the first slot with room, once, and nobody else is touched', () => {
  const slots = [{ key: 'w', from: 'gear', count: 1 }, { key: 'x', from: 'gear', count: 1 }];
  const plan = { party: ['anna', 'leda'], builds: { anna: { classes: { Beginner: { id: 'fighter' } }, gear: { w: ['bow'] } } } };
  const on = gearInPlan(plan, 'anna', slots, 'sword', true)!;
  assert.deepEqual(on.builds.anna, { classes: { Beginner: { id: 'fighter' } }, gear: { w: ['bow'], x: ['sword'] } });
  assert.equal(gearInPlan(on, 'anna', slots, 'sword', true), on, 'already there');
  assert.equal(gearInPlan(on, 'anna', slots, 'axe', true), null, 'no room: a link instead');
  assert.equal(gearInPlan(plan, 'kit', slots, 'sword', true), null, 'not in the party');
  assert.deepEqual(gearInPlan(on, 'anna', slots, 'sword', false)!.builds.anna.gear, { w: ['bow'] });
  assert.equal(gearInPlan(plan, 'anna', slots, 'sword', false), null, 'it was not there');
  const saved = [{ card: '1', classes: ['x'], gear: [{ slot: 'w', cards: ['b'] }] }, { card: '2' }];
  assert.deepEqual(gearInSaved(saved, '1', slots, 's', true), [{ card: '1', classes: ['x'], gear: [{ slot: 'w', cards: ['b'] }, { slot: 'x', cards: ['s'] }] }, { card: '2' }]);
  assert.deepEqual(gearInSaved(saved, '1', slots, 'b', false), [{ card: '1', classes: ['x'] }, { card: '2' }]);
  assert.equal(gearInSaved(saved, '9', slots, 's', true), null);
});

test("the index follows: planned for Anna, by name, and gone again", () => {
  const index = { href: '/g/x/party', byRoute: { cai: { members: ['units.anna'], items: { 'gear.sword': ['Leda'] } } } };
  const on = itemInIndex(index, 'cai', { key: 'gear.sword', name: 'Sword' }, 'Anna', true);
  assert.deepEqual(on.byRoute.cai, { members: ['units.anna'], items: { 'gear.sword': ['Leda', 'Anna'] }, names: { 'gear.sword': 'Sword' } });
  assert.deepEqual(itemInIndex(on, 'cai', { key: 'gear.sword', name: 'Sword' }, 'Anna', false).byRoute.cai.items, { 'gear.sword': ['Leda'] });
  // Taking Anna out of the party keeps what the items are called.
  assert.deepEqual(setInIndex(on, place.href, 'cai', 'units.anna', 'Anna', false).index.byRoute.cai.names, { 'gear.sword': 'Sword' });
});

test("the card's line: with whom, said once however it was saved", () => {
  const m: Marks = { ...none, have: true, uses: true, who: ['Anna'], ties: [{ key: 'units.anna', name: 'Anna' }, { key: 'units.leda', name: 'Leda' }] };
  assert.deepEqual(markWords(m).map((w) => w.text), ['You have it', 'With Anna, Leda']);
  assert.deepEqual([holds(none), marked(none), holds({ ...none, uses: true }), marked({ ...none, ties: m.ties })], [false, false, true, true]);
});

test('a planned class taken out from another Page, and back as it was with Undo', () => {
  const plan: Plan = { party: ['anna'], builds: { anna: { classes: { Beginner: { id: 'myrmidon', done: true } } } } };
  const out = classInPlan(plan, 'anna', 'myrmidon')!;
  assert.deepEqual([out.plan.builds, out.left], [{ anna: { classes: {} } }, { band: 'Beginner', done: true }]);
  assert.deepEqual(classInPlan(out.plan, 'anna', 'myrmidon', out.left)!.plan, plan);
  assert.equal(classInPlan(plan, 'anna', 'soldier'), null, 'not planned');
  assert.equal(classInPlan(plan, 'anna', 'soldier', { band: 'Beginner' }), null, 'the tier is taken');
  const saved = [{ card: 'A', classes: [{ band: 'Beginner', card: 'M', done: true }], gear: [{ slot: 'w', cards: ['S'] }] }];
  const gone = classInSaved(saved, 'A', 'M')!;
  assert.deepEqual([gone.party, gone.left], [[{ card: 'A', gear: [{ slot: 'w', cards: ['S'] }] }], { band: 'Beginner', done: true }]);
  assert.deepEqual(classInSaved(gone.party, 'A', 'M', gone.left)!.party, saved.map((m) => ({ card: m.card, gear: m.gear, classes: m.classes })));
  assert.equal(classInSaved(saved, 'B', 'M'), null);
});

test('the hint says the first thing a hold offers', () => {
  const words = (m: Partial<Marks>) => holdWords({ ...none, ...m });
  assert.deepEqual([words({ have: false, joins: true }), words({ joins: true, uses: true }), words({ uses: true })], ['Hold to say you have it', 'Hold to add to your party', 'Hold to use it with another']);
});
