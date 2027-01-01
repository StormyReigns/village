import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';

// Node looks for "next/server" by its full name; Next itself doesn't need it. (This Node has registerHooks; its types here are older.)
type Resolve = (name: string, context: object, next: (name: string, context: object) => object) => object;
(nodeModule as unknown as { registerHooks: (hooks: { resolve: Resolve }) => void }).registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
const { proxy } = await import('./proxy.ts');
const { NextRequest } = nodeModule.createRequire(import.meta.url)('next/server') as typeof import('next/server');

/** Where a link-card reader is sent, or null when it gets what it asked for. Every address is there, as far as the look-up says. */
async function sent(path: string): Promise<string | null> {
  const real = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ there: true });
  try {
    const to = (await proxy(new NextRequest(`http://village.test${path}`, { headers: { 'user-agent': 'Discordbot/2.0' } })))?.headers.get('location');
    return to ? to.replace('http://village.test', '') : null;
  } finally { globalThis.fetch = real; }
}

test('a Page with an entry in its address is sent to the entry’s own', async () => {
  assert.equal(await sent('/g/fortunes-weave/items?e=weapons.iron-sword'), '/g/fortunes-weave/items/weapons.iron-sword');
});
test('a shared list, a plan or an entry keeps its own address', async () => {
  for (const p of ['tiers/abc', 'plans/abc', 'sheets/abc', 'my-map/abc', 'items/iron-sword', 'forum/chat']) assert.equal(await sent(`/g/fortunes-weave/${p}?e=a.b`), null, p);
});
test('so does a game’s home and its Workshop', async () => {
  for (const p of ['', '/workshop']) assert.equal(await sent(`/g/fortunes-weave${p}?e=a.b`), null, p);
});
