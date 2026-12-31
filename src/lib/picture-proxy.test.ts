// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passThroughHeaders, passThroughType, passThroughUrl } from './picture-proxy.ts';

test('of our own storage, only the public pictures', () => {
  const own = 'https://x.supabase.co', at = (path: string) => passThroughUrl(own + path, own)?.href ?? null;
  for (const yes of ['/storage/v1/object/public/chat-images/oot/a.webp', '/storage/v1/object/public/guide-pictures/my%20game/b.png?v=2']) assert.equal(at(yes), own + yes);
  for (const no of ['/rest/v1/games?select=id', '/storage/v1/object/sign/some-bucket/a.webp?token=1', '/storage/v1/object/public', '/',
    '/storage/v1/object/public/../sign/a.webp', '/storage/v1/object/public/..%2Fsign/a.webp', '/storage/v1/object/public/%2e%2e/sign/a.webp']) assert.equal(at(no), null, no);
});

test('the other sites as before, and nothing else', () => {
  const own = 'https://x.supabase.co';
  for (const yes of ['https://i.ytimg.com/vi/abc/hqdefault.jpg', 'https://cdn.discordapp.com/avatars/1/a.png']) assert.equal(passThroughUrl(yes, own)?.href, yes);
  for (const no of ['http://i.ytimg.com/vi/abc/hqdefault.jpg', 'https://example.com/storage/v1/object/public/a.png', 'https://i.ytimg.com.example.com/a.jpg', 'a.png', '', null]) assert.equal(passThroughUrl(no, own), null, String(no));
  assert.equal(passThroughUrl('https://x.supabase.co/storage/v1/object/public/a.webp', undefined), null);
});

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
