import { expect, test, type Page } from '@playwright/test';
import { GAME, message, stand, world } from './forum-world';
import { fakeSignIn, supabaseUrl, watch } from './helpers';
import { LiveLine } from './live-line';

// What's said while a phone sleeps or changes network (src/lib/catch-up.ts). The live line is stood in; each new message here
// is only in the database, never said on the line, so it shows only if the page asks again.
const CHAT = `/g/${GAME}/forum?chat=post:800001`;
const missed = (id: number, thread: string | null) => message(id, 'Said while you were away.', 0, { thread_key: thread });
const joins = (line: LiveLine, start: string) => expect.poll(() => line.topics().some((t) => t.startsWith(start)), { timeout: 15_000 }).toBe(true);
const show = (page: Page, state: string) => page.evaluate((s) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
  document.dispatchEvent(new Event('visibilitychange'));
}, state);
/** The questions the page asks about messages, from now on. */
function asked(page: Page) {
  const list: string[] = [];
  page.on('request', (r) => { if (r.url().startsWith(`${supabaseUrl()}/rest/v1/chat_messages`) && r.method() === 'GET') list.push(r.url()); });
  return list;
}

test('a chat whose line drops shows what it missed once it’s back', async ({ page }) => {
  const errors = watch(page), w = await world(), line = new LiveLine();
  await line.serve(page);
  await stand(page, w);
  await page.goto(CHAT);
  await expect(page.locator('#msg-800002')).toBeVisible();
  await joins(line, 'chat:');
  await page.waitForTimeout(500);
  w.rows.push(missed(800070, 'post:800001'));
  await line.drop();
  await expect(page.locator('#msg-800070')).toBeVisible();
  expect(errors.filter((e) => !/WebSocket/.test(e))).toEqual([]);
});

test('a chat seen again after a minute asks at once, without waiting for its line; a glance away asks nothing', async ({ page }) => {
  const w = await world(), line = new LiveLine();
  await page.clock.install();
  await line.serve(page);
  await stand(page, w);
  await page.goto(CHAT);
  await expect(page.locator('#msg-800002')).toBeVisible();
  await joins(line, 'chat:');
  await page.clock.runFor(8_000);
  await page.waitForTimeout(500);
  const list = asked(page);
  await show(page, 'hidden');
  await page.clock.runFor(10_000);
  await show(page, 'visible');
  await page.clock.runFor(5_000);
  await page.waitForTimeout(500);
  expect(list, 'nothing was missed').toEqual([]);
  w.rows.push(missed(800071, 'post:800001'));
  await show(page, 'hidden');
  await page.clock.runFor(60_000);
  expect(list, 'nobody is reading').toEqual([]);
  await show(page, 'visible');
  await page.clock.runFor(1_000);
  await expect(page.locator('#msg-800071')).toBeVisible({ timeout: 3_000 });
});

test('a forum’s list and the Workshop’s chat catch up too', async ({ page }) => {
  const w = await world(), line = new LiveLine();
  // Signed out, a game's list has no line to drop (forum-live.spec.ts).
  await fakeSignIn(page, 30);
  await line.serve(page);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum`);
  const row = page.locator('[data-chat-row="post:800001"]:visible');
  await expect(row).toBeVisible();
  await joins(line, `forum:${GAME}`);
  await page.waitForTimeout(500);
  w.rows.push(missed(800072, 'post:800001'));
  await line.drop();
  await expect(row).toContainText('2 replies');
  await page.goto(`/g/${GAME}/workshop?chat=all`);
  await joins(line, `workshop:${GAME}`);
  await page.waitForTimeout(1_500);
  w.rows.push(missed(800073, null));
  await line.drop();
  await expect(page.locator('#msg-800073')).toBeAttached();
});
