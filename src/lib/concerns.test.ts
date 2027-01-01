import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addedBy, entryThings, fileOf, formHref, formMessage, formThing, gatherConcerns, misplaced, pictureCss, pictureKey, type ConcernRow } from './concerns.ts';

const WHO = '11111111-1111-4111-8111-111111111111', PIC = '22222222-2222-4222-8222-222222222222.webp';
const KEY = `chat-images/fortunes-weave/${WHO}/${PIC}`, URL_ = `https://x.supabase.co/storage/v1/object/public/${KEY}`;

test('a picture is known by its key, from any address it’s drawn at', () => {
  assert.equal(pictureKey(URL_), KEY);
  assert.equal(pictureKey(`/_next/image?url=${encodeURIComponent(URL_)}&w=128&q=75`), KEY);
  assert.equal(pictureKey('/games/ocarina-of-time/cover.webp'), '/games/ocarina-of-time/cover.webp');
  assert.equal(pictureKey(`https://x.supabase.co/storage/v1/object/public/avatars/${WHO}/${PIC}`), `avatars/${WHO}/${PIC}`);
  for (const no of [null, '', 'https://cdn.discordapp.com/avatars/1/a.png', '/icons/icon-192.png', `https://x/storage/v1/object/public/chat-images/../secret/${WHO}/${PIC}`]) assert.equal(pictureKey(no), null, String(no));
  assert.equal(addedBy(KEY), WHO);
  assert.equal(addedBy('/games/a/b.webp'), null);
  assert.deepEqual(fileOf(KEY), { bucket: 'chat-images', path: `fortunes-weave/${WHO}/${PIC}` });
  assert.equal(fileOf('/games/a/b.webp'), null);
});

test('one stylesheet blurs or replaces a picture everywhere, but for staff looking on purpose', () => {
  const css = pictureCss([[KEY, 'blurred']]);
  assert.match(css, new RegExp(`img\\[src\\*="${PIC}"\\]:not\\(\\[data-see\\]\\)`));
  assert.match(css, /filter:blur/);
  assert.equal(pictureCss([]), '');
  // Taken down for everyone wins over blurred for you.
  assert.doesNotMatch(pictureCss([[KEY, 'removed']], [KEY]), /filter:blur/);
  assert.match(pictureCss([[KEY, 'swapped']]), /content:url/);
  // A file of the site's own is found by its whole path, shrunk copies too.
  const own = pictureCss([['/games/oot/cover.webp', 'blurred']]);
  assert.ok(own.includes('"/games/oot/cover.webp"') && own.includes('"%2Fgames%2Foot%2Fcover.webp"'));
  // Nothing odd reaches the stylesheet.
  assert.equal(pictureCss([['chat-images/x"]{}body{display:none}', 'blurred']]), '');
});

test('an entry’s concern is about its picture, one of several, or its words', () => {
  const e = { name: 'Ash', sections: [] as { text?: string }[], ref: { card: WHO } };
  assert.deepEqual(entryThings(e, 'here'), [{ card: WHO, where: 'here' }]);
  assert.equal(entryThings({ ...e, icon: URL_.replace('chat-images', 'guide-pictures') }, 'here').length, 1);
  const guide = entryThings({ ...e, sections: [{ text: `Go up\n||Beat him [picture:fortunes-weave/${WHO}/${PIC}]||` }, { text: `Go down [picture:fortunes-weave/${WHO}/${PIC.replace('2', '3')}]` }] }, 'here');
  assert.deepEqual(guide.map((t) => [t.label, Boolean(t.covered)]), [['Picture 1', true], ['Picture 2', false], ['The words', false]]);
});

test('the form takes what it was opened from, and nothing made up', () => {
  const go = (q: string) => formThing(new URLSearchParams(q));
  const href = formHref({ ref: KEY, message: 7, where: 'A message by Ana' });
  assert.deepEqual(go(href.split('?')[1]), { ref: KEY, card: null, message: 7, where: 'A message by Ana' });
  assert.equal(formHref(null), '/concern');
  assert.equal(go('ref=https://evil.example/a.png&message=3&where=x'), null);
  assert.equal(go('card=nope'), null);
});

test('concerns about one picture are one thing to decide', () => {
  const row = (id: number, ref: string | null) => ({ id, ref }) as ConcernRow;
  assert.deepEqual(gatherConcerns([row(3, KEY), row(2, null), row(1, KEY)]).map((c) => c.rows.map((r) => r.id)), [[3, 1], [2]]);
  assert.equal(misplaced({ ref: KEY, state: 'removed', put_away: false }), true);
  assert.equal(misplaced({ ref: KEY, state: 'shown', put_away: true }), true);
  assert.equal(misplaced({ ref: KEY, state: 'swapped', put_away: true }), false);
  assert.equal(misplaced({ ref: '/games/a/b.webp', state: 'removed', put_away: false }), false);
});

test('a message alone opens the report of that message; with a picture it stays a concern', () => {
  const at = (q: string) => new URL(q, 'https://x.invalid').searchParams;
  assert.equal(formMessage(at(formHref({ message: 12 }))), 12);
  assert.equal(formMessage(at('/concern?message=12&ref=chat-images/x')), null);
  for (const bad of ['/concern', '/concern?message=-1', '/concern?message=abc', '/concern?message=1.5']) assert.equal(formMessage(at(bad)), null);
});
