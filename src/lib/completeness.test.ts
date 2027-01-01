// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardParts, completeness, filledCount, foldedFields, needsFor, usualParts } from './completeness.ts';
import { DESCRIPTION, ITEM_FIELDS, GUIDE_FIELDS, COMMON_FIELDS } from './fields.ts';
import type { Block, Entry } from '../data/pages/types.ts';

const e = (id: string, more: Partial<Entry> = {}): Entry => ({ id, name: id, sections: [], categories: {}, ...more });
const sec = (o: Record<string, string>) => Object.entries(o).map(([label, text]) => ({ label, text }));

test('items need what they do and where to get them, not rare fields like Made from', () => {
  const block: Block = { id: 'items', type: 'items', title: 'Items', icon: 'Backpack', fields: ITEM_FIELDS, entries: [
    e('potion', { sections: sec({ 'What it does': 'Heals', 'Where to get it': 'Shop' }) }),
    e('herb', { sections: sec({ 'What it does': 'Crafting' }) }),
    e('ore', { sections: sec({ 'Made from': 'Rock: 2' }) }),
  ] };
  assert.deepEqual(needsFor(block).map((n) => n.label), ['What it does', 'Where to get it']);
  const c = completeness(block);
  assert.equal(c.done, 1);
  assert.deepEqual(c.missing.get('herb'), ['Where to get it']);
  assert.deepEqual(c.missing.get('ore'), ['What it does', 'Where to get it']);
  // "Needs ..." opens the form on the first thing missing.
  assert.deepEqual(c.gaps.get('herb'), ['section:Where to get it']);
  assert.deepEqual(c.gaps.get('ore'), ['section:What it does', 'section:Where to get it'], 'every missing part, in the card\'s order');
  assert.equal(c.gaps.has('potion'), false);
});

test('a guide needs Steps or a Write-up, either one', () => {
  const block: Block = { id: 'how', type: 'guide', title: 'How to', icon: 'BookOpen', fields: GUIDE_FIELDS, entries: [
    e('steps', { description: 'Short', sections: sec({ Steps: 'Do this' }) }),
    e('writeup', { description: 'Short', sections: sec({ 'Write-up': 'Words' }) }),
    e('bare', { description: 'Short' }),
  ] };
  assert.ok(needsFor(block).some((n) => n.label === 'Steps or Write-up'));
  const c = completeness(block);
  assert.equal(c.done, 2);
  assert.deepEqual(c.missing.get('bare'), ['Steps or Write-up']);
});

test('a field most entries have counts too, and one few have does not', () => {
  const base = { sections: sec({ 'How to recruit': 'Talk to them' }), description: 'Who' };
  const entries = ['a', 'b', 'c', 'd', 'e'].map((id, i) => e(id, { ...base, categories: i < 4 ? { 'Role or class': 'Knight' } : {}, ...(i === 0 ? { sections: [...base.sections, ...sec({ Birthday: 'Spring' })] } : {}) }));
  const block: Block = { id: 'units', type: 'characters', title: 'Units', icon: 'Users', fields: [...COMMON_FIELDS, { key: 'Birthday', label: 'Birthday', kind: 'text' }], entries };
  const labels = needsFor(block).map((n) => n.label);
  assert.ok(labels.includes('Role or class'), 'four of five have a role');
  assert.ok(!labels.includes('Birthday'), 'one of five has a birthday');
  assert.deepEqual(completeness(block).missing.get('e'), ['Role or class']);
  assert.deepEqual(completeness(block).gaps.get('e'), ['cat:Role or class'], 'a tag is typed in its own part');
});

test('checklists need a description, collections a description or any section, and headers are not counted', () => {
  const list: Block = { id: 'l', type: 'checklist', title: 'Last chances', icon: 'Hourglass', entries: [e('x', { description: 'Before chapter 5' }), e('y')] };
  assert.deepEqual(completeness(list), { done: 1, total: 2, missing: new Map([['x', []], ['y', ['A description']]]), gaps: new Map([['y', ['description']]]) });
  const places: Block = { id: 'p', type: 'collection', title: 'Places', icon: 'MapPin', entries: [e('cave', { sections: sec({ Loot: 'Gold' }) }), e('band', { header: true })] };
  assert.equal(completeness(places).total, 1);
  assert.equal(completeness(places).done, 1);
  assert.equal(DESCRIPTION, '@description');
});

test('a new entry shows up front the fields a third or more of its Block fill; with under 5 entries, all of them', () => {
  const fields = ITEM_FIELDS;
  const few: Block = { id: 'items', type: 'items', title: 'Items', icon: 'Backpack', fields, entries: [e('a'), e('b')] };
  assert.equal(usualParts(few, true), null, 'fewer than 5 entries: show everything');
  const six: Block = { ...few, entries: [
    e('a', { sections: sec({ 'What it does': 'x', 'Where to get it': 'Shop' }) }),
    e('b', { sections: sec({ 'What it does': 'x', 'Where to get it': 'Shop' }) }),
    e('c', { sections: sec({ 'What it does': 'x' }) }),
    e('d', { sections: sec({ 'What it does': 'x', 'Made from': 'Ore: 2' }) }),
    e('e', { sections: sec({ 'What it does': 'x' }) }),
    e('f', { description: 'Shiny' }),
  ] };
  const usual = usualParts(six, true)!;
  assert.ok(usual.has('section:What it does'), '5 of 6');
  assert.ok(usual.has('section:Where to get it'), '2 of 6 is a third');
  assert.ok(!usual.has('section:Made from'), '1 of 6 waits under More');
  assert.ok(!usual.has('description'), '1 of 6 waits under More');
  const n = filledCount(six, true, { name: 'x', sections: sec({ 'What it does': 'Heals' }), categories: {} });
  assert.equal(n.filled, 1);
  assert.ok(n.of >= 3);
});

test('the card opens what an entry has and every Picture field; the rest is folded, by name', () => {
  const fields: Block['fields'] = [{ key: DESCRIPTION, label: 'About', kind: 'longtext' }, { key: 'Where', label: 'Where', kind: 'place' }, { key: 'Notes', label: 'Notes', kind: 'longtext' },
    { key: 'Image', label: 'Image', kind: 'picture' }, { key: 'Old map', label: 'Old map', kind: 'picture', off: true }, { key: '@tier', label: 'Community tier', kind: 'tier' }, { key: '@stats', label: 'Stats', kind: 'chart' }];
  const habitats: Block = { id: 'h', type: 'checklist', title: 'Habitats', icon: 'Trees', fields, entries: [] };
  const open = cardParts(habitats, [e('grass', { description: 'Four tall grass' })]);
  assert.deepEqual([...open], ['description', 'section:Image'], 'the one just added is there, one switched off is not');
  assert.deepEqual(foldedFields(habitats, (p) => open.has(p)), ['Where', 'Notes'], 'no tier, and no chart without numbers: the form has no box for them');
  assert.ok(cardParts(habitats, [e('grass'), e('grass', { sections: sec({ Notes: 'Unsent' }) })]).has('section:Notes'), 'unsent work is never folded');
});

test('a guide with Steps has no Write-up waiting; one with neither names both', () => {
  const guide: Block = { id: 'g', type: 'guide', title: 'Guides', icon: 'BookOpen', fields: [{ key: 'Steps', label: 'Steps', kind: 'steps' }, { key: 'Write-up', label: 'Write-up', kind: 'writeup' }, { key: 'Tips', label: 'Tips', kind: 'list' }], entries: [] };
  assert.deepEqual(foldedFields(guide, (p) => p === 'section:Steps'), ['Tips']);
  assert.deepEqual(foldedFields(guide, () => false), ['Steps', 'Write-up', 'Tips']);
});
