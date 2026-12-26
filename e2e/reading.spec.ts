import { test, expect, type Page } from '@playwright/test';
import { GAME, message, post, stand, world } from './forum-world';
import { inSite, mark, open, panel, reach, says } from './reach-world';
import { shoot, supabaseUrl, watch } from './helpers';

// Build 38 (docs/forums.md, "Reading"): where a chat opens, the tint on what's new, the "New" divider, the button to the
// newest message, and the "Draft" tag in Your chats.

const phone = () => test.info().project.name === 'phone';
const SITE = '/forum?chat=post:800005', HELP = `/g/${GAME}/forum?chat=post:800001`;
const row = (page: Page, id: number) => page.locator(`#msg-${id}`);
const list = (page: Page) => page.locator('[data-chat-list]:visible');
const divider = (page: Page) => page.getByRole('separator', { name: 'New messages' });
const jump = (page: Page) => page.locator('[data-jump]:visible');
const left = (page: Page) => list(page).evaluate((l) => l.scrollHeight - l.scrollTop - l.clientHeight);
/** How far a message's top is below the top of its list. */
const from = (page: Page, id: number) => row(page, id).evaluate((el) => el.getBoundingClientRect().top - el.closest('ul')!.getBoundingClientRect().top);
/** How strong the tint on a message is. */
const tint = (page: Page, id: number) => row(page, id).evaluate((el) => (el.hasAttribute('data-new') ? Number(getComputedStyle(el, '::before').opacity) : 0));

/** A site chat of 40 lines by Kestrel, read up to line `upto` (null: never opened). */
async function long(page: Page, upto: number | null) {
  const w = await reach(page);
  for (let i = 0; i < 40; i++) says(w, inSite(810000 + i, `Site line ${i}.`, 7 - i / 10));
  if (upto !== null) w.marks.push(mark('post:800005', { follow: 'self', last_read_id: 810000 + upto }));
  return w;
}

test('a chat opens at its first new message, with a few before it, "New" above it and the new part tinted', async ({ page }) => {
  const errors = watch(page), w = await long(page, 15);
  await page.goto(SITE);
  await expect(divider(page)).toBeInViewport();
  expect(await divider(page).evaluate((el) => el.nextElementSibling?.id)).toBe('msg-810016');
  for (const id of [810013, 810014, 810015, 810016]) await expect(row(page, id)).toBeInViewport();
  const h = await list(page).evaluate((l) => l.clientHeight);
  expect(await from(page, 810016)).toBeGreaterThan(60);
  expect(await from(page, 810016)).toBeLessThan(h / 2 + 30);
  await expect(row(page, 810039)).toHaveAttribute('data-new', '');
  await expect(row(page, 810015)).not.toHaveAttribute('data-new', /.*/);
  await shoot(page, 'reading-new-part');
  // Each fades after a second on screen, and only those that were.
  await expect.poll(() => tint(page, 810016)).toBe(0);
  await expect(row(page, 810039)).toHaveAttribute('data-new', '');
  // "New" stays until you leave.
  await list(page).evaluate((l) => { l.scrollTop = l.scrollHeight; });
  await expect(row(page, 810039)).not.toHaveAttribute('data-new', /.*/);
  await expect(divider(page)).toHaveCount(1);
  await expect.poll(() => w.marks[0].last_read_id).toBe(810039);
  await page.goto('/builders');
  await page.goto(SITE);
  await expect(row(page, 810039)).toBeInViewport();
  expect(await left(page)).toBeLessThanOrEqual(2);
  await expect(divider(page)).toHaveCount(0);
  await expect(page.locator('[data-new]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the tint waits a second on screen, then fades', async ({ page }) => {
  await long(page, 15);
  await page.goto(SITE);
  await expect(row(page, 810016)).toHaveAttribute('data-new', '');
  const at = await row(page, 810016).evaluate((el) => new Promise<{ read: number; gone: number }>((ok) => {
    const t0 = performance.now(); let read = 0;
    new MutationObserver(() => {
      const now = performance.now() - t0;
      if (el.getAttribute('data-new') === 'read') read = now;
      if (!el.hasAttribute('data-new')) ok({ read, gone: now });
    }).observe(el, { attributes: true });
  }));
  expect(at.read).toBeGreaterThan(0);
  expect(at.read).toBeLessThan(2000);
  expect(at.gone - at.read).toBeGreaterThan(400);
});

test('a Help post never opened starts at the question; signed out too', async ({ page, context }) => {
  const errors = watch(page), w = await reach(page);
  for (let i = 0; i < 40; i++) says(w, message(811000 + i, `An answer, number ${i}.`, 3 - i / 20, { thread_key: 'post:800001' }));
  await page.goto(HELP);
  await expect(row(page, 800001).getByRole('heading')).toBeInViewport();
  await expect(jump(page)).toHaveAccessibleName('Go to the newest message');
  expect(await list(page).evaluate((l) => l.scrollTop)).toBe(0);
  // A first visit: nothing to tint, nothing to divide.
  await expect(page.locator('[data-new]')).toHaveCount(0);
  await expect(divider(page)).toHaveCount(0);
  await shoot(page, 'reading-question');
  // Signed out: the question the first time, then where this device left off.
  const visitor = await (await context.browser()!.newContext({ viewport: page.viewportSize() })).newPage();
  await stand(visitor, w);
  const at = new URL(HELP, page.url()).href;
  await visitor.goto(at);
  await expect(row(visitor, 800001).getByRole('heading')).toBeInViewport();
  await expect(jump(visitor)).toBeVisible();
  await list(visitor).evaluate((l) => { l.scrollTop = l.scrollHeight; });
  await expect.poll(() => visitor.evaluate(() => localStorage.getItem('village:read-marks'))).toContain('811039');
  await visitor.goto(at);
  await expect(row(visitor, 811039)).toBeInViewport();
  await visitor.context().close();
  expect(errors).toEqual([]);
});

test('a post whose messages come in last still starts at its question', async ({ page }) => {
  const w = await world();
  for (let i = 0; i < 40; i++) w.rows.push(message(811000 + i, `An answer, number ${i}.`, 3 - i / 20, { thread_key: 'post:800001' }));
  await stand(page, w);
  // Who's reading, and how far they had read, are known long before.
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); return r.fallback(); });
  await page.goto(HELP);
  await expect(row(page, 811039)).toBeAttached();
  await page.waitForTimeout(500);
  await expect(row(page, 800001).getByRole('heading')).toBeInViewport();
  expect(await list(page).evaluate((l) => l.scrollTop)).toBe(0);
});

test('the button counts what is new below and goes to the newest; with nothing new it waits for a screen', async ({ page }) => {
  await long(page, 15);
  await page.goto(SITE);
  await expect(jump(page)).toBeVisible();
  const below = () => list(page).evaluate((l) => [...l.querySelectorAll('[data-new=""]')].filter((el) => el.getBoundingClientRect().top >= l.getBoundingClientRect().bottom - 8).length);
  await expect(jump(page)).toHaveText(`${await below()} new`);
  // It counts down as you read on.
  const before = await below();
  await list(page).evaluate((l) => { l.scrollTop += 200; });
  await expect(jump(page)).not.toHaveText(`${before} new`);
  await expect(jump(page)).toHaveText(`${await below()} new`);
  // It grows in from a little smaller: measured once it's settled (43.97 of its 44 px, a moment early, 2026-12-26).
  await jump(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const box = (await jump(page).boundingBox())!, reply = (await page.locator('.chat-box:visible').boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(reply.y - box.y - box.height).toBeGreaterThan(0);
  expect(reply.y - box.y - box.height).toBeLessThan(40);
  await jump(page).click();
  await expect.poll(() => left(page)).toBeLessThanOrEqual(2);
  await expect(jump(page)).toHaveCount(0);
  await expect(row(page, 810039)).not.toHaveAttribute('data-new', /.*/);
  // Nothing new below: not for a little way up, only from a screen.
  await list(page).evaluate((l) => { l.scrollTop -= l.clientHeight * 0.6; l.querySelectorAll('[data-new]').forEach((e) => e.removeAttribute('data-new')); });
  await page.waitForTimeout(300);
  await expect(jump(page)).toHaveCount(0);
  await list(page).evaluate((l) => { l.scrollTop -= l.clientHeight * 0.6; });
  await expect(jump(page)).toHaveAccessibleName('Go to the newest message');
  await jump(page).click();
  await expect.poll(() => left(page)).toBeLessThanOrEqual(2);
});

test('over the keyboard, the button sits above the box and leaves the keyboard up', async ({ page }) => {
  test.skip(!phone(), 'a phone thing');
  await page.addInitScript(() => {
    const real = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')!.get!;
    Object.assign(window, { keyboard: 0 });
    Object.defineProperty(VisualViewport.prototype, 'height', { get() { return real.call(this) - (window as unknown as { keyboard: number }).keyboard; } });
  });
  await long(page, 15);
  await page.goto(SITE);
  await expect(jump(page)).toBeVisible();
  await page.getByRole('combobox', { name: 'Reply' }).tap();
  await page.evaluate(() => { Object.assign(window, { keyboard: 330 }); window.visualViewport!.dispatchEvent(new Event('resize')); });
  const inView = await page.evaluate(() => innerHeight) - 330;
  await expect.poll(async () => { const b = (await jump(page).boundingBox())!; return b.y + b.height; }).toBeLessThan(inView - 40);
  // The keyboard itself, drawn in for the picture.
  await page.evaluate((top) => { const k = document.createElement('div'); k.id = 'keys'; k.textContent = 'keyboard'; k.style.cssText = `position:fixed;inset:${top}px 0 0;background:#c9ccd3;color:#555;display:grid;place-items:center;pointer-events:none`; document.body.append(k); }, inView);
  await shoot(page, 'reading-jump-keyboard');
  await jump(page).tap();
  await expect.poll(() => left(page)).toBeLessThanOrEqual(2);
  await expect(page.locator('textarea:focus')).toHaveCount(1);
});

test('a kept reply shows as Draft in Your chats, until it is cleared', async ({ page }) => {
  const errors = watch(page), w = await long(page, 39);
  w.marks.push(mark('post:800001', { scope: 'game', game_id: GAME, last_read_id: 800002 }));
  await page.goto(SITE);
  await expect(row(page, 810039)).toBeVisible();
  const box = page.getByRole('combobox', { name: 'Reply' });
  await box.fill('Half a thought');
  await open(page);
  const rows = panel(page).locator('[data-your-chat]'), mine = rows.filter({ hasText: 'What are you playing' });
  await expect(mine.locator('[data-draft]')).toHaveText('Draft');
  await expect(mine).not.toContainText('Site line 39');
  await expect(rows.filter({ hasText: 'second key' }).locator('[data-draft]')).toHaveCount(0);
  await expect(rows.filter({ hasText: 'second key' })).toContainText('Third waterfall');
  await page.waitForTimeout(300);
  await shoot(page, 'reading-draft-tag');
  // After a refresh too.
  await page.goto('/builders');
  await open(page);
  await expect(mine.locator('[data-draft]')).toHaveCount(1);
  await mine.click();
  await expect(box).toHaveValue('Half a thought');
  await box.fill('');
  await open(page);
  await expect(mine).toContainText('Site line 39');
  await expect(mine.locator('[data-draft]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('reduced motion: the tint goes in one step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await long(page, 15);
  await page.goto(SITE);
  await expect(row(page, 810016)).toHaveAttribute('data-new', '');
  const steps = await row(page, 810016).evaluate((el) => new Promise<(string | null)[]>((ok) => {
    const all: (string | null)[] = [];
    new MutationObserver(() => { all.push(el.getAttribute('data-new')); if (!el.hasAttribute('data-new')) ok(all); }).observe(el, { attributes: true, attributeFilter: ['data-new'] });
  }));
  expect(steps).toEqual([null]);
  await jump(page).click();
  expect(await left(page)).toBeLessThanOrEqual(2);
});

test("a message's own link and coming Back still win over the new part", async ({ page }) => {
  const w = await long(page, 15);
  says(w, post(800050, 'Another one', 'Hello.', 1, 'general', 'site'));
  await page.goto(`${SITE}&msg=810030`);
  await expect(row(page, 810030)).toBeInViewport();
  await expect(divider(page)).toHaveCount(1);
  await page.waitForTimeout(800);
  await expect(row(page, 810030)).toBeInViewport();
  await list(page).evaluate((l) => { l.scrollTop = 300; });
  await page.waitForTimeout(300);
  const was = await list(page).evaluate((l) => l.scrollTop);
  await page.locator('[data-chat-header] nav').getByRole('link', { name: 'General' }).click();
  await expect(page).toHaveURL(/topic=general/);
  await page.goBack();
  await expect.poll(async () => Math.abs(await list(page).evaluate((l) => l.scrollTop) - was)).toBeLessThan(40);
});
