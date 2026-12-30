// Forum home speed check (Build 62): how long until its lists are on screen, on a phone profile (Pixel 7, CPU 4x slower) with the seed
// in view and a signed-in player's own chats. Prints one JSON summary (medians and the slowest, ms).
//   node scripts/test-site.mjs 3202, then: PERF_URL=http://localhost:3202 node scripts/perf-forums.mjs      (PERF_RUNS=<n>, PERF_NET=1: a 4G line too)
//   cold: its address opened in a fresh browser; tab: from a tap on a game's Forum tab. frame: the page itself, busy: Busy now, forums: the forums
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3202', RUNS = Number(process.env.PERF_RUNS ?? 7), GAME = '/g/fortunes-weave';
onlyLocal(BASE, 'This speed check');
const env = readFileSync('.env.local', 'utf8'), real = /^NEXT_PUBLIC_SUPABASE_URL=(\S+)/m.exec(env)[1], secret = /^SUPABASE_SECRET_KEY=(\S+)/m.exec(env)[1];
onlyLocal(real, 'This speed check');
const asks = `http://localhost:${Number(new URL(BASE).port) + 1000}`;
const WANT = { frame: '[data-forums-home] [data-topics]', busy: '[data-forums-home] [data-busy-chat], [data-forums-home] [data-starter]', forums: '[data-forums-home] [data-forum-row]' };
const mid = (l) => { const s = [...l].sort((a, b) => a - b); return { median: Math.round(s[Math.floor(s.length / 2)]), slowest: Math.round(s.at(-1)) }; };
/** When each is first on screen, by the page's clock, checked every frame. */
const watch = (page, from) => page.evaluate(([want, t0]) => new Promise((ok) => {
  const at = {}, look = () => {
    for (const [k, s] of Object.entries(want)) if (!(k in at) && [...document.querySelectorAll(s)].some((e) => e.offsetParent)) at[k] = performance.now() - t0;
    if (Object.keys(at).length === Object.keys(want).length || performance.now() - t0 > 15000) ok(at); else requestAnimationFrame(look);
  };
  look();
}), [WANT, from]);

const browser = await chromium.launch({ channel: 'chrome' }), got = { cold: [], tab: [] };
for (let i = 0; i < RUNS; i++) for (const way of ['cold', 'tab']) {
  const context = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  // The seed shows to this check only, as in e2e/seeded.ts.
  await context.route(new RegExp(`^${asks}/rest/v1/(chat_messages|profiles)\\?`), async (route) => {
    const h = route.request().headers();
    const r = await fetch(route.request().url().replace(asks, real).replace(/([?&])apikey=[^&]*&?/, '$1'), { headers: { apikey: secret, accept: h.accept ?? '*/*', ...(h.range && { range: h.range }) } });
    await route.fulfill({ status: r.status, body: await r.text(), headers: { 'content-type': r.headers.get('content-type') ?? 'application/json', 'access-control-allow-origin': '*' } }).catch(() => {});
  });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  if (process.env.PERF_NET) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 1.5e6, uploadThroughput: 750e3 }); }
  if (way === 'cold') { await page.goto(`${BASE}${GAME}/forums`, { waitUntil: 'commit' }); got.cold.push(await watch(page, 0)); }
  else {
    await page.goto(`${BASE}${GAME}/units`);
    await page.waitForTimeout(3500);
    const from = await page.evaluate(() => { const t = performance.now(); document.querySelector('.app-tabs > li:not(.app-tab-copy) [data-forum-tab]').click(); return t; });
    got.tab.push(await watch(page, from));
  }
  await context.close();
}
await browser.close();
console.log(JSON.stringify(Object.fromEntries(Object.entries(got).map(([way, l]) => [way, Object.fromEntries(Object.keys(WANT).map((k) => [k, mid(l.map((x) => x[k] ?? Infinity))]))])), null, 1));
