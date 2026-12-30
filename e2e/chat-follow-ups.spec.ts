import { test, expect, type Locator, type Page } from '@playwright/test';
import { GAME, KESTREL, ME, message, NAME, world, stand } from './forum-world';
import { badge, inSite, mark, open, panel, reach, says } from './reach-world';
import { blockTool, fakeSignIn, json, shoot, watch } from './helpers';

// Build 44 (docs/forums.md): the Tagged chip goes to the tag, the arrows are on every page, the avatar card comes out only
// on a tap, and a live box in a game's forum opens its chat. As a phone app on the home screen, there's no browser Back.
const line = (page: Page) => page.locator('[data-page-line]:visible');
const back = (page: Page) => line(page).getByRole('button', { name: /^Back to/ });
const ahead = (page: Page) => line(page).getByRole('button', { name: /^Forward to/ });
const fitsScreen = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
/** By the Page bar: on a phone it loops, so its copies off the screen are left out. */
const toUnits = (page: Page) => page.locator(`nav[aria-label="Pages"]:visible a[href="/g/${GAME}/units"]:not([tabindex="-1"])`).first().click();
/** In the middle of its chat, whatever is above and below it. */
const inTheMiddle = (page: Page, id: number) => expect.poll(() => page.locator(`#msg-${id}`).evaluate((el) => {
  const r = el.getBoundingClientRect(), l = el.closest('ul')!.getBoundingClientRect();
  return Math.abs((r.top + r.bottom) / 2 - (l.top + l.bottom) / 2) < l.height * 0.35;
})).toBe(true);
test.use({ actionTimeout: 15_000 });

test('Tagged lists the messages that tag you, and each opens its chat right there', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  for (let i = 0; i < 60; i++) says(w, i === 20 ? inSite(810020, `<@${ME}> is this the one you meant?`, 5) : inSite(810000 + i, `Site line ${i}.`, 7 - i / 10), i === 20 ? 'tag' : undefined);
  says(w, message(820000, `Ask <@${ME}> about her.`, 1, { thread_key: `card:${w.card}` }), 'tag');
  says(w, message(820001, 'A reply, not a tag.', 0.5, { thread_key: 'post:800001' }), 'reply');
  w.mentions[0].read_at = new Date().toISOString();
  w.marks.push(mark('post:800005', { last_read_id: 810059 }));
  await page.goto('/builders');
  await expect(badge(page)).toBeVisible();
  await open(page);
  await panel(page).getByRole('button', { name: 'Tagged' }).click();
  const rows = panel(page).locator('[data-tagged]');
  await expect(rows).toHaveCount(2);
  // Who, where and what they said; not the chat's title and its last words.
  await expect(rows.nth(0)).toContainText(NAME);
  await expect(rows.nth(0)).toContainText('Eshmel');
  await expect(rows.nth(0)).toContainText('Kestrel');
  await expect(rows.nth(0)).toContainText('Ask @you about her.');
  await expect(rows.nth(0)).toContainText('New');
  await expect(rows.nth(1)).toContainText('What are you playing this week?');
  await expect(rows.nth(1)).toContainText('is this the one you meant?');
  await expect(rows.nth(1)).not.toContainText('Site line 59');
  await page.waitForTimeout(300);
  await shoot(page, 'follow-tagged');
  await rows.nth(1).click();
  await expect(page).toHaveURL(/\/forum\?chat=post:800005&msg=810020$/);
  await expect(page.locator('#msg-810020')).toHaveAttribute('data-found', 'flash');
  await inTheMiddle(page, 810020);
  await expect(panel(page)).toHaveCount(0);
  // The same one again, from the chat it's in: it goes back to the message.
  await page.locator('#msg-810020').evaluate((el) => { el.closest('ul')!.scrollTop = 1e6; });
  await open(page);
  await panel(page).getByRole('button', { name: 'Tagged' }).click();
  await rows.nth(1).click();
  await inTheMiddle(page, 810020);
  // The other, in another game's chat about an entry.
  await open(page);
  await panel(page).getByRole('button', { name: 'Tagged' }).click();
  await rows.nth(0).click();
  await expect(page).toHaveURL(new RegExp(`chat=card:${w.card}`));
  await expect(page.locator('#msg-820000')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('the arrows are on every page, in the same place, and go one page at a time', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  await stand(page, await world());
  const seen: { path: string; inside: boolean; height: number }[] = [];
  for (const path of ['/', `/g/${GAME}`, `/g/${GAME}/units`, `/g/${GAME}/credits`, `/g/${GAME}/forum`, `/g/${GAME}/forum?chat=post:800001`, '/forum', '/talk', '/builders', '/inbox', '/me', '/start', '/signin', '/offline', '/u/nobody-by-this-name', `/g/${GAME}/workshop`, '/no-such-page']) {
    await page.goto(path);
    await expect(line(page), path).toBeVisible();
    await expect(line(page).locator('.ch-way'), path).toBeVisible();
    const where = line(page).getByRole('navigation', { name: 'Where this is' });
    // Home has only the arrows: "Village" alone there read as a stray title.
    if (path === '/') await expect(where).toHaveCount(0);
    else await expect(where.locator('.bar-root a'), path).toHaveText(/\/(forum|talk)/.test(path) ? 'Forums' : 'Village');
    await expect(page.locator('.ch-way:visible'), `one pair on ${path}`).toHaveCount(1);
    seen.push(await page.evaluate((path) => {
      const shown = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].find((e) => e.checkVisibility() && e.getBoundingClientRect().height)!.getBoundingClientRect();
      const bar = shown('.top-bar'), ch = shown('[data-page-line]'), way = shown('.ch-way');
      return { path, inside: way.top >= bar.top && way.bottom <= bar.bottom && ch.bottom <= bar.bottom, height: Math.round(bar.height) };
    }, path));
    await fitsScreen(page);
  }
  // In the header everywhere: the slim bar and the path's strip, which the front page has no need of.
  const [bar, strip] = test.info().project.name === 'phone' ? [48, 32] : [52, 30];
  for (const s of seen) expect(s, s.path).toMatchObject({ inside: true, height: s.path === '/' ? bar : bar + strip });
  // Safari calls a request cut short by the next page an access control error.
  expect(errors.filter((e) => !e.includes('404') && !e.includes('due to access control checks'))).toEqual([]);
});

test('back and forward without a browser: home, a game, a Page, its entry, the forum, a chat', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  await stand(page, await world());
  await page.goto('/');
  await expect(back(page)).toHaveCount(0);
  await page.locator(`a[href="/g/${GAME}"]:visible`).first().click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}$`));
  await expect(back(page)).toHaveAccessibleName('Back to Village');
  await shoot(page, 'follow-line-game');
  await toUnits(page);
  await expect(page).toHaveURL(/\/units$/);
  await expect(back(page)).toHaveAccessibleName(`Back to ${NAME}`);
  await shoot(page, 'follow-line-page');
  // The forum home, this game's forum first, then a post in it.
  await page.locator(`a[href="/g/${GAME}/forums"]:not(.chat-bubble):not([tabindex="-1"]):visible`).first().click();
  await expect(back(page)).toHaveAccessibleName('Back to Units');
  await page.locator('[data-forum-row]:visible').first().click();
  await expect(back(page)).toHaveAccessibleName('Back to Forums');
  await page.locator('[data-chat-row="post:800001"] a').click();
  await expect(back(page)).toHaveAccessibleName(`Back to ${NAME} forum`);
  // Someone's page from their card, and all the way home.
  await page.locator('#msg-800001 [data-avatar]').click();
  await page.locator('[data-avatar-card]').click();
  await expect(page).toHaveURL(/\/u\/kestrel_fw$/);
  await back(page).click();
  await expect(page).toHaveURL(/chat=post:800001/);
  // Made up, so there's no such page once it has looked.
  await expect(ahead(page)).toHaveAccessibleName(/^Forward to (@kestrel_fw|Not found)$/);
  for (const at of [/\/forum$/, /\/forums$/, /\/units$/, new RegExp(`/g/${GAME}$`), /\/$/]) { await back(page).click(); await expect(page).toHaveURL(at); }
  await expect(back(page)).toHaveCount(0);
  await ahead(page).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}$`));
  await ahead(page).click();
  await expect(page).toHaveURL(/\/units$/);
  // A refresh keeps both ways.
  await page.reload();
  await expect(back(page)).toHaveAccessibleName(`Back to ${NAME}`);
  await expect(ahead(page)).toHaveAccessibleName('Forward to Forums');
  expect(errors).toEqual([]);
});

test('a chat closed over a page leaves the arrows as they were, with the chat ahead', async ({ page }) => {
  const w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}`);
  await toUnits(page);
  await expect(back(page)).toHaveAccessibleName(`Back to ${NAME}`);
  const sheet = page.getByRole('dialog', { name: /^Discussion: / });
  // Open but slower than that: the next go only looks. Tapping again would hit the chat over the button.
  // The Block's chat: its bubble on a computer, behind "…" on a phone (Build 63).
  await expect(async () => { if (!await sheet.isVisible()) await blockTool(page, 'units', 'Chat'); await expect(sheet).toBeVisible({ timeout: 2000 }); }).toPass();
  await expect(sheet.getByRole('button', { name: 'Back to Units' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close discussion' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(back(page)).toHaveAccessibleName(`Back to ${NAME}`);
  await expect(ahead(page)).toBeVisible();
  await back(page).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}$`));
});

for (const skin of ['pixel', 'fantasy']) {
  test(`the line can be read in the ${skin} skin`, async ({ page }) => {
    await page.addInitScript(([g, s]) => localStorage.setItem(`village:${g}:skin`, JSON.stringify(s)), [GAME, skin]);
    await page.goto(`/g/${GAME}`);
    await toUnits(page);
    await expect(back(page)).toBeVisible();
    await page.waitForTimeout(500);
    await shoot(page, `follow-line-${skin}`);
  });
}

test('no avatar card while idle; a tap on a name or an avatar opens it, yours too', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  for (let i = 0; i < 30; i++) w.rows.push(inSite(810000 + i, `Line ${i}.`, 7 - i / 10, { author_id: i % 2 ? ME : KESTREL }));
  await page.route('**/api/builders', (r) => json(r, { [KESTREL]: { changes: 45, username: 'kestrel_fw', founding: 12 } }));
  await page.route('**/api/highlights', (r) => json(r, { [KESTREL]: { [GAME]: [12, 3, 1, 0] }, [ME]: { [GAME]: [4, 0, 0, 0] } }));
  await page.goto('/forum?chat=post:800005');
  await expect(page.locator('#msg-810029')).toBeVisible();
  const card = page.locator('[data-avatar-card]');
  // Twice as long as it used to wait.
  await page.waitForTimeout(8000);
  await expect(card).toHaveCount(0);
  const press = async (what: Locator, words: string, href: string) => {
    await what.click();
    await expect(card).toHaveCount(1);
    await expect(card).toContainText(words);
    await expect(card).toHaveAttribute('href', href);
    // Again: it goes back in.
    await what.click();
    await expect(card).toHaveCount(0);
  };
  await press(page.locator('#msg-810028 [data-avatar]'), '12 entries live', '/u/kestrel_fw');
  await press(page.locator('#msg-810028').getByRole('button', { name: 'Kestrel', exact: true }), '12 entries live', '/u/kestrel_fw');
  await press(page.locator('#msg-810029 [data-avatar]'), '4 entries live', '/u/newcomer');
  await press(page.locator('#msg-810029').getByRole('button', { name: 'You', exact: true }), '4 entries live', '/u/newcomer');
  await page.locator('#msg-810029 [data-avatar]').click();
  await page.waitForTimeout(350);
  await shoot(page, 'follow-own-card');
  await page.locator('#msg-810029').evaluate((el) => { el.closest('ul')!.scrollTop -= 60; });
  await expect(card, 'scrolling puts it away').toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a live box opens its chat, wherever it is tapped; the small link goes to her page', async ({ page }) => {
  const errors = watch(page), w = await world(), box = page.getByRole('region', { name: 'Chat: Eshmel' });
  await fakeSignIn(page, 30);
  await stand(page, w);
  const forum = async () => { await page.goto(`/g/${GAME}/forum`); await expect(box).toBeVisible(); await box.scrollIntoViewIfNeeded(); };
  await forum();
  await page.waitForTimeout(300);
  await shoot(page, 'follow-live-box');
  // Her name, her picture, a message in it, and the box's own edge.
  for (const spot of [box.getByRole('heading', { name: 'Eshmel' }), box.getByRole('list', { name: 'Latest messages' }), null]) {
    const at = spot ? (await spot.boundingBox())! : null, all = (await box.boundingBox())!;
    if (at) await page.mouse.click(at.x + 12, at.y + at.height / 2); else await page.mouse.click(all.x + all.width - 6, all.y + all.height - 6);
    await expect(page).toHaveURL(new RegExp(`/forum\\?chat=card:${w.card}`));
    await forum();
  }
  // Writing in it stays in the list.
  await box.getByRole('combobox').click();
  await box.getByRole('combobox').fill('Still here');
  await expect(page).toHaveURL(/\/forum$/);
  const small = box.getByRole('link', { name: 'See Eshmel in the app' });
  const chat = (await box.boundingBox())!, link = (await small.boundingBox())!;
  expect(link.width * link.height).toBeLessThan((chat.width * chat.height) / 8);
  await small.click();
  await expect(page).toHaveURL(/\/units\?e=/);
  expect(errors).toEqual([]);
});
