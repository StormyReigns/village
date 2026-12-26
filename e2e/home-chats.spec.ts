import { test, expect, type Page } from '@playwright/test';
import { at, KESTREL, ME, message, post, stand, world, type Row } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// The home's cards read as live chats (Build 45, docs/home.md, "Cards read as chats"): bubbles, who's talking, and a box that
// opens the chat ready to type in. A phone 390 px wide. What needs a real iPhone: whether its keyboard stays up on the way.
const feed = (page: Page) => page.locator('[data-home-feed]');
const cards = (page: Page) => feed(page).locator('[data-feed-row="thread"]');
const card = (page: Page, title: string) => cards(page).filter({ hasText: title });
const write = (page: Page, title: string) => card(page, title).locator('[data-feed-write]');
const box = (page: Page) => page.locator('[data-open-chat] .chat-box textarea:visible');
const PEOPLE = [KESTREL, '11111111-7777-4777-8777-777777777777', '22222222-7777-4777-8777-777777777777', '33333333-7777-4777-8777-777777777777'];
const NAMES = ['Kestrel', 'DekuNut', 'Momo', 'Ruin'];
const who = (id: string) => (PEOPLE.includes(id) ? { id, username: NAMES[PEOPLE.indexOf(id)].toLowerCase(), display_name: NAMES[PEOPLE.indexOf(id)] } : null);
const BUSY = 'Where do I find the second key?', CALM = 'Tank Eshmel actually works', EMPTY = 'Best class for a first run?', BARE = 'Anyone still playing?';

/** A busy chat (40 replies, four people), one quiet for days, one nobody has answered, and one that's only a title. */
async function talk(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('village:home-played', '1'));
  const w = await world(), by = (r: Row, i: number): Row => ({ ...r, author_id: PEOPLE[i % 4] });
  const said = ['Third waterfall, behind the statue.', 'You have to walk through it, not around it. Took me an hour to work that out.', 'Same here!', 'Found it. Thank you all.'];
  w.rows = [
    by(post(810001, BUSY, 'I have looked behind every waterfall.', 9, 'help'), 0),
    ...Array.from({ length: 40 }, (_, i) => by(message(810002 + i, `${said[i % 4]} (${i + 1})`, (40 - i) * 0.1, { thread_key: 'post:810001' }), i + 1)),
    by(post(810101, CALM, 'Hear me out.', 80, 'builds'), 2), by(message(810102, 'I believe you.', 70, { thread_key: 'post:810101' }), 3),
    by(post(810201, EMPTY, 'I like hitting things and not dying.', 5, 'help'), 1),
    { ...by(post(810301, BARE, '', 6, 'story'), 3), body: BARE },
  ];
  await stand(page, w, who);
  return w;
}

test.beforeEach(() => { test.skip(test.info().project.name !== 'phone', 'phones only'); });

test('every card shows what was said and a box to answer in; the busiest leads', async ({ page }) => {
  const errors = watch(page);
  await talk(page);
  await page.goto('/');
  await expect(cards(page)).toHaveCount(4);
  for (const c of await cards(page).all()) {
    expect(await c.locator('[data-bubble]').count()).toBeGreaterThan(0);
    await expect(c.locator('[data-feed-write]')).toHaveCount(1);
  }
  // The busiest: five messages, the newest last, larger, and how many are talking in place of the time.
  await expect(cards(page).first()).toContainText(BUSY);
  await expect(cards(page).first()).toHaveAttribute('data-leads', '');
  const lead = cards(page).first().locator('[data-bubble]');
  await expect(lead).toHaveCount(5);
  await expect(lead.last()).toContainText('(40)');
  await expect(card(page, BUSY).locator('[data-talking]')).toContainText('4 talking');
  await expect(card(page, BUSY).locator('time')).toHaveCount(0);
  await expect(write(page, BUSY)).toHaveText('Reply…');
  // A quiet one keeps its time, and shows its question with the answer under it.
  await expect(card(page, CALM).locator('[data-bubble]')).toContainText(['Hear me out.', 'I believe you.']);
  await expect(card(page, CALM).locator('time')).toHaveCount(1);
  await expect(card(page, CALM).locator('[data-talking]')).toHaveCount(0);
  const size = (title: string) => card(page, title).getByRole('heading').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(await size(BUSY)).toBeGreaterThan(await size(CALM));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await feed(page).scrollIntoViewIfNeeded();
  await shoot(page, 'home-chats');
  await feed(page).screenshot({ path: 'test-results/smoke/phone-home-chats-feed.png' });
  expect(errors).toEqual([]);
});

test('one nobody has answered is inviting: its opening message, and a way to say something first', async ({ page }) => {
  await talk(page);
  await page.goto('/');
  await expect(card(page, EMPTY).locator('[data-bubble]')).toHaveText(/DekuNut.*I like hitting things and not dying\./);
  await expect(write(page, EMPTY)).toHaveText('Say something first…');
  // Only a title: that is what was said, once.
  await expect(card(page, BARE).locator('[data-bubble]')).toHaveText(/Ruin.*Anyone still playing\?/);
  await expect(card(page, BARE).getByText(BARE)).toHaveCount(1);
});

test('the box opens that chat at its newest message, ready to type in', async ({ page }) => {
  const errors = watch(page);
  await talk(page);
  await fakeSignIn(page, 30);
  // Read up to its tenth message: by itself the chat would open there.
  await page.route(`${supabaseUrl()}/rest/v1/chat_thread_marks*`, (r) => json(r, [{ thread_key: 'post:810001', follow: null, last_read_id: 810010 }]));
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Signed in as/ })).toBeVisible();
  // In the tap itself something is being typed in already: that's what an iPhone's keyboard comes up for.
  expect(await write(page, BUSY).evaluate((e: HTMLElement) => { e.click(); return document.activeElement?.hasAttribute('data-reply-stand'); })).toBe(true);
  await expect(page).toHaveURL(/\/forum\?chat=post(:|%3A)810001$/);
  await expect(box(page)).toBeFocused();
  await expect(page.locator('[data-reply-stand]')).toHaveCount(0);
  await expect(page.locator('#msg-810041')).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.type('On my way');
  await expect(box(page)).toHaveValue('On my way');
  // It stays there once everything has loaded.
  await page.waitForTimeout(800);
  await expect(page.locator('#msg-810041')).toBeInViewport({ ratio: 0.9 });
  await shoot(page, 'home-chats-opened');
  expect(errors).toEqual([]);
});

test('the title opens the chat where it opens by itself, without the keyboard', async ({ page }) => {
  const errors = watch(page);
  await talk(page);
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/chat_thread_marks*`, (r) => json(r, [{ thread_key: 'post:810001', follow: null, last_read_id: 810010 }]));
  await page.goto('/');
  await card(page, BUSY).getByRole('heading').getByRole('link').click();
  await expect(page.locator('#msg-810011')).toBeInViewport();
  await expect(box(page)).not.toBeFocused();
  expect(errors).toEqual([]);
});

test('signed out, the box opens the chat at its newest, with the way to sign in', async ({ page }) => {
  await talk(page);
  await page.goto('/');
  await write(page, BUSY).tap();
  await expect(page.locator('#msg-810041')).toBeInViewport({ ratio: 0.9 });
  await expect(page.locator('[data-open-chat]').getByRole('button', { name: 'Sign in to chat' })).toBeInViewport();
  await expect(page.locator('[data-reply-stand]')).toHaveCount(0);
});

test('your own words are "You"; a spoiler post says only that', async ({ page }) => {
  const w = await talk(page);
  // Four cards at most.
  w.rows = w.rows.filter((r) => r.thread_key !== 'post:810301');
  w.rows.push({ ...message(810401, 'I did!', 0, { thread_key: 'post:810101' }), author_id: ME }, { ...post(810501, 'The last boss', 'It was the baker.', 1, 'story'), spoiler: true },
    message(810502, 'The baker!', 0, { thread_key: 'post:810501' }), { ...message(810503, 'Not hidden, still a secret', 0, { thread_key: 'post:810501' }), created_at: at(0) });
  await fakeSignIn(page, 30);
  await page.goto('/');
  await expect(card(page, CALM).locator('[data-bubble]').last()).toHaveText(/You.*I did!/);
  await expect(card(page, 'The last boss').locator('[data-bubble]')).toHaveText(/Spoilers inside/);
  await expect(feed(page)).not.toContainText(/baker|secret/);
});
