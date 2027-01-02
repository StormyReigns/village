// The front page's list that keeps going (Build 92, docs/home.md, "They keep going"), flicked down on the phone profile the other checks use (Pixel 7
// screen, CPU slowed 4x, a 4G line): how long the reader looks at an end with nothing after it, frames dropped while more arrive, and what moved.
// The posts are made up here, each lot holding one picture, one poll and words, and answered as the site answers someone signed out.
//   node scripts/test-site.mjs 3202, then: PERF_URL=http://localhost:3202 node scripts/perf-feed-more.mjs
// whileArrivingPct beside otherwisePct says whether more arriving costs anything scrolling alone doesn't.
// Reddit's home page answers it with "Prove your humanity" (2027-01-02), and that's respected: no numbers from there.
//   PERF_FEED=https://… PERF_CARD='css of one card'  the same flicks down another site's feed, signed out, one visit, nothing stood in
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { LOOK_MS, loud } from './local/must.mjs';

const OTHER = process.env.PERF_FEED, BASE = process.env.PERF_URL ?? 'http://localhost:3202', CARD = process.env.PERF_CARD ?? '[data-feed-row="thread"]', RUNS = OTHER ? 1 : Number(process.env.PERF_RUNS ?? 3), FLICKS = 40;
if (!OTHER) onlyLocal(BASE, 'This speed check');
const { step, must } = loud('perf-feed-more', 180_000), GAME = process.env.PERF_GAME ?? 'fortunes-weave', POSTS = 72, EACH = 8;

const at = (h) => new Date(Date.now() - h * 3600000).toISOString();
const who = (i) => ({ id: `1111111${i % 9}-7777-4777-8777-777777777777`, username: `v${i % 9}`, display_name: `Villager ${i % 9}`, avatar_url: null });
const says = (id, thread, i, h, body, more = {}) => ({ id, thread_key: thread, scope: 'game', game_id: GAME, kind: 'chat', spoiler: false, attachments: [], poll: null, votes: [], created_at: at(h), author_id: who(i).id, author: who(i), body, ...more });
const made = Array.from({ length: POSTS }, (_, i) => {
  const id = 1000 + i, thread = `post:${id}`, body = `Question ${i + 1}\nSome words that go on for about as long as a person's do.`;
  const holds = i % 8 === 2 ? { attachments: [{ path: `${GAME}/x/p${i}-1200x800.webp`, w: 1200, h: 800 }] } : i % 8 === 5 ? { poll: { options: [{ label: 'One' }, { label: 'Two' }, { label: 'Three' }], ends_at: at(-40) } } : {};
  return {
    post: { id, body, spoiler: false, created_at: at(i + 1), scope: 'game', game_id: GAME, topic: { key: 'help', name: 'Help', kind: 'help' }, author: who(i), replies: 3, last_at: at(i + 0.5), last_by: 'v1', reactions: 1, pinned_at: null, starter: false, answered: false },
    rows: [...[3, 2, 1].map((n) => says(id * 10 + n, thread, i + n, i + 0.5 + (3 - n) / 10, `An answer, the ${n}th, of a usual length.`)), says(id, thread, i, i + 1, body, holds)],
  };
});
const answer = (list, more) => JSON.stringify({ list: { posts: list.map((m) => m.post), topics: [], names: [] }, rows: list.flatMap((m) => m.rows), things: {}, videos: {}, talk: {}, more });

const probe = (card) => {
  const p = window.__p = { frames: [], tasks: [], shift: 0, blank: 0, arrivals: [] };
  let last = 0, count = 0;
  const tick = (t) => {
    p.frames.push(t);
    const all = document.querySelectorAll(card), low = all.length ? all[all.length - 1].getBoundingClientRect().bottom : 0;
    // The end is in sight and nothing is under it.
    if (all.length && low < innerHeight && last) p.blank += t - last;
    if (all.length !== count) { p.arrivals.push(t); count = all.length; }
    last = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) p.tasks.push(e.duration); }).observe({ type: 'longtask' });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) p.shift += e.value; }).observe({ type: 'layout-shift' });
};
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome', args: ['--disable-gpu'] });
async function run() {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await ctx.addInitScript(probe, CARD);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  page.setDefaultTimeout(LOOK_MS);
  if (!OTHER) {
    await page.addInitScript(() => localStorage.setItem('village:home-played', '1'));
    await page.route(/\/api\/asked\/wanted/, (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
    await page.route(/\/api\/asked\/front/, (r) => {
      const n = Number(new URL(r.request().url()).searchParams.get('page')), list = made.slice(n * EACH, (n + 1) * EACH);
      return r.fulfill({ contentType: 'application/json', body: answer(list, (n + 1) * EACH < POSTS) });
    });
    await page.route(/chat-images/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="100%" height="100%" fill="#1d4e63"/></svg>' }));
  }
  step('opening the feed');
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 4e6 / 8 });
  await page.goto(OTHER ?? BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction((s) => document.querySelectorAll(s).length > 1, CARD).catch(() => must(false, `the feed's cards, ${CARD}`));
  await page.waitForTimeout(2500);
  step('flicking down');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(500);
  await page.evaluate(() => { const p = window.__p; p.frames.length = p.tasks.length = p.arrivals.length = 0; p.shift = p.blank = 0; });
  for (let i = 0; i < FLICKS; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 700 }] });
    for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: 700 - (450 * k) / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(250);
    if (!OTHER && await page.locator('[data-feed-end="over"]').isVisible() && await page.evaluate(() => scrollY >= document.scrollingElement.scrollHeight - innerHeight - 900)) break;
  }
  const r = await page.evaluate((s) => ({ ...window.__p, cards: document.querySelectorAll(s).length, down: Math.round(scrollY) }), CARD);
  await ctx.close();
  let dropped = 0, near = 0, nearAll = 0, worst = 0;
  for (let i = 1; i < r.frames.length; i++) {
    const gap = r.frames[i] - r.frames[i - 1], lost = gap > 25 ? Math.round(gap / 16.7) - 1 : 0;
    worst = Math.max(worst, gap);
    dropped += lost;
    // Within a quarter of a second of more being drawn.
    if (r.arrivals.some((t) => Math.abs(t - r.frames[i]) < 250)) { near += lost; nearAll += lost + 1; }
  }
  return { down: r.down, cards: r.cards, arrivals: r.arrivals.length, blankMs: Math.round(r.blank), droppedPct: +((100 * dropped) / (r.frames.length + dropped)).toFixed(1), droppedPerArrival: +(near / (r.arrivals.length || 1)).toFixed(1), whileArrivingPct: +((100 * near) / (nearAll || 1)).toFixed(1), otherwisePct: +((100 * (dropped - near)) / (r.frames.length + dropped - nearAll || 1)).toFixed(1), worstFrame: Math.round(worst), longTasks: r.tasks.length, shift: +r.shift.toFixed(3) };
}
for (let i = 0; i < RUNS; i++) console.log(JSON.stringify(await run()));
await browser.close();
