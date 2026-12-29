// Pictures speed check (Build 53): how fast a page with pictures opens on a mid-range phone (Pixel 7 screen, CPU slowed
// 4x, a 10 Mbps line with 60ms each way), against production builds. Prints one JSON summary per site.
//   node scripts/test-site.mjs 3202        (a real build, with the made-up gallery of scripts/test-gallery.mjs)
//   node scripts/perf-pictures.mjs before=http://localhost:3204/g/made-up-gallery/guides?e=howto.cross-the-tower after=http://localhost:3202/...
// Several addresses are opened in turn, a fresh phone each time, so a busy moment on this computer slows them alike.
// The first opening of each isn't counted: the site makes its shrunk pictures then, once, and keeps them.
//   content:  the page's words on screen
//   largest:  the biggest thing on the first screen drawn (LCP)
//   pictures: every picture on the page loaded, scrolling down it
//   kb:       what the pictures weighed; shift: how much things jumped (CLS)
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const RUNS = Number(process.env.PERF_RUNS ?? 7);
const sites = process.argv.slice(2).map((a) => { const at = a.indexOf('='); return { name: a.slice(0, at), url: a.slice(at + 1), runs: [] }; });
if (!sites.length) { console.error('Usage: node scripts/perf-pictures.mjs name=http://localhost:3202/g/…'); process.exit(1); }
for (const s of sites) onlyLocal(s.url, 'This speed check');

const probe = () => {
  window.__lcp = 0; window.__shift = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: 'layout-shift', buffered: true });
};

const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
async function open(url) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await ctx.addInitScript(probe);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  let bytes = 0;
  await cdp.send('Network.enable');
  const images = new Set();
  cdp.on('Network.responseReceived', (e) => { if (e.type === 'Image' && /guide-pictures/.test(e.response.url)) images.add(e.requestId); });
  cdp.on('Network.loadingFinished', (e) => { if (images.has(e.requestId)) bytes += e.encodedDataLength; });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 10e6 / 8, uploadThroughput: 5e6 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForSelector('article h3, [role="dialog"] h2, [role="dialog"] h3', { timeout: 30_000 });
  const content = await page.evaluate(() => performance.now());
  // The first screen settled: its pictures in.
  const loaded = (all) => page.waitForFunction((all) => {
    const list = [...document.querySelectorAll('img[src*="guide-pictures"]')].filter((i) => all || i.getBoundingClientRect().top < innerHeight);
    return list.length > 0 && list.every((i) => i.complete && i.naturalWidth > 0);
  }, all, { timeout: 30_000, polling: 50 });
  await loaded(false).catch(() => {});
  await page.waitForTimeout(500);
  const { largest, shift } = await page.evaluate(() => ({ largest: window.__lcp, shift: window.__shift }));
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 700); await page.waitForTimeout(60); }
  await loaded(true);
  const pictures = await page.evaluate(() => Math.max(...performance.getEntriesByType('resource').filter((e) => /guide-pictures/.test(e.name)).map((e) => e.responseEnd)));
  await ctx.close();
  return { content, largest, pictures, kb: bytes / 1024, shift };
}

for (let run = 0; run <= RUNS; run++) for (const s of sites) { const r = await open(s.url); if (run) s.runs.push(r); }
await browser.close();
const middle = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
for (const s of sites) {
  const of = (k, digits = 0) => +middle(s.runs.map((r) => r[k])).toFixed(digits);
  console.log(JSON.stringify({ site: s.name, runs: RUNS, content: of('content'), largest: of('largest'), pictures: of('pictures'), kb: of('kb'), shift: of('shift', 3) }));
}
