// Run with: npm test
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { KEEP, WEEK, deviceDraft, deviceDrafts, draftKey, resetAdopted } from './device-draft.ts';

/** A stand-in for the browser's localStorage. */
class Memory {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
const mem = new Memory();
Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true });
beforeEach(() => { mem.clear(); resetAdopted(); });

const fix = (entry: string) => deviceDraft<{ text: string }>({ game: 'fw', kind: 'entry', block: 'units', entry });

test('two fixes on two entries are both kept', () => {
  fix('ash').save({ text: 'Ash joins in chapter 3' });
  fix('edric').save({ text: 'Edric is a knight' });
  assert.deepEqual(fix('ash').read(), { text: 'Ash joins in chapter 3' });
  assert.deepEqual(fix('edric').read(), { text: 'Edric is a knight' });
  assert.deepEqual(deviceDrafts<{ text: string }>('fw', 'entry').map((d) => d.about.entry).sort(), ['ash', 'edric']);
});

test('saving nothing clears it; clear() forgets it', () => {
  fix('ash').save({ text: 'x' });
  fix('ash').save(null);
  assert.equal(fix('ash').read(), null);
  fix('ash').save({ text: 'y' });
  fix('ash').clear();
  assert.equal(fix('ash').read(), null);
});

test('unsent work expires after a week; a tier list never does', () => {
  const old = Date.now() - WEEK - 1000;
  mem.setItem(draftKey({ game: 'fw', kind: 'entry', block: 'units', entry: 'ash' }), JSON.stringify({ v: { text: 'stale' }, at: old }));
  mem.setItem(draftKey({ game: 'fw', kind: 'tiers', block: 'tiers' }), JSON.stringify({ v: { rows: {} }, at: old }));
  assert.equal(fix('ash').read(), null);
  assert.deepEqual(deviceDraft({ game: 'fw', kind: 'tiers', block: 'tiers' }).read(), { rows: {} });
});

test('a game keeps its newest 10 pieces of unsent work, and other games are left alone', () => {
  const now = Date.now();
  for (let i = 0; i < 14; i++) {
    mem.setItem(draftKey({ game: 'fw', kind: 'entry', block: 'units', entry: `e${i}` }), JSON.stringify({ v: { text: String(i) }, at: now - (20 - i) * 1000 }));
  }
  mem.setItem(draftKey({ game: 'oot', kind: 'entry', block: 'items', entry: 'bow' }), JSON.stringify({ v: { text: 'bow' }, at: now - 60_000 }));
  mem.setItem(draftKey({ game: 'fw', kind: 'tiers', block: 'tiers' }), JSON.stringify({ v: {}, at: now - 60_000 }));
  fix('newest').save({ text: 'just now' });
  const kept = deviceDrafts<{ text: string }>('fw', 'entry');
  assert.equal(kept.length, KEEP);
  assert.equal(kept[0].about.entry, 'newest');
  assert.ok(!kept.some((d) => d.about.entry === 'e0'), 'the oldest went first');
  assert.ok(kept.some((d) => d.about.entry === 'e13'));
  assert.equal(deviceDrafts('oot', 'entry').length, 1);
  assert.ok(deviceDraft({ game: 'fw', kind: 'tiers', block: 'tiers' }).read(), 'a tier list is not unsent work');
});

test('work saved under the old keys is picked up once, then moved', () => {
  const at = Date.now() - 5000;
  mem.setItem('village:fw:unsent-draft', JSON.stringify({ blockId: 'units', entryId: 'ash', content: { name: 'Ash' }, source: '', savedAt: at }));
  mem.setItem('village:fw:unsent-question', JSON.stringify({ body: 'Where is the bow?', pageKey: 'items', spoiler: false }));
  mem.setItem('village:setup:fw:units', JSON.stringify({ fields: [], names: {} }));
  mem.setItem('village:add-page:fw', JSON.stringify({ title: 'Maps' }));
  mem.setItem('village:pins:fw:world', JSON.stringify({ castle: { x: 1, y: 2 } }));
  mem.setItem('village:newplaces:fw:world', JSON.stringify([{ id: 'new-1', name: 'Fort' }]));
  mem.setItem('village:paste-draft:fw:items', JSON.stringify({ text: 'a\tb', source: '', link: '' }));
  mem.setItem('village:paste-columns:fw:items', JSON.stringify({ Name: 'name' }));
  mem.setItem('village:fw:tiers:units-tier', JSON.stringify({ rows: { s: ['ash'] } }));
  mem.setItem('village:oot:unsent-draft', JSON.stringify({ blockId: 'items', content: { name: 'Bow' }, source: '', savedAt: at }));

  const entries = deviceDrafts<{ content: { name: string } }>('fw', 'entry');
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].about, { game: 'fw', kind: 'entry', block: 'units', entry: 'ash' });
  assert.equal(entries[0].savedAt, at, 'keeps when it was saved');
  assert.deepEqual(deviceDraft({ game: 'fw', kind: 'question' }).read(), { body: 'Where is the bow?', pageKey: 'items', spoiler: false });
  assert.deepEqual(deviceDraft({ game: 'fw', kind: 'setup', block: 'units' }).read(), { fields: [], names: {} });
  assert.deepEqual(deviceDraft({ game: 'fw', kind: 'add-page' }).read(), { title: 'Maps' });
  assert.deepEqual(deviceDraft({ game: 'fw', kind: 'pins', block: 'world' }).read(), { castle: { x: 1, y: 2 } });
  assert.equal((deviceDraft<unknown[]>({ game: 'fw', kind: 'places', block: 'world' }).read() ?? []).length, 1);
  assert.deepEqual(deviceDraft({ game: 'fw', kind: 'paste', block: 'items' }).read(), { text: 'a\tb', source: '', link: '' });
  assert.deepEqual(deviceDraft({ game: 'fw', kind: 'paste-columns', block: 'items' }).read(), { Name: 'name' });
  assert.deepEqual(deviceDraft({ game: 'fw', kind: 'tiers', block: 'units-tier' }).read(), { rows: { s: ['ash'] } });
  for (const k of ['village:fw:unsent-draft', 'village:setup:fw:units', 'village:pins:fw:world', 'village:fw:tiers:units-tier']) {
    assert.equal(mem.getItem(k), null, `${k} is moved, not copied`);
  }
  // Another game's old work waits for that game.
  assert.ok(mem.getItem('village:oot:unsent-draft'));
  const bow = deviceDrafts('oot', 'entry');
  assert.equal(bow[0].about.entry, 'new', 'a new entry has no entry id of its own');
});

test('an old key never overwrites newer work under the new key', () => {
  fix('ash').save({ text: 'newer' });
  resetAdopted();
  mem.setItem('village:fw:unsent-draft', JSON.stringify({ blockId: 'units', entryId: 'ash', content: { name: 'old' }, source: '', savedAt: Date.now() }));
  assert.deepEqual(fix('ash').read(), { text: 'newer' });
  assert.equal(mem.getItem('village:fw:unsent-draft'), null);
});

test('odd ids still make a key that reads back', () => {
  const d = deviceDraft<string>({ game: 'g:1', kind: 'entry', block: 'a:b', entry: 'c/d e' });
  d.save('ok');
  assert.equal(d.read(), 'ok');
  assert.deepEqual(deviceDrafts('g:1', 'entry')[0].about, { game: 'g:1', kind: 'entry', block: 'a:b', entry: 'c/d e' });
});
