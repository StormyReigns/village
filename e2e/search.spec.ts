import { test, expect, type Page } from '@playwright/test';
import { author, GAME, KESTREL, ME, message, NAME, post, TOPICS, type Row } from './forum-world';
import { open, panel, reach, type Reach } from './reach-world';
import { json, realUrl, shoot, supabaseKey, supabaseUrl, watch } from './helpers';

// Build 41 (docs/forums.md, "Search"): one search across chats, entries and Blocks. What may be found at all (removed, made up,
// spoilers) is the database's, checked in supabase/tests/search-check.mjs; this stand-in answers as it does. Entries and Blocks
// are the real ones.
const OOT = 'ocarina-of-time';
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Search' });
const box = (page: Page) => sheet(page).getByRole('textbox', { name: 'Search chats, entries and Blocks' });
const group = (page: Page, name: string) => sheet(page).getByRole('region', { name });
const found = (page: Page, id: number) => sheet(page).locator(`[data-found-message="${id}"]`);
const chip = (page: Page, name: string) => sheet(page).getByRole('button', { name, exact: true });
const where = (page: Page) => sheet(page).getByLabel('Which forum or game');
test.use({ actionTimeout: 15_000 });

type Asked = { p_words: string; p_here: string | null; p_only: string | null; p_open: string[]; p_answered: boolean; p_things: boolean; p_from: string | null };
async function start(page: Page): Promise<Reach & { asked: Asked[]; /** What the closest matches were asked for. */ close: string[] }> {
  const w = Object.assign(await reach(page), { asked: [] as Asked[], close: [] as string[] });
  w.rows.push(
    message(800020, `The iron key opens it, see <#${GAME}:card:${w.card}>`, 2, { thread_key: 'post:800001', author_id: ME }),
    post(800021, 'Key to the ending', 'The butler did it.', 20, 'story'), message(800022, 'Any key will do', 1, { scope: 'site', game_id: null, thread_key: 'post:800005' }),
    message(800023, 'A rude key', 1, { thread_key: 'post:800001', removed_at: new Date().toISOString() }),
    message(800025, 'Which class suits Eshmel best?', 3, { thread_key: 'post:800003' }), message(800024, 'Bring a key', 7, { game_id: OOT }));
  w.rows.find((r) => r.id === 800021)!.spoiler = true;
  w.best[800001] = 800002;
  const topicOf = (r: Row | undefined) => TOPICS.find((t) => t.id === r?.topic_id);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/search_chats*`, (r) => {
    const a = r.request().postDataJSON() as Asked, near = r.request().url().includes('search_chats_close');
    // The closest: half the words will do.
    const enough = (n: number, of: number) => n >= (near ? Math.ceil(of / 2) : of);
    if (near) w.close.push(a.p_words); else w.asked.push(a);
    const place = (x: Row) => (x.scope === 'game' ? x.game_id! : `_${x.scope}`);
    const hits = w.rows.filter((x) => {
      const words = (x.spoiler ? x.body.split('\n')[0] : x.body).toLowerCase().split(/[^a-z0-9]+/);
      return !x.removed_at && enough(a.p_words.split(' ').filter((q) => words.some((y) => y.startsWith(q))).length, a.p_words.split(' ').length) && (!a.p_only || place(x) === a.p_only) && (!a.p_from || x.author_id === a.p_from)
        && (!a.p_things || x.body.includes('<#')) && (!a.p_answered || x.id in w.best || Object.values(w.best).includes(x.id));
    });
    return json(r, hits.sort((x, y) => Number(place(y) === a.p_here) - Number(place(x) === a.p_here) || y.id - x.id).map((x) => {
      const root = w.rows.find((y) => x.thread_key === `post:${y.id}`), who = author(x.author_id);
      return { id: x.id, scope: x.scope, game_id: x.game_id, thread_key: x.thread_key, about: root?.body.split('\n')[0] ?? 'Eshmel', topic_key: topicOf(root)?.key ?? null, topic_name: topicOf(root)?.name ?? null,
        body: x.spoiler ? x.body.split('\n')[0] : x.body, spoiler: x.spoiler, best: Object.values(w.best).includes(x.id), answered: Boolean(root && w.best[root.id]), created_at: x.created_at,
        author_id: x.author_id, username: who.username, display_name: who.display_name, avatar_url: null, picture: null };
    }));
  });
  return w;
}
/** Opens the search from a forum's line. */
const fromForum = async (page: Page, at = `/g/${GAME}/forum`) => {
  await page.goto(at);
  await expect(async () => { if (!await sheet(page).isVisible()) await page.locator('[data-chat-header]:visible, [data-topics]:visible').getByRole('button', { name: 'Search', exact: true }).click({ timeout: 1000 }); await expect(sheet(page)).toBeVisible({ timeout: 3000 }); }).toPass();
};

test('a word inside a reply finds that reply, and opens its chat at it', async ({ page }) => {
  const errors = watch(page), w = await start(page);
  await fromForum(page);
  await expect(box(page)).toBeFocused();
  await expect(where(page)).toHaveValue(GAME);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await shoot(page, 'search-line');
  await fromForum(page);
  await box(page).pressSequentially('statue', { delay: 20 });
  const hit = found(page, 800002);
  await expect(hit).toContainText(`${NAME} › Help › Where do I find the second key?`);
  await expect(hit.locator('mark')).toHaveText('statue');
  await expect(hit).toContainText('Best answer');
  // One question for the pause, not one a letter; and only this forum's.
  expect(w.asked.map((a) => [a.p_words, a.p_only])).toEqual([['statue', GAME]]);
  await hit.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp('chat=post:800001&msg=800002'));
  await expect(page.locator('#msg-800002')).toBeInViewport();
  await page.waitForTimeout(800);
  await shoot(page, 'search-opened');
  // Back is the search as it was, and Back again the forum.
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  await expect(box(page)).toHaveValue('statue');
  await expect(hit).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  await expect(page.getByRole('list', { name: 'Chats' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Back from a result: the words, chips, long list and place are all as they were, for one result after another', async ({ page }) => {
  const errors = watch(page), w = await start(page);
  for (let i = 0; i < 24; i++) w.rows.push(message(800100 + i, `Spare key number ${i}`, 30 + i, { thread_key: 'post:800003' }));
  await fromForum(page);
  await where(page).selectOption('');
  await box(page).fill('key');
  await sheet(page).getByLabel('From', { exact: true }).selectOption(KESTREL);
  // That answer is in.
  await expect.poll(() => w.asked.at(-1)?.p_from).toBe(KESTREL);
  await expect(sheet(page).locator('[data-search-results]')).toHaveAttribute('aria-busy', 'false');
  await group(page, 'Chats').getByRole('button', { name: /^Show all/ }).click();
  const results = sheet(page).locator('[data-search-results]'), down = () => results.evaluate((el) => el.scrollTop);
  for (const id of [800110, 800105]) {
    // The sheet has slid in: a click on something still moving makes Playwright scroll the list itself.
    await page.waitForTimeout(600);
    await found(page, id).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const at = await down(), asked = w.asked.length;
    expect(at).toBeGreaterThan(200);
    await found(page, id).click();
    await expect(page).toHaveURL(new RegExp(`msg=${id}`));
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator(`#msg-${id}`)).toBeInViewport();
    await page.goBack();
    await expect(found(page, id)).toBeInViewport();
    await expect.poll(async () => Math.abs(await down() - at)).toBeLessThanOrEqual(2);
    await expect(box(page)).toHaveValue('key');
    await expect(where(page)).toHaveValue('');
    await expect(sheet(page).getByLabel('From', { exact: true })).toHaveValue(KESTREL);
    // The result is ready for the keyboard, not the box, so no phone's keyboard comes up; and nothing was asked again.
    await expect(found(page, id)).toBeFocused();
    expect(w.asked.length).toBe(asked);
  }
  await page.waitForTimeout(300);
  await shoot(page, 'search-back');
  // A refresh there keeps it too, and the X still closes it onto the forum.
  await page.reload();
  await expect(box(page)).toHaveValue('key');
  await expect(found(page, 800105)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Close search' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  expect(errors).toEqual([]);
});

test('Back from an entry the search found, and the page under it is where it was', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  const under = `/g/${GAME}/units`;
  await page.goto(under);
  await expect(page.locator('#units [data-entry]').first()).toBeVisible();
  // Its rows have found their size: a place noted before that is a few pixels off (this failed 4 times in 5 on a phone).
  await page.waitForFunction(() => {
    const w = window as unknown as { tall?: number; since?: number }, tall = document.documentElement.scrollHeight;
    if (w.tall !== tall) { w.tall = tall; w.since = performance.now(); }
    return performance.now() - w.since! > 500;
  });
  await page.evaluate(() => window.scrollTo({ top: 400, behavior: 'instant' }));
  const top = await page.evaluate(() => scrollY);
  expect(top).toBeGreaterThan(100);
  await open(page);
  await panel(page).getByRole('button', { name: 'Search chats, entries and Blocks' }).click();
  await box(page).fill('statue');
  await found(page, 800002).click();
  await expect(page).toHaveURL(/chat=post:800001/);
  await page.goBack();
  await expect(box(page)).toHaveValue('statue');
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).pathname).toBe(under);
  await expect.poll(async () => Math.abs(await page.evaluate(() => scrollY) - top)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('no message with every word: the closest, said so, with a way to ask', async ({ page }) => {
  const errors = watch(page), w = await start(page);
  await fromForum(page);
  await box(page).fill('stuck on the second key zyzzyva');
  const near = group(page, 'Closest chats');
  await expect(near).toContainText('No message has every word. These come closest');
  await expect(found(page, 800001)).toBeVisible();
  expect(w.close).toEqual(['stuck second key zyzzyva']);
  await page.waitForTimeout(400);
  await shoot(page, 'search-closest');
  // With every word there it's asked no second time, nor for one word.
  await box(page).fill('second key');
  await expect(group(page, 'Chats').getByRole('heading')).toHaveText('Chats');
  await box(page).fill('zyzzyva');
  await expect(sheet(page)).toContainText('Nothing found');
  expect(w.close).toHaveLength(1);
  await box(page).fill('stuck on the second key zyzzyva');
  await near.getByRole('link', { name: 'ask in the forum' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('stuck on the second key zyzzyva');
  expect(errors).toEqual([]);
});

test('before the closest-matches SQL is run, no full match is still "Nothing found"', async ({ page }) => {
  await start(page);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/search_chats_close*`, (r) => json(r, { code: 'PGRST202', message: 'Could not find the function' }, 404));
  await fromForum(page);
  await box(page).fill('quokka zyzzyva');
  await expect(sheet(page)).toContainText('Nothing found');
  await expect(sheet(page)).not.toContainText("Couldn't reach");
});

test('entries and Blocks have their own groups, and open their card', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await fromForum(page);
  await box(page).fill('eshmel');
  const entry = group(page, 'Entries').locator('[data-found-thing]').first();
  await expect(entry).toContainText('Eshmel');
  await expect(entry).toContainText(`${NAME} › `);
  await expect(group(page, 'Chats').locator('[data-found-message]').first()).toContainText('Eshmel');
  await box(page).fill('units');
  const block = group(page, 'Blocks').locator('[data-found-thing="block:units"]');
  await expect(block).toContainText('Block');
  await expect(block).toHaveAttribute('href', /#units$/);
  await box(page).fill('eshmel');
  await entry.click();
  await expect(page).toHaveURL(/[?&]e=units\.eshmel/);
  await expect(page.getByRole('heading', { name: 'Eshmel' }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('a forum starts on itself; the forum home on everything, the game you are in first', async ({ page }) => {
  const errors = watch(page), w = await start(page);
  await fromForum(page);
  await box(page).fill('key');
  await expect(found(page, 800020)).toBeVisible();
  await expect(found(page, 800022)).toHaveCount(0);
  await where(page).selectOption('');
  await expect(found(page, 800022)).toBeVisible();
  // Back closes the search, and nothing else.
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));

  await open(page);
  await panel(page).getByRole('button', { name: 'Search chats, entries and Blocks' }).click();
  await expect(where(page)).toHaveValue('');
  await box(page).fill('key');
  await expect(found(page, 800024)).toContainText('Ocarina of Time › Workshop chat');
  expect(w.asked.at(-1)).toMatchObject({ p_here: GAME, p_only: null });
  expect(await sheet(page).locator('[data-found-message]').first().innerText()).toContain(NAME);
  // All three kinds in one list, on one screen.
  await box(page).fill('class');
  for (const g of ['Chats', 'Entries', 'Blocks']) await expect(group(page, g).getByRole('listitem').first()).toBeVisible();
  await page.waitForTimeout(400);
  await shoot(page, 'search-mixed');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // Escape, the X or Back: to the forum home, which is still there.
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole('button', { name: 'Search chats, entries and Blocks' }).click();
  await sheet(page).getByRole('button', { name: 'Close search' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole('button', { name: 'Search chats, entries and Blocks' }).click();
  await box(page).fill('key');
  await found(page, 800022).click();
  await expect(page).toHaveURL(/\/forum\?chat=post:800005&msg=800022/);
  await expect(panel(page)).toHaveCount(0);
  // Back through each: the search, the forum home, then the page it all started from.
  await page.goBack();
  await expect(box(page)).toHaveValue('key');
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forums$`));
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  expect(errors).toEqual([]);
});

test('each chip narrows it, and people are picked from the results', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await fromForum(page, '/forum');
  await expect(where(page)).toHaveValue('_site');
  await where(page).selectOption(GAME);
  await box(page).fill('key');
  const ids = () => sheet(page).locator('[data-found-message]').evaluateAll((l) => l.map((x) => Number(x.getAttribute('data-found-message'))).sort());
  await expect.poll(ids).toEqual([800001, 800020, 800021]);
  await chip(page, 'Answered').click();
  await expect.poll(ids).toEqual([800001]);
  await expect(chip(page, 'Answered')).toHaveAttribute('aria-pressed', 'true');
  await expect(found(page, 800001)).toContainText('Answered');
  await expect(group(page, 'Entries')).toHaveCount(0);
  await chip(page, 'Answered').click();
  await chip(page, 'Has a card').click();
  await expect.poll(ids).toEqual([800020]);
  await expect(found(page, 800020)).toContainText('#Eshmel');
  await page.waitForTimeout(400);
  await shoot(page, 'search-chip');
  await chip(page, 'Has a card').click();
  await expect.poll(ids).toEqual([800001, 800020, 800021]);
  const from = sheet(page).getByLabel('From', { exact: true });
  expect(await from.locator('option').allInnerTexts()).toEqual(['From someone', 'Kestrel', 'Newcomer']);
  await from.selectOption(KESTREL);
  await expect.poll(ids).toEqual([800001, 800021]);
  await from.selectOption('');
  await expect.poll(ids).toEqual([800001, 800020, 800021]);
  expect(errors).toEqual([]);
});

test('spoilers stay hidden: a post by its title only, and a spoiler entry not at all', async ({ page }) => {
  const errors = watch(page), w = await start(page);
  await fromForum(page);
  await box(page).fill('ending');
  await expect(found(page, 800021)).toContainText('Spoilers inside');
  await expect(sheet(page)).not.toContainText('butler');
  await box(page).fill('butler');
  await expect(sheet(page)).toContainText('Nothing found');
  // Spoilers off: the database is told of no game with them showing.
  expect(w.asked.every((a) => a.p_open.length === 0)).toBe(true);
  // A removed message never comes back.
  await box(page).fill('rude');
  await expect(sheet(page).getByRole('link', { name: 'Ask in the forum' })).toBeVisible();
  await expect(found(page, 800023)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('nothing found offers to ask, with the words in the title of a Help post', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await fromForum(page);
  await box(page).fill('where is zyzzyva hiding?');
  await sheet(page).getByRole('link', { name: 'Ask in the forum' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('where is zyzzyva hiding?');
  await expect(page.getByRole('radio', { name: 'Help' })).toBeChecked();
  await expect(sheet(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('no answer from the database says so, and is not "nothing found"', async ({ page }) => {
  await start(page);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/search_chats*`, (r) => r.abort());
  await fromForum(page);
  await box(page).fill('key');
  await expect(sheet(page)).toContainText("Couldn't reach the chats");
  await expect(sheet(page)).not.toContainText('Nothing found');
});

test('a slow half never holds the chats up, and a failed one says so', async ({ page }) => {
  await start(page);
  let go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  await page.route('**/api/things*', async (r) => { await held; await r.continue().catch(() => {}); });
  await fromForum(page);
  await box(page).fill('key');
  await expect(found(page, 800020)).toBeVisible();
  await expect(sheet(page)).toContainText('Looking for entries and Blocks');
  // Nothing among the chats isn't "nothing found" while the rest is still coming.
  await box(page).fill('units');
  await expect(sheet(page).getByRole('status', { name: 'Searching' })).toBeVisible();
  await expect(sheet(page)).not.toContainText('Nothing found');
  go();
  await expect(group(page, 'Blocks').locator('[data-found-thing="block:units"]')).toBeVisible();
  await page.route('**/api/things*', (r) => r.abort());
  await box(page).fill('waterfall');
  await expect(found(page, 800002)).toBeVisible();
  await expect(sheet(page)).toContainText("Couldn't reach entries and Blocks");
});

test('the real database gives a visitor no made-up message', async () => {
  for (const p_words of ['the', 'you', 'boss']) {
    const res = await fetch(`${realUrl()}/rest/v1/rpc/search_chats`, { method: 'POST', headers: { apikey: supabaseKey(), 'content-type': 'application/json' }, body: JSON.stringify({ p_words }) });
    expect(res.status).toBe(200);
    expect((await res.json() as { author_id: string }[]).filter((m) => m.author_id.startsWith('5eed0000-'))).toEqual([]);
  }
});
