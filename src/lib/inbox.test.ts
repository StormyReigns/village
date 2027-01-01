import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describe, groupOf, isMention, mentionItem, sharePathOf, type InboxContext, type InboxItem } from './inbox.ts';

const ctx: InboxContext = { questions: new Map(), messages: new Map(), people: new Map([['m', 'Matt']]), games: new Map([['fw', 'Fortune’s Weave']]) };
const item = (type: string, payload: Record<string, unknown>): InboxItem => ({ id: 1, gameId: 'fw', type, payload, readAt: null, createdAt: '2026-12-12T10:00:00Z' });
const plain = (s: string) => s;
const place = { page: 'items', block: 'weapons', slug: 'iron-sword', blockType: 'items', entry: 'Iron Sword', by: 'm' };

test('a fix that went live says so, and can be shared with your name on it', () => {
  const d = describe(item('draft_published', { title: 'Iron Sword: Might is 5', ...place }), ctx, plain);
  assert.equal(d.title, 'Your fix to Iron Sword is live');
  assert.match(d.body ?? '', /Approved by Matt\. That’s a harvest\. Share it: your name is on it\./);
  assert.deepEqual(d.share, { path: '/g/fw/items/weapons.iron-sword', title: 'Iron Sword' });
  assert.equal(d.href, '/g/fw/items?e=weapons.iron-sword');
});

test('a new entry is "in the app"', () => {
  assert.equal(describe(item('draft_published', { title: 'Add Iron Sword', fresh: true, ...place }), ctx, plain).title, 'Iron Sword is in the app');
});

test('a change that isn’t an entry (a Page, a setup) has nothing to share', () => {
  const d = describe(item('draft_published', { title: 'A Bosses Page', by: 'm' }), ctx, plain);
  assert.equal(d.title, 'A Bosses Page is in the app');
  assert.equal(d.share, undefined);
  assert.doesNotMatch(d.body ?? '', /Share/);
});

test('a report names its reason and opens at the message, never who sent it', () => {
  const at = { ...ctx, messages: new Map([[5, { body: 'A rude thing', spoiler: false, author: 'k' }]]) } as unknown as InboxContext;
  const d = describe(item('report_new', { flag: 2, message: 5, reason: 'rude' }), at, plain);
  assert.deepEqual([d.title, d.body, d.href, d.icon], ['Reported: Rude or hurtful', 'A rude thing', '/g/fw/forum?msg=5', 'report']);
  assert.equal(describe({ ...item('report_new', { flag: 3, message: 5, reason: 'spam' }), gameId: null }, ctx, plain).href, '/forum?msg=5');
  assert.equal(groupOf('report_new'), 'reports');
});

test('a tag or a reply in any chat is news, quiet once seen here or read in its chat', () => {
  const row = { message_id: 40, why: 'reply', game_id: null, read_at: null, created_at: '2026-12-22T10:00:00Z' };
  const x = mentionItem(row, 0);
  assert.ok(isMention(x) && !x.readAt);
  assert.equal(groupOf(x.type), 'talk');
  assert.ok(mentionItem(row, 40).readAt && !mentionItem(row, 39).readAt);
  const d = describe({ ...x, payload: { ...x.payload, by: 'm' } }, ctx, plain);
  assert.equal(d.title, 'Matt replied to you');
  assert.equal(d.href, '/forum?msg=40');
  assert.equal(describe({ ...mentionItem({ ...row, why: 'tag' }, 0), payload: { message: 40, by: 'm' } }, ctx, plain).title, 'Matt mentioned you');
});

test('an approved removal has nothing to share', () => {
  assert.equal(describe(item('draft_published', { title: 'Old thing', removed: true, ...place }), ctx, plain).share, undefined);
});

test('a share address needs a Page, a Block and a slug', () => {
  assert.equal(sharePathOf('fw', { page: 'items', block: 'weapons' }), undefined);
  assert.equal(sharePathOf(null, place), undefined);
});

test('a numbered badge tells you your number', () => {
  const d = describe(item('badge_new', { badge: 'founding-builder', name: 'Founding Builder', number: 12, of: 100 }), ctx, plain);
  assert.equal(d.title, 'You’re Founding Builder #12');
  assert.match(d.body ?? '', /first 100 villagers/);
  assert.equal(d.href, '/me');
  assert.equal(groupOf('badge_new'), 'titles');
  assert.equal(describe(item('badge_new', { badge: 'launch-crew-fw', name: 'Launch Crew' }), ctx, plain).title, 'A new badge: Launch Crew');
});

test('a call for the mods says so, and the mod team’s and reporters’ news open where they should', () => {
  const call = mentionItem({ message_id: 9, why: 'mods', game_id: 'fw', created_at: '2026-12-26T10:00:00Z' }, 0);
  assert.equal(describe({ ...call, payload: { ...call.payload, by: 'm' } }, ctx, plain).title, 'Matt called the mods');
  assert.equal(describe(item('ban_review', { title: 'A 1-hour ban to review', body: 'Robin: Spamming' }), ctx, plain).href, '/staff');
  assert.equal(describe(item('mod_added', { title: 'You’re a mod of OoT now' }), ctx, plain).href, '/staff');
  assert.equal(describe(item('report_sent', { title: 'Your report was sent', body: 'It was sent.' }), ctx, plain).href, undefined);
  assert.deepEqual(['report_sent', 'ban_review'].map(groupOf), ['reports', 'reports']);
});

test('a message that waited, a reset name and a serious report', () => {
  assert.equal(describe(item('report_new', { flag: 3, message: 5, reason: 'child', urgent: true }), ctx, plain).title, 'Urgent report: A child’s safety');
  assert.equal(describe({ ...item('report_new', { flag: 3, profile: 'p', reason: 'wrong' }), gameId: null }, ctx, plain).title, 'A villager was reported: Pretends to be someone else');
  assert.equal(describe(item('message_held', { message: 5, back: false, title: 'One of your messages is being looked at' }), ctx, plain).href, undefined);
  assert.equal(describe(item('message_held', { message: 5, back: true, title: 'Your message is back' }), ctx, plain).href, '/g/fw/forum?msg=5');
  assert.equal(describe({ ...item('name_reset', { title: 'The Village Staff reset your name' }), gameId: null }, ctx, plain).href, '/me');
});
