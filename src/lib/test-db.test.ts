// The browser tests' stand-in for the live database (scripts/test-db.mjs, docs/test-database.md), against a pretend live one.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { freshCopy, MAX_AGE, nameOf, sort, startTestDb, STATUS } from '../../scripts/test-db.mjs';

const folder = mkdtempSync(join(tmpdir(), 'village-test-db-'));
after(() => rmSync(folder, { recursive: true, force: true }));

interface Asked { url: string; method: string; headers: Record<string, string>; body?: string }
let folders = 0;
async function stand(reply: (a: Asked) => Response | Promise<Response>, dir = join(folder, String(folders++))) {
  const asked: Asked[] = [];
  const ask = async (url: string, init: Omit<Asked, 'url'>) => { const a = { url, ...init }; asked.push(a); return reply(a); };
  const db = await startTestDb({ port: 0, live: 'https://live.test', key: 'public-key', dir, say: () => {}, ask: ask as unknown as typeof fetch, pauseMs: 1 });
  return { db, asked, dir, base: `http://127.0.0.1:${db.port}` };
}
const rows = () => new Response('[{"id":1}]', { headers: { 'content-type': 'application/json', 'content-range': '0-0/1' } });

test('a question is asked live once, however often and however it is put, and stays saved', async () => {
  const s = await stand(async () => { await new Promise((r) => setTimeout(r, 20)); return rows(); });
  const get = (q: string, h = {}) => fetch(`${s.base}/rest/v1/games?${q}`, { headers: { apikey: 'x', authorization: 'Bearer someone', ...h } });
  const all = await Promise.all([get('select=id&limit=1'), get('limit=1&select=id'), get('select=id&limit=1')]);
  for (const r of all) { assert.equal(r.status, 200); assert.equal(r.headers.get('content-range'), '0-0/1'); assert.deepEqual(await r.json(), [{ id: 1 }]); }
  assert.equal(s.asked.length, 1);
  // As a visitor, whoever the page says it is.
  assert.equal(s.asked[0].headers.apikey, 'public-key');
  assert.equal(s.asked[0].headers.authorization, undefined);
  // One row or a list are different answers.
  await get('select=id&limit=1', { accept: 'application/vnd.pgrst.object+json' });
  assert.equal(s.asked.length, 2);
  await s.db.close();
  // Another run, with the live database gone.
  const next = await stand(() => { throw new Error('no network'); }, s.dir);
  assert.deepEqual(await (await fetch(`${next.base}/rest/v1/games?select=id&limit=1`)).json(), [{ id: 1 }]);
  assert.equal(next.asked.length, 0);
  await next.db.close();
});

test('a picture on the live database is one of its own, whatever port it runs on', async () => {
  const s = await stand((a) => new Response(JSON.stringify([{ image: 'https://live.test/storage/v1/object/public/a.webp', at: a.url }]), { headers: { 'content-type': 'application/json' } }));
  const image = async (x: typeof s) => (await (await fetch(`${x.base}/rest/v1/cards`)).json())[0].image;
  assert.equal(await image(s), `http://localhost:${s.db.port}/storage/v1/object/public/a.webp`);
  await s.db.close();
  const next = await stand(rows, s.dir);
  assert.equal(await image(next), `http://localhost:${next.db.port}/storage/v1/object/public/a.webp`);
  await next.db.close();
});

test('a very long question is taken', async () => {
  const s = await stand(rows);
  assert.equal((await fetch(`${s.base}/rest/v1/cards?id=in.(${'a'.repeat(60_000)})`)).status, 200);
  await s.db.close();
});

test('never more than two at a time', async () => {
  let now = 0, most = 0;
  const s = await stand(async () => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 10)); now--; return rows(); });
  await Promise.all(Array.from({ length: 9 }, (_, i) => fetch(`${s.base}/rest/v1/games?id=eq.${i}`)));
  assert.equal(s.asked.length, 9);
  assert.equal(most, 2);
  await s.db.close();
});

test('changes are refused and counted, and never reach the live database', async () => {
  const s = await stand(rows);
  for (const [method, path] of [['POST', '/rest/v1/chat_messages'], ['PATCH', '/rest/v1/profiles?id=eq.1'], ['DELETE', '/rest/v1/drafts?id=eq.1'],
    ['POST', '/rest/v1/rpc/count_video_play'], ['POST', '/storage/v1/object/chat-images/a.png'], ['POST', '/auth/v1/otp']]) {
    const r = await fetch(s.base + path, { method, body: method === 'DELETE' ? undefined : '{}' });
    assert.equal(r.status, 403, path);
    assert.match((await r.json()).message, /may not change the database/);
  }
  // One a visitor can't call is answered as the live database would.
  assert.equal((await fetch(`${s.base}/rest/v1/rpc/ship_draft`, { method: 'POST', body: '{}' })).status, 401);
  assert.equal(s.asked.length, 0);
  assert.equal((await (await fetch(s.base + STATUS)).json()).changes.length, 6);
  await s.db.close();
});

test('a read by function is told apart by what it is asked with', async () => {
  const s = await stand((a) => new Response(JSON.stringify(a.body)));
  const call = async (g: string) => (await fetch(`${s.base}/rest/v1/rpc/entry_credit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ g }) })).json();
  assert.equal(await call('a'), '{"g":"a"}');
  assert.equal(await call('b'), '{"g":"b"}');
  assert.equal(await call('a'), '{"g":"a"}');
  assert.equal(s.asked.length, 2);
  await s.db.close();
});

test('a failure is asked once more and never saved; a "no" is an answer', async () => {
  let bad = 3;
  const s = await stand((a) => (a.url.includes('none') ? new Response('{}', { status: 406 }) : bad-- > 0 ? new Response('{}', { status: 500 }) : rows()));
  const get = async (q: string) => (await fetch(`${s.base}/rest/v1/games?${q}`)).status;
  assert.equal(await get('a'), 500);
  assert.equal(await get('a'), 200, 'the second ask of the second try');
  assert.equal(s.asked.length, 4);
  assert.deepEqual([await get('none'), await get('none')], [406, 406]);
  assert.equal(s.asked.length, 5);
  await s.db.close();
});

test('the live line says it is connected', async () => {
  const s = await stand(rows);
  const ws = new WebSocket(`${s.base.replace('http', 'ws')}/realtime/v1/websocket?vsn=2.0.0`);
  await new Promise((r) => { ws.onopen = r; });
  const next = () => new Promise<unknown[]>((r) => { ws.onmessage = (m) => r(JSON.parse(m.data)); });
  // Long enough that its length takes two bytes.
  let said = next();
  ws.send(JSON.stringify(['1', '2', 'realtime:here', 'phx_join', { config: { postgres_changes: [{ event: '*', table: 'x'.repeat(300) }] } }]));
  assert.deepEqual(await said, ['1', '2', 'realtime:here', 'phx_reply', { status: 'ok', response: { postgres_changes: [{ event: '*', table: 'x'.repeat(300), id: 1 }] } }]);
  said = next();
  ws.send(JSON.stringify([null, '3', 'phoenix', 'heartbeat', {}]));
  assert.deepEqual(await said, [null, '3', 'phoenix', 'phx_reply', { status: 'ok', response: {} }]);
  const closed = new Promise((r) => { ws.onclose = r; });
  ws.close();
  await closed;
  assert.equal(s.asked.length, 0);
  await s.db.close();
});

test('times: "since" counts by the day, a place in a list to the moment', () => {
  const name = (q: string) => nameOf('GET', `/rest/v1/chat_messages?${q}`, {}, '');
  assert.equal(name('created_at=gte.2026-12-20T10:00:00.123Z'), name('created_at=gte.2026-12-20T11:30:00.000Z'));
  assert.notEqual(name('created_at=gte.2026-12-20T10:00:00Z'), name('created_at=gte.2026-12-21T10:00:00Z'));
  assert.notEqual(name('created_at=lt.2026-12-20T10:00:00Z'), name('created_at=lt.2026-12-20T11:30:00Z'));
});

test('signing in is answered here', () => {
  assert.equal(sort('GET', '/auth/v1/settings'), 'read');
  assert.equal((sort('GET', '/auth/v1/user') as { status: number }).status, 403);
  assert.equal(sort('POST', '/auth/v1/otp'), 'change');
  assert.equal((sort('GET', '/') as { status: number }).status, 404, 'looking is never a change');
});

test('the copy starts again after a day', async () => {
  const dir = join(folder, 'aging'), t0 = 1_000_000_000_000;
  assert.equal(freshCopy(dir, t0), t0);
  const s = await stand(rows, dir);
  await fetch(`${s.base}/rest/v1/games`);
  await s.db.close();
  assert.equal(freshCopy(dir, t0 + MAX_AGE - 1), t0);
  assert.equal(freshCopy(dir, t0 + MAX_AGE), t0 + MAX_AGE);
  assert.ok(existsSync(join(dir, 'started.json')));
  const again = await stand(rows, dir);
  await fetch(`${again.base}/rest/v1/games`);
  assert.equal(again.asked.length, 1);
  await again.db.close();
});

test('a made-up game is on the list, its Pages can be renamed, and the live database never hears of it', async () => {
  const s = await stand(rows), game = 'made-up-phone';
  const get = async (path: string) => (await fetch(`${s.base}/rest/v1/${path}`)).json();
  const rename = (g: string, title: string, was: string) => fetch(`${s.base}/rest/v1/rpc/rename_pages`, { method: 'POST',
    body: JSON.stringify({ p_game: g, p_pages: [{ key: 'units', title, short: title }], p_before: [{ key: 'units', title: was, short: was }] }) });
  const names = async (g: string) => (await get(`app_pages?select=title&game_id=eq.${g}`)).map((p: { title: string }) => p.title);
  assert.deepEqual((await get('games?select=*')).map((g: { id: unknown }) => g.id), [1, 'made-up-desktop', game, 'made-up-iphone', 'made-up-cast', 'made-up-creatures', 'made-up-walks', 'made-up-gallery', 'made-up-skinned', 'made-up-map', 'made-up-bare', 'made-up-over', 'made-up-maps', 'made-up-sheets']);
  assert.equal(s.asked.length, 1);
  assert.equal((await rename(game, 'Heroes', 'Units')).status, 204);
  assert.deepEqual([await names(game), await names('made-up-desktop')], [['Heroes', 'World'], ['Units', 'World']]);
  assert.equal((await rename(game, 'Cast', 'Units')).status, 400, 'renamed since');
  // A real game is never renamed, and its Pages are the live ones.
  assert.equal((await rename('ocarina-of-time', 'Heroes', 'Units')).status, 401);
  assert.equal(s.asked.length, 1);
  await get('app_pages?select=title&game_id=eq.ocarina-of-time');
  assert.equal(s.asked.length, 2);
  await s.db.close();
});
