// How fast the World Page swaps between the community map and My map (docs/blocks/world.md, "My map"), with 50 pins on a Pixel 7 screen
// and the computer slowed 4x, on a built copy. Asked for by Matt: under 0.1 s once loaded.
//   node scripts/test-site.mjs 3202        then, in another window:  PERF_URL=http://localhost:3202 node scripts/perf-my-map.mjs
// From the tap to the first picture on screen with the other map's pins in it. About half a minute.
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { MAPPED, spotCard } from './test-mymap.mjs';

const url = process.env.PERF_URL ?? 'http://localhost:3202', slow = Number(process.env.PERF_CPU ?? 4), ROUNDS = 12;
onlyLocal(url, 'This speed check');
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const page = await (await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' })).newPage();
const kept = { map: { pins: Array.from({ length: 50 }, (_, i) => ({ x: 6 + (i % 10) * 9.7, y: 10 + Math.floor(i / 10) * 19, card: spotCard(i + 1) })) }, at: Date.now() };
await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`village:${MAPPED}:my-map:guest`, JSON.stringify(kept)]);
await page.goto(`${url}/g/${MAPPED}/world`);
await page.waitForSelector('[aria-roledescription="map"] button[aria-label="Harbor"]');
await page.waitForTimeout(2500);
await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });

const times = await page.evaluate(async (rounds) => {
  const tab = (name) => [...document.querySelectorAll('[aria-label="Whose map"] button')].find((b) => b.textContent === name);
  const frame = () => new Promise((go) => requestAnimationFrame(go));
  const there = { 'My map': () => document.querySelectorAll('[data-my-map] [data-pin-moves], [data-my-map] [data-map-ui][aria-label*="pins"], [data-my-map] [data-map-ui]').length > 5, 'Community map': () => !document.querySelector('[data-my-map]') && document.querySelector('button[aria-label="Harbor"]') };
  const out = [];
  for (let i = 0; i < rounds; i++) for (const to of ['My map', 'Community map']) {
    const from = performance.now();
    tab(to).click();
    do await frame(); while (!there[to]());
    // The frame after the one it's drawn in: it's on the screen by then.
    await new Promise((go) => { const c = new MessageChannel(); c.port1.onmessage = go; requestAnimationFrame(() => c.port2.postMessage(0)); });
    out.push({ to, ms: performance.now() - from });
    await new Promise((go) => setTimeout(go, 300));
  }
  return out;
}, ROUNDS);
const pins = await page.evaluate(() => { document.querySelector('[aria-label="Whose map"] button:last-child').click(); return new Promise((go) => setTimeout(() => go([...document.querySelectorAll('[data-my-map] button[aria-expanded]')].map((b) => b.textContent.trim()).find((t) => /pin/.test(t))), 500)); });
console.log(`${pins} on My map, computer slowed ${slow}x, ${ROUNDS} times each way`);
for (const to of ['My map', 'Community map']) {
  const ms = times.filter((t) => t.to === to).map((t) => t.ms), sorted = [...ms].sort((a, b) => a - b);
  console.log(`  to ${to}: first ${Math.round(ms[0])} ms, middle ${Math.round(sorted[sorted.length >> 1])} ms, slowest ${Math.round(sorted.at(-1))} ms`);
}
await browser.close();
