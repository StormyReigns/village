// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passThroughHeaders, passThroughType } from './picture-proxy.ts';

test('plain pictures pass through', () => {
  assert.equal(passThroughType('image/png'), 'image/png');
  assert.equal(passThroughType('image/JPEG; charset=binary'), 'image/jpeg');
  assert.equal(passThroughType('image/webp'), 'image/webp');
  assert.equal(passThroughType('image/gif'), 'image/gif');
});

test('anything a browser could run, or guess at, does not', () => {
  for (const bad of ['image/svg+xml', 'image/svg+xml; charset=utf-8', 'text/html', 'image/x-icon', 'application/octet-stream', '', null]) {
    assert.equal(passThroughType(bad), null, String(bad));
  }
});

test('a passed-through picture is served so nothing in it can run', () => {
  const h = passThroughHeaders('image/png');
  assert.equal(h['X-Content-Type-Options'], 'nosniff');
  assert.match(h['Content-Security-Policy'], /default-src 'none'/);
  assert.match(h['Content-Security-Policy'], /sandbox/);
});
