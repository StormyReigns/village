// Phone speed check: page jumps and tray drags on a mid-range phone profile (Pixel 7 screen, CPU
// slowed 4x), against a production build. Prints one JSON summary.
//   node scripts/test-site.mjs 3202        (a real build on saved answers: it asks the live database nothing)
//   PERF_URL=http://localhost:3202 node scripts/perf-phone.mjs [label]
// Measures, per page jump: time from tap to the new Page's content on screen, long tasks (over
// 50ms) and dropped frames in the 1.5s after; per tray drag: the delay from the finger moving to
// the tray moving, dropped frames and React redraws during the drag. The tray is also grabbed
// while the page is still gliding from a flick, as on a phone.
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3100';
onlyLocal(BASE, 'This speed check');
const RUNS = Number(process.env.PERF_RUNS ?? 3);
const label = process.argv[2] ?? 'run';
const GAME = '/g/fortunes-weave';

// Counts React commits (redraws) through the hook React DevTools uses, and keeps every frame's
// time and every long task, from the first byte of each page.
const probe = () => {
  window.__commits = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, isDisabled: false, renderers: new Map(),
    inject() { return 1; }, checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot() { window.__commits++; },
  };
  window.__frames = [];
  const tick = (t) => { window.__frames.push(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.__lt = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push({ start: e.startTime, dur: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  window.__shifts = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shifts += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch {}
};

// Frames missed between t0 and t1: a gap of n frame-times counts n-1 dropped.
const droppedIn = (frames, t0, t1) => {
  let dropped = 0, worst = 0;
  const f = frames.filter((t) => t >= t0 && t <= t1);
  for (let i = 1; i < f.length; i++) {
    const gap = f[i] - f[i - 1];
    worst = Math.max(worst, gap);
    if (gap > 16.7 * 1.5) dropped += Math.round(gap / 16.7) - 1;
  }
  return { dropped, worst: Math.round(worst), frames: f.length };
};

async function newPhone(browser) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await ctx.addInitScript(probe);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return { ctx, page, cdp };
}

/** Taps a link (as a finger would, through the page) and waits until the new Page is drawn. */
async function jump(page, href, ready) {
  const r = await page.evaluate(async ({ href, ready }) => {
    const el = [...document.querySelectorAll(`a[href="${href}"]`)].find((a) => a.getClientRects().length && getComputedStyle(a).visibility !== 'hidden');
    if (!el) return { error: 'no link ' + href };
    el.scrollIntoView({ block: 'center', inline: 'center' });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const c0 = window.__commits, s0 = window.__shifts;
    const t0 = performance.now();
    el.click();
    const done = await new Promise((res) => {
      const stop = t0 + 15000;
      const tick = () => {
        const h = document.querySelector(ready.sel);
        const ok = location.pathname === href && h && (!ready.text || h.textContent.includes(ready.text)) && !document.querySelector('main .animate-pulse, main [data-page-place]');
        if (ok) res(performance.now()); else if (performance.now() > stop) res(null); else requestAnimationFrame(tick);
      };
      tick();
    });
    if (done == null) return { error: 'timed out ' + href };
    await new Promise((r) => setTimeout(r, 1500));
    const lt = window.__lt.filter((e) => e.start >= t0 - 1 && e.start <= done + 1500);
    return { t0, done, ms: Math.round(done - t0), commits: window.__commits - c0, longTasks: lt.length, longestTask: Math.round(Math.max(0, ...lt.map((e) => e.dur))), blocking: Math.round(lt.reduce((n, e) => n + Math.max(0, e.dur - 50), 0)), shift: +(window.__shifts - s0).toFixed(3) };
  }, { href, ready });
  if (r.error) return r;
  const frames = await page.evaluate(() => window.__frames);
  return { ...r, ...droppedIn(frames, r.t0, r.done + 1500) };
}

const ROUTE = [
  { name: 'Home → game', href: GAME, ready: { sel: 'main h1, main h2' } },
  { name: 'game → Units', href: `${GAME}/units`, ready: { sel: 'main h1', text: 'Units' } },
  { name: 'Units → Classes', href: `${GAME}/classes`, ready: { sel: 'main h1', text: 'Classes' } },
  { name: 'Classes → Items', href: `${GAME}/items`, ready: { sel: 'main h1', text: 'Items' } },
  { name: 'Items → World', href: `${GAME}/world`, ready: { sel: 'main h1', text: 'World' } },
  { name: 'World → game', href: GAME, ready: { sel: 'main h1, main h2' } },
  // Second time round: pages already visited.
  { name: 'again: game → Units', href: `${GAME}/units`, ready: { sel: 'main h1', text: 'Units' } },
  { name: 'again: Units → Classes', href: `${GAME}/classes`, ready: { sel: 'main h1', text: 'Classes' } },
  { name: 'again: Classes → Items', href: `${GAME}/items`, ready: { sel: 'main h1', text: 'Items' } },
];

async function navRun(browser) {
  const { ctx, page } = await newPhone(browser);
  const t = Date.now();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  const loadMs = Date.now() - t;
  await page.waitForTimeout(2500); // prefetches and hydration settle, as a person reads the page
  const out = [];
  for (const step of ROUTE) {
    out.push({ name: step.name, ...(await jump(page, step.href, step.ready)) });
    await page.waitForTimeout(800);
  }
  await ctx.close();
  return { loadMs, steps: out };
}

/**
 * Drags a tray handle with a finger (CDP touch events), optionally right after a flick so the page
 * is still gliding. Returns how long the tray took to follow, frames dropped and React redraws.
 */
async function drag(page, cdp, { handle, moving, dy, steps = 16, flick = false }) {
  const box = await page.locator(handle).first().boundingBox();
  if (!box) return { error: 'no handle ' + handle };
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.evaluate(({ moving }) => {
    window.__drag = { moves: [], tops: [], c0: window.__commits, armed: false };
    const el = () => document.querySelector(moving);
    const opts = { capture: true, passive: true };
    // Only the finger on the handle counts (not the flick before it).
    window.addEventListener('touchmove', (e) => { if (window.__drag.armed) window.__drag.moves.push(e.timeStamp); }, opts);
    // Chrome sends the finger's pointer moves before its first touchmove: whichever comes first counts.
    window.addEventListener('pointermove', (e) => { if (window.__drag.armed && e.pointerType === 'touch') window.__drag.moves.push(e.timeStamp); }, opts);
    window.addEventListener('touchstart', (e) => { if (window.__drag.armed) window.__drag.start = e.timeStamp; }, opts);
    // The tray's top edge every frame.
    const watch = (t) => { const m = el(); if (m) window.__drag.tops.push([t, m.getBoundingClientRect().top]); if (window.__drag && !window.__drag.stop) requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
  }, { moving });
  if (flick) {
    // A quick upward flick on the page, away from the tray, then the finger goes straight to the handle.
    const fx = x, fy = Math.max(160, y - 260);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fx, y: fy }] });
    for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: fx, y: fy - i * 30 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(60);
  }
  const scrollBefore = await page.evaluate(() => { window.__drag.armed = true; window.__drag.c0 = window.__commits; return window.scrollY; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (dy * i) / steps }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const d = window.__drag; d.stop = true;
    d.moves.sort((a, b) => a - b);
    const first = d.moves[0];
    const top0 = d.tops.find(([t]) => t <= first)?.[1] ?? d.tops[0]?.[1];
    // The first frame (after the finger started moving) where the tray's edge has moved.
    const followed = d.tops.find(([t, top]) => t >= first && Math.abs(top - top0) >= 1);
    const end = d.moves[d.moves.length - 1];
    return { first, end, delay: followed ? Math.round(followed[0] - first) : null, moved: followed ? Math.round(d.tops[d.tops.length - 1][1] - top0) : 0, commits: window.__commits - d.c0 };
  });
  const scrollAfter = await page.evaluate(() => window.scrollY);
  const frames = await page.evaluate(() => window.__frames);
  return { delay: r.delay, moved: r.moved, commits: r.commits, pageScrolledDuringDrag: Math.round(scrollAfter - scrollBefore), ...droppedIn(frames, r.first, r.end) };
}

async function trayRun(browser) {
  const res = {};
  // The tier list's tray (Units).
  {
    const { ctx, page, cdp } = await newPhone(browser);
    await page.goto(BASE + `${GAME}/units`, { waitUntil: 'load' });
    await page.waitForTimeout(2000);
    // "My list" holds the tray (Community is read-only).
    await page.locator('#unit-tiers').scrollIntoViewIfNeeded();
    await page.locator('#unit-tiers').getByRole('button', { name: 'My list' }).first().click();
    await page.waitForTimeout(1200);
    await page.evaluate(() => { const b = document.querySelector('[data-tier]:not([data-tier=""])'); b?.scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(1200);
    const handle = '[aria-label^="Tray size"]';
    const moving = '[data-tier=""] > div';
    if (await page.locator(handle).count()) {
      res.tierStill = await drag(page, cdp, { handle, moving, dy: -160 });
      await page.waitForTimeout(400);
      res.tierAfterFlick = await drag(page, cdp, { handle, moving, dy: 120, flick: true });
    } else res.tier = { error: 'no tier tray' };
    await ctx.close();
  }
  // The map's place tray (World).
  {
    const { ctx, page, cdp } = await newPhone(browser);
    await page.goto(BASE + `${GAME}/world`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    const pin = page.locator('[role="application"] button[data-map-ui][aria-pressed]').first();
    if (await pin.count()) {
      await pin.scrollIntoViewIfNeeded();
      await pin.click();
      await page.waitForTimeout(900);
      const handle = '[role="dialog"][data-capture] > div:first-child';
      const moving = '[role="dialog"][data-capture]';
      res.placeStill = await drag(page, cdp, { handle, moving, dy: -220 });
      await page.waitForTimeout(500);
      res.placeAfterFlick = await drag(page, cdp, { handle, moving, dy: 200, flick: true });
    } else res.place = { error: 'no pin' };
    await ctx.close();
  }
  return res;
}

const median = (xs) => { const s = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };

const browser = await chromium.launch({ channel: process.env.PERF_BROWSER ?? 'chrome', headless: true });
const navs = [], trays = [];
const only = process.env.PERF_ONLY; // 'trays' or 'navs' to run one half
for (let i = 0; i < RUNS; i++) { if (only !== 'trays') navs.push(await navRun(browser)); if (only !== 'navs') trays.push(await trayRun(browser)); }
await browser.close();

const steps = !navs.length ? [] : ROUTE.map((s, i) => {
  const all = navs.map((n) => n.steps[i]);
  const pick = (k) => median(all.map((x) => x[k]));
  return { name: s.name, ms: pick('ms'), longTasks: pick('longTasks'), longestTask: pick('longestTask'), blocking: pick('blocking'), dropped: pick('dropped'), commits: pick('commits'), shift: pick('shift'), errors: all.filter((x) => x.error).map((x) => x.error) };
});
const trayKeys = Object.keys(trays[0] ?? {});
const traySummary = Object.fromEntries(trayKeys.map((k) => {
  const all = trays.map((t) => t[k]);
  if (all[0]?.error) return [k, all[0]];
  const pick = (f) => median(all.map((x) => x[f]));
  return [k, { delay: pick('delay'), moved: pick('moved'), dropped: pick('dropped'), worstFrame: pick('worst'), commits: pick('commits'), pageScrolledDuringDrag: pick('pageScrolledDuringDrag'), raw: all.map((x) => x.delay) }];
}));
console.log(JSON.stringify({ label, base: BASE, runs: RUNS, firstLoadMs: !navs.length ? null : median(navs.map((n) => n.loadMs)), steps, trays: traySummary }, null, 1));
