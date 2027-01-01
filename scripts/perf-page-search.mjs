// Page search speed check (Build 63, docs/app-design.md, "Page search"): how long the list takes to show what was typed, on a
// mid-range phone profile (Pixel 7 screen, CPU slowed 4x), against a production build. Prints one JSON summary.
//   node scripts/test-site.mjs 3204
//   PERF_URL=http://localhost:3204 node scripts/perf-page-search.mjs [label]      (PERF_RUNS=<n>)
// Each case empties the box, lets the page settle, then puts a whole word in at once and waits. Two times, in ms:
//   fromKey:   the word arriving to the last change in the list (so it has the pause in it: 150 ms). In the whole game the last change
//              is the number of conversations found (Build 87), which the database is asked for after a longer pause (0.4 s)
//   fromPause: the pause's end to the list drawn, as the search box itself times it (data-search-ms)
// Cases: this Page (Units: every entry is in the browser already), the whole game from a Page the first time (the light
// copy is fetched, /api/find) and again (it's kept), and the game's home (every Page is there already).
// PERF_OLD=1 times what was there before Build 63 with the same clock: a Block's own search on Units, and the home's.
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { LOOK_MS, loud } from './local/must.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3204';
onlyLocal(BASE, 'This speed check');
const RUNS = Number(process.env.PERF_RUNS ?? 5);
const { step, must } = loud('perf-page-search');
const OLD = Boolean(process.env.PERF_OLD);
const GAME = process.env.PERF_GAME ?? '/g/fortunes-weave';
const label = process.argv[2] ?? (OLD ? 'before' : 'after');

/** Puts `word` into `box` and times the answer. `list`: what changes when the answer comes. The box is focused, not clicked: the site puts the
 *  cursor back in it after a scope is picked, and on a phone a box with words in it is too narrow there to aim at. */
async function timeWord(page, box, word, list) {
  step(`searching for "${word}" at ${new URL(page.url()).pathname}`);
  await box.focus();
  await box.fill('');
  await page.waitForTimeout(900);
  must(await page.locator(list).count() > 0, `the list's place, ${list}`);
  await page.evaluate((sel) => {
    const w = window;
    w.__t0 = 0; w.__last = 0;
    w.__mo?.disconnect();
    w.__mo = new MutationObserver(() => { w.__last = performance.now(); });
    w.__mo.observe(document.querySelector(sel), { subtree: true, childList: true, characterData: true });
    window.addEventListener('input', () => { w.__t0 = performance.now(); }, { capture: true, once: true });
  }, list);
  await box.fill(word);
  await page.waitForTimeout(1800);
  const r = await page.evaluate(() => {
    window.__mo.disconnect();
    const own = document.querySelector('[data-page-search]')?.getAttribute('data-search-ms');
    return { fromKey: window.__last && window.__t0 ? Math.round(window.__last - window.__t0) : null, fromPause: own ? Number(own) : null, finds: document.querySelectorAll('[data-page-search] [data-found-group]').length };
  });
  must(r.fromKey, `a change in the list after "${word}", ${list}`);
  if (!OLD) { must(r.fromPause, 'the box\'s own time, data-search-ms on [data-page-search]'); must(r.finds > 0, `anything found for "${word}", [data-found-group]`); }
  return r;
}

const median = (xs) => { const s = xs.filter((x) => x !== null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const sum = (rows) => ({ fromKey: median(rows.map((r) => r.fromKey)), fromPause: median(rows.map((r) => r.fromPause)), worstFromKey: Math.max(...rows.map((r) => r.fromKey ?? 0)), runs: rows.length });

const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const out = {};
const add = (name, row) => (out[name] ??= []).push(row);
for (let run = 0; run < RUNS; run++) {
  // A fresh phone each time: nothing kept.
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(LOOK_MS);
  step('opening Units');
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`${BASE}${GAME}/units`, { waitUntil: 'load' });
  await page.waitForSelector('section.app-block');
  await page.waitForTimeout(1500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  if (OLD) {
    await page.getByRole('button', { name: 'Search Units' }).click();
    add('this Page (the Block\'s own search)', await timeWord(page, page.getByRole('searchbox', { name: 'Search Units' }), 'leader', 'section.app-block'));
  } else {
    const box = page.getByRole('searchbox', { name: 'Search Units' });
    add('this Page', await timeWord(page, box, 'leader', '[data-page-search]'));
    await page.getByRole('combobox', { name: 'Search in' }).selectOption('game');
    add('whole game from a Page, first time', await timeWord(page, box, 'sword', '[data-page-search]'));
    add('whole game from a Page, again', await timeWord(page, box, 'shield', '[data-page-search]'));
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  step('opening the game\'s home');
  await page.goto(`${BASE}${GAME}`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  add('whole game on the home', await timeWord(page, page.getByRole('searchbox', { name: 'Search the app' }), 'sword', OLD ? 'main' : '[data-page-search]'));
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify({ label, base: BASE, phone: 'Pixel 7, 390 x 844, CPU 4x slower', pauseMs: OLD ? 0 : 150, ...Object.fromEntries(Object.entries(out).map(([k, rows]) => [k, sum(rows)])) }, null, 2));
