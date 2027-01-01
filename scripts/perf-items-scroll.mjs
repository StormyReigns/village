// Items scroll check (docs/blocks/items.md, the 2026-12-13 redesign): Matt asked that the pinned section headers
// never make scrolling choppy on a phone, with a long section (Gift, 108) and the weapons. On the phone profile
// perf-phone.mjs uses (Pixel 7 screen, CPU slowed 4x), against a production build, it flicks down the whole Items
// Page and back up with real scroll gestures, and counts dropped frames, long tasks (over 50ms), React redraws and
// layout shift while scrolling. Then it jumps by the chip row and checks the section lands under it.
//   node scripts/test-site.mjs 3202        (a real build on saved answers: it asks the live database nothing)
//   PERF_URL=http://localhost:3202 node scripts/perf-items-scroll.mjs [label]
// Another Page: PERF_PAGE=made-up-cast/crafts PERF_JUMPS=0 in front (275 recipes: start the test site with TEST_CRAFTS=275).
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3100';
onlyLocal(BASE, 'This speed check');
const label = process.argv[2] ?? 'run';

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

const dropped = (frames) => {
  let d = 0, worst = 0;
  for (let i = 1; i < frames.length; i++) { const g = frames[i] - frames[i - 1]; worst = Math.max(worst, g); if (g > 16.7 * 1.5) d += Math.round(g / 16.7) - 1; }
  return { dropped: d, worst: Math.round(worst), frames: frames.length };
};

const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
await ctx.addInitScript(probe);
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await page.goto(`${BASE}/g/${process.env.PERF_PAGE ?? 'fortunes-weave/items'}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

const height = await page.evaluate(() => document.scrollingElement.scrollHeight);
const mark = () => page.evaluate(() => ({ t: performance.now(), commits: window.__commits, shifts: window.__shifts, y: Math.round(window.scrollY) }));
const result = {};
for (const dir of ['down', 'up']) {
  const a = await mark();
  // Thumb flicks (CDP touch events, as perf-phone.mjs drags trays): 450px each, quick, until the end of the page.
  for (let i = 0; i < 60; i++) {
    const y0 = dir === 'down' ? 650 : 200, dy = dir === 'down' ? -450 : 450;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: y0 }] });
    for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: y0 + (dy * k) / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(120);
    const at = await page.evaluate(() => ({ y: window.scrollY, max: document.scrollingElement.scrollHeight - innerHeight }));
    if (dir === 'down' ? at.y >= at.max - 2 : at.y <= 2) break;
  }
  await page.waitForTimeout(300);
  const b = await mark();
  const r = await page.evaluate(({ t0, t1 }) => ({
    frames: window.__frames.filter((t) => t >= t0 && t <= t1),
    long: window.__lt.filter((x) => x.start >= t0 && x.start <= t1).map((x) => Math.round(x.dur)),
  }), { t0: a.t, t1: b.t });
  result[dir] = { ...dropped(r.frames), longTasks: r.long.length, longestTask: Math.max(0, ...r.long), scrolled: `${a.y} to ${b.y}`, redraws: b.commits - a.commits, shift: +(b.shifts - a.shifts).toFixed(3), seconds: +((b.t - a.t) / 1000).toFixed(1) };
}

// The chip row: tap one, and the section's top should sit just under it. PERF_JUMPS=0 skips it (an older build).
if (process.env.PERF_JUMPS !== '0') {
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
await page.waitForTimeout(500);
const jumps = [];
for (const [block, name] of [['items', 'Gift'], ['weapons-and-magic', 'Bow'], ['items', 'Material'], ['weapons-and-magic', 'Sword']]) {
  const chip = page.locator(`#${block} [data-chips] button`, { hasText: name }).first();
  await chip.tap();
  await page.waitForTimeout(1200);
  jumps.push(await page.evaluate(({ block, name }) => {
    const root = document.querySelector(`#${block} .items-block`);
    const top = parseFloat(getComputedStyle(root).getPropertyValue('--items-top'));
    const chips = root.querySelector('[data-chips]').offsetHeight;
    const sec = root.querySelector(`[data-mark="${name}"]`).getBoundingClientRect().top;
    return { name, off: Math.round(sec - (top + chips - 1)), current: root.querySelector('[aria-current="true"]')?.textContent };
  }, { block, name }));
}
result.jumps = jumps;
}
console.log(JSON.stringify({ label, height, ...result }, null, 1));
await browser.close();
