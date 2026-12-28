// Chat speed check: how long until a chat's messages are on screen. Prints one JSON summary (medians, ms).
//   npm run build && npx next start -p 3100
//   node scripts/perf-chat.mjs [label]      (PERF_URL=<site>, PERF_RUNS=<n>, PERF_CHAT=post:225, PERF_SLOW=<cpu times>)
//   cold:    a chat's link opened in a fresh browser (nothing cached), from the address to its messages
//   again:   the same link opened again in that browser
//   list:    the forum's list in a fresh browser, to its posts
//   open:    from a click on the post in the list (the mouse on it a moment before) to its messages
//   back:    from the browser's Back to the list's posts
//   reopen:  from a second click on the post to its messages
//   picture: cold, to the chat's last picture fully loaded; pictureKB, its size over the network
import { chromium } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3100', RUNS = Number(process.env.PERF_RUNS ?? 5);
onlyLocal(BASE, 'This speed check');
const CHAT = process.env.PERF_CHAT ?? 'post:225', SLOW = Number(process.env.PERF_SLOW ?? 1);
const MSG = '[data-chat-list] li.msg', POST = `[data-chat-row="${CHAT}"], a[href*="chat=${CHAT}"]`;
const mid = (l) => { const s = l.filter((x) => x != null).sort((a, b) => a - b); return s.length ? Math.round(s[Math.floor(s.length / 2)]) : null; };
/** When a selector is first on screen, by the page's own clock, checked every frame. */
const seen = (page, sel) => page.evaluate((s) => new Promise((ok) => {
  const t0 = performance.now(), look = () => {
    if ([...document.querySelectorAll(s)].some((e) => e.offsetParent)) return ok(performance.now());
    if (performance.now() - t0 > 20000) return ok(null);
    requestAnimationFrame(look);
  };
  look();
}), sel);
const click = async (page, sel, then) => {
  await page.evaluate(([s, t]) => {
    const all = [...document.querySelectorAll(s)].filter((e) => e.offsetParent);
    const a = all.find((e) => e.tagName === 'A') ?? all[0].querySelector(`a[href*="chat="]`);
    window.__took = new Promise((ok) => {
      const t0 = performance.now();
      const look = () => { if ([...document.querySelectorAll(t)].some((e) => e.offsetParent)) ok(performance.now() - t0); else if (performance.now() - t0 > 20000) ok(null); else requestAnimationFrame(look); };
      a.click(); requestAnimationFrame(look);
    });
  }, [sel, then]);
  return page.evaluate(() => window.__took);
};

const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const got = { cold: [], again: [], list: [], open: [], back: [], reopen: [], picture: [], pictureKB: [] };
for (let i = 0; i < RUNS; i++) {
  const fresh = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
    if (SLOW > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: SLOW });
    return { context, page };
  };
  const a = await fresh(), url = `${BASE}/forum?chat=${CHAT}`;
  await a.page.goto(url, { waitUntil: 'commit' });
  got.cold.push(await seen(a.page, MSG));
  const pic = await a.page.evaluate(() => new Promise((ok) => {
    const t0 = performance.now(), look = () => {
      const img = [...document.querySelectorAll('[data-chat-list] img[alt^="Picture shared"]')].at(-1);
      if (img?.complete && img.naturalWidth) { const r = performance.getEntriesByName(img.currentSrc)[0]; return ok([r ? r.responseEnd : performance.now(), r ? r.encodedBodySize : 0, img.currentSrc]); }
      if (performance.now() - t0 > 20000) return ok(null);
      setTimeout(look, 16);
    };
    look();
  }));
  if (pic) {
    got.picture.push(pic[0]);
    got.pictureKB.push(pic[1] / 1024 || (await (await a.context.request.get(pic[2])).body()).length / 1024);
  }
  await a.page.waitForTimeout(1500);
  await a.page.goto('about:blank');
  await a.page.goto(url, { waitUntil: 'commit' });
  got.again.push(await seen(a.page, MSG));
  await a.context.close();

  const b = await fresh();
  await b.page.goto(`${BASE}/forum`, { waitUntil: 'commit' });
  got.list.push(await seen(b.page, POST));
  await b.page.waitForTimeout(2500);
  // As a hand does it: onto the post first, then the click.
  await b.page.locator(`[data-chat-row="${CHAT}"]`).hover();
  await b.page.waitForTimeout(150);
  got.open.push(await click(b.page, POST, MSG));
  await b.page.waitForTimeout(1500);
  got.back.push(await b.page.evaluate((s) => new Promise((ok) => {
    const t0 = performance.now(), look = () => { if ([...document.querySelectorAll(s)].some((e) => e.offsetParent)) ok(performance.now() - t0); else if (performance.now() - t0 > 20000) ok(null); else requestAnimationFrame(look); };
    history.back(); requestAnimationFrame(look);
  }), '[aria-label="Chats"] a[href*="chat="]'));
  await b.page.waitForTimeout(800);
  got.reopen.push(await click(b.page, POST, MSG));
  await b.context.close();
}
await browser.close();
console.log(JSON.stringify({ label: process.argv[2] ?? 'run', base: BASE, runs: RUNS, slow: SLOW, median: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, mid(v)])), all: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v.map((x) => x && Math.round(x))])) }));
