import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pageMeta } from './page-meta.ts';
import { chatWords } from './chat-words.ts';
import type { Page } from '../data/pages/types.ts';
import { sharePath, sharePaths } from '../data/pages/links.ts';

test('title, line, picture and address go to every reader alike', () => {
  const m = pageMeta({ title: 'Items · Tower', line: 'What they do.', at: '/g/t/items', picture: { url: '/og/x' } });
  assert.equal(m.openGraph?.title, 'Items · Tower');
  assert.equal(m.twitter?.description, 'What they do.');
  assert.deepEqual(m.openGraph?.images, m.twitter?.images);
  assert.equal(m.alternates?.canonical, '/g/t/items');
  assert.equal(m.robots, undefined);
});

test('a game still being built is kept out of search engines, whatever the page', () => {
  assert.deepEqual(pageMeta({ title: 'a', line: 'b', game: { status: 'building' } }).robots, { index: false, follow: false });
  assert.equal(pageMeta({ title: 'a', line: 'b', game: { status: 'live' } }).robots, undefined);
});

test('a chat as one plain line: no codes, pictures, addresses or covered words', () => {
  assert.equal(chatWords('Look at <#g:entry:a.b>\n<pic:1>\nand ||the twist|| at https://x.test/y, says <@00000000-0000-4000-8000-000000000001>', () => 'Eshmel'), 'Look at #Eshmel and … at says @someone');
});

test('no page writes its own preview tags: only page-meta.ts, and the site’s own in the layout', () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(d, f.name)) : /\.tsx?$/.test(f.name) ? [join(d, f.name)] : []));
  const own = walk('src/app').filter((f) => /\bopenGraph:|\btwitter:/.test(readFileSync(f, 'utf8'))).map((f) => f.replaceAll('\\', '/'));
  assert.deepEqual(own, ['src/app/layout.tsx']);
});

test('a Page’s links, made in one pass, are the ones sharePath gives', () => {
  const block = (id: string, ...ids: string[]) => ({ id, title: id, type: 'items', entries: ids.map((x) => ({ id: x, name: x, sections: [], categories: {} })) });
  const page = { id: 'items', title: 'Items', blocks: [block('a', 'one', 'two', 'b', 'a'), block('b', 'two', 'three'), block('c', 'four')] } as unknown as Page;
  const all = sharePaths('t', page);
  for (const b of page.blocks) for (const e of b.entries) assert.equal(all.get(`${b.id}.${e.id}`), sharePath('t', page, b, e));
});

test('entry pages are never saved: a crawl of one game would use a third of the month’s allowance (docs/database-use.md)', () => {
  const page = readFileSync('src/app/g/[game]/(app)/[page]/[item]/page.tsx', 'utf8');
  assert.doesNotMatch(page, /export (async function|const) generateStaticParams/);
});
