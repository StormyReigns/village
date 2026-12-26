import { test, expect, type Page } from '@playwright/test';
import { GAME, message, post, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Pictures that sit in the talk, the wide column, the arrows at the right of the line, and chats that are there before
// the database answers (docs/forums.md, "One shell" and "Fast to open").
const phone = () => test.info().project.name === 'phone';
const art = (path: string, w: number, h: number) => ({ path: `_site/x/${path}.webp`, w, h });
const svg = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#fff"/><circle cx="50%" cy="50%" r="20%" fill="#7a3b52"/></svg>`;
const inPost = { scope: 'site', game_id: null, thread_key: 'post:800005' };

async function open(page: Page): Promise<World> {
  const w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  const draw = (r: import('@playwright/test').Route) => { const [, a, b] = /(\d+)x(\d+)/.exec(decodeURIComponent(r.request().url())) ?? ['', '800', '600']; return r.fulfill({ contentType: 'image/svg+xml', body: svg(Number(a), Number(b)) }); };
  await page.route(`${supabaseUrl()}/storage/v1/object/public/chat-images/**`, draw);
  await page.route(/\/_next\/image\?url=[^&]*chat-images/, draw);
  return w;
}

test('a picture is as wide as it is, never in a box across the chat; several are one tile', async ({ page }) => {
  const errors = watch(page), w = await open(page);
  const shapes: [number, number, number][] = [[840001, 1600, 1554], [840002, 720, 1600], [840003, 1600, 900], [840004, 200, 120]];
  for (const [id, a, b] of shapes) w.rows.push(message(id, '', 2, { ...inPost, attachments: [art(`${a}x${b}`, a, b)] }));
  for (const n of [2, 3, 4]) w.rows.push(message(840010 + n, '', 1, { ...inPost, attachments: Array.from({ length: n }, (_, i) => art(`80${i}x600`, 800, 600)) }));
  await page.goto('/forum?chat=post:800005');
  for (const [id, a, b] of shapes) {
    const row = page.locator(`#msg-${id}`);
    await row.scrollIntoViewIfNeeded();
    await expect(row.locator('img[data-there]')).toBeVisible();
    const [frame, pic, room] = await row.evaluate((el) => ['.chat-picture-open', 'img[data-there]', '.chat-picture'].map((s) => { const r = el.querySelector(s)!.getBoundingClientRect(); return [r.width, r.height]; }));
    expect(Math.abs(frame[0] - pic[0]) + Math.abs(room[0] - pic[0]), `${a}x${b}: nothing beside it`).toBeLessThanOrEqual(1);
    expect(pic[0], 'never blown up').toBeLessThanOrEqual(a);
    expect(pic[1], 'held to a comfortable height').toBeLessThanOrEqual((phone() ? 352 : 448) + 1);
    expect(Math.abs(pic[0] / pic[1] - Math.max(0.42, a / b)), 'its own shape').toBeLessThan(0.03);
  }
  await shoot(page, 'chat-pictures-one');
  for (const n of [2, 3, 4]) {
    const row = page.locator(`#msg-${840010 + n}`);
    await row.scrollIntoViewIfNeeded();
    await expect(row.locator('img[data-there]')).toHaveCount(n);
  }
  await shoot(page, 'chat-pictures-many');
  expect(errors).toEqual([]);
});

test('the path is on the left and both arrows at the right end', async ({ page }) => {
  const errors = watch(page), w = await open(page);
  w.rows.push(post(840050, 'Another post', 'Words.', 7, 'general', 'site'));
  await page.goto('/forum');
  const line = page.locator('[data-chat-header]:visible');
  // With nowhere to go yet, both are there and faint.
  await expect(line.locator('.ch-way')).toBeVisible();
  await expect(line.locator('.ch-way button')).toHaveCount(0);
  await page.locator('[data-chat-row="post:800005"] a').click();
  await expect(page.locator('#msg-800005')).toBeVisible();
  const back = line.getByRole('button', { name: 'Back to Village forum' });
  await expect(back).toBeVisible();
  await expect(line.getByRole('button', { name: /^Forward to/ })).toHaveCount(0);
  const at = await line.evaluate((el) => {
    const x = (s: string) => el.querySelector(s)!.getBoundingClientRect(), l = el.getBoundingClientRect();
    return { path: x('nav').left, way: x('.ch-way').left, end: l.right - x('.ch-way').right, middle: l.left + l.width / 2 };
  });
  expect(at.path).toBeLessThan(at.middle);
  expect(at.way).toBeGreaterThan(at.middle);
  expect(at.end).toBeLessThanOrEqual(18);
  await shoot(page, 'chat-arrows');
  await back.click();
  await expect(page.getByRole('list', { name: 'Chats' })).toBeVisible();
  // Only the way forward is left, in the same spot it had beside the other.
  await expect(line.getByRole('button', { name: 'Forward to What are you playing this week?' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a chat in the list is there on the tap, and one seen before is there with the database still thinking', async ({ page }) => {
  const errors = watch(page), w = await open(page);
  w.rows.push(message(840060, 'The newest words.', 1, inPost));
  let hold: Promise<void> | null = null;
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, async (r) => { if (hold) await hold; return r.fallback(); });
  await page.goto('/forum');
  const card = page.locator('[data-chat-row="post:800005"]');
  await expect(card).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('village:kept:chat:') && k.includes('post:800005')))).toBe(true);
  let go = () => {};
  hold = new Promise((ok) => { go = ok; });
  await card.getByRole('link').click();
  await expect(page.locator('#msg-840060')).toBeVisible({ timeout: 3000 });
  // A refresh, still with no answer.
  await page.reload();
  await expect(page.locator('#msg-840060')).toBeVisible({ timeout: 8000 });
  // Then what changed since comes in, and what was taken away goes.
  w.rows.splice(w.rows.findIndex((r) => r.id === 840060), 1);
  w.rows.push(message(840061, 'Said since.', 0, inPost));
  hold = null; go();
  await expect(page.locator('#msg-840061')).toBeVisible();
  await expect(page.locator('#msg-840060')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the path holds still under a press while the title arrives', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  let free = () => {};
  const wait = new Promise<void>((ok) => { free = ok; });
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, async (r) => { await wait; return r.fallback(); });
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  const path = page.locator('[data-chat-header] nav').first(), up = path.getByRole('link', { name: "Fortune's Weave" });
  await expect(up).toBeVisible();
  await expect(page.locator('[data-follow]').first()).toBeAttached();
  await page.waitForTimeout(1000);
  const box = (await up.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  free();
  await expect(page.locator('#msg-800001')).toBeAttached();
  expect(await up.boundingBox()).toEqual(box);
  await expect(path.getByRole('link').last()).toHaveText('Chat');
  await page.mouse.up();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  expect(errors).toEqual([]);
});

test('a card that fills in late leaves the newest message in view', async ({ page }) => {
  const errors = watch(page), w = await open(page);
  for (let i = 0; i < 20; i++) w.rows.push(message(840070 + i, i === 17 ? `See <#fortunes-weave:card:${w.card}>` : `Line ${i}.`, 3 - i / 10, inPost));
  await page.route(`${supabaseUrl()}/rest/v1/card_pointers*`, async (r) => { await new Promise((ok) => setTimeout(ok, 1200)); return r.fallback(); });
  await page.goto('/forum?chat=post:800005');
  // Its loading shape first, so the card really does come late.
  await expect(page.locator('#msg-840087').getByLabel('Loading a link')).toBeAttached();
  await expect(page.locator('#msg-840087 [data-link-card="entry"]')).toContainText('Eshmel');
  await page.waitForTimeout(300);
  expect(await page.locator('[data-chat-list]').evaluate((l) => l.scrollHeight - l.scrollTop - l.clientHeight)).toBeLessThanOrEqual(2);
  await expect(page.locator('#msg-840089')).toBeInViewport();
  expect(errors).toEqual([]);
});

test("the page's HTML asks for the open chat, and the app doesn't ask again", async ({ page }) => {
  const errors = watch(page), asked: string[] = [];
  await open(page);
  // Signed out: signed in, it's read once more when the account is known.
  await page.context().clearCookies();
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, (r) => { const q = new URL(r.request().url()).searchParams; if (q.get('or')) asked.push(q.has('apikey') ? 'early' : 'app'); return r.fallback(); });
  await page.route(`${supabaseUrl()}/auth/v1/user`, (r) => json(r, {}, 200));
  await page.goto('/forum?chat=post:800005');
  await expect(page.locator('#msg-800005')).toBeVisible();
  await page.waitForTimeout(500);
  expect(asked[0]).toBe('early');
  expect(asked.filter((a) => a === 'app').length, 'at most one more, from strict mode in development').toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
