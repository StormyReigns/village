import { test, expect, type Page } from '@playwright/test';
import { appendFileSync, mkdirSync } from 'node:fs';
import { GAME, message, stand, world, type World } from './forum-world';
import { supabaseUrl } from './helpers';

// How fast a thread with ten pictures opens on a phone (Build 65, docs/forums.md, "Media anywhere in a post"): the pictures
// attached under the words, as they always were, against the same ones placed among them. Not part of the suite: it
// measures, it doesn't check. On a built copy of the site (node scripts/test-site.mjs 3205), one at a time:
//   PERF=after SMOKE_URL=http://localhost:3205 npx playwright test posts-speed --project=phone --workers=1
// Each line of test-results/build65/speed.jsonl is one opening; `PERF` names the build they're from, PERF_ONLY=attached
// leaves out the placed ones (a build from before can't draw them).
const LABEL = process.env.PERF ?? '', RUNS = Number(process.env.PERF_RUNS ?? 9), SLOW = 4;
const svg = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#e9eef5"/><circle cx="50%" cy="50%" r="20%" fill="#7a3b52"/></svg>`;
const art = (n: number) => ({ path: `${GAME}/77777777-7777-4777-8777-777777777777/pic${n}-1200x800.webp`, w: 1200, h: 800 });
const STEPS = Array.from({ length: 10 }, (_, i) => `Step ${i + 1}: go on past the statue and keep to the left wall until the lantern.`);
const post = { thread_key: 'post:800001' };
/** Three replies with ten pictures between them: four is the most one message takes. */
const SHAPES: Record<string, (w: World) => void> = {
  attached: (w) => [[0, 4], [4, 8], [8, 10]].forEach(([a, b], i) => w.rows.push(message(860001 + i, STEPS.slice(a, b).join('\n'), 2 - i / 10, { ...post, attachments: STEPS.slice(a, b).map((_, k) => art(a + k)) }))),
  placed: (w) => [[0, 4], [4, 8], [8, 10]].forEach(([a, b], i) => w.rows.push(message(860001 + i, STEPS.slice(a, b).map((s, k) => `${s}\n<pic:${k + 1}>`).join('\n'), 2 - i / 10, { ...post, attachments: STEPS.slice(a, b).map((_, k) => art(a + k)) }))),
};

/** When the chat's messages are all drawn, and when every picture in view is in, by the page's own clock from `t0`. */
const opened = (page: Page, t0: 'load' | 'now') => page.evaluate((from) => new Promise<{ words: number; pictures: number }>((done) => {
  const start = from === 'load' ? 0 : performance.now();
  let words = 0;
  const look = () => {
    const list = document.querySelector('[data-chat-list]');
    if (list && list.querySelectorAll('li.msg').length >= 5) {
      words ||= performance.now() - start;
      const inView = [...list.querySelectorAll('img')].filter((i) => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0; });
      if (inView.length && inView.every((i) => i.complete && i.naturalWidth)) return done({ words, pictures: performance.now() - start });
    }
    if (performance.now() - start > 30000) return done({ words, pictures: -1 });
    requestAnimationFrame(look);
  };
  look();
}), t0);

for (const shape of Object.keys(SHAPES).filter((s) => !process.env.PERF_ONLY || s === process.env.PERF_ONLY)) for (let run = 0; run < RUNS; run++) {
  test(`${shape} ${run + 1}`, async ({ page }) => {
    test.skip(!LABEL, 'a measurement: PERF=<label> runs it');
    const w = await world();
    w.drafts.length = 0;
    SHAPES[shape](w);
    await stand(page, w);
    let asked = 0;
    const draw = (r: import('@playwright/test').Route) => { asked++; return r.fulfill({ contentType: 'image/svg+xml', body: svg(1200, 800) }); };
    await page.route(`${supabaseUrl()}/storage/v1/object/public/chat-images/**`, draw);
    await page.route(/\/_next\/image\?url=[^&]*chat-images/, draw);
    await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: SLOW });
    // From its link, with nothing kept.
    await page.goto(`/g/${GAME}/forum?chat=post:800001`, { waitUntil: 'commit' });
    const cold = await opened(page, 'load');
    await page.waitForTimeout(800);
    const first = asked, all = await page.locator('[data-chat-list] img').count();
    // From the forum's list, as most chats are opened.
    await page.goto(`/g/${GAME}/forum?topic=help`);
    const row = page.locator('a[href*="chat=post:800001"]').first();
    await expect(row).toBeVisible();
    await page.waitForTimeout(1500);
    await page.evaluate(() => { (window as unknown as { t: number }).t = performance.now(); });
    await row.click();
    const tap = await page.evaluate(() => new Promise<number>((done) => {
      const t0 = (window as unknown as { t: number }).t, look = () => (document.querySelectorAll('[data-chat-list] li.msg').length >= 5 ? done(performance.now() - t0) : requestAnimationFrame(look));
      look();
    }));
    mkdirSync('test-results/build65', { recursive: true });
    appendFileSync('test-results/build65/speed.jsonl', JSON.stringify({ build: LABEL, shape, cold: Math.round(cold.words), pictures: Math.round(cold.pictures), tap: Math.round(tap), picturesAskedFor: first, picturesInChat: all }) + '\n');
  });
}
