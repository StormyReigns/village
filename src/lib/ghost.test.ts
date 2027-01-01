// Run with: npm test
// Waiting updates as ghosts (Build 14): every change carries the part it's about, a fix written on an older version
// is merged before comparing, and the words around a ghost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changesBetween, fieldPart, statPart } from './changes.ts';
import { agoWords, byPart, cutDiff, ghostOf, markOf, needsBase, pendingOf, unionOf, updateTitle, waitingWords, wordDiff, type WaitingDraft } from './ghost.ts';
import { afterVote, NO_CHECKS, showsAfter } from './checks.ts';
import { DESCRIPTION, STATS } from './fields.ts';
import type { Block, EntryContent, FieldDef } from '../data/pages/types.ts';

const FIELDS: FieldDef[] = [
  { key: DESCRIPTION, label: 'About', kind: 'longtext' },
  { key: 'Group', label: 'Group', kind: 'tag' },
  { key: 'Recruit', label: 'Recruit', kind: 'longtext' },
  { key: STATS, label: 'Base stats', kind: 'chart' },
  { key: 'gr', label: 'Stat growths', kind: 'chart', stats: [{ key: 'gr.hp', label: 'HP growth' }, { key: 'gr.str', label: 'Str growth' }] },
] as FieldDef[];
const UNITS = { type: 'characters', fields: FIELDS, stats: [{ key: 'hp', label: 'HP' }, { key: 'str', label: 'Str' }] } as Pick<Block, 'type' | 'fields' | 'stats' | 'statName'>;
const ROUTES = [{ key: 'leda', label: 'Leda' }, { key: 'oran', label: 'Oran' }] as { key: never; label: string }[];

const CAI: EntryContent = {
  name: 'Cai', icon: 'pictures/cai.png', description: 'A knight.',
  categories: { Group: 'Fiery Mane' },
  sections: [{ label: 'Recruit', text: 'Chapter 2' }],
  stats: { hp: 20, str: 6, 'gr.hp': 60 },
  perRoute: { leda: [{ label: 'Recruit', text: 'Talk in chapter 3' }] } as EntryContent['perRoute'],
};
const edit = (patch: Partial<EntryContent>): EntryContent => ({ ...CAI, ...patch });
const keysOf = (after: EntryContent, before: EntryContent | undefined = CAI) => changesBetween(before, after, UNITS, ROUTES).map((c) => c.key);

test('every part has the key the pencils and the entry form use', () => {
  assert.deepEqual(keysOf(edit({ name: 'Caius' })), ['name']);
  assert.deepEqual(keysOf(edit({ icon: 'pictures/cai-2.png' })), ['icon']);
  assert.deepEqual(keysOf(edit({ iconFrame: { x: 0.5, y: 0.2, zoom: 1.4, turn: 0, fit: 'cover' } as never })), ['icon']);
  assert.deepEqual(keysOf(edit({ description: 'A brave knight.' })), ['description']);
  assert.deepEqual(keysOf(edit({ categories: { Group: 'Blue Lions' } })), ['cat:Group']);
  assert.deepEqual(keysOf(edit({ sections: [{ label: 'Recruit', text: 'Chapter 4' }] })), ['section:Recruit']);
  assert.deepEqual(keysOf(edit({ routes: ['leda'] as never })), ['routes']);
  assert.deepEqual(keysOf(edit({ wiki: false })), ['wiki']);
  assert.deepEqual(keysOf(edit({ spoiler: true })), ['spoiler']);
  assert.deepEqual(keysOf(edit({ flag: 'unconfirmed' })), ['flag']);
  assert.deepEqual(keysOf(edit({ order: 3 })), ['order']);
  assert.deepEqual(keysOf(edit({ spot: { x: 0.2, y: 0.4 } })), ['spot']);
});

test('stats are keyed by their chart, with the number named', () => {
  const cs = changesBetween(CAI, edit({ stats: { hp: 21, str: 6, 'gr.hp': 65, 'gr.str': 40 } }), UNITS, ROUTES);
  assert.deepEqual(cs.map((c) => [c.key, c.stat, c.label]), [['stats', 'hp', 'HP'], ['chart:gr', 'gr.hp', 'HP growth'], ['chart:gr', 'gr.str', 'Str growth']]);
  assert.equal(statPart('hp'), 'stats');
  assert.equal(statPart('gr.hp'), 'chart:gr');
  // A Collection's numbers and its key fact.
  const list = { type: 'collection', statName: 'Cost', stats: [{ key: 'atk', label: 'Atk' }] } as Pick<Block, 'type' | 'stats' | 'statName'>;
  const c2 = changesBetween({ name: 'Sword', sections: [], categories: {}, stat: '50g', stats: { atk: 3 } }, { name: 'Sword', sections: [], categories: {}, stat: '60g', stats: { atk: 4 } }, list, []);
  assert.deepEqual(c2.map((c) => [c.key, c.label, c.stat]), [['stat', 'Cost', undefined], ['stats', 'Atk', 'atk']]);
});

test("a route's version is keyed by its section, with the route", () => {
  const cs = changesBetween(CAI, edit({ perRoute: { leda: [{ label: 'Recruit', text: 'Talk in chapter 5' }] } as EntryContent['perRoute'] }), UNITS, ROUTES);
  assert.deepEqual(cs.map((c) => [c.key, c.route, c.label]), [['section:Recruit', 'leda', 'Recruit as Leda']]);
});

test("labels and words stay as the Workshop shows them", () => {
  const [c] = changesBetween(CAI, edit({ categories: { Group: 'Blue Lions' } }), UNITS, ROUTES);
  assert.deepEqual(c, { key: 'cat:Group', label: 'Group', before: 'Fiery Mane', after: 'Blue Lions' });
  const [d] = changesBetween(CAI, edit({ description: '' }), UNITS, ROUTES);
  assert.deepEqual(d, { key: 'description', label: 'About', before: 'A knight.', after: undefined });
});

test('a field on a card names its part the same way', () => {
  assert.deepEqual(FIELDS.map(fieldPart), ['description', 'cat:Group', 'section:Recruit', 'stats', 'chart:gr']);
});

const draft = (content: EntryContent, more: Partial<WaitingDraft> = {}): WaitingDraft => ({
  id: 'd1', cardId: 'c1', blockKey: 'units', baseRevision: 7, action: 'edit', kind: 'fact', theory: false,
  createdAt: '2026-12-18T10:00:00Z', content, author: 'kestrel_fw', authorId: 'k1', ...more,
});

test('a fix written on an older version never shows newer edits as undone', () => {
  // Written on revision 7, when Cai was "A knight." with 60% HP growth. Since then revision 9 went live with a new
  // description and a new group. The fix only raised the growth.
  const base = CAI;
  const live = { ...edit({ description: 'A knight of the Mane.', categories: { Group: 'Blue Lions' } }), ref: { card: 'c1', revision: 9 } };
  const d = draft(edit({ stats: { ...CAI.stats, 'gr.hp': 70 } }));
  assert.equal(needsBase(d, live), true);
  const g = ghostOf(live, d, base, UNITS, ROUTES)!;
  assert.deepEqual(g.changes.map((c) => c.key), ['chart:gr']);
  assert.equal(g.shown.description, 'A knight of the Mane.');
  assert.equal(g.title, 'Stat growths');
  // Compared straight against the live version instead, it would look as if it put the old words back.
  const wrong = ghostOf(live, d, undefined, UNITS, ROUTES)!;
  assert.ok(wrong.changes.some((c) => c.key === 'description'));
});

test('a fix on the live version, or with no base kept, compares as written', () => {
  assert.equal(needsBase(draft(CAI), { ref: { card: 'c1', revision: 7 } }), false);
  assert.equal(needsBase(draft(CAI, { baseRevision: null }), { ref: { card: 'c1', revision: 9 } }), false);
  assert.equal(needsBase(draft(CAI, { action: 'remove' }), { ref: { card: 'c1', revision: 9 } }), false);
});

test('a removal marks the whole card; a fix that changes nothing any more is no ghost', () => {
  const r = ghostOf(CAI, draft(CAI, { action: 'remove' }), undefined, UNITS, ROUTES)!;
  assert.equal(r.removal, true);
  assert.deepEqual(r.changes, []);
  assert.equal(ghostOf(CAI, draft(CAI), undefined, UNITS, ROUTES), null);
});

test('what a fix takes away stays drawn, so it can be struck through', () => {
  const next = edit({ description: '', sections: [], categories: {}, stats: { hp: 20 } });
  const u = unionOf(CAI, next);
  assert.equal(u.description, 'A knight.');
  assert.deepEqual(u.sections, [{ label: 'Recruit', text: 'Chapter 2' }]);
  assert.equal(u.categories.Group, 'Fiery Mane');
  assert.equal(u.stats?.str, 6);
  // New parts are there too.
  const added = unionOf(CAI, edit({ sections: [...CAI.sections, { label: 'Likes', text: 'Tea' }] }));
  assert.deepEqual(added.sections.map((s) => s.label), ['Recruit', 'Likes']);
});

test('a part reads as new, removed or changed', () => {
  const parts = byPart(changesBetween(CAI, edit({ description: '', sections: [...CAI.sections, { label: 'Likes', text: 'Tea' }], categories: { Group: 'Blue Lions' } }), UNITS, ROUTES));
  assert.equal(markOf(parts.get('description')!), 'removed');
  assert.equal(markOf(parts.get('section:Likes')!), 'new');
  assert.equal(markOf(parts.get('cat:Group')!), 'changed');
});

test('the update is named by its parts', () => {
  const cs = (after: EntryContent) => changesBetween(CAI, after, UNITS, ROUTES);
  assert.equal(updateTitle(cs(edit({ stats: { ...CAI.stats, 'gr.hp': 70, 'gr.str': 30 } })), UNITS), 'Stat growths');
  assert.equal(updateTitle(cs(edit({ description: 'x', categories: { Group: 'y' } })), UNITS), 'About and Group');
  assert.equal(updateTitle(cs(edit({ name: 'C', description: 'x', categories: { Group: 'y' }, stats: { ...CAI.stats, hp: 1 } })), UNITS), 'Name, Base stats and 2 more');
  assert.equal(waitingWords(1), '1 update waiting');
  assert.equal(waitingWords(3), '3 updates waiting');
});

test('times read as words', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  assert.equal(agoWords('2026-12-20T11:59:50Z', now), 'just now');
  assert.equal(agoWords('2026-12-20T11:55:00Z', now), '5 minutes ago');
  assert.equal(agoWords('2026-12-20T09:00:00Z', now), '3 hours ago');
  assert.equal(agoWords('2026-12-19T12:00:00Z', now), 'yesterday');
  assert.equal(agoWords('2026-12-18T12:00:00Z', now), '2 days ago');
  assert.equal(agoWords('2026-11-29T12:00:00Z', now), '3 weeks ago');
});

test('changed words show beside the old ones', () => {
  assert.deepEqual(wordDiff('Joins in chapter 2', 'Joins in chapter 4 if spared'), [
    { op: 'same', text: 'Joins in chapter' }, { op: 'del', text: '2' }, { op: 'add', text: '4 if spared' },
  ]);
  assert.deepEqual(wordDiff('', 'Tea'), [{ op: 'add', text: 'Tea' }]);
  assert.deepEqual(wordDiff('a\nb', 'a\nc'), [{ op: 'same', text: 'a \n' }, { op: 'del', text: 'b' }, { op: 'add', text: 'c' }]);
});

test('updates kept in your own view are laid over the live entry, the newer winning on a shared part', () => {
  const older = ghostOf(CAI, draft(edit({ description: 'A knight of the Mane.', categories: { Group: 'Blue Lions' } }), { id: 'old', createdAt: '2026-12-10T10:00:00Z' }), undefined, UNITS, ROUTES)!;
  const newer = ghostOf(CAI, draft(edit({ description: 'The Mane\'s finest knight.' }), { id: 'new', createdAt: '2026-12-12T10:00:00Z' }), undefined, UNITS, ROUTES)!;
  const p = pendingOf(CAI, [newer, older]);
  assert.equal(p.content.description, 'The Mane\'s finest knight.');
  assert.equal(p.content.categories.Group, 'Blue Lions');
  assert.deepEqual(p.twice, ['description']);
  assert.equal(p.newest.get('description')!.draft.id, 'new');
  // A removal is never laid in.
  const gone = ghostOf(CAI, draft(CAI, { action: 'remove' }), undefined, UNITS, ROUTES)!;
  assert.deepEqual(pendingOf(CAI, [gone]).content, CAI);
});

test('a check: looks right keeps it in your own view, looks wrong takes it out, and a changed mind moves one vote', () => {
  assert.deepEqual([showsAfter(1), showsAfter(-1), showsAfter(0)], [true, false, null]);
  const right = afterVote(NO_CHECKS, 1, true), wrong = afterVote(right, -1, true);
  assert.deepEqual([right.ups, right.downs, right.mine], [1, 0, 1]);
  assert.deepEqual([wrong.ups, wrong.downs, wrong.mine], [0, 1, -1]);
  assert.deepEqual(afterVote(wrong, 0, true), NO_CHECKS);
});

test('a long description in a chat: what changed, with a few words around it', () => {
  const words = (n: number, w: string) => Array.from({ length: n }, (_, i) => `${w}${i}`).join(' ');
  const got = cutDiff([{ op: 'same', text: words(40, 'a') }, { op: 'del', text: 'old' }, { op: 'add', text: 'new' }, { op: 'same', text: words(40, 'b') }] as never, 3);
  assert.deepEqual(got.map((p) => p.text), ['… a37 a38 a39', 'old', 'new', 'b0 b1 b2 …']);
  const short = [{ op: 'same', text: 'a few words' }, { op: 'add', text: 'new' }] as never;
  assert.deepEqual(cutDiff(short), short);
});
