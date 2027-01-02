// The test database: a small stand-in between the browser tests' copy of the site and the database on this PC
// (docs/test-database.md, docs/local-database.md). scripts/test-site.mjs starts it. One full test run sends 5,700
// requests, nearly all the same few hundred questions. Here each is asked once and its answer saved. It was made for the
// live database, before there was one here (2026-12-26), so below "live" means the real one behind it:
//
//   asked before        the saved answer; the live database hears nothing
//   not asked before    asked live once, two at a time at most, then saved (a failure never is)
//   a change to data    refused, and the test run fails (e2e/test-db-check.ts)
//   the live line       says "connected" and stays quiet
//   a made-up game      answered from memory, and tests may change it (scripts/test-games.mjs)
//
// It asks as a signed-out visitor, with the public key, whoever the page says is signed in. The copy (.test-db/) starts
// again after a day, after `npm run db:reset`, or with:
//
//   npm run test:refresh     after changing something in the database here that a test looks at
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request as plain } from 'node:http';
import { request as secure } from 'node:https';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { madeUpGames } from './test-games.mjs';

export const COPY = '.test-db';
export const MAX_AGE = 24 * 60 * 60 * 1000;
/** Where it says how it's doing. */
export const STATUS = '/test-db-status';
/** The stand-in's port, for the test site on this one. */
export const dbPort = (sitePort) => Number(sitePort) + 1000;

/** Database functions a visitor may call that only read. A new one goes here, or the tests are told it isn't allowed. */
export const READS = new Set(['batch_vote_counts', 'builder_credit', 'chat_place_ok', 'chat_thread_of', 'chat_thread_rows', 'chat_vote_counts',
  'community_tallies', 'draft_viewer_counts', 'draft_vote_counts', 'entry_chats', 'entry_credit', 'entry_tiers', 'forum_list', 'game_vote_count', 'is_moderator', 'is_staff',
  'is_village_moderator', 'launch_votes', 'pictures_out', 'profile_counts', 'search_chats', 'search_chats_close', 'shared_map', 'shared_sheet', 'tier_list_count', 'tier_list_stamp', 'tier_reasons',
  'tier_tallies', 'video_tallies', 'vote_weeks', 'wanted_count', 'wanted_games', 'wilson_lower']);
/** The ones a visitor may call that change something. */
const CHANGES = new Set(['count_video_play']);

/** What to do with a request: 'read' (saved, or asked live), 'change' (refused, and the run fails), or an answer of our own. */
export function sort(method, path) {
  const no = (status, body) => ({ status, body });
  if (path.startsWith('/realtime/')) return no(202, {});  // a word to whoever's listening: nobody is
  if (path.startsWith('/auth/v1/')) {
    if (method === 'GET' && /^\/auth\/v1\/(settings|\.well-known\/)/.test(path)) return 'read';
    if (path === '/auth/v1/user' && method === 'GET') return no(403, { code: 403, error_code: 'bad_jwt', msg: 'invalid JWT' });
    if (path === '/auth/v1/token') return no(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
    if (path === '/auth/v1/logout') return no(204, null);
    return 'change';
  }
  const fn = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(path)?.[1];
  if (fn) {
    if (READS.has(fn)) return 'read';
    if (CHANGES.has(fn)) return 'change';
    // As the live database answers a visitor.
    return no(401, { code: '42501', details: null, hint: `Not on the tests' list of reads (scripts/test-db.mjs)`, message: `permission denied for function ${fn}` });
  }
  if (method === 'GET' || method === 'HEAD') return /^\/(rest|storage)\/v1\//.test(path) ? 'read' : no(404, { message: 'Nothing here.' });
  return 'change';
}

const ASKED_WITH = ['accept', 'accept-profile', 'content-profile', 'content-type', 'prefer', 'range', 'range-unit'];
const ANSWERED_WITH = ['content-type', 'content-range', 'content-profile', 'location', 'preference-applied'];

/** One name for one question, whatever order its parts are in. "Since a moment ago" (gte a time) counts by the day. */
export function nameOf(method, url, headers, body) {
  const u = new URL(url, 'http://x');
  const parts = [...u.searchParams].filter(([k]) => k !== 'apikey')
    .map(([k, v]) => `${k}=${v.replace(/(gte\.\d{4}-\d\d-\d\d)T[\d:.]+(Z|[+-]\d\d:\d\d)?/g, '$1')}`).sort();
  const said = ASKED_WITH.filter((h) => headers[h] && (h !== 'content-type' || body)).map((h) => `${h}: ${headers[h]}`);
  return [`${method} ${u.pathname}`, ...parts, ...said, body].join('\n');
}

/** When this copy was started; 0 when there's none. */
export const copyAge = (dir = COPY) => { try { return JSON.parse(readFileSync(join(dir, 'started.json'), 'utf8')).at; } catch { return 0; } };

/** Throws the copy away and starts it again when it's over a day old. Returns when it was started. */
export function freshCopy(dir = COPY, now = Date.now()) {
  const at = copyAge(dir);
  if (at && now - at < MAX_AGE) return at;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'started.json'), JSON.stringify({ at: now }));
  return now;
}

// A builder's profile asks about hundreds of entries by name in one address, and the answer's headers repeat it: more
// than Node takes by itself (16 KB), and its fetch can't be told to take more.
const maxHeaderSize = 256 * 1024;
const askIt = (url, { method, headers, body, signal }) => new Promise((done, failed) => {
  const r = (url.startsWith('https:') ? secure : plain)(url, { method, headers: { ...headers, ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) }, signal, maxHeaderSize }, (res) => {
    const parts = [];
    res.on('data', (p) => parts.push(p)).on('error', failed).on('end', () => done({ status: res.statusCode, headers: new Map(Object.entries(res.headers)), arrayBuffer: async () => Buffer.concat(parts) }));
  });
  r.on('error', failed);
  r.end(body);
});

/** Runs it. `live` and `key`: the live database's address and public key. */
export async function startTestDb({ port, live, key, dir = COPY, say = (words) => console.error(`[test database] ${words}`), ask = askIt, pauseMs = 1000 }) {
  const known = new Map(), coming = new Map(), madeUp = madeUpGames();
  const counts = { saved: 0, live: 0, failed: 0, changes: [] };
  mkdirSync(dir, { recursive: true });

  // Two questions to the live database at a time.
  let busy = 0;
  const line = [];
  const turn = async (run) => {
    if (busy >= 2) await new Promise((go) => line.push(go));
    else busy++;
    try { return await run(); } finally { if (line.length) line.shift()(); else busy--; }
  };

  async function askLive(method, url, headers, body) {
    const h = { apikey: key };
    for (const k of ASKED_WITH) if (headers[k]) h[k] = headers[k];
    const once = async () => {
      counts.live++;
      const r = await ask(live + url, { method, headers: h, body: body || undefined, signal: AbortSignal.timeout(20_000) });
      return { status: r.status, headers: Object.fromEntries(ANSWERED_WITH.flatMap((k) => (r.headers.get(k) ? [[k, r.headers.get(k)]] : []))), body: Buffer.from(await r.arrayBuffer()).toString('base64') };
    };
    const good = (a) => a.status < 500 && ![408, 425, 429].includes(a.status);
    let got;
    for (let go = 0; go < 2; go++) {
      if (go) await new Promise((r) => setTimeout(r, pauseMs));
      try { got = await once(); } catch (e) { got = { status: 503, headers: { 'content-type': 'application/json' }, body: Buffer.from(JSON.stringify({ message: `The database didn't answer: ${e.message}` })).toString('base64') }; }
      if (good(got)) return { answer: got, keep: true };
    }
    counts.failed++;
    say(`${method} ${url.slice(0, 160)}: the database answered ${got.status}, twice. Not saved.`);
    return { answer: got, keep: false };
  }

  /** The saved answer, or the live one. The same question asked twice at once is asked live once. */
  async function answer(method, url, headers, body) {
    const name = nameOf(method, url, headers, body), id = createHash('sha1').update(name).digest('hex'), file = join(dir, `${id}.json`);
    if (!known.has(id) && existsSync(file)) { try { known.set(id, JSON.parse(readFileSync(file, 'utf8')).answer); } catch { /* half a file: asked again */ } }
    if (known.has(id)) { counts.saved++; return known.get(id); }
    if (coming.has(id)) { counts.saved++; return coming.get(id); }
    const wait = turn(() => askLive(method, url, headers, body)).then(({ answer: a, keep }) => {
      if (keep) {
        known.set(id, a);
        const half = `${file}.${process.pid}`;
        try { writeFileSync(half, JSON.stringify({ name, answer: a })); renameSync(half, file); } catch (e) { say(`couldn't save an answer: ${e.message}`); }
      }
      return a;
    }).finally(() => coming.delete(id));
    coming.set(id, wait);
    return wait;
  }

  // Entries keep a picture's full address, the live database's. In an answer it becomes this one's: otherwise the site
  // doesn't know the picture as its own, and the browser loads it full size from the live one, thousands of times a run.
  let here = '';
  const moved = new WeakMap();
  const local = (a) => {
    if (!/json/.test(a.headers['content-type'] ?? '')) return Buffer.from(a.body, 'base64');
    if (!moved.has(a)) moved.set(a, Buffer.from(Buffer.from(a.body, 'base64').toString('utf8').replaceAll(live, here)));
    return moved.get(a);
  };

  async function handle(req, res) {
    const path = new URL(req.url, 'http://x').pathname;
    const open = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*, content-range' };
    const send = (status, body, more = {}) => { res.writeHead(status, { ...open, ...more }); res.end(body); };
    const own = (status, body) => (body === null ? send(status) : send(status, JSON.stringify(body), { 'content-type': 'application/json' }));
    if (path === STATUS) return own(200, counts);
    if (req.method === 'OPTIONS') {
      return send(204, undefined, { 'access-control-allow-methods': 'GET, HEAD, POST, PUT, PATCH, DELETE',
        'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*', 'access-control-max-age': '3600' });
    }
    const parts = [];
    for await (const p of req) parts.push(p);
    const words = Buffer.concat(parts).toString('utf8');
    const ours = madeUp.answer(req.method, req.url, words, req.headers.authorization);
    if (ours) {
      if (ours.file) return send(200, await ours.file, { 'content-type': ours.type, 'cache-control': 'max-age=3600' });
      if (!Array.isArray(ours)) return own(ours.status, ours.body);
      return own(200, req.headers.accept?.includes('vnd.pgrst.object') ? ours[0] : ours);
    }
    const what = sort(req.method, path);
    if (what === 'change') {
      counts.changes.push(`${req.method} ${path}`);
      say(`refused ${req.method} ${path}: a test tried to change the database. Stand in for it (page.route).`);
      return own(403, { code: 'TESTS', message: `The tests may not change the database: ${req.method} ${path}. Stand in for it (page.route).` });
    }
    if (what !== 'read') return own(what.status, what.body);
    const a = await answer(req.method, req.url, req.headers, words);
    // The list of every game has the made-up ones too.
    if (req.method === 'GET' && a.status === 200 && /^\/rest\/v1\/games\?select=(\*|%2A)$/i.test(req.url)) {
      return send(200, JSON.stringify([...JSON.parse(local(a).toString('utf8')), ...madeUp.games()]), a.headers);
    }
    return send(a.status, req.method === 'HEAD' ? undefined : local(a), a.headers);
  }

  const listen = (host) => new Promise((ok, no) => {
    const server = createServer({ maxHeaderSize }, (req, res) => { handle(req, res).catch((e) => { say(e.message); if (!res.headersSent) res.writeHead(500); res.end(); }); });
    server.on('upgrade', quietLine);
    server.once('error', no);
    server.listen(port, host, () => ok(server));
  });
  // Only this computer, by either of its names.
  const servers = [await listen('127.0.0.1')];
  here = `http://localhost:${servers[0].address().port}`;
  try { servers.push(await listen('::1')); } catch (e) { if (!['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(e.code)) throw e; }
  return { counts, port: servers[0].address().port, close: () => Promise.all(servers.map((s) => new Promise((done) => { s.close(done); s.closeAllConnections(); }))) };
}

/** The live line: takes every word, says "ok" to each, and never says anything itself. */
function quietLine(req, socket) {
  socket.on('error', () => socket.destroy());
  const key = req.headers['sec-websocket-key'];
  if (!key) return socket.destroy();
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
  const send = (op, data) => {
    const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : Buffer.from([0x80 | op, 126, n >> 8, n & 255]);
    if (socket.writable) socket.write(Buffer.concat([head, data]));
  };
  const heard = (text) => {
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (!Array.isArray(m)) return;
    const [join_, ref, topic, event, payload] = m;
    const asked = (payload?.config?.postgres_changes ?? []).map((c, i) => ({ ...c, id: i + 1 }));
    if (ref) send(1, Buffer.from(JSON.stringify([join_, ref, topic, 'phx_reply', { status: 'ok', response: event === 'phx_join' ? { postgres_changes: asked } : {} }])));
  };
  let got = Buffer.alloc(0), words = [], kind = 0;
  socket.on('data', (chunk) => {
    got = Buffer.concat([got, chunk]);
    while (got.length >= 2) {
      const last = got[0] & 0x80, op = got[0] & 15, masked = got[1] & 0x80;
      let n = got[1] & 127, at = 2;
      if (n === 126) { if (got.length < 4) return; n = got.readUInt16BE(2); at = 4; }
      else if (n === 127) { if (got.length < 10) return; n = Number(got.readBigUInt64BE(2)); at = 10; }
      const from = at + (masked ? 4 : 0);
      if (got.length < from + n) return;
      const data = Buffer.from(got.subarray(from, from + n));
      if (masked) for (let i = 0; i < n; i++) data[i] ^= got[at + (i & 3)];
      got = got.subarray(from + n);
      if (op === 8) { send(8, data); socket.end(); return; }
      if (op === 9) { send(10, data); continue; }
      if (op === 10) continue;
      if (op) kind = op;
      words.push(data);
      if (last) { if (kind === 1) heard(Buffer.concat(words).toString('utf8')); words = []; }
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== 'refresh') { console.error('Usage: npm run test:refresh'); process.exit(1); }
  rmSync(COPY, { recursive: true, force: true });
  console.log('The saved answers are gone. The next test run asks the database again.');
}
