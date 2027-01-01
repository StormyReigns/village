// How smoothly a map moves, and the row of place cards under it (docs/blocks/world.md, "The places under the map"), on a Pixel 7 screen with
// the computer slowed 4x, on a built copy. On a build from before the cards it times the map alone, for the before.
//   node scripts/test-site.mjs 3202        then, in another window:  PERF_URL=http://localhost:3202 node scripts/perf-map-cards.mjs
// Real fingers, as the phone sends them. Frames over 50 ms are the ones you feel. About a minute.
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const url = process.env.PERF_URL ?? 'http://localhost:3202', slow = Number(process.env.PERF_CPU ?? 4), ROUNDS = 6;
onlyLocal(url, 'This speed check');
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const page = await (await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' })).newPage();
await page.goto(`${url}/g/fortunes-weave/world`);
const map = page.locator('[aria-roledescription="map"]:visible');
await map.locator('button[aria-pressed]').first().waitFor();
await page.waitForTimeout(2500);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });

const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
/** Runs `move` and says how long each frame took while it did. */
async function frames(move) {
  await page.evaluate(() => { window.__frames = []; let last = performance.now(); const step = (t) => { window.__frames.push(t - last); last = t; window.__go = requestAnimationFrame(step); }; window.__go = requestAnimationFrame(step); });
  for (let i = 0; i < ROUNDS; i++) { await move(i % 2 ? -1 : 1); await page.waitForTimeout(500); }
  return page.evaluate(() => { cancelAnimationFrame(window.__go); return window.__frames.slice(2); });
}
function say(name, ms) {
  const sorted = [...ms].sort((a, b) => a - b);
  console.log(`${name}: ${ms.length} frames, middle ${sorted[sorted.length >> 1].toFixed(1)} ms, 95th ${sorted[Math.floor(sorted.length * 0.95)].toFixed(1)} ms, worst ${sorted.at(-1).toFixed(0)} ms, over 50 ms: ${ms.filter((m) => m > 50).length}`);
}

await map.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
await page.waitForTimeout(300);
const f = await map.boundingBox(), cx = f.x + f.width / 2, cy = f.y + f.height / 2;
console.log(`Computer slowed ${slow}x, ${ROUNDS} moves each`);
say('two fingers move the map', await frames(async (way) => {
  await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
  for (let i = 1; i <= 20; i++) { const d = way * i * 4, wide = 30 + i; await touch('touchMove', [[cx - wide + d, cy + d / 2], [cx + wide + d, cy + d / 2]]); }
  await touch('touchEnd', []);
}));

const row = page.locator('[data-place-cards]:visible .chip-strip');
if (await row.count()) {
  const r = await row.boundingBox(), y = r.y + r.height / 2;
  say('a swipe along the cards', await frames(async (way) => {
    const from = way > 0 ? r.x + r.width - 40 : r.x + 40;
    await touch('touchStart', [[from, y]]);
    for (let i = 1; i <= 15; i++) await touch('touchMove', [[from - way * i * 16, y]]);
    await touch('touchEnd', []);
  }));
  // From the tap to the first picture with the pin lit.
  const lit = await page.evaluate(async (rounds) => {
    const cards = [...document.querySelectorAll('[data-place-card][data-pin]')].filter((c) => c.getClientRects().length).slice(0, rounds + 1), out = [];
    for (const c of cards) {
      if (c.hasAttribute('data-lit')) continue;
      const name = c.querySelector('[data-row-name]').textContent, from = performance.now();
      c.querySelector('a, button').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      while (![...document.querySelectorAll('[aria-roledescription="map"] button[aria-pressed="true"]')].some((b) => b.getAttribute('aria-label') === name)) await new Promise((go) => requestAnimationFrame(go));
      await new Promise((go) => { const ch = new MessageChannel(); ch.port1.onmessage = go; requestAnimationFrame(() => ch.port2.postMessage(0)); });
      out.push(performance.now() - from);
      await new Promise((go) => setTimeout(go, 700));
    }
    return out.sort((a, b) => a - b);
  }, ROUNDS);
  console.log(`a tapped card's pin is lit: middle ${Math.round(lit[lit.length >> 1])} ms, slowest ${Math.round(lit.at(-1))} ms`);
} else console.log('no cards under this map (a build from before them)');
await browser.close();
