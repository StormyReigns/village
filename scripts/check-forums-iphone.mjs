// The forum home on an iPhone in Chrome (Build 62, docs/forums.md, "The forum home"): Safari's engine, which Chrome there is too.
// e2e/forums-home.spec.ts runs it, in a process of its own, as check-header-iphone.mjs is and for the same reason.
//
//   node scripts/check-forums-iphone.mjs http://localhost:3202
import assert from 'node:assert/strict';
import { webkit } from 'playwright';

const site = process.argv[2], game = '/g/fortunes-weave';
const browser = await webkit.launch({ timeout: 30_000 });
try {
  const context = await browser.newContext({
    baseURL: site, viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1',
  });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const bar = page.locator('.top-bar').locator('visible=true'), home = page.locator('[data-forums-home]:visible'), row = home.locator('[data-forum-row]');
  const at = (path) => page.waitForFunction((p) => location.pathname === p, path);

  await page.goto(`${game}/units`);
  await page.locator('#units').waitFor();
  await page.waitForTimeout(1500);
  await page.locator('.app-tabs > li:not(.app-tab-copy) [data-forum-tab]').tap();
  await at(`${game}/forums`);
  await row.first().waitFor();
  assert.equal(await row.first().getAttribute('data-forum-row'), 'fortunes-weave', "this game's forum is first");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing wider than the screen');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/smoke/iphone-forums.png' });

  // Down the page, into a forum, and Back to the same spot.
  await page.evaluate(() => scrollTo(0, 150));
  await page.waitForTimeout(400);
  const was = await page.evaluate(() => scrollY);
  await row.first().tap();
  await at(`${game}/forum`);
  await page.locator('[data-chat-row]:visible').first().waitFor();
  await page.goBack();
  await at(`${game}/forums`);
  await page.waitForFunction((y) => Math.abs(scrollY - y) <= 2, was);

  // Up and across, from the forum's own path.
  await page.goForward();
  await at(`${game}/forum`);
  await bar.locator('.bar-game button').tap();
  const list = page.getByRole('dialog', { name: 'Switch forums' });
  await list.waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/smoke/iphone-switcher.png' });
  await list.getByRole('link', { name: 'Village talk' }).tap();
  await at('/talk');
  await bar.locator('.bar-root a').tap();
  await at('/forums');
  await home.waitFor();
  assert.deepEqual(errors, []);
  console.log('ok');
} finally { await browser.close(); }
