// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandShown, bandToPick, fillBuild, lineFor, linksToDrop, outside, wholePlan, type Places } from './plan-cards.ts';
import type { Build } from './planner.ts';
import type { Link } from './together.ts';

const BANDS = ['Beginner', 'Specialty', 'Advanced'];
const tiers: Record<string, string> = { 'classes.myrmidon': 'Beginner', 'classes.shido': 'Specialty', 'classes.brigand': 'Specialty' };
const places: Places = {
  bandOf: (k) => tiers[k],
  slots: [{ slot: { key: 'weapons', label: 'Weapons', from: 'gear' }, count: 2, fits: (k) => k.startsWith('gear.') && k !== 'gear.ring' }],
};
const t = (key: string) => ({ key, name: key.split('.')[1] });

test('what was put with a member fills their empty places; the rest is "also with"', () => {
  const build: Build = { classes: { Beginner: { id: 'myrmidon', done: true } }, gear: { weapons: ['sword'] } };
  const { build: b, also } = fillBuild(build, [t('gear.sword'), t('gear.bow'), t('gear.axe'), t('gear.ring'), t('classes.shido'), t('classes.brigand'), t('classes.myrmidon')], places);
  assert.deepEqual(b, { classes: { Beginner: { id: 'myrmidon', done: true }, Specialty: { id: 'shido' } }, gear: { weapons: ['sword', 'bow'] } });
  assert.deepEqual(also.map((x) => x.name), ['axe', 'ring', 'brigand']);
  assert.deepEqual(build.gear, { weapons: ['sword'] }, 'the plan is left as it was');
  assert.equal(fillBuild(build, [t('gear.sword')], places).build, build, 'nothing to add: the same build');
});

test('a class changed on one route leaves the other routes alone; taken apart, it goes from all it was made for', () => {
  const l = (run: string): Link => ({ a: 'classes.shido', b: 'units.anna', run, an: 'Shido', bn: 'Anna' }), all = [l(''), l('cai'), l('theodora'), { ...l(''), b: 'units.leda' }];
  const runs = (x: Link[]) => x.map((k) => k.run);
  assert.deepEqual(runs(linksToDrop(all, l(''), { replacedIn: 'theodora' })), ['theodora']);
  assert.deepEqual(runs(linksToDrop(all, l(''), { replacedIn: '' })), [''], 'without routes, the only run there is');
  assert.deepEqual(runs(linksToDrop(all, l(''), { apart: 'theodora' })), ['', 'theodora']);
  // What stays has lost its place to the new class, and is still said.
  assert.deepEqual(fillBuild({ classes: { Specialty: { id: 'brigand' } } }, [t('classes.shido')], places).also.map((x) => x.name), ['shido']);
});

test('sharing sends what the cards show, and an untouched plan as it is', () => {
  const plan = { party: ['anna', 'leda'], builds: { anna: { gear: { weapons: ['sword'] } } } };
  assert.equal(wholePlan(plan, (id) => plan.builds[id as 'anna'] ?? {}), plan);
  assert.deepEqual(wholePlan(plan, (id) => (id === 'leda' ? { classes: { Beginner: { id: 'myrmidon' } } } : plan.builds.anna)).builds, { anna: plan.builds.anna, leda: { classes: { Beginner: { id: 'myrmidon' } } } });
});

test('the class on a card: the next to reach, else the last reached; and the tier to pick next', () => {
  const b: Build = { classes: { Beginner: { id: 'a', done: true }, Specialty: { id: 'b' } } };
  assert.equal(bandShown(b, BANDS), 'Specialty');
  assert.equal(bandShown({ classes: { Beginner: { id: 'a', done: true } } }, BANDS), 'Beginner');
  assert.equal(bandShown({}, BANDS), undefined);
  assert.equal(bandToPick(b, BANDS), 'Advanced');
  assert.equal(bandToPick({}, BANDS), 'Beginner');
  assert.equal(bandToPick({ classes: { Advanced: { id: 'c' } } }, BANDS), undefined);
});

test("a card's line, from recruiting to nothing left", () => {
  const gear = { slots: 1, room: true }, title = (...a: Parameters<typeof lineFor>) => { const l = lineFor(...a); return l && `${l.title}${l.note ? ` · ${l.note}` : ''}${l.tick ? ' [ ]' : ''}`; };
  assert.equal(title({ kind: 'recruit', text: 'Support 3' }, {}, BANDS, gear), 'Recruit · Support 3 [ ]');
  assert.equal(title({ kind: 'gear', text: '', name: 'Sword', note: 'A shop', slot: 'weapons', id: 'sword' }, { gear: { weapons: ['sword'] } }, BANDS, gear), 'Get: Sword · A shop [ ]');
  assert.equal(title({ kind: 'class', text: '', name: 'Shido', note: 'Swords B', band: 'Specialty' }, {}, BANDS, gear), 'Next class: Shido · Swords B [ ]');
  assert.equal(title({ kind: 'planned', text: '' }, { classes: { Beginner: { id: 'a', done: true } } }, BANDS, gear), 'Next class: pick one · Specialty');
  assert.equal(title({ kind: 'planned', text: '' }, { classes: { Advanced: { id: 'a', done: true } } }, BANDS, gear), 'Everything planned is done');
  assert.equal(title({ kind: 'got', text: 'Recruited' }, {}, BANDS, gear), 'Pick a class or gear');
  assert.equal(title({ kind: 'none', text: 'A lord' }, {}, [], gear), 'Pick their gear');
  assert.equal(title({ kind: 'got', text: '' }, {}, [], { slots: 0, room: false }), null);
});

test('what no card shows: units outside the party, and pairs', () => {
  const link = (a: string, b: string, run = ''): Link => ({ a, b, run, an: a, bn: b });
  const o = outside([link('gear.sword', 'units.anna'), link('gear.bow', 'units.leda'), link('classes.x', 'units.leda', 'cai'), link('gear.bow', 'units.leda', 'cai'), link('gear.axe', 'units.leda', 'dio'),
    link('classes.x', 'gear.bow'), link('other.y', 'units.leda')], 'cai', { roster: 'units', uses: ['units', 'classes', 'gear'], party: ['anna'] });
  assert.deepEqual(o.units.map((u) => [u.unit.key, u.with.map((w) => w.key)]), [['units.leda', ['gear.bow', 'classes.x']]]);
  assert.deepEqual(o.pairs.map(([a, b]) => [a.key, b.key]), [['classes.x', 'gear.bow']]);
});
