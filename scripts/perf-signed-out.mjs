// What a signed-out reader's browser asks the database as a page opens (docs/database-use.md): every question, in order, and whether it was asked
// twice. These are the one cost that grows with readers, so a page people only read should ask next to none.
//   npm run dev, then: PERF_URL=http://localhost:3000 node scripts/perf-signed-out.mjs    (or a built copy, scripts/test-site.mjs)
//   PERF_PAGES=g/a-game/items,forums  other pages than its own; PERF_FULL=1 each question whole; PERF_STAY=130 stays that many seconds more
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3202', STAY = Number(process.env.PERF_STAY ?? 0) * 1000, FULL = Boolean(process.env.PERF_FULL);
onlyLocal(BASE, 'This count');
const PAGES = process.env.PERF_PAGES?.split(',').map((p) => '/' + p) ?? ['/', '/g/fortunes-weave', '/g/fortunes-weave/items', '/g/fortunes-weave/units', '/g/fortunes-weave/items/silver-shield', '/g/fortunes-weave/forum', '/forums'];

const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
for (const path of PAGES) {
  const context = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' }), page = await context.newPage(), asked = [], lines = new Set();
  let last = Date.now();
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (r.method() === 'OPTIONS' || !/^\/(rest|auth|storage)\/v1\//.test(u.pathname) || u.pathname.includes('/object/public/')) return;
    last = Date.now();
    u.searchParams.delete('apikey');
    asked.push(`${r.method() === 'GET' ? '' : r.method() + ' '}${u.pathname.replace(/^\/rest\/v1\//, '')} ${decodeURIComponent(u.search)}${r.postData() ?? ''}`);
  });
  // As a person's browser, which also listens for who's here now (src/components/forum/here.ts).
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  page.on('websocket', (ws) => ws.on('framesent', ({ payload }) => { try { const m = JSON.parse(String(payload)); if (m[3] === 'phx_join') lines.add(m[2].replace(/^realtime:/, '')); } catch { /* not ours */ } }));
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  while (Date.now() - last < 3000) await page.waitForTimeout(200);
  const opened = asked.length;
  // A reader goes down the page: what waits until it's seen is asked then.
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 900); await page.waitForTimeout(150); }
  while (Date.now() - last < 2500) await page.waitForTimeout(200);
  const read = asked.length;
  if (STAY) await page.waitForTimeout(STAY);
  const show = (/** @type {string[]} */ list) => list.forEach((q) => console.log(`    ${FULL ? q : q.slice(0, 170)}${asked.filter((x) => x === q).length > 1 ? '  (asked twice)' : ''}`));
  console.log(`${path}: ${opened} as it opens${read > opened ? `, ${read - opened} more on the way down` : ''}${STAY ? `, ${asked.length - read} more in ${STAY / 1000} s` : ''}; ${lines.size} live lines${lines.size ? ` (${[...lines].join(', ')})` : ''}`);
  show(asked.slice(0, opened));
  if (asked.length > opened) { console.log('    --'); show(asked.slice(opened)); }
  await context.close();
}
await browser.close();
