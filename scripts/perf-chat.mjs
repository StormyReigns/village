// Chat speed check: how long until a chat's messages are on screen. Prints one JSON summary (medians, ms).
//   node scripts/test-site.mjs 3202        (a real build on saved answers)
//   PERF_URL=http://localhost:3202 node scripts/perf-chat.mjs [label]      (PERF_RUNS=<n>, PERF_CHAT=post:38, PERF_SLOW=<cpu times>)
// The chat is the site forum's own with the most replies among those its list shows, unless PERF_CHAT names one; it's in what's printed, with its messages.
//   cold:    a chat's link opened in a fresh browser (nothing cached), from the address to its messages
//   again:   the same link opened again in that browser
//   list:    the forum's list in a fresh browser, to its posts
//   open:    from a click on the post in the list (the mouse on it a moment before) to its messages
//   back:    from the browser's Back to the list's posts
//   reopen:  from a second click on the post to its messages
//   picture: cold, to the chat's last picture fully loaded; pictureKB, its size over the network
//            (null, and "pictures" says so, when the chat has none: the made-up content on this PC has no pictures)
import { chromium } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { LOOK_MS, loud } from './local/must.mjs';

const BASE = process.env.PERF_URL ?? 'http://localhost:3100', RUNS = Number(process.env.PERF_RUNS ?? 5);
onlyLocal(BASE, 'This speed check');
const SLOW = Number(process.env.PERF_SLOW ?? 1), MSG = '[data-chat-list] li.msg';
const { step, must } = loud('perf-chat');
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

/** The chat to time: the site forum's own (a game's chat opens in its game's forum), the one most was said in. */
async function pickChat() {
  if (process.env.PERF_CHAT) return process.env.PERF_CHAT;
  step('choosing a chat from the site forum\'s list');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${BASE}/forum`);
  must(await seen(page, '[data-chat-row]'), 'a chat in the list at /forum, [data-chat-row]');
  const all = await page.evaluate(() => [...document.querySelectorAll('[data-chat-row^="post:"]')].filter((e) => e.querySelector('a[href^="/forum?chat="]'))
    .map((e) => ({ id: e.dataset.chatRow, said: Number(/(\d+) repl/.exec(e.textContent)?.[1] ?? 0) })));
  await page.close();
  return must(all.sort((a, b) => b.said - a.said)[0]?.id, 'a chat of the site forum\'s own in the list at /forum (a[href^="/forum?chat="])');
}
const CHAT = await pickChat(), POST = `[data-chat-row="${CHAT}"], a[href*="chat=${CHAT}"]`;
let messages = 0, pictures = 0;
const got = { cold: [], again: [], list: [], open: [], back: [], reopen: [], picture: [], pictureKB: [] };
for (let i = 0; i < RUNS; i++) {
  const fresh = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
    page.setDefaultTimeout(LOOK_MS);
    if (SLOW > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: SLOW });
    return { context, page };
  };
  step(`opening the chat ${CHAT} by its link`);
  const a = await fresh(), url = `${BASE}/forum?chat=${CHAT}`;
  await a.page.goto(url, { waitUntil: 'commit' });
  got.cold.push(must(await seen(a.page, MSG), `a message in ${CHAT} at ${url}, ${MSG}`));
  await a.page.waitForTimeout(500); // the rest of its messages
  [messages, pictures] = await a.page.evaluate((s) => [document.querySelectorAll(s).length, document.querySelectorAll('[data-chat-list] img[alt^="Picture shared"]').length], MSG);
  const pic = pictures && await a.page.evaluate(() => new Promise((ok) => {
    const t0 = performance.now(), look = () => {
      const img = [...document.querySelectorAll('[data-chat-list] img[alt^="Picture shared"]')].at(-1);
      if (img?.complete && img.naturalWidth) { const r = performance.getEntriesByName(img.currentSrc)[0]; return ok([r ? r.responseEnd : performance.now(), r ? r.encodedBodySize : 0, img.currentSrc]); }
      if (performance.now() - t0 > 20000) return ok(null);
      setTimeout(look, 16);
    };
    look();
  }));
  if (pictures) {
    must(pic, `${CHAT}'s last picture, loaded`);
    got.picture.push(pic[0]);
    got.pictureKB.push(pic[1] / 1024 || (await (await a.context.request.get(pic[2])).body()).length / 1024);
  }
  await a.page.waitForTimeout(1500);
  await a.page.goto('about:blank');
  await a.page.goto(url, { waitUntil: 'commit' });
  got.again.push(must(await seen(a.page, MSG), `a message in ${CHAT}, its link opened again, ${MSG}`));
  await a.context.close();

  step(`opening ${CHAT} from the list at /forum, back, and again`);
  const b = await fresh();
  await b.page.goto(`${BASE}/forum`, { waitUntil: 'commit' });
  got.list.push(must(await seen(b.page, POST), `${CHAT} in the list at /forum, ${POST}`));
  await b.page.waitForTimeout(2500);
  // As a hand does it: onto the post first, then the click.
  await b.page.locator(`[data-chat-row="${CHAT}"]`).hover();
  await b.page.waitForTimeout(150);
  got.open.push(must(await click(b.page, POST, MSG), `a message in ${CHAT} after a click on it in the list, ${MSG}`));
  await b.page.waitForTimeout(1500);
  got.back.push(must(await b.page.evaluate((s) => new Promise((ok) => {
    const t0 = performance.now(), look = () => { if ([...document.querySelectorAll(s)].some((e) => e.offsetParent)) ok(performance.now() - t0); else if (performance.now() - t0 > 20000) ok(null); else requestAnimationFrame(look); };
    history.back(); requestAnimationFrame(look);
  }), '[aria-label="Chats"] a[href*="chat="]'), 'the list of chats after Back, [aria-label="Chats"] a[href*="chat="]'));
  await b.page.waitForTimeout(800);
  got.reopen.push(must(await click(b.page, POST, MSG), `a message in ${CHAT} after a second click on it, ${MSG}`));
  await b.context.close();
}
await browser.close();
console.log(JSON.stringify({ label: process.argv[2] ?? 'run', base: BASE, runs: RUNS, slow: SLOW, chat: CHAT, messages, pictures, median: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, mid(v)])), all: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v.map((x) => x && Math.round(x))])) }));
