// What a person sees when a long Page is opened straight from its address, on a phone (390 by 844, CPU slowed 4 times): when the
// first entry is painted, when the page stops changing, and how long its scripts block. Against a production build:
//   node scripts/test-site.mjs 3202
//   PERF_URL=http://localhost:3202 node scripts/perf-first-entry.mjs [label]
// PERF_URL may name two sites with a comma (the build before, the build after): they take turns, so the computer's mood is shared.
import { chromium } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const SITES = (process.env.PERF_URL ?? 'http://localhost:3202').split(',');
for (const s of SITES) onlyLocal(s, 'This speed check');
const RUNS = Number(process.env.PERF_RUNS ?? 5), NET = process.env.PERF_NET !== 'off';
const PAGES = (process.env.PERF_PAGES ?? 'g/fortunes-weave/items,g/made-up-creatures/creatures').split(',');

const probe = () => {
  window.__p = { first: 0, last: 0, lt: [], cls: 0, lcp: 0 };
  // The frame after an entry is in the page and has a size is the one it's painted in.
  const look = () => {
    const el = [...document.querySelectorAll('[data-entry]')].find((e) => { const r = e.getBoundingClientRect(); return r.height > 8 && r.width > 8 && r.top < innerHeight; });
    if (el) requestAnimationFrame(() => { window.__p.first = performance.now(); }); else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
  new MutationObserver(() => { window.__p.last = performance.now(); }).observe(document, { subtree: true, childList: true, characterData: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__p.lt.push(e.duration); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__p.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
};
const mid = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const got = {};
for (let run = 0; run <= RUNS; run++) for (const path of PAGES) for (const site of run % 2 ? SITES : [...SITES].reverse()) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(probe);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // A phone on a good 4G line, so what the page weighs counts too.
  if (NET) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 1.25e6, uploadThroughput: 6e5 }); }
  await page.goto(`${site}/${path}`, { waitUntil: 'load', timeout: 60_000 });
  await page.waitForFunction(() => window.__p.first && performance.now() - window.__p.last > 1500, null, { timeout: 60_000 });
  const r = await page.evaluate(() => ({ first: window.__p.first, still: window.__p.last, long: window.__p.lt.reduce((n, d) => n + d, 0), longest: Math.max(0, ...window.__p.lt), shift: window.__p.cls }));
  await ctx.close();
  // The first round only warms the server.
  if (run) (got[`${site} ${path}`] ??= []).push(r);
}
await browser.close();
for (const [k, rs] of Object.entries(got).sort(([a], [b]) => a.split(' ')[1].localeCompare(b.split(' ')[1]) || a.localeCompare(b))) {
  const m = (f) => Math.round(mid(rs.map((r) => r[f])));
  console.log(`${process.argv[2] ?? ''} ${k}: first entry ${m('first')} ms (${rs.map((r) => Math.round(r.first)).join(' ')}), still at ${m('still')} ms (${rs.map((r) => Math.round(r.still)).join(' ')}), long tasks ${m('long')} ms, longest ${m('longest')} ms, shift ${mid(rs.map((r) => r.shift)).toFixed(3)}`);
}
