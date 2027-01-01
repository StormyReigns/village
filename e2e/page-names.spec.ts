import { test, expect, type Page } from '@playwright/test';
import { cardOf, MADE_UP_PLAYER } from '../scripts/test-games.mjs';
import { asksItself, json as answer, fakeSignIn, shoot, supabaseUrl, watch } from './helpers';
import { message } from './forum-world';
import { mark, open, panel, reach } from './reach-world';

// Renaming a Page in Game settings (Build 49, docs/workshop.md, "Renaming a Page"), on a made-up game the tests may change
// (scripts/test-games.mjs): the real screen, the site's own server and its saved pages. The database's rules are checked
// in supabase/tests/page-names-check.mjs.
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const game = () => `made-up-${test.info().project.name}`;
const wide = () => test.info().project.name === 'desktop';
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const nameBox = (page: Page) => page.getByRole('region', { name: 'Pages', exact: true }).getByRole('textbox', { name: /^Name of the/ }).first();
const shortBox = (page: Page) => page.getByRole('region', { name: 'Pages', exact: true }).getByRole('textbox', { name: /in the phone bar$/ }).first();

async function settings(page: Page) {
  await page.goto(`/g/${game()}/workshop`);
  // A tap before the page has started up is lost.
  await expect(async () => {
    if (!await nameBox(page).isVisible()) await page.getByRole('button', { name: 'Game settings' }).click({ timeout: 1000 });
    await expect(nameBox(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}
/** Renames the game's first Page (its address is /units, whatever it's called), and waits until it's saved. */
async function rename(page: Page, title: string) {
  await settings(page);
  await nameBox(page).fill(title);
  // Saved, then the Workshop reads itself again. Leaving in the middle of that makes an iPhone load the Workshop over the
  // page being opened.
  const again = page.waitForResponse((r) => r.url().includes('/workshop') && r.request().method() === 'GET' && r.request().headers().rsc === '1' && !r.request().headers()['next-router-prefetch'], { timeout: 15_000 });
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(nameBox(page)).toHaveCount(0);
  await (await again).finished();
}
/** The Page's name in the app: its header at its first address, the nav, and the home's search. */
async function named(page: Page, title: string, short: string) {
  await page.goto(`/g/${game()}/units`);
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(`^${title}`));
  const tab = wide() ? page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: title }) : page.locator('.app-tabs a[data-tab="units"][aria-current="page"], .app-tabs [data-tab="units"] a').filter({ visible: true }).first();
  await expect(tab).toContainText(wide() ? title : short);
  await fits(page);
  await shoot(page, `page-names-${short.toLowerCase()}`);
  await page.goto(`/g/${game()}`);
  const search = page.getByLabel('Search the app');
  await expect(search).toHaveAttribute('placeholder', new RegExp(short, 'i'));
  await expect(async () => { await search.fill(''); await search.fill('Rowan'); await expect(page.locator('[data-found-group]', { hasText: `${title} · Heroes` }).getByRole('link', { name: /Rowan/ })).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 15_000 });
}

test('a moderator renames a Page: the new name is everywhere, old links still open it, and it can be named back', async ({ page }) => {
  const errors = watch(page), w = await reach(page), g = game(), card = cardOf(g);
  // reach signs in the usual made-up player; this one moderates the made-up games.
  await fakeSignIn(page, 30, MADE_UP_PLAYER);
  for (const t of ['my_chats', 'my_chat_counts']) await page.unroute(`${supabaseUrl()}/rest/v1/rpc/${t}*`);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/my_chat_counts*`, (r) => answer(r, [{ threads: 0, mentions: 0, total: 0 }]));
  await page.route(`${supabaseUrl()}/rest/v1/rpc/my_chats*`, (r) => answer(r, [{ ...mark(`card:${card}`, { scope: 'game', game_id: g, follow: 'self', last_read_id: 800021 }), unread: 0, last_id: 800021, last_at: w.rows.at(-2)!.created_at,
    looked: true, home: `card:${card}`, title: 'Rowan', page: 'Climbers of the tower', last: { body: 'She keeps the top floor.', spoiler: false, kind: 'chat', by: 'Kestrel', pictures: 0 } }]));
  await page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => answer(r, [{ game_id: g }]));
  w.rows.push(message(800021, 'She keeps the top floor.', 2, { game_id: g, thread_key: `card:${card}` }),
    message(800022, `Look at <#${g}:card:${card}> before you climb.`, 1, { scope: 'site', game_id: null, thread_key: 'post:800005' }));

  // A run that was stopped halfway leaves the new name behind (the made-up games live as long as the test copy does).
  const was = 'Units', wasShort = 'Units';
  await settings(page);
  if (await nameBox(page).inputValue() !== was) { await rename(page, was); await settings(page); }
  // The word in the bar follows the name; typed back, nothing has changed. Two Pages can't share a name.
  await nameBox(page).fill('Climbers of the tower');
  await expect(shortBox(page)).toHaveValue('Climbers');
  await expect(page.getByRole('list', { name: 'Renamed Pages' })).toContainText('Climbers of the tower');
  await nameBox(page).scrollIntoViewIfNeeded();
  await fits(page);
  await shoot(page, 'page-names-settings');
  await nameBox(page).fill('world');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Two Pages are called' })).toBeVisible();
  await nameBox(page).fill(was);
  await expect(shortBox(page)).toHaveValue(wasShort);

  await rename(page, 'Climbers of the tower');
  await named(page, 'Climbers of the tower', 'Climbers');

  // A link to an entry, and the address it's shared by.
  for (const link of [`/g/${g}/units?e=heroes.rowan`, `/g/${g}/units/heroes.rowan`]) {
    await page.goto(link);
    await expect(page).toHaveURL(new RegExp(`/g/${g}/units\\?e=heroes\\.rowan`));
    await expect(page.getByRole('dialog').filter({ hasText: 'Rowan' }).or(page.getByText('Keeps the tower.')).first()).toBeVisible();
  }
  // A chat about its entry: its path on the forum home has the new name.
  await page.goto('/builders');
  await open(page);
  await expect(panel(page).getByRole('link', { name: /Rowan/ })).toContainText('Climbers of the tower');
  await shoot(page, 'page-names-chats');
  await panel(page).getByRole('link', { name: /Rowan/ }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${g}/forum\\?chat=card:${card}`));
  await expect(page.getByRole('region', { name: 'Thread: Rowan' })).toContainText('She keeps the top floor.');
  // A "#" card in another chat opens the entry on its Page.
  await page.goto('/forum?chat=post:800005');
  // A tap on the name or the card opens his card over the chat (Build 65); the card's arrow is the way to the Page.
  await page.locator('#msg-800022').getByRole('link', { name: /^Go to Rowan/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`/g/${g}/units\\?e=heroes\\.rowan`));
  await expect(page.getByRole('heading', { level: 1, name: 'Climbers of the tower' })).toBeAttached();

  await rename(page, was);
  await named(page, was, wasShort);
  // Safari calls a request cut short by the next page an access control error. And this game is newer than the site's build, so its addresses
  // go to a twin (src/lib/fresh.ts): Next, which has seen other games' forums, asks ahead for this one's the usual way, and is told no.
  // The tap itself still opens it, as it does above.
  const askedAhead = new RegExp(`404 \\(Not Found\\) \\S+/g/${g}/forum\\?\\S*_rsc=`);
  expect(errors.filter((e) => !e.includes('due to access control checks') && !askedAhead.test(e)), 'console errors').toEqual([]);
});

test('anyone else signed in sends a rename as a Draft, with what the Page was called', async ({ page }) => {
  const errors = watch(page), sent: Record<string, unknown>[] = [];
  await fakeSignIn(page, 30);
  await asksItself(page);
  await page.route(`${supabaseUrl()}/rest/v1/drafts*`, (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    sent.push(r.request().postDataJSON());
    return answer(r, { id: '00000000-0000-4000-8000-0000000000d9' }, 201);
  });
  await page.route(`${supabaseUrl()}/rest/v1/draft_credits*`, (r) => (r.request().method() === 'POST' ? answer(r, [], 201) : r.fallback()));
  await page.route(`${supabaseUrl()}/rest/v1/draft_views*`, (r) => answer(r, [], 201));
  // The Page the other test leaves alone, since both share the made-up game.
  await settings(page);
  await page.getByRole('textbox', { name: 'Name of the World Page' }).fill('Floors');
  await expect(page.getByRole('button', { name: 'Save settings' })).toHaveCount(0);
  await page.locator('#entry-actions').getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ game_id: game(), block_key: '@game', action: 'game',
    content: { game: { pages: [{ key: 'world', title: 'Floors', short: 'Floors' }] }, before: { pages: [{ key: 'world', title: 'World', short: 'World' }] } } });
  expect(errors, 'console errors').toEqual([]);
});
