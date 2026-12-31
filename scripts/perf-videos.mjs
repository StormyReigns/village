// Videos speed check: a spot with 8 videos on a mid-range phone (Pixel 7 screen, CPU slowed 4x), with YouTube's real player and
// thumbnails, on a built copy. The spot's videos are stood in for in the browser, so no database is changed.
//   node scripts/test-site.mjs 3212, then: PERF_URL=http://localhost:3212 node scripts/perf-videos.mjs [label]     (PERF_RUNS=<n>)
// PERF_VIDEOS=1: a spot with a lone video instead of 8 (no switching then).
// Prints, as the middle of the runs, in ms (and `tall`: the video part's height in px):
//   open     from going to the entry's address until its first video can be tapped, and how much the page moved (CLS)
//   thumbs   thumbnails loaded with the page, and their KB
//   first    from the tap until the first video plays
//   switch   from tapping another video's thumbnail until that one plays (three of them)
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3212', RUNS = Number(process.env.PERF_RUNS ?? 3), label = process.argv[2] ?? 'run';
onlyLocal(BASE, 'This speed check');
const DB = `http://localhost:${Number(new URL(BASE).port) + 1000}`;
// Open films by Blender (CC BY): always there, playable anywhere, no ads.
const IDS = ['aqz-KE-bpKQ', 'eRsGyueVLvQ', 'R6MlUcmOul8', 'WhWc3b3KhnY', 'mN0zPOpADL4', '_cMxraX_5RE', 'UXqq0ZvbOnk', 'SkVqJ1SGeL0'].slice(0, Number(process.env.PERF_VIDEOS ?? 8));
const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
const rowId = (i) => `00000000-0000-0000-0000-00000000000${i + 1}`;
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

async function run(browser) {
  const context = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' }), page = await context.newPage();
  await page.route(`${DB}/rest/v1/videos*`, (r) => json(r, IDS.map((id, i) => ({ id: rowId(i), game_id: 'fortunes-weave', card_id: rowId(8), block_key: null, youtube_id: id, start_seconds: 0, added_by: null, created_at: `2026-12-0${i + 1}T12:00:00Z`, score: 900 - i * 50, pinned: null }))));
  await page.route(`${DB}/rest/v1/rpc/video_tallies`, (r) => json(r, IDS.map((_, i) => ({ video_id: rowId(i), helped: 20 - i, not_helped: 0, plays: 0 }))));
  await page.route(`${DB}/rest/v1/rpc/count_video_play`, (r) => json(r, null));
  await page.route(`${DB}/rest/v1/youtube_videos*`, (r) => json(r, IDS.map((id, i) => ({ youtube_id: id, state: 'ok', title: `Open film ${i + 1}`, thumb_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, seconds: 600, published_at: '2026-11-03T12:00:00Z', views: 5234, likes: 310, channel: { id: 'UCSMOQeBJ2RAnuFungnQOxLg', name: 'Blender Studio', handle: null, avatar_url: null, subscribers: 1000 } }))));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  const thumbs = [];
  page.on('response', async (r) => { if (r.url().includes('ytimg.com/vi')) thumbs.push((await r.body().catch(() => '')).length); });
  const spot = page.getByRole('dialog', { name: 'Iron Sword' }).getByRole('region', { name: 'Videos' });
  const t0 = Date.now();
  await page.goto(`${BASE}/g/fortunes-weave/items/weapons-and-magic.iron-sword`, { waitUntil: 'commit' });
  const first = spot.locator('button[aria-label^="Play "]').first();
  await first.waitFor();
  const open = Date.now() - t0;
  await first.scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  const cls = await page.evaluate(() => Math.round(window.__cls * 1000) / 1000), loaded = { n: thumbs.length, kb: Math.round(thumbs.reduce((a, b) => a + b, 0) / 1024) };

  const tall = Math.round((await spot.boundingBox()).height);

  /** Taps, then waits until YouTube's player is really moving on that video. */
  const plays = async (button, id) => {
    const from = Date.now();
    await button.tap();
    while (Date.now() - from < 20_000) {
      for (const f of page.frames()) {
        if (!f.url().includes('youtube')) continue;
        const now = await f.evaluate(() => { const v = document.querySelector('video'), p = document.querySelector('#movie_player'); return v && !v.paused && v.currentTime > 0.05 && v.readyState > 2 ? p?.getVideoData?.().video_id ?? location.pathname.split('/').pop() : null; }).catch(() => null);
        if (now === id) return Date.now() - from;
      }
      await page.waitForTimeout(25);
    }
    return null;
  };
  const out = { open, cls, tall, thumbs: loaded, first: await plays(first, IDS[0]), switch: [] };
  for (const i of [1, 3, 2].filter((n) => n < IDS.length)) {
    await page.waitForTimeout(2500);
    const more = spot.getByRole('button', { name: /more videos?$/ });
    if (await more.count()) { await more.tap(); await page.waitForTimeout(500); }
    const thumb = page.getByRole('button', { name: `Play Open film ${i + 1}` }).first();
    await thumb.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    out.switch.push(await plays(thumb, IDS[i]));
  }
  out.players = await page.locator('iframe[src*="youtube"]').count();
  await context.close();
  return out;
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const runs = [];
for (let i = 0; i < RUNS; i++) { const r = await run(browser); runs.push(r); console.error(JSON.stringify(r)); }
await browser.close();
console.log(JSON.stringify({ label, open: middle(runs.map((r) => r.open)), cls: middle(runs.map((r) => r.cls)), tall: runs[0].tall, thumbs: runs[0].thumbs, first: middle(runs.map((r) => r.first ?? 99999)), switch: IDS.length < 2 ? null : middle(runs.flatMap((r) => r.switch.map((x) => x ?? 99999))), slowest: IDS.length < 2 ? null : Math.max(...runs.flatMap((r) => r.switch.map((x) => x ?? 99999))), players: Math.max(...runs.map((r) => r.players)) }));
