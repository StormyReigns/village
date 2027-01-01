// My play's speed on a mid-range phone profile (Pixel 7 screen, CPU slowed 4x; PERF_CPU=1 for full speed), against a production build:
//   node scripts/test-site.mjs 3202
//   PERF_URL=http://localhost:3202 node scripts/perf-my-play.mjs [label]
// Times a hold on an item (finger down to the menu), "Use with…" (tap to the first names), a pick (tap to its tick), and the Party Page
// with four members: address to the last member on screen, the long tasks and the layout shift of its first four seconds.
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3100', RUNS = Number(process.env.PERF_RUNS ?? 7), CPU = Number(process.env.PERF_CPU ?? 4);
onlyLocal(BASE, 'This speed check');
const G = 'fortunes-weave', middle = (a) => Math.round([...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] * 1000) / 1000;
const party = ['anna', 'benditz', 'fianna', 'eshmel'];

const browser = await chromium.launch({ channel: process.env.PERF_BROWSER ?? 'chrome', headless: true });
const out = {}, add = (k, v) => (out[k] ??= []).push(v);
for (let i = 0; i < RUNS; i++) {
  const context = await browser.newContext({ ...devices['Pixel 7'], baseURL: BASE, serviceWorkers: 'block' });
  await context.addInitScript(([g, ids]) => {
    const done = { shown: 2, done: true };
    for (const [k, v] of Object.entries({ 'village:hints': { 'my-play': done, 'entry-chat': done, 'chat-bubble': done }, [`village:${g}:prefs`]: { route: 'theodora', spoilers: false }, [`village:${g}:plan:your-party`]: { theodora: { party: ids, at: 1 } } })) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v));
    window.__long = 0; window.__shift = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long += e.duration; }).observe({ type: 'longtask', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: 'layout-shift', buffered: true });
    // The moment something first shows, a frame after it's in the page.
    window.__when = (sel) => new Promise((ok, no) => { setTimeout(() => no(new Error(`Not on screen after 15 seconds: ${sel}`)), 15_000); const look = () => { const el = document.querySelector(sel); if (el && el.getClientRects().length) requestAnimationFrame(() => ok(performance.now())); else requestAnimationFrame(look); }; look(); });
    window.__named = (name) => new Promise((ok) => { const look = () => { const el = [...document.querySelectorAll('main li *')].find((x) => x.childElementCount === 0 && x.textContent === name && x.getClientRects().length); requestAnimationFrame(el ? () => ok(performance.now()) : look); }; look(); });
    for (const t of ['touchstart', 'click']) document.addEventListener(t, () => { window[`__${t}`] = performance.now(); }, true);
  }, [G, party]);
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });

  await page.goto(`/g/${G}/party`);
  add('partyShown', await page.evaluate(() => window.__named('Eshmel')));
  await page.waitForTimeout(4000);
  add('partyLong', await page.evaluate(() => window.__long));
  add('partyShift', await page.evaluate(() => window.__shift));

  await page.goto(`/g/${G}/items`);
  await page.waitForTimeout(3000);
  const row = page.locator('.items-block [data-entry^="weapons-and-magic."]:visible').first();
  // Twice: a jump this long has the sections it passes drawn, which can move the row.
  for (let n = 0; n < 2; n++) { await row.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(600); }
  const b = await row.boundingBox(), menu = page.evaluate(() => window.__when('[data-play-menu]'));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 24, y: b.y + 20 }] });
  const at = await menu;
  add('holdToMenu', at - await page.evaluate(() => window.__touchstart));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800);
  const use = page.locator('[data-play-menu]').getByRole('button', { name: /^Use with/ });
  if (await use.count()) {
    const names = page.evaluate(() => window.__when('[data-use-with] [role="switch"]'));
    await use.tap();
    const shown = await names;
    add('tapToNames', shown - await page.evaluate(() => window.__click));
    await page.waitForTimeout(800);
    const ticked = page.evaluate(() => window.__when('[data-use-with] [role="switch"][aria-checked="true"]'));
    await page.locator('[data-use-with] [role="switch"]').first().tap();
    const t = await ticked;
    add('tapToTick', t - await page.evaluate(() => window.__click));
  }
  await context.close();
}
await browser.close();
console.log(JSON.stringify({ label: process.argv[2] ?? 'run', cpu: CPU, runs: RUNS, ...Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { middle: middle(v), worst: Math.round(Math.max(...v) * 1000) / 1000 }])) }));
