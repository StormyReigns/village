// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNext } from './safe-next.ts';

test('our own pages come back as they are', () => {
  assert.equal(safeNext('/g/fortunes-weave/items?e=weapons.iron-sword#top'), '/g/fortunes-weave/items?e=weapons.iron-sword#top');
  assert.equal(safeNext('/'), '/');
  assert.equal(safeNext('/start?name=Hades%20II'), '/start?name=Hades%20II');
});

test('anything that could leave the site goes home instead', () => {
  for (const bad of [
    '/\\evil.com', '/\\/evil.com', '\\\\evil.com', '//evil.com', '///evil.com',
    '/\tevil.com', '/\n/evil.com', 'https://evil.com', 'evil.com', 'javascript:alert(1)', '',
  ]) assert.equal(safeNext(bad), '/', JSON.stringify(bad));
  assert.equal(safeNext(null), '/');
  assert.equal(safeNext(undefined, '/me'), '/me');
});

test('an encoded backslash stays a harmless path on this site', () => {
  assert.equal(safeNext('/%5Cevil.com'), '/%5Cevil.com');
  assert.equal(new URL(safeNext('/%5Cevil.com'), 'https://village.app').host, 'village.app');
});
