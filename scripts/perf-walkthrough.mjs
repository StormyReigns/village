// Walkthrough speed check (Build 59): a 60-step walkthrough with 10 pictures and 5 videos on a mid-range phone (Pixel 7 screen,
// CPU slowed 4x, a 10 Mbps line with 60ms each way), against a production build of this PC's own.
//   node scripts/test-site.mjs 3202, then: node scripts/perf-walkthrough.mjs http://localhost:3202
//   open:   from its address to its steps on screen; tap: from a tap in the list of guides to the same
//   link:   from a step's address to that step on screen, in place
//   jump:   from a tap in the jump list to the step in place; back: from "Back to step 7" to the same
// Each is the middle and the slowest of several, in milliseconds. A first opening isn't counted: it warms the server.
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { WALKS, stepId } from './test-gallery.mjs';

const site = process.argv[2] ?? 'http://localhost:3202', RUNS = Number(process.env.PERF_RUNS ?? 7);
onlyLocal(site, 'This speed check');
const guide = `${site}/g/${WALKS}/guides`, open = `${guide}?e=howto.the-long-tower`;
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
/** Runs in the page: the time of the first frame in which this spot is in place under the bar (or, with none, the steps are on screen). */
const probe = () => {
  window.__when = (id) => new Promise((done) => {
    const look = () => {
      const bar = document.querySelector('[data-walk-bar]')?.getBoundingClientRect(), el = document.querySelector(id ? `[data-spot="${id}"]` : '[data-spot][data-at]')?.getBoundingClientRect();
      const ok = bar && el && el.height && (id ? Math.abs(el.top - bar.bottom) < 24 : el.top < innerHeight);
      if (ok) requestAnimationFrame(() => done(performance.now())); else requestAnimationFrame(look);
    };
    look();
  });
};
async function phone() {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await ctx.addInitScript(probe);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await page.route(/youtube(-nocookie)?\.com|ytimg\.com|ggpht\.com/, (r) => r.abort());
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 10e6 / 8, uploadThroughput: 5e6 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return { ctx, page };
}
const got = {}, add = (k, v) => (got[k] ??= []).push(v);
for (let run = 0; run <= RUNS; run++) {
  const { ctx, page } = await phone(), keep = (k, v) => { if (run) add(k, v); };
  await page.goto(open, { waitUntil: 'commit' });
  keep('open', await page.evaluate(() => window.__when()));
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  /** From the finger's click to the spot in place, timed in the page. */
  const timed = async (target, id) => {
    await target.evaluate((el, id) => { window.__took = new Promise((r) => el.addEventListener('click', () => { const t = performance.now(); window.__when(id).then((e) => r(e - t)); }, { capture: true, once: true })); }, id);
    await target.click();
    return page.evaluate(() => window.__took);
  };
  await page.getByRole('button', { name: /^You are at/ }).click();
  keep('jump', await timed(page.getByRole('dialog').getByRole('button', { name: /^The Roof/ }), 'aa0500'));
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: /^You are at/ }).click();
  keep('jump', await timed(page.getByRole('dialog').getByRole('button', { name: /^Water Temple/ }), 'aa0200'));
  await ctx.close();
  const two = await phone();
  await two.page.goto(`${open}&step=${stepId(4, 8)}`, { waitUntil: 'commit' });
  keep('link', await two.page.evaluate((id) => window.__when(id), stepId(4, 8)));
  await two.page.waitForLoadState('load');
  await two.page.goto(guide);
  const row = two.page.getByRole('button', { name: /The long tower/ }).first();
  await two.page.waitForTimeout(800);
  await row.evaluate((el) => { window.__took = new Promise((r) => el.addEventListener('click', () => { const t = performance.now(); window.__when().then((e) => r(e - t)); }, { capture: true, once: true })); });
  await row.click();
  keep('tap', await two.page.evaluate(() => window.__took));
  await two.ctx.close();
}
await browser.close();
for (const [k, l] of Object.entries(got)) { const s = [...l].sort((a, b) => a - b); console.log(k.padEnd(5), 'middle', Math.round(s[Math.floor(s.length / 2)]), 'slowest', Math.round(s.at(-1)), `(${s.length})`); }
