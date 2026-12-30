import { test, expect, type Page } from '@playwright/test';
import { author, GAME, KESTREL, ME, message, post } from './forum-world';
import { badge, bubble, inSite, mark, open, panel, reach, says } from './reach-world';
import { skinKey } from '../src/lib/skins';
import { json, shoot, supabaseUrl, watch } from './helpers';

// Build 29 (docs/forums.md, "Always in reach"): the bubble by the logo in every header, its number, following, tagging
// and the forum home's Yours, over the stand-in database in reach-world.ts.

/** Coming back to the tab reads the number again, as its live line would. */
const look = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });

for (const [name, path] of [['a game page', `/g/${GAME}`], ['a Village page', '/builders'], ['the site forum', '/forum'], ['the front page', '/']]) {
  test(`the bubble on ${name}: 44px, clear of the logo's link, and it opens the forum home`, async ({ page }) => {
    test.skip(name === 'a game page' && test.info().project.name === 'phone', "there its number is on the Forum tab (header.spec.ts)");
    const errors = watch(page);
    await page.goto(path);
    await expect(bubble(page)).toHaveCount(1);
    const box = (await bubble(page).boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    // Every part of the button is the button's, not the logo's (or the bar's next thing).
    const owned = await bubble(page).evaluate((el) => {
      const r = el.getBoundingClientRect(), miss: string[] = [];
      for (const x of [0.12, 0.5, 0.88]) for (const y of [0.12, 0.5, 0.88]) {
        const at = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
        if (!el.contains(at)) miss.push(`${x},${y}: ${at?.outerHTML.slice(0, 80)}`);
      }
      return miss;
    });
    expect(owned).toEqual([]);
    await open(page);
    await expect(panel(page)).toContainText('Sign in to follow chats');
    await expect(page).toHaveURL(new RegExp(`${path.startsWith('/g/') ? path : ':\\d+'}/forums$`));
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${path.replace('/', '\\/')}$`));
    // The logo still goes home.
    await expect(page.getByRole('link', { name: 'Village square' }).first()).toHaveAttribute('href', '/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test('the bubble is there in each skin, or the Forum tab in its place', async ({ page }) => {
  // The first visit's pop has been seen, so the pictures show it at rest.
  await page.addInitScript(() => localStorage.setItem('village:hints', JSON.stringify({ 'chat-bubble': { shown: 1, done: false } })));
  for (const skin of ['pixel', 'fantasy']) {
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [skinKey(GAME), JSON.stringify(skin)]);
    await page.goto(`/g/${GAME}`);
    await expect(page.locator(`[data-skin="${skin}"]`).first()).toBeAttached();
    await expect(test.info().project.name === 'phone' ? page.locator('.app-tabs > li:not(.app-tab-copy) [data-forum-tab]') : bubble(page)).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => {});
    await shoot(page, `reach-skin-${skin}`);
  }
});

test('the number counts a tag, a reply and a followed post, never other talk; reading clears each', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  w.marks.push(mark('post:800005', { follow: 'self' }), mark('post:800001', { scope: 'game', game_id: GAME, last_read_id: 800002 }), mark('post:800006', { scope: 'talk', last_read_id: 800006 }));
  await page.goto('/builders');
  await expect(bubble(page)).toHaveAccessibleName('Chats');
  // Talk in a forum, and in a chat only posted in: not for you.
  says(w, post(800050, 'Anyone here?', 'Hello.', 0, 'help'));
  says(w, message(800051, 'Still looking.', 0, { thread_key: 'post:800001' }));
  await look(page);
  await page.waitForTimeout(600);
  await expect(badge(page)).toHaveCount(0);
  // A followed chat's new post, a reply to you, a tag.
  says(w, inSite(800052, 'Hades, again.', 0));
  await look(page);
  await expect(badge(page)).toHaveText('1');
  says(w, message(800053, 'Same here.', 0, { thread_key: 'post:800001' }), 'reply');
  await look(page);
  await expect(badge(page)).toHaveText('2');
  says(w, message(800054, `Ask <@${ME}>.`, 0, { scope: 'talk', game_id: null, thread_key: 'post:800006' }), 'tag');
  await look(page);
  await expect(badge(page)).toHaveText('3');
  await expect(bubble(page)).toHaveAccessibleName('Chats, 3 new');
  await shoot(page, 'reach-badge');
  // The tag is news in the inbox too, and opening that doesn't read the chat.
  await page.route(`${supabaseUrl()}/rest/v1/profiles?*id=in*`, (r) => json(r, [author(KESTREL)]));
  // (Its live line has no stand-in here, so the page is opened again.)
  await page.reload();
  await page.getByRole('button', { name: 'Inbox, 2 new' }).click();
  await expect(page.getByText('Kestrel mentioned you')).toBeVisible();
  await expect(page.getByText('Kestrel replied to you')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Inbox', exact: true })).toBeVisible();
  await expect(badge(page)).toHaveText('3');
  // Reading one chat clears that one's.
  await page.goto('/talk?chat=post:800006');
  await expect(page.locator('#msg-800054')).toBeVisible();
  await expect(badge(page)).toHaveText('2');
  await page.goto('/forum?chat=post:800005');
  await expect(badge(page)).toHaveText('1');
  expect(errors).toEqual([]);
});

test('follow and unfollow in one tap; a chat you start is followed', async ({ page }) => {
  const w = await reach(page);
  await page.goto('/forum?chat=post:800005');
  const follow = page.locator('[data-follow]:visible');
  await expect(follow).toHaveText('Follow');
  await follow.click();
  await expect(follow).toHaveText('Following');
  await expect.poll(() => w.marks.find((m) => m.thread_key === 'post:800005')?.follow).toBe('self');
  await shoot(page, 'reach-following');
  await follow.click();
  await expect(follow).toHaveText('Follow');
  await expect.poll(() => w.marks.find((m) => m.thread_key === 'post:800005')?.follow).toBe('off');
  await page.goto('/forum');
  await page.getByRole('button', { name: 'New post' }).click();
  await page.getByRole('textbox', { name: 'Title' }).fill('Mine from the start');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/chat=post:/);
  await expect(follow).toHaveText('Following');
});

test('yours: every place, a tag first, then what is new; opens at the last message read', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  for (let i = 0; i < 40; i++) says(w, inSite(810000 + i, `Site line ${i}.`, 7 - i / 10));
  says(w, message(820000, `<@${ME}> see this?`, 1, { scope: 'talk', game_id: null, thread_key: 'post:800006' }), 'tag');
  w.marks.push(mark('post:800005', { follow: 'auto', last_read_id: 810010 }), mark('post:800001', { scope: 'game', game_id: GAME, last_read_id: 800002 }),
    mark(`card:${w.card}`, { scope: 'game', game_id: GAME, follow: 'self', last_read_id: 800004 }));
  await page.goto('/builders');
  await expect(badge(page)).toHaveText('30');
  await open(page);
  const rows = panel(page).locator('[data-your-chat]');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Village talk › Bugs');
  await expect(rows.nth(0)).toContainText('The map jumps when I zoom');
  await expect(rows.nth(0)).toContainText('Kestrel: @you see this?');
  await expect(rows.nth(1)).toContainText('What are you playing this week?');
  await expect(rows.nth(1)).toContainText('29 new');
  await expect(rows.nth(2)).toContainText('Eshmel');
  await expect(rows.nth(2)).toContainText('Kestrel: Is her chapter 3 line right?');
  await expect(rows.nth(3)).toContainText('Help');
  await page.waitForTimeout(300);
  await shoot(page, 'reach-your-chats');
  // Tagged lists messages, not chats (chat-follow-ups.spec.ts).
  await panel(page).getByRole('button', { name: 'Tagged' }).click();
  await expect(rows).toHaveCount(0);
  await expect(panel(page).locator('[data-tagged]')).toHaveCount(1);
  await panel(page).getByRole('button', { name: 'Unread' }).click();
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: 'What are you playing' }).click();
  await expect(page).toHaveURL(/\/forum\?chat=post:800005$/);
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('#msg-810010')).toBeInViewport();
  await expect(page.locator('#msg-810039')).not.toBeInViewport();
  // Read as far as it's been seen, and to the end once scrolled there.
  await expect.poll(() => w.marks[0].last_read_id).toBeGreaterThan(810009);
  expect(w.marks[0].last_read_id).toBeLessThan(810039);
  await page.locator('#msg-810039').evaluate((el) => { el.closest('ul')!.scrollTop = 1e6; });
  await expect.poll(() => w.marks[0].last_read_id).toBe(810039);
  await expect(badge(page)).toHaveText('1');
  // Back is the list as it was left: Unread, with the chat just read still in it. Back again, the page before.
  await page.goBack();
  await expect(page).toHaveURL(/\/forums\?show=unread$/);
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('What are you playing');
  await expect(rows.nth(1)).not.toContainText('29');
  await page.goBack();
  await expect(page).toHaveURL(/\/builders$/);
  await expect(panel(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('nothing yet: a friendly line, and the forums are right there', async ({ page }) => {
  await reach(page);
  await page.goto('/builders');
  await open(page);
  await expect(panel(page)).toContainText('No chats yet.');
  await panel(page).locator('[data-forum-row="_site"]').click();
  await expect(page).toHaveURL(/\/forum$/);
  await expect(panel(page)).toHaveCount(0);
});

test('"@" offers people in the chat first, then others by name', async ({ page }) => {
  const w = await reach(page);
  const ana = { id: '66666666-6666-4666-8666-666666666666', username: 'kesana', display_name: 'Kesana' };
  await page.route(`${supabaseUrl()}/rest/v1/profiles?*or=*`, (r) => json(r, [ana]));
  await page.goto('/forum?chat=post:800005');
  const box = page.getByRole('combobox', { name: 'Reply' });
  await expect(page.locator('#msg-800005')).toBeVisible();
  await box.fill('Hey ');
  await box.pressSequentially('@kes');
  const people = page.getByRole('listbox', { name: 'Mention someone' }).getByRole('option');
  await expect(people).toHaveCount(2);
  await expect(people.nth(0)).toContainText('@Kestrel');
  await people.nth(1).click();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.at(-1)?.body).toBe(`Hey <@${ana.id}>`);
  await expect(page.getByText('@Kesana')).toBeVisible();
});

/** The old front page (docs/home.md): its bar is its own. */
const OLD = '/?home=old';
test('the header stays on every Village page, over nothing it covers', async ({ page }) => {
  for (const path of ['/', OLD, '/forum', '/talk', '/builders', '/inbox', '/me', '/start', '/signin', '/offline', '/u/nobody-by-this-name']) {
    await page.goto(path);
    const bar = path === OLD ? page.locator('.home-bar') : page.locator('.top-bar:visible');
    await expect(bar, path).toHaveCount(1);
    // At the top, the page starts under the bar.
    if (path !== OLD) {
      const gap = await page.evaluate(() => {
        const bottom = [...document.querySelectorAll('.top-bar')].find((e) => (e as HTMLElement).offsetParent !== null || e.getBoundingClientRect().height)!.getBoundingClientRect().bottom;
        const main = [...document.querySelectorAll('main')].find((e) => e.getBoundingClientRect().height)!;
        return main.getBoundingClientRect().top - bottom;
      });
      expect(gap, `${path} starts under the bar`).toBeGreaterThanOrEqual(-0.5);
    }
    // However short the page, room to scroll.
    await page.addStyleTag({ content: '.page-layer::after { content: ""; display: block; height: 1500px; flex: none; }' });
    await page.evaluate(() => scrollTo({ top: 700, behavior: 'instant' }));
    await expect.poll(() => page.evaluate(() => scrollY), { message: path }).toBeGreaterThan(300);
    await expect.poll(async () => Math.round((await bar.boundingBox())!.y), { message: `${path} sticks` }).toBe(0);
    await expect(bubble(page), path).toBeInViewport();
    if (path === OLD) { await expect(bar).toHaveAttribute('data-stuck', ''); await shoot(page, 'reach-home-stuck'); }
  }
});

/** How often the bubble breathed over a minute and a half of the page's clock. */
async function breaths(page: Page) {
  await page.clock.install();
  await page.goto('/builders');
  await expect(bubble(page)).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.clock.runFor(90_000);
  return Number(await bubble(page).locator('.chat-bubble-art').getAttribute('data-breaths') ?? 0);
}
test('it breathes now and then', async ({ page }) => {
  const n = await breaths(page);
  expect(n).toBeGreaterThanOrEqual(2);
  expect(n).toBeLessThanOrEqual(4);
});
test('reduced motion: it never breathes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await breaths(page)).toBe(0);
});

test('the first visit has one pop, never again', async ({ page }) => {
  await page.goto('/builders');
  await expect(bubble(page)).toHaveAttribute('data-hint', '', { timeout: 10_000 });
  await expect(bubble(page)).not.toHaveAttribute('data-hint', '');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('village:hints')!)['chat-bubble'].shown)).toBe(1);
  await page.reload();
  await page.waitForTimeout(3500);
  await expect(bubble(page)).not.toHaveAttribute('data-hint', '');
});
