// Long list check (Build 72, docs/blocks/characters.md, "A long cast"): how smoothly the 394 made-up creatures of /lab/long-list
// scroll, as a grid and as a List, on the phone profile the other checks use (Pixel 7 screen, CPU slowed 4x), with thumb flicks to
// the end of the list. The sample's drawings are handed over as 256 px WebPs, what the site makes of a real picture (a vector is
// drawn afresh for every tile, which no game's art is; PERF_VECTORS=1 leaves them so). Three runs of each, taken in turn so a busy moment slows both alike; prints the medians.
//   node scripts/test-site.mjs 3205        (a real build on saved answers)
//   PERF_URL=http://localhost:3205 node scripts/perf-long-list.mjs
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { LOOK_MS, loud } from './local/must.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3205', RUNS = Number(process.env.PERF_RUNS ?? 3);
onlyLocal(BASE, 'This speed check');
const { step, must } = loud('perf-long-list', 120_000), TILE = '[data-whole] img';
/** Opens the sample and waits for its list: not for a quiet network, which the page doesn't promise. */
async function open(page, path) {
  step(`opening ${path}`);
  page.setDefaultTimeout(LOOK_MS);
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForFunction((s) => document.querySelectorAll(s).length > 10, TILE).catch(() => must(false, `the sample's creatures at ${path}, ${TILE}`));
  await page.waitForTimeout(1500);
}
const VIEWS = { grid: '/lab/long-list?view=grid', list: '/lab/long-list?view=list' };

const probe = () => {
  window.__frames = []; window.__lt = []; window.__shift = 0;
  const tick = (t) => { window.__frames.push(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: 'longtask' });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: 'layout-shift' });
};
const median = (all) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)];

const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
/** The sample's drawings as WebPs, made once by the browser itself. */
const webps = new Map();
if (!process.env.PERF_VECTORS) {
  const page = await browser.newPage();
  await open(page, '/lab/long-list');
  const made = await page.evaluate(async () => {
    const all = [...new Set([...document.querySelectorAll('[data-whole] img')].map((i) => new URL(i.src).pathname).filter((x) => x.endsWith('.svg')))];
    return Promise.all(all.map(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(img, 0, 0, 256, 256);
      return [src, c.toDataURL('image/webp', 0.75).split(',')[1]];
    }));
  });
  must(made.length > 0, 'the sample\'s drawings (.svg) to make pictures of');
  for (const [src, data] of made) webps.set(src, Buffer.from(data, 'base64'));
  await page.close();
}
async function run(path) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await ctx.addInitScript(probe);
  if (webps.size) await ctx.route('**/reactions/*.svg*', (r) => { const body = webps.get(new URL(r.request().url()).pathname); return body ? r.fulfill({ body, contentType: 'image/webp' }) : r.continue(); });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await open(page, path);
  step(`flicking down ${path}`);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__frames.length = 0; window.__lt.length = 0; window.__shift = 0; });
  let flicks = 0, end = false;
  for (; flicks < 60; flicks++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 700 }] });
    for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: 700 - (450 * k) / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(120);
    if (await page.evaluate(() => window.scrollY >= document.scrollingElement.scrollHeight - innerHeight - 2)) { end = true; break; }
  }
  must(end, `the end of the list after ${flicks} flicks at ${path}`);
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ f: window.__frames, lt: window.__lt, shift: window.__shift }));
  await ctx.close();
  let dropped = 0, worst = 0;
  for (let i = 1; i < r.f.length; i++) { const g = r.f[i] - r.f[i - 1]; worst = Math.max(worst, g); if (g > 16.7 * 1.5) dropped += Math.round(g / 16.7) - 1; }
  return { frames: r.f.length, dropped, share: +((100 * dropped) / (r.f.length + dropped)).toFixed(1), worst: Math.round(worst), longTasks: r.lt.length, shift: +r.shift.toFixed(3), flicks: flicks + 1 };
}
const all = { grid: [], list: [] };
for (let i = 0; i < RUNS; i++) for (const v of i % 2 ? ['list', 'grid'] : ['grid', 'list']) all[v].push(await run(VIEWS[v]));
await browser.close();
for (const v of ['grid', 'list']) console.log(v, JSON.stringify({ runs: all[v], median: Object.fromEntries(Object.keys(all[v][0]).map((k) => [k, median(all[v].map((r) => r[k]))])) }));
