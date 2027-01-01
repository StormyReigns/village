import { test, expect, type Page } from '@playwright/test';
import { DRAFT, GAME, KESTREL, message, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';
import { skinKey } from '../src/lib/skins';

// Build 32 (docs/forums.md, "System lines"): the Village's own lines in a game's All. When one is posted, the once-ever
// rule, the daily limit and the badge are the database's (supabase/tests/forum-lines-check.mjs); here, how they show.
const MIRA = '55555555-5555-4555-8555-555555555555', ASH = '44444444-4444-4444-8444-444444444444';
const NAMES: Record<string, string> = { [KESTREL]: 'Kestrel', [MIRA]: 'Mira', [ASH]: 'Ash' };
const list = (page: Page) => page.getByRole('list', { name: 'Chats' });
const line = (page: Page, type: string) => page.locator(`[data-forum-line="${type}"]`);

/** A busy comment in Eshmel's chat, a fix to Eshmel by three builders, a batch and a milestone. */
async function withLines(page: Page): Promise<{ w: World; reacted: unknown[] }> {
  const w = await world(), base = supabaseUrl(), reacted: unknown[] = [];
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.route(`${base}/rest/v1/profiles*`, (r) => {
    const f = new URL(r.request().url()).searchParams.get('id') ?? '';
    const people = Object.entries(NAMES).filter(([id]) => f.includes(id)).map(([id, n]) => ({ id, username: n.toLowerCase(), display_name: n }));
    return people.length && f.startsWith('in.') ? json(r, people) : r.fallback();
  });
  await page.route(`${base}/rest/v1/chat_reactions*`, (r) => { if (r.request().method() === 'POST') { reacted.push(r.request().postDataJSON()); return json(r, [], 201); } return json(r, []); });
  const live = '00000000-0000-4000-8000-0000000000c2';
  w.drafts.push({ ...w.drafts[0], id: live, card_id: w.card, title: 'Eshmel', status: 'stable' });
  const says = (id: number, h: number, body: string, event: Record<string, unknown>) => message(id, body, h, { kind: 'system', thread_key: `line:${id}`, event });
  w.rows.push(
    says(800060, 0.2, 'A comment is getting attention.', { type: 'busy', message: 800004 }),
    says(800061, 0.4, 'Eshmel went live.', { type: 'win', draft: live, action: 'edit', isNew: false, parts: ['icon'], builders: [KESTREL, MIRA, ASH] }),
    says(800062, 0.6, '14 entries went live.', { type: 'win', batch: DRAFT, block: 'units', count: 14, builders: [KESTREL] }),
    says(800063, 0.8, '1000 entries are live.', { type: 'milestone', count: 1000 }),
  );
  return { w, reacted };
}

test('a busy comment and wins show in All, with live cards and their builders', async ({ page }) => {
  const errors = watch(page), { reacted } = await withLines(page);
  await page.goto(`/g/${GAME}/forum`);
  const busy = line(page, 'busy'), wins = line(page, 'win');
  await expect(busy).toContainText("A comment in Eshmel's chat is getting attention");
  await expect(busy.locator('[data-link-card="message"]')).toContainText('Is her chapter 3 line right?');
  await expect(wins.first()).toContainText("Eshmel's picture went live, thanks to 3 builders: Kestrel, Mira and Ash");
  await expect(wins.first().getByRole('link', { name: 'Mira' })).toHaveAttribute('href', '/u/mira');
  await expect(wins.first().locator('[data-link-card="entry"]')).toContainText('Eshmel');
  await expect(wins.nth(1)).toContainText(/14 entries in .+ went live, thanks to Kestrel/);
  await expect(wins.nth(1).locator('[data-link-card="block"]')).toBeVisible();
  await expect(line(page, 'milestone')).toContainText('1,000 entries live.');
  // Newest first, among the posts.
  await expect(list(page).locator(':scope > li').first()).toHaveAttribute('data-forum-line', 'busy');
  // No Reply; a reaction works.
  await expect(busy.getByRole('button', { name: 'Reply' })).toHaveCount(0);
  await expect(busy.getByRole('combobox')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'forum-lines');
  await busy.getByRole('button', { name: 'Add a reaction' }).click();
  await page.getByRole('dialog', { name: 'React' }).getByRole('button').first().click();
  await expect.poll(() => reacted).toMatchObject([{ message_id: 800060 }]);
  await busy.locator('[data-link-card="message"]').click();
  await expect(page).toHaveURL(/chat=card:.+msg=800004/);
  expect(errors).toEqual([]);
});

test('the lines stay out of the topics and the Workshop, and one whose comment is gone doesn\'t show', async ({ page }) => {
  const errors = watch(page), { w } = await withLines(page);
  const all = page.locator('[data-forum-line]');
  await page.goto(`/g/${GAME}/forum?topic=workshop`);
  await expect(list(page)).toContainText('Is her chapter 3 line right?');
  await expect(all).toHaveCount(0);
  await page.goto(`/g/${GAME}/workshop`);
  await expect(page.getByText('Is her chapter 3 line right?').first()).toBeAttached();
  await expect(page.getByText(/getting attention|went live/)).toHaveCount(0);
  w.rows = w.rows.filter((r) => r.id !== 800004);
  // Not even for a moment: drawn and then taken away, it moved the whole list.
  await page.addInitScript(() => { const w = window as unknown as { drew: number }; w.drew = 0; new MutationObserver(() => { if (document.querySelector('[data-forum-line="busy"]')) w.drew++; }).observe(document, { childList: true, subtree: true }); });
  await page.goto(`/g/${GAME}/forum`);
  await expect(line(page, 'win').first()).toBeVisible();
  await expect(line(page, 'busy')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { drew: number }).drew)).toBe(0);
  expect(errors).toEqual([]);
});

test('the lines don’t wait for the game’s entries: they’re in the list’s first draw, and nothing moves when the entries come', async ({ page }) => {
  const errors = watch(page), rows = list(page).locator(':scope > li');
  await withLines(page);
  let go = () => {};
  const told = new Promise<void>((done) => { go = done; });
  await page.route('**/api/entries/**', async (r) => { await told; return r.fallback(); });
  // What the list held when it was first drawn.
  await page.addInitScript(() => {
    const w = window as unknown as { first?: number };
    new MutationObserver(() => { const l = document.querySelector('ul[aria-label="Chats"]'); if (l && w.first === undefined) w.first = l.querySelectorAll('[data-forum-line]').length; }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`/g/${GAME}/forum`);
  await expect(rows.first()).toHaveAttribute('data-forum-line', 'busy');
  expect(await page.evaluate(() => (window as unknown as { first?: number }).first)).toBe(4);
  await expect(line(page, 'win').first().locator('[data-link-card="entry"]')).toContainText('Eshmel');
  const places = () => rows.evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().y + scrollY)));
  const before = await places();
  go();
  await expect(page.locator('main h3 .shimmer')).toHaveCount(0);
  expect(await places()).toEqual(before);
  expect(errors).toEqual([]);
});

test('the lines wear each skin', async ({ page }) => {
  await withLines(page);
  for (const skin of ['pixel', 'fantasy']) {
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [skinKey(GAME), JSON.stringify(skin)]);
    await page.goto(`/g/${GAME}/forum`);
    await expect(page.locator(`[data-skin="${skin}"]`).first()).toBeAttached();
    await expect(line(page, 'win').first()).toContainText('thanks to 3 builders');
    await shoot(page, `forum-lines-${skin}`);
  }
});

test('a long "getting attention" line keeps every card inside the screen', async ({ page }) => {
  const { w } = await withLines(page);
  // As long as a title and a message get: the line's card used to push the whole list off a phone's right edge.
  w.rows.find((r) => r.id === 800001)!.body = 'Post your run: three hearts, one weird rule, and nothing you would ever normally bring along\n\nGo on then.';
  w.rows.find((r) => r.id === 800002)!.body = 'i left the village and then everything went wrong at once '.repeat(6);
  w.rows.push(message(800064, 'A comment is getting attention.', 0.1, { kind: 'system', thread_key: 'line:800064', event: { type: 'busy', message: 800002 } }));
  await page.goto(`/g/${GAME}/forum`);
  await expect(line(page, 'busy').first().locator('[data-link-card="message"]')).toBeVisible();
  const past = await list(page).evaluate((el) => [...el.querySelectorAll('li, [data-link-card]')].filter((x) => x.getBoundingClientRect().right > innerWidth - 8).length);
  expect(past).toBe(0);
});
