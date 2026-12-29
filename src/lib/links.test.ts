// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatLink, findLinks, linksIn, mapLink, messageLink, messagePath, villagePath, withoutOwnLinks, youTube } from './links.ts';

test('addresses in a message become links, without the full stop after them', () => {
  assert.deepEqual(findLinks('see https://game8.co/games/fw/123. Thanks'), [
    { text: 'see ' }, { url: 'https://game8.co/games/fw/123' }, { text: '. Thanks' },
  ]);
  assert.deepEqual(linksIn('(https://a.com/x) and http://b.org'), ['https://a.com/x', 'http://b.org']);
  assert.deepEqual(findLinks('no links here'), [{ text: 'no links here' }]);
});

test('YouTube videos are recognised, with their start time', () => {
  assert.deepEqual(youTube('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m35s'), { id: 'dQw4w9WgXcQ', start: 95 });
  assert.deepEqual(youTube('https://youtu.be/dQw4w9WgXcQ?t=42'), { id: 'dQw4w9WgXcQ', start: 42 });
  assert.deepEqual(youTube('https://youtube.com/shorts/abcDEF12345'), { id: 'abcDEF12345' });
  assert.equal(youTube('https://vimeo.com/123'), null);
});

test('a link to one message names the game and the message', () => {
  const hosts = ['village-tawny-beta.vercel.app'];
  assert.equal(messagePath('fortunes-weave', 42), '/g/fortunes-weave/forum?msg=42');
  const at = (path: string) => messageLink(`https://village-tawny-beta.vercel.app${path}`, hosts);
  assert.deepEqual(at(messagePath('fortunes-weave', 42)), { game: 'fortunes-weave', id: 42 });
  assert.deepEqual(at('/g/fortunes-weave/forum?chat=post:7&msg=42'), { game: 'fortunes-weave', id: 42 });
  assert.deepEqual(at('/forum?msg=42'), { game: null, id: 42 });
  // A post's own address is its first message.
  assert.deepEqual(at('/talk?chat=post:7'), { game: null, id: 7 });
  assert.equal(at('/talk?topic=bugs'), null);
  assert.deepEqual(messageLink('https://village-tawny-beta.vercel.app/g/fortunes-weave/workshop?msg=42', hosts), { game: 'fortunes-weave', id: 42 });
  assert.equal(messageLink('https://village-tawny-beta.vercel.app/g/fortunes-weave/workshop', hosts), null);
  assert.equal(messageLink('https://village-tawny-beta.vercel.app/g/fortunes-weave/workshop?msg=abc', hosts), null);
  assert.equal(messageLink('https://elsewhere.com/g/fortunes-weave/workshop?msg=42', hosts), null);
});

test('only links to Village itself count as entry links', () => {
  const hosts = ['village-tawny-beta.vercel.app'];
  assert.deepEqual(villagePath('https://village-tawny-beta.vercel.app/g/fortunes-weave/units-and-classes/eshmel', hosts),
    { game: 'fortunes-weave', page: 'units-and-classes', item: 'eshmel' });
  assert.equal(villagePath('https://elsewhere.com/g/fortunes-weave/units-and-classes/eshmel', hosts), null);
  assert.equal(villagePath('https://village-tawny-beta.vercel.app/g/fortunes-weave/workshop', hosts), null);
});

test('an entry or Block link is known however it was copied; other pages of a game are not', () => {
  const hosts = ['v.test'], at = (p: string) => villagePath('https://v.test' + p, hosts);
  assert.deepEqual(at('/g/fw/units?e=units.eshmel&x=1'), { game: 'fw', page: 'units', item: 'units.eshmel' });
  assert.deepEqual(at('/g/fw/items/iron%20sword?v=3'), { game: 'fw', page: 'items', item: 'iron sword' });
  assert.deepEqual(at('/g/fw/items#items'), { game: 'fw', page: 'items', item: 'items', hash: true });
  for (const p of ['/g/fw/items', '/g/fw/plans/abc', '/g/fw/tiers/abc', '/g/fw/forum?e=a.b', '/u/kestrel']) assert.equal(at(p), null, p);
});

test("a chat's address is an entry's, Block's or update's chat; a post's or a message's is a message", () => {
  const hosts = ['v.test'], at = (p: string) => chatLink('https://v.test' + p, hosts);
  assert.deepEqual(at('/g/fw/forum?chat=card:abc'), { game: 'fw', key: 'card:abc' });
  assert.equal(at('/g/fw/forum?chat=card:abc&msg=4'), null);
  assert.equal(at('/g/fw/forum?chat=post:4'), null);
  assert.equal(at('/g/fw/forum?chat=main'), null);
});

test("previews leave out Village's own addresses, not other sites'", () => {
  assert.equal(withoutOwnLinks('Look: https://v.test/g/fw/items/items', ['v.test']), 'Look:');
  assert.equal(withoutOwnLinks('https://a.com/x', ['v.test']), 'https://a.com/x');
});

test('a shared map\'s address is that map, and never a Page', () => {
  const hosts = ['v.test'], id = '5f3a0000-0000-4000-8000-000000000001', at = (p: string) => mapLink('https://v.test' + p, hosts);
  assert.deepEqual(at(`/g/pokopia/my-map/${id}`), { game: 'pokopia', key: `map:${id}` });
  assert.equal(at('/g/pokopia/my-map/nope'), null);
  assert.equal(mapLink(`https://other.test/g/pokopia/my-map/${id}`, hosts), null);
  assert.equal(villagePath(`https://v.test/g/pokopia/my-map/${id}`, hosts), null);
});

test('a pasted link to a step of a walkthrough keeps the step, and nothing that only looks like one', () => {
  const at = (q: string) => villagePath(`https://village-tawny-beta.vercel.app/g/fortunes-weave/guides/how-to.the-long-tower${q}`, ['village-tawny-beta.vercel.app']);
  assert.equal(at('?step=k3f9ab')?.step, 'k3f9ab');
  assert.equal(at('?step=%3Cb%3E')?.step, undefined);
  assert.equal(at('')?.step, undefined);
});
