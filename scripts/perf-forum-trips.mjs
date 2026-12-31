// How many trips to the database a forum takes to open (Build 77, docs/forums.md, "Fewer trips"), signed in as a made-up villager,
// on a phone profile (Pixel 7, CPU 4x slower) with every answer held back as long as a phone's network would. Prints one JSON summary.
//   node scripts/test-site.mjs 3202, then: PERF_URL=http://localhost:3202 node scripts/perf-forum-trips.mjs [label]
//   PERF_WHO=fennel  who is signed in (scripts/local/fill.ts; fennel votes and chats, barley moderates the game, juniper runs the village)
//   PERF_FRESH=1     a device that has never seen them; else one that has
//   PERF_TRIP=150    ms before each answer; PERF_RUNS=3; PERF_STAY=75 stays that many seconds more, to count what a minute asks again
// Reads go to the database on this PC as that villager; anything that would change it is answered here and never sent.
//
// A wave: everything asked before the first answer to that wave could be back. Each is a round trip somebody waits for.
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { READS } from './test-db.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3202', GAME = '/g/fortunes-weave', label = process.argv[2] ?? 'run';
const RUNS = Number(process.env.PERF_RUNS ?? 3), TRIP = Number(process.env.PERF_TRIP ?? 150), STAY = Number(process.env.PERF_STAY ?? 0) * 1000;
const WHO = process.env.PERF_WHO ?? 'fennel', FRESH = Boolean(process.env.PERF_FRESH);
onlyLocal(BASE, 'This speed check');
const env = readFileSync('.env.local', 'utf8');
const real = /^NEXT_PUBLIC_SUPABASE_URL=(\S+)/m.exec(env)[1], secret = /^SUPABASE_SECRET_KEY=(\S+)/m.exec(env)[1], key = /^NEXT_PUBLIC_SUPABASE_(?:PUBLISHABLE|ANON)_KEY=(\S+)/m.exec(env)[1];
onlyLocal(real, 'This speed check');
/** Where the built copy asks (scripts/test-site.mjs). */
const asks = `http://localhost:${Number(new URL(BASE).port) + 1000}`;
/** What only someone signed in may call, and only reads. */
const MINE = new Set([...READS, 'my_chat_counts', 'my_chats', 'can_pin', 'my_concerns', 'staff_concerns', 'staff_reports', 'staff_bans']);

/** A real sign-in to the database on this PC, as the emailed link gives one. */
async function signIn() {
  const post = async (path, k, body) => {
    const r = await fetch(`${real}/auth/v1/${path}`, { method: 'POST', headers: { apikey: k, authorization: `Bearer ${k}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
    return r.json();
  };
  const link = await post('admin/generate_link', secret, { type: 'magiclink', email: `${WHO}@example.com` });
  return post('verify', key, { type: 'magiclink', token_hash: link.hashed_token ?? link.properties?.hashed_token });
}
/** The session as the site's own client keeps it in cookies, in pieces when it's long. */
function cookies(session) {
  const name = `sb-${new URL(asks).hostname.split('.')[0]}-auth-token`, value = 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url');
  if (encodeURIComponent(value).length <= 3180) return [{ name, value, url: BASE }];
  return value.match(/.{1,3180}/g).map((part, i) => ({ name: `${name}.${i}`, value: part, url: BASE }));
}

const PAGES = [
  { name: "a game's forum", path: `${GAME}/forum`, list: '[aria-label="Chats"] > li' },
  { name: 'the forum home', path: '/forums', list: '[data-forums-home] [data-your-chat], [data-forums-home] [data-busy-chat], [data-forums-home] [data-starter]' },
];
const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];

async function open(browser, session, { path, list }) {
  const context = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await context.addCookies(cookies(session));
  const log = [], lines = new Set(), changes = [];
  let going = 0, last = Date.now();
  await context.route(`${asks}/**`, async (route) => {
    const r = route.request(), u = new URL(r.url()), what = u.pathname.replace(/^\/(rest|auth)\/v1\//, (_, p) => (p === 'auth' ? 'auth/' : '')), at = Date.now();
    const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' };
    if (!/^\/(rest|auth)\/v1\//.test(u.pathname)) return route.continue();
    const reads = r.method() === 'GET' || r.method() === 'HEAD' || MINE.has(what.replace('rpc/', ''));
    log.push({ what: reads ? what : `${r.method()} ${what}`, at, query: decodeURIComponent(u.search), body: r.postData() ?? '' });
    going++;
    try {
      await new Promise((ok) => setTimeout(ok, TRIP));
      if (!reads) { changes.push(`${r.method()} ${what}`); return await route.fulfill({ status: what === 'auth/user' ? 200 : 204, headers: { ...cors, 'content-type': 'application/json' }, body: what === 'auth/user' ? JSON.stringify(session.user) : '' }); }
      const h = r.headers(), early = u.searchParams.get('apikey');
      const headers = { apikey: key, authorization: early ? `Bearer ${key}` : `Bearer ${session.access_token}` };
      for (const k of ['accept', 'accept-profile', 'content-profile', 'content-type', 'prefer', 'range', 'range-unit']) if (h[k]) headers[k] = h[k];
      u.searchParams.delete('apikey');
      const got = await fetch(real + u.pathname + u.search, { method: r.method(), headers, body: r.method() === 'POST' ? r.postData() : undefined });
      const text = await got.text();
      log.find((x) => x.at === at && x.what === what).bytes = text.length;
      await route.fulfill({ status: got.status, body: text.replaceAll(real, asks), headers: { ...cors, 'content-type': got.headers.get('content-type') ?? 'application/json', 'content-range': got.headers.get('content-range') ?? '' } });
    } catch { /* the page closed */ } finally { going--; last = Date.now(); }
  });
  // The live lines: joined, counted, and silent.
  await context.routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => ws.onMessage((raw) => {
    const [join, ref, topic, event, payload] = JSON.parse(raw);
    if (event === 'phx_join') lines.add(topic.replace(/^realtime:/, '').replace(/[0-9a-f-]{36}.*$/, '…'));
    const asked = (payload?.config?.postgres_changes ?? []).map((c, i) => ({ ...c, id: i + 1 }));
    if (ref) ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response: event === 'phx_join' ? { postgres_changes: asked } : {} }]));
  }));
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  const quiet = async (ms) => { while (going || Date.now() - last < ms) await new Promise((ok) => setTimeout(ok, 50)); };
  if (!FRESH) {
    await page.goto(`${BASE}/credits`);
    await page.waitForFunction(() => localStorage.getItem('village:me'));
    await quiet(1500);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  log.length = 0; lines.clear(); changes.length = 0;
  const from = Date.now();
  await page.goto(BASE + path, { waitUntil: 'commit' });
  const shown = await page.evaluate((s) => new Promise((ok) => {
    const look = () => { if ([...document.querySelectorAll(s)].some((e) => e.offsetParent)) ok(performance.now()); else if (performance.now() > 20000) ok(null); else requestAnimationFrame(look); };
    look();
  }), list);
  await quiet(2500);
  const opened = [...log], end = Math.max(...opened.map((x) => x.at)) + TRIP - from;
  await page.waitForTimeout(STAY);
  const later = log.slice(opened.length);
  await context.close();
  // Waves: what starts before the first answer of this wave could be back is in it.
  const waves = [];
  for (const x of opened.sort((a, b) => a.at - b.at)) { if (!waves.length || x.at >= waves.at(-1)[0].at + TRIP) waves.push([]); waves.at(-1).push(x); }
  const by = {}, twice = {};
  for (const x of opened) { by[x.what] = (by[x.what] ?? 0) + 1; const q = x.what + x.query + x.body; twice[q] = (twice[q] ?? 0) + 1; }
  return { requests: opened.length, waves, whoAmI: opened.filter((x) => x.what === 'auth/user').length, firstList: shown && Math.round(shown), lastAnswer: end, bytes: opened.reduce((n, x) => n + (x.bytes ?? 0), 0), by, twice, lines: [...lines], changes, later };
}

const session = await signIn(), browser = await chromium.launch({ channel: 'chrome' }), out = {};
for (const p of PAGES) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) runs.push(await open(browser, session, p));
  const one = runs.toSorted((a, b) => a.requests - b.requests)[Math.floor(RUNS / 2)];
  out[p.name] = {
    requests: one.requests, waves: mid(runs.map((r) => r.waves.length)), whoAmI: one.whoAmI, firstListMs: mid(runs.map((r) => r.firstList ?? Infinity)), lastAnswerMs: mid(runs.map((r) => r.lastAnswer)), kB: Math.round(one.bytes / 1024),
    byTable: Object.fromEntries(Object.entries(one.by).sort((a, b) => b[1] - a[1])),
    wave: one.waves.map((w) => w.map((x) => x.what).sort().join(', ')),
    askedTwice: Object.entries(one.twice).filter(([, n]) => n > 1).map(([q, n]) => `${n}x ${q.slice(0, 160)}`),
    liveLines: one.lines.length, lines: one.lines, wouldChange: one.changes,
    ...(STAY ? { whileStaying: one.later.map((x) => x.what) } : {}),
  };
}
await browser.close();
console.log(JSON.stringify({ label, who: WHO, device: FRESH ? 'new' : 'known', tripMs: TRIP, ...out }, null, 1));
