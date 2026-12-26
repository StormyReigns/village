import { test, expect, type Page } from '@playwright/test';
import { GAME, KESTREL, message, NAME, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, watch } from './helpers';

// Build 33 (docs/forums.md, "Avatar card"): a tap on a name or an avatar slides a card of what they built out of the avatar.
// Only a tap, from Build 44: it used to come out by itself too.
const WREN = '55555555-5555-4555-8555-555555555555';
const SITE = '/forum?chat=post:800005', IN_GAME = `/g/${GAME}/forum?chat=post:800001`;
const OTHER = 'ocarina-of-time';

/** A long talk in the site's and the game's forum. `who` says whose each line is, the oldest first. */
async function talk(page: Page, who: (i: number) => string = (i) => (i % 2 ? WREN : KESTREL)) {
  const w = await world();
  const line = (base: number, more: object) => { for (let i = 0; i < 40; i++) w.rows.push(message(base + i, `Line ${i}, with a few words in it.`, 5 - i / 10, { ...more, author_id: who(i) })); };
  line(840000, { scope: 'site', game_id: null, thread_key: 'post:800005' });
  line(841000, { thread_key: 'post:800001' });
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.route('**/api/builders', (r) => json(r, { [KESTREL]: { changes: 45, username: 'kestrel_fw', founding: 12 }, [WREN]: { changes: 0 } }));
  await page.route('**/api/highlights', (r) => json(r, { [KESTREL]: { [GAME]: [12, 3, 1, 0], [OTHER]: [8, 0, 0, 0] } }));
  // The other hints have been seen, so nothing else is waiting its turn.
  await page.addInitScript(() => localStorage.setItem('village:hints', JSON.stringify(Object.fromEntries(['message-hold', 'chat-bubble', 'chat-back'].map((k) => [k, { shown: 3, done: true }])))));
}
const card = (page: Page) => page.locator('[data-avatar-card]');
/** Scrolls so message `id` is in the middle of the screen. */
async function stopOn(page: Page, id: number) {
  await expect(page.locator(`#msg-${id}`)).toBeAttached();
  await page.locator(`#msg-${id}`).evaluate((el) => {
    const box = el.closest('[data-chat-list]')!, r = el.getBoundingClientRect();
    box.scrollTop += r.top + r.height / 2 - innerHeight / 2;
  });
}
async function open(page: Page, path: string, id: number) {
  await page.goto(path);
  await expect(page.locator(`#msg-${id}`)).toBeAttached();
  await page.waitForTimeout(600);
  await stopOn(page, id);
}

test('a tap brings it out of that very avatar, and it slides back by itself', async ({ page }) => {
  const errors = watch(page);
  await talk(page);
  await open(page, SITE, 840020);
  await page.locator('#msg-840020 [data-avatar]').click();
  await expect(card(page).locator('[data-highlight]')).toHaveText(['20 entries live across 2 games', 'Founding Builder #12', 'Keeper']);
  await page.waitForTimeout(350);
  const a = (await page.locator('#msg-840020 [data-avatar]').boundingBox())!, c = (await card(page).boundingBox())!;
  expect(Math.abs(c.x - a.x)).toBeLessThanOrEqual(8);
  expect(Math.min(Math.abs(a.y - c.y - c.height), Math.abs(c.y - a.y - a.height))).toBeLessThanOrEqual(8);
  await shoot(page, 'avatar-card');
  await page.mouse.move(2, 2);
  await expect(card(page)).toHaveCount(0, { timeout: 5500 });
  expect(errors).toEqual([]);
});

test('never by itself, however long you stop on a message', async ({ page }) => {
  await talk(page);
  await open(page, SITE, 840020);
  await page.waitForTimeout(9000);
  await expect(card(page)).toHaveCount(0);
});

test('a tap opens it at once, one at a time, and it opens their profile; Back returns', async ({ page }) => {
  const errors = watch(page);
  await talk(page);
  await open(page, IN_GAME, 841020);
  const kestrel = page.locator('#msg-841020 [data-avatar]'), wren = page.locator('#msg-841021 [data-avatar]');
  const words = `Kestrel, 12 entries live in ${NAME}, Founding Builder #12, Keeper`;
  await expect(kestrel).toHaveAccessibleName(words);
  await kestrel.click();
  await expect(card(page)).toHaveAttribute('data-avatar-card', 'out', { timeout: 1000 });
  await expect(card(page).locator('[data-highlight]'), 'this game’s work only').toHaveText(words.split(', ').slice(1));
  await page.waitForTimeout(350);
  await shoot(page, 'avatar-card-game');
  await wren.click();
  await expect(card(page)).toHaveCount(1);
  await expect(card(page)).toContainText('See their profile');
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
  await kestrel.click();
  await card(page).click();
  await expect(page).toHaveURL(/\/u\/kestrel_fw$/);
  await page.goBack();
  await expect(page).toHaveURL(/chat=post:800001/);
  await expect(page.locator('#msg-841020')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('reduced motion: a tap still opens it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await talk(page);
  await open(page, SITE, 840020);
  await page.locator('#msg-840020 [data-avatar]').click();
  await expect(card(page)).toBeVisible();
});

for (const skin of ['pixel', 'fantasy']) {
  test(`it looks the same in the ${skin} skin, as everything in a chat does`, async ({ page }) => {
    await talk(page);
    await page.addInitScript(([g, s]) => localStorage.setItem(`village:${g}:skin`, JSON.stringify(s)), [GAME, skin]);
    await open(page, IN_GAME, 841020);
    await page.locator('#msg-841020 [data-avatar]').click();
    await expect(page.locator(`.skin-portal[data-look="${skin}"]:not([data-skin]) [data-avatar-card]`)).toBeVisible();
    await page.waitForTimeout(350);
    await shoot(page, `avatar-card-${skin}`);
  });
}
