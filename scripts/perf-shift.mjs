// What moves after a page shows: its layout shift (under 0.1 is good, over 0.25 poor), and which part was pushed, on a phone profile (Pixel 7,
// CPU 4x slower) and a computer, with every answer from the database held back as long as a phone's network would. Prints one JSON summary.
//   node scripts/test-site.mjs 3202, then: PERF_URL=http://localhost:3202 node scripts/perf-shift.mjs [label]
//   PERF_ONLY=home       only the pages with that in their address; PERF_AS=new|back|route|fennel only that visitor; PERF_WIDE=1 a computer
//   PERF_PAGES=g/a-game/items,forums  other pages than its own; PERF_NET=1 a slow phone network for the page's files too
//   PERF_TRIP=150        ms before each answer; PERF_RUNS=3; PERF_AGAIN=1 the second visit; PERF_MOVED=1 also says what moved, from where to where
// `new` has never been here, `back` has (things opened, another game looked at), `route` has picked one too, and the rest are made-up villagers, signed in
// (scripts/local/fill.ts). Reads go to the database on this PC; anything that would change it is answered here and never sent.
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { READS } from './test-db.mjs';

const STAY = Number(process.env.PERF_STAY ?? 9000), BASE = process.env.PERF_URL ?? 'http://localhost:3202', label = process.argv[2] ?? 'run';
const RUNS = Number(process.env.PERF_RUNS ?? 3), TRIP = Number(process.env.PERF_TRIP ?? 150), WIDE = Boolean(process.env.PERF_WIDE);
onlyLocal(BASE, 'This speed check');
const env = readFileSync('.env.local', 'utf8');
const real = /^NEXT_PUBLIC_SUPABASE_URL=(\S+)/m.exec(env)[1], secret = /^SUPABASE_SECRET_KEY=(\S+)/m.exec(env)[1], key = /^NEXT_PUBLIC_SUPABASE_(?:PUBLISHABLE|ANON)_KEY=(\S+)/m.exec(env)[1];
onlyLocal(real, 'This speed check');
/** Where a built copy asks (scripts/test-site.mjs); `npm run dev` asks the database itself. */
const asks = [`http://localhost:${Number(new URL(BASE).port) + 1000}`, real];
const MINE = new Set([...READS, 'my_chat_counts', 'my_chats', 'can_pin', 'my_concerns', 'staff_concerns', 'staff_reports', 'staff_bans']);

/** A real sign-in to the database on this PC, as the emailed link gives one. */
async function signIn(who) {
  const post = async (path, k, body) => {
    const r = await fetch(`${real}/auth/v1/${path}`, { method: 'POST', headers: { apikey: k, authorization: `Bearer ${k}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  };
  const link = await post('admin/generate_link', secret, { type: 'magiclink', email: `${who}@example.com` });
  return post('verify', key, { type: 'magiclink', token_hash: link.hashed_token ?? link.properties?.hashed_token });
}
/** The session as the site's own client keeps it in cookies, in pieces when it's long. */
const cookies = (session) => asks.flatMap((at) => {
  const name = `sb-${new URL(at).hostname.split('.')[0]}-auth-token`, value = 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url');
  return encodeURIComponent(value).length <= 3180 ? [{ name, value, url: BASE }] : value.match(/.{1,3180}/g).map((part, i) => ({ name: `${name}.${i}`, value: part, url: BASE }));
});

const PAGES = process.env.PERF_PAGES?.split(',').map((p) => '/' + p) ?? ['/g/fortunes-weave', '/g/ocarina-of-time', '/forums', '/g/fortunes-weave/forums', '/g/fortunes-weave/forum', '/g/ocarina-of-time/forum', '/forum', '/g/fortunes-weave/items', '/g/fortunes-weave/units', '/g/ocarina-of-time/items', '/g/fortunes-weave/items/silver-shield', '/g/fortunes-weave/units/alexandra'];
const WHO = ['new', 'back', 'route', 'fennel', 'juniper', 'thistle'];
const only = (list, by) => (by ? list.filter((x) => (by === 'home' ? /^\/g\/[^/]+$/.test(x) : x.includes(by))) : list);

// Every shift nobody's tap caused, with the parts that moved.
const watch = () => {
  window.__moved = [];
  const name = (n) => { const e = n?.nodeType === 1 ? n : n?.parentElement; if (!e) return 'gone'; const s = e.closest('section, [aria-label]'); return `${e.tagName.toLowerCase()} "${(e.textContent ?? '').trim().slice(0, 28)}" in ${s?.getAttribute('aria-label') ?? s?.getAttribute('aria-labelledby') ?? '-'}`; };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__moved.push({ by: e.value, at: Math.round(e.startTime), what: e.sources.map((s) => `${name(s.node)}: ${Math.round(s.previousRect.y)}+${Math.round(s.previousRect.height)} > ${Math.round(s.currentRect.y)}+${Math.round(s.currentRect.height)}`) }); }).observe({ type: 'layout-shift', buffered: true });
};

async function open(browser, session, who, path) {
  const context = await browser.newContext({ ...(WIDE ? { viewport: { width: 1440, height: 900 } } : devices['Pixel 7']), serviceWorkers: 'block' });
  if (session) await context.addCookies(cookies(session));
  for (const at of new Set(asks)) await context.route(`${at}/**`, async (route) => {
    const r = route.request(), u = new URL(r.url()), what = u.pathname.replace(/^\/(rest|auth)\/v1\//, (_, p) => (p === 'auth' ? 'auth/' : ''));
    if (!/^\/(rest|auth)\/v1\//.test(u.pathname)) return route.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'content-range' };
    const reads = ['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || MINE.has(what.replace('rpc/', ''));
    try {
      await new Promise((ok) => setTimeout(ok, TRIP));
      if (!reads) return await route.fulfill({ status: what === 'auth/user' ? 200 : 204, headers: { ...cors, 'content-type': 'application/json' }, body: what === 'auth/user' ? JSON.stringify(session?.user ?? {}) : '' });
      const h = r.headers(), early = u.searchParams.get('apikey'), headers = { apikey: key, authorization: early || !session ? `Bearer ${key}` : `Bearer ${session.access_token}` };
      for (const k of ['accept', 'accept-profile', 'content-profile', 'content-type', 'prefer', 'range', 'range-unit']) if (h[k]) headers[k] = h[k];
      u.searchParams.delete('apikey');
      const got = await fetch(real + u.pathname + u.search, { method: r.method(), headers, body: r.method() === 'POST' ? r.postData() : undefined });
      await route.fulfill({ status: got.status, body: await got.text(), headers: { ...cors, 'content-type': got.headers.get('content-type') ?? 'application/json', 'content-range': got.headers.get('content-range') ?? '' } });
    } catch { /* the page closed */ }
  });
  await context.routeWebSocket(/\/realtime\//, () => {});
  const page = await context.newPage();
  if (who !== 'new') await page.addInitScript((route) => {
    const keep = (k, v) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); };
    for (const g of ['fortunes-weave', 'ocarina-of-time']) {
      keep(`village:${g}:recent`, ['Alexandra', 'Eshmel', 'Sirocco'].map((name) => ({ name, href: `/g/${g}/units?e=${name}`, where: 'Units' })));
      keep(`village:${g}:prefs`, { route, spoilers: false });
    }
    keep('village:recent-games', ['ocarina-of-time']);
  }, who === 'route' ? 'theodora' : 'all');
  const phone = await context.newCDPSession(page);
  if (!WIDE) await phone.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  if (process.env.PERF_NET) await phone.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Number(process.env.PERF_NET) > 1 ? Number(process.env.PERF_NET) * 125_000 : 200_000, uploadThroughput: 93_750 });
  await page.addInitScript(watch);
  // Someone new with no chats: they signed in on another page first, as people do.
  if (who === 'thistle') { await page.goto(`${BASE}/g/fortunes-weave`, { waitUntil: 'load' }); await page.waitForFunction(() => localStorage.getItem('village:yours-none'), null, { timeout: 30_000 }); }
  if (process.env.PERF_AGAIN) { await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(STAY); }
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(STAY);
  const moved = await page.evaluate(() => window.__moved);
  if (process.env.PERF_SHOT) await page.screenshot({ path: `${process.env.PERF_SHOT}/${label}-${who}${path.replaceAll('/', '_')}.png` });
  await context.close();
  return moved;
}

const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' }), out = {};
for (const who of only(WHO, process.env.PERF_AS)) {
  const session = ['new', 'back', 'route'].includes(who) ? null : await signIn(who);
  for (const path of only(PAGES, process.env.PERF_ONLY)) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await open(browser, session, who, path));
    const sums = runs.map((r) => r.reduce((n, m) => n + m.by, 0)), worst = runs[sums.indexOf(Math.max(...sums))];
    (out[path] ??= {})[who] = { shift: sums.map((n) => Number(n.toFixed(3))), ...(process.env.PERF_MOVED && { moved: worst.filter((m) => m.by > 0.002).map((m) => ({ ...m, by: Number(m.by.toFixed(3)) })) }) };
  }
}
await browser.close();
console.log(JSON.stringify({ label, wide: WIDE, trip: TRIP, ...out }, null, 1));
