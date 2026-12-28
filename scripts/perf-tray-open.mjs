// Tray open check: how long a Just Built piece on a game's home takes to open its card, on a mid-range phone
// profile (Pixel 7 screen, CPU slowed 4x), against a production build. Prints one JSON summary.
//   npm run build && npx next start -p 3100
//   node scripts/perf-tray-open.mjs [label]       (PERF_URL=<site>, PERF_RUNS=<n>, PERF_TAPS=<n>)
// Each run is a fresh phone (nothing cached). The page is scrolled to Just built and left to settle, as a person
// reads it, then pieces are tapped with a finger (touch down, 80ms, up) one after another, closing each card.
// Per tap, from the finger lifting:
//   shell:   something on screen (the tray's placeholder or the card)
//   card:    the card itself, with the entry's name
//   server:  the trip for the card's data, if any (start and end, and its share of the wait)
//   images:  the card's pictures loaded
//   settled: card in and its slide-up animation over
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3100';
onlyLocal(BASE, 'This speed check');
const RUNS = Number(process.env.PERF_RUNS ?? 3);
const TAPS = Number(process.env.PERF_TAPS ?? 3);
const GAME = process.env.PERF_GAME ?? '/g/fortunes-weave';
const label = process.argv[2] ?? 'run';

// Logs every fetch the page makes (the card's data travels by fetch) with its start and end.
const probe = () => {
  window.__fetches = [];
  const real = window.fetch;
  window.fetch = function (input, init) {
    const rec = { url: String(input?.url ?? input), action: Boolean(init?.headers && (init.headers['Next-Action'] || init.headers['next-action'] || (init.headers.get && init.headers.get('next-action')))), method: init?.method ?? 'GET', start: performance.now(), end: null };
    window.__fetches.push(rec);
    const p = real.apply(this, arguments);
    p.then((r) => r.clone().arrayBuffer()).then((b) => { rec.bytes = b.byteLength; }).catch(() => {}).finally(() => { rec.end = performance.now(); });
    return p;
  };
};

async function tapOpen(page, cdp, n) {
  const link = page.locator('section[aria-labelledby="just-built"] li a').nth(n);
  if (!(await link.count())) return { error: 'no piece ' + n };
  await link.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const href = await link.getAttribute('href');
  if (!/\?e=/.test(href ?? '')) return { skip: href };
  const box = await link.boundingBox();
  const x = box.x + box.width / 2, y = box.y + Math.min(30, box.height / 2);
  await page.evaluate(() => { window.__mark = { f0: window.__fetches.length }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(80);
  await page.evaluate(() => { window.__mark.t0 = performance.now(); });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const r = await page.evaluate(async () => {
    const t0 = window.__mark.t0;
    let shell = null, card = null, animMs = 0;
    await new Promise((res) => {
      const stop = t0 + 15000;
      const tick = () => {
        const now = performance.now();
        if (shell == null && document.querySelector('.overlay')) shell = now;
        const d = document.querySelector('.overlay [role="dialog"][aria-label]');
        if (d && d.getAttribute('aria-busy') !== 'true' && !d.querySelector('[aria-busy="true"]')) {
          card = now;
          // Its slide-up, read now (it's gone once over).
          animMs = Math.max(0, ...d.getAnimations().map((a) => a.effect?.getComputedTiming?.().endTime ?? 0));
          res();
        }
        else if (now > stop) res(); else requestAnimationFrame(tick);
      };
      tick();
    });
    if (card == null) return { error: 'card never came' };
    const dialog = document.querySelector('.overlay [role="dialog"][aria-label]');
    // The card's pictures (if any): wait for them, up to 8s.
    const imgs = [...dialog.querySelectorAll('img')];
    await Promise.race([Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))), new Promise((r) => setTimeout(r, 8000))]);
    const imgEnd = imgs.length ? Math.max(...performance.getEntriesByType('resource').filter((e) => imgs.some((i) => i.currentSrc && e.name === i.currentSrc)).map((e) => e.responseEnd), card) : null;
    const f = window.__fetches.slice(window.__mark.f0).filter((x) => x.method === 'POST' || x.action);
    const server = f.length ? { start: Math.round(f[0].start - t0), end: Math.round((f[0].end ?? card) - t0), kb: Math.round((f[0].bytes ?? 0) / 1024) } : null;
    return {
      name: dialog.getAttribute('aria-label'),
      shell: Math.round((shell ?? card) - t0), card: Math.round(card - t0),
      server, images: imgs.length ? Math.round(imgEnd - t0) : null,
      settled: Math.round(Math.max(card + animMs, imgEnd ?? 0) - t0), animMs: Math.round(animMs),
    };
  });
  // Close it, and let the page settle.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  return { href, ...r };
}

async function run(browser) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await ctx.addInitScript(probe);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(BASE + GAME, { waitUntil: 'load' });
  await page.locator('section[aria-labelledby="just-built"]').waitFor({ timeout: 20000 });
  await page.locator('section[aria-labelledby="just-built"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(3000); // the shelf snaps in and the page settles, as a person reads it
  const out = [];
  for (let i = 0, n = 0; n < TAPS && i < TAPS + 6; i++) {
    const r = await tapOpen(page, cdp, i);
    if (r.skip) continue;
    out.push(r); n++;
  }
  await ctx.close();
  return out;
}

const median = (xs) => { const s = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };

const browser = await chromium.launch({ channel: process.env.PERF_BROWSER ?? 'chrome', headless: true });
const runs = [];
for (let i = 0; i < RUNS; i++) runs.push(await run(browser));
await browser.close();

const taps = runs.flat();
const ok = taps.filter((t) => !t.error);
const pick = (f) => median(ok.map(f));
console.log(JSON.stringify({
  label, base: BASE, runs: RUNS,
  median: {
    shell: pick((t) => t.shell), card: pick((t) => t.card),
    serverStart: pick((t) => t.server?.start), serverEnd: pick((t) => t.server?.end), serverKb: pick((t) => t.server?.kb),
    images: pick((t) => t.images), settled: pick((t) => t.settled), animMs: pick((t) => t.animMs),
  },
  taps: taps.map((t) => t.error ? t : { name: t.name, shell: t.shell, card: t.card, server: t.server, images: t.images, settled: t.settled }),
}, null, 1));
