// The header on an iPhone (Build 61, docs/forums.md, "On every page"): Safari's engine, which Chrome on an iPhone is too, as a
// home-screen app with no browser buttons. e2e/header.spec.ts runs it, in a process of its own: started inside the test runner,
// which is set up for Chrome, that engine never opens a page.
//
//   node scripts/check-header-iphone.mjs http://localhost:3202
import assert from 'node:assert/strict';
import { webkit } from 'playwright';

const site = process.argv[2], game = '/g/fortunes-weave';
const browser = await webkit.launch({ timeout: 30_000 });
try {
  const context = await browser.newContext({
    baseURL: site, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1',
  });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); });
  const bar = page.locator('.top-bar').locator('visible=true'), back = bar.locator('button.ch-back'), ahead = bar.locator('button.ch-ahead');
  const at = (path) => page.waitForFunction((p) => location.pathname === p, path);

  await page.goto(`${game}/units`);
  await page.locator('#units').waitFor();
  await page.waitForTimeout(1500);
  await page.evaluate(() => scrollTo(0, 900));
  await page.waitForTimeout(400);
  const was = await page.evaluate(() => scrollY);
  assert.ok(was > 500, 'the page scrolls');
  assert.equal((await bar.boundingBox()).y, 0, 'the header stays at the top');
  assert.equal((await bar.boundingBox()).height, 80, 'a slim bar and the path');

  await page.locator('.app-tabs > li:not(.app-tab-copy) a', { hasText: 'Items' }).click();
  await at(`${game}/items`);
  await back.waitFor();
  assert.equal(await back.getAttribute('aria-label'), 'Back to Units');
  await back.tap();
  await at(`${game}/units`);
  await page.waitForFunction((y) => Math.abs(scrollY - y) <= 2, was);
  await ahead.tap();
  await at(`${game}/items`);
  // The phone's own way back, an edge swipe: one step, not two.
  await page.goBack();
  await at(`${game}/units`);
  await page.screenshot({ path: 'test-results/smoke/iphone-header.png' });
  assert.deepEqual(errors, []);
  console.log('ok');
} finally { await browser.close(); }
