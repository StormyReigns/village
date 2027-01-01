import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { freshRoutes } from './fresh.ts';

// Next's own matcher, so the rules are read here as they are there.
const { pathToRegexp, compile } = createRequire(import.meta.url)('next/dist/compiled/path-to-regexp') as {
  pathToRegexp: (source: string, keys: { name: string }[], options: object) => RegExp; compile: (to: string, options: object) => (params: object) => string;
};
const rules = freshRoutes([{ id: 'pokopia', pages: ['items', 'pokemon'] }, { id: 'ocarina-of-time', pages: ['items-2'] }], ['opengraph-image-1k0qsz']);
function goes(path: string): string {
  for (const r of rules) {
    const keys: { name: string }[] = [], m = pathToRegexp(r.source, keys, { strict: true, sensitive: false }).exec(path);
    if (m) return compile(r.destination, { validate: false })(Object.fromEntries(keys.map((k, i) => [k.name, m[i + 1]])));
  }
  return path;
}

test('what the site was built with keeps its own address', () => {
  for (const at of ['', '/items', '/pokemon', '/credits', '/forum', '/forum/chat', '/forums', '/workshop', '/opengraph-image-1k0qsz', '/items/a.b', '/plans/1', '/items/-'].map((p) => `/g/pokopia${p}`)) assert.equal(goes(at), at);
  assert.equal(goes('/games/new'), '/games/new');
});

test('anything else under /g/ goes to the page that’s kept nowhere', () => {
  assert.equal(goes('/g/pokopia/no-such-page'), '/g/pokopia/no-such-page/-');
  // Each game's own Pages, not another's, and the whole name.
  assert.equal(goes('/g/pokopia/items-2'), '/g/pokopia/items-2/-');
  assert.equal(goes('/g/pokopia/item'), '/g/pokopia/item/-');
  assert.equal(goes('/g/pokopia/a.b'), '/g/pokopia/a.b/-');
  assert.equal(goes('/g/nowhere'), '/g/nowhere/-/-');
  assert.equal(goes('/g/pokopia-2'), '/g/pokopia-2/-/-');
  assert.equal(goes('/g/nowhere/items'), '/g/nowhere/items/-');
  for (const s of ['credits', 'forum', 'forum/chat', 'forums', 'workshop']) assert.equal(goes(`/g/nowhere/${s}`), `/g/nowhere/${s}/-`);
});

test('no games to go by: no rules', () => assert.deepEqual(freshRoutes([]), []));

test('the twins, and what players share, are drawn for each visit: nothing under them is built ahead', () => {
  const root = 'src/app/g/[game]', ahead = (readdirSync(root, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('page.tsx'))
    .filter((f) => /generateStaticParams/.test(readFileSync(`${root}/${f}`, 'utf8').replace(/\/\/.*/g, '')));
  // A screen built ahead needs a twin, and a rule in fresh.ts.
  assert.deepEqual(ahead.sort(), ['(app)/[page]/page.tsx', '(app)/credits/page.tsx', '(app)/page.tsx', '(forum)/forum/chat/page.tsx', '(forum)/forum/page.tsx', '(forum)/forums/page.tsx', 'workshop/page.tsx']);
});
