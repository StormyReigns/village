import { test, expect, type Page } from '@playwright/test';
import { WALKS } from '../scripts/test-gallery.mjs';
import { asksItself, blockMore, json, shoot, supabaseUrl, watch } from './helpers';

// Build 63 (docs/app-design.md, "Page search", "Block chips", "A lighter top"): one search per Page with where it looks beside it,
// the Page's Blocks as chips that stay under the header, and a Block header that leaves room for its name. On the made-up
// Fortune's Weave of this PC: World has two Blocks (Dungeons and places, Foes), Last chances and Story have one.
const FW = '/g/fortunes-weave';
const WORLD = `${FW}/world`;
const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640;
const box = (page: Page, name: string) => page.getByRole('searchbox', { name: `Search ${name}` });
const scope = (page: Page) => page.getByRole('combobox', { name: 'Search in' });
const results = (page: Page) => page.getByRole('region', { name: 'Search results' });
const groups = (page: Page) => results(page).locator('[data-found-group]');
// The built site keeps the screen you came from, put away: only what's showing counts.
const chipsRow = (page: Page) => page.locator('[data-block-chips]:visible');
const chip = (page: Page, block: string) => chipsRow(page).locator(`[data-chip="${block}"]`);

/** Types in a Page's search. Typing before the page has started up is lost, so it types until the list answers. */
async function search(page: Page, name: string, words: string) {
  await expect(async () => {
    await box(page, name).fill(words, { timeout: 1000 });
    await expect(results(page)).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
}

test.beforeEach(async ({ page }, info) => {
  if (info.project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 });
});

test('a word only the second Block has is found from the top of the Page, grouped by Block with a count', async ({ page }) => {
  const errors = watch(page);
  await page.goto(WORLD);
  await expect(scope(page)).toHaveValue('page');
  await expect(page.locator('[data-scope-name]:visible')).toHaveText('This page');
  // "Soulrend" is only in a foe's words, a screen or more down the Page.
  await search(page, 'World', 'soulrend');
  await expect(groups(page)).toHaveCount(1);
  await expect(groups(page).first()).toHaveAttribute('aria-label', /^Foes: \d+ found$/);
  const row = groups(page).first().locator('[data-find]').first();
  await expect(row.locator('[data-match]')).toContainText(/soulrend/i);
  // A word both Blocks have: a group each, with how many.
  await search(page, 'World', 'giant');
  await expect(groups(page)).toHaveCount(2);
  for (const g of await groups(page).all()) expect(Number(await g.locator('[data-found-count]').textContent())).toBe(await g.locator('[data-find]').count());
  await shoot(page, 'page-search');
  expect(errors, 'console errors').toEqual([]);
});

// 2026-12-30: where it looks is part of the search's one box, and still 44px to tap.
test('where it looks sits inside the search box', async ({ page }) => {
  await page.goto(WORLD);
  const pick = scope(page), look = await pick.evaluate((el) => ({ fill: getComputedStyle(el.parentElement!).backgroundColor, tall: el.getBoundingClientRect().height, wide: el.getBoundingClientRect().width }));
  expect(look.fill).toBe('rgba(0, 0, 0, 0)');
  expect(look.tall).toBeGreaterThanOrEqual(44);
  expect(look.wide).toBeGreaterThanOrEqual(44);
});

test('picking one Block narrows what is found', async ({ page }) => {
  await page.goto(WORLD);
  await search(page, 'World', 'giant');
  await expect(groups(page)).toHaveCount(2);
  await scope(page).selectOption({ label: 'Foes' });
  await expect(page.locator('[data-scope-name]:visible')).toHaveText('Foes');
  await expect(groups(page)).toHaveCount(1);
  await expect(groups(page).first()).toHaveAttribute('aria-label', /^Foes: /);
  // The Page's Blocks, then the whole game: nothing else to pick.
  expect(await scope(page).locator('option').allTextContents()).toEqual(['This page', 'Dungeons and places', 'Foes', 'Whole game']);
});

test('nothing on this Page offers the whole game in one tap, and a find there opens where it lives', async ({ page }) => {
  await page.goto(WORLD);
  // Alexandra is a unit: on the Units Page, not this one.
  await search(page, 'World', 'alexandra');
  await expect(results(page)).toContainText('Nothing on this page for “alexandra”.');
  await results(page).getByRole('button', { name: 'Search the whole game' }).click();
  await expect(scope(page)).toHaveValue('game');
  await expect(groups(page).first()).toHaveAttribute('aria-label', /^Units: /);
  await results(page).getByRole('link', { name: /Alexandra/ }).first().click();
  await expect(page).toHaveURL(/\/units\?e=units\.alexandra/);
});

test('on the game\'s home the search starts on the whole game', async ({ page }) => {
  await page.goto(FW);
  await expect(scope(page)).toHaveValue('game');
  await expect(page.locator('[data-scope-name]:visible')).toHaveText('Whole game');
  await search(page, 'the app', 'soulrend');
  await expect(groups(page).first()).toHaveAttribute('aria-label', /Foes: \d+ found/);
});

// Build 87: the whole game is its entries and what was said about it, a switch apart. What may be found at all is the database's
// (supabase/tests/search-check.mjs); this stand-in answers as it does.
const look = (page: Page) => results(page).getByRole('group', { name: 'Show' });
const said = (id: number, more: object) => ({ id, scope: 'game', game_id: 'fortunes-weave', thread_key: 'post:900001', about: 'Is the second cave worth it?', topic_key: 'help', topic_name: 'Help', body: 'x',
  spoiler: false, best: false, answered: false, created_at: new Date(Date.now() - 3 * 3600e3).toISOString(), author_id: '00000000-0000-4000-8000-000000000001', username: 'fennel', display_name: 'Fennel', avatar_url: null, picture: null, ...more });
async function chats(page: Page, rows: object[], broken = false) {
  const asked: { p_words: string; p_here: string; p_only: string }[] = [], answer = { rows, broken };
  await page.route(`${supabaseUrl()}/rest/v1/rpc/search_chats*`, (r) => { asked.push(r.request().postDataJSON()); return answer.broken ? r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: '{}' }) : json(r, answer.rows); });
  return { asked, answer };
}

test('the whole game: what was said is on the other side of one switch, with its number, and never in the entries', async ({ page }) => {
  const errors = watch(page), { asked } = await chats(page, [
    said(900005, { thread_key: 'post:900004', about: 'Where next?', body: 'After the giant, go left.' }), said(900003, { about: 'Is the giant worth it?', body: 'Any giant will do', best: true }),
    said(900001, { about: 'Is the giant worth it?', body: 'Is the giant worth it?\n\nI have one healer.' }), said(900002, { about: 'Is the giant worth it?', body: 'The giant is hard' })]);
  await page.goto(FW);
  await search(page, 'the app', 'giant');
  const app = look(page).getByRole('button', { name: /^In the app \d+$/ }), talk = look(page).getByRole('button', { name: /^Conversations/ });
  await expect(app).toHaveAttribute('aria-pressed', 'true');
  // Four messages in two chats: conversations are counted, not messages.
  await expect(talk).toHaveAccessibleName('Conversations 2');
  await expect(results(page).locator('[data-found-chat]')).toHaveCount(0);
  const top = (await groups(page).first().boundingBox())!.y;
  await shoot(page, 'whole-game-app');
  await talk.click();
  await expect(groups(page)).toHaveCount(0);
  const rows = results(page).locator('[data-found-chat]');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Is the giant worth it?');
  await expect(rows.nth(1)).toContainText('Fennel: After the giant, go left.');
  await expect(rows.nth(1).locator('mark')).toHaveText('giant');
  await expect(rows.nth(1)).toHaveAttribute('href', `${FW}/forum?chat=post:900004&msg=900005`);
  await shoot(page, 'whole-game-conversations');
  for (const b of [app, talk]) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(34);
  await app.click();
  expect((await groups(page).first().boundingBox())!.y).toBe(top);
  // Only this game's, once for the words that were stopped at.
  expect(asked.map((a) => [a.p_words, a.p_here, a.p_only])).toEqual([['giant', 'fortunes-weave', 'fortunes-weave']]);
  expect(errors, 'console errors').toEqual([]);
});

test('This page has no switch and asks the chats nothing; the whole game from there does', async ({ page }) => {
  const { asked } = await chats(page, [said(900001, {})]);
  await page.goto(WORLD);
  await search(page, 'World', 'giant');
  await page.waitForTimeout(700);
  await expect(look(page)).toHaveCount(0);
  expect(asked).toEqual([]);
  await scope(page).selectOption('game');
  await expect(look(page).getByRole('button', { name: 'Conversations 1' })).toBeVisible();
});

test('nothing in the app: a conversation is offered before asking again, and asking is under it', async ({ page }) => {
  await chats(page, [said(900002, { body: 'I only have zzhealer left' })]);
  await page.goto(FW);
  await search(page, 'the app', 'zzhealer');
  await expect(results(page)).toContainText('Nothing in the app for “zzhealer”.');
  await expect(results(page).getByRole('button', { name: 'Ask the village' })).toHaveCount(0);
  await results(page).getByRole('button', { name: 'See the conversations' }).click();
  await expect(results(page).locator('[data-found-chat]')).toHaveCount(1);
  await expect(results(page).getByRole('button', { name: 'Ask the village' })).toBeVisible();
  await shoot(page, 'whole-game-only-said');
});

test('nobody said it: asking is offered; chats that can\'t be reached say so and can be tried again', async ({ page }) => {
  const { answer } = await chats(page, []);
  await page.goto(FW);
  await search(page, 'the app', 'zzhealer');
  await expect(look(page).getByRole('button', { name: 'Conversations 0' })).toBeVisible();
  await expect(results(page).getByRole('button', { name: 'Ask the village' })).toBeVisible();
  answer.broken = true;
  await search(page, 'the app', 'giant');
  await look(page).getByRole('button', { name: /^Conversations/ }).click();
  await expect(results(page)).toContainText('The chats couldn’t be reached.');
  Object.assign(answer, { broken: false, rows: [said(900002, { body: 'a giant' })] });
  await results(page).getByRole('button', { name: 'Try again' }).click();
  await expect(results(page).locator('[data-found-chat]')).toHaveCount(1);
});

test('a find scrolls to its entry and rings it for a moment', async ({ page }) => {
  await page.goto(WORLD);
  await search(page, 'World', 'soulrend');
  const find = groups(page).first().locator('[data-find]').first();
  const key = (await find.getAttribute('data-find'))!;
  await find.click();
  await expect(results(page)).toBeHidden();
  const entry = page.locator(`[data-entry="${key}"]:visible`);
  await expect(entry).toHaveAttribute('data-found', '');
  await expect(entry).toBeInViewport();
  // Clear of the header and the pinned chips.
  await expect.poll(async () => (await entry.boundingBox())!.y).toBeGreaterThan((await chipsRow(page).boundingBox())!.y + 30);
  // The ring goes by itself.
  await expect(entry).not.toHaveAttribute('data-found', '', { timeout: 5000 });
});

test('the chip of the Block in view is filled while scrolling, and a tap on a chip jumps there', async ({ page }) => {
  const errors = watch(page);
  await page.goto(WORLD);
  await expect(chip(page, 'dungeons-and-places')).toHaveAttribute('aria-current', 'true');
  await expect(chip(page, 'foes')).not.toHaveAttribute('aria-current', 'true');
  // Scrolled into the second Block: its chip, and the row is pinned just under the header.
  await page.locator('#foes:visible [data-block-head]').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 60));
  await expect(chip(page, 'foes')).toHaveAttribute('aria-current', 'true');
  await expect(chipsRow(page)).toHaveAttribute('data-stuck', '');
  const header = (await page.locator('.top-bar').locator('visible=true').first().boundingBox())!;
  expect(Math.abs((await chipsRow(page).boundingBox())!.y - (header.y + header.height))).toBeLessThanOrEqual(1);
  await expect(chip(page, 'foes')).toBeInViewport({ ratio: 1 });
  await shoot(page, 'block-chips-pinned');
  // And back up by its chip.
  await chip(page, 'dungeons-and-places').click();
  await expect(chip(page, 'dungeons-and-places')).toHaveAttribute('aria-current', 'true');
  await expect.poll(async () => Math.round((await page.locator('#dungeons-and-places:visible').boundingBox())!.y - ((await chipsRow(page).boundingBox())!.y + (await chipsRow(page).boundingBox())!.height))).toBeLessThanOrEqual(12);
  // On a phone the tab is the first Block's heading (Build 71), so there it's the map under it that shows.
  await expect(page.locator(phone(page) ? '#dungeons-and-places:visible [role="application"]' : '#dungeons-and-places:visible [data-block-head]').first()).toBeInViewport();
  expect(errors, 'console errors').toEqual([]);
});

test('a Page with one Block has no chips and says its name once', async ({ page }) => {
  await page.goto(`${FW}/last-chances`);
  await expect(page.locator('section.app-block:visible')).toHaveCount(1);
  await expect(chipsRow(page)).toHaveCount(0);
  // The Block's own name is there for screen readers only; what shows is the Page's title, once.
  await expect(page.getByRole('heading', { level: 2, name: 'Last chances' })).toHaveCount(1);
  const shown = await page.locator('.page-field:visible').getByText('Last chances', { exact: true }).evaluateAll((els) => els.filter((el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.clipPath === 'none' && s.clip === 'auto';
  }).length);
  expect(shown).toBe(1);
  // No scope but the Page and the game.
  expect(await scope(page).locator('option').allTextContents()).toEqual(['This page', 'Whole game']);
  await shoot(page, 'one-block-page');
});

test('on a phone "…" holds Download, Share and Chat, with the chat\'s number; on a computer the three show', async ({ page }) => {
  const errors = watch(page);
  // Three messages in the first Block's chat.
  await asksItself(page);
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, (route) => {
    const q = new URL(route.request().url()).searchParams;
    if (!q.get('or')?.includes('block:dungeons-and-places')) return route.fallback();
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([1, 2, 3].map((id) => ({ id, thread_key: 'block:dungeons-and-places', linked_draft_id: null }))) });
  });
  await page.goto(WORLD);
  const head = page.locator('#dungeons-and-places:visible [data-block-head]');
  // On a phone they're in the pinned row, for the Block in view (Build 71).
  const more = blockMore(page, 'dungeons-and-places'), bar = page.locator('[data-tools-for="dungeons-and-places"]');
  if (!phone(page)) {
    await expect(bar.locator('[data-block-more]')).toBeHidden();
    for (const name of ['Download Dungeons and places as a spreadsheet', 'Dungeons and places discussion (3)', 'Share Dungeons and places · World']) await expect(head.getByRole('button', { name })).toBeVisible();
    return;
  }
  for (const name of ['Download Dungeons and places as a spreadsheet', 'Share Dungeons and places · World']) await expect(head.getByRole('button', { name })).toBeHidden();
  await expect(bar.locator('[data-more-count]')).toHaveText('3');
  await expect(more).toHaveAccessibleName('More for Dungeons and places: 3 in its chat');
  // The name is whole, and Add is still its own button.
  const name = chip(page, 'dungeons-and-places').locator('[data-tab-name]');
  await expect(name).toHaveText('Dungeons and places');
  expect(await name.evaluate((h) => h.scrollWidth <= h.clientWidth && getComputedStyle(h).textOverflow !== 'ellipsis')).toBe(true);
  await expect(bar.getByRole('link', { name: 'Add to Dungeons and places' })).toBeVisible();
  const menu = page.getByRole('dialog', { name: 'More for Dungeons and places' });
  await expect(async () => { if (!await menu.isVisible()) await more.click({ timeout: 1000 }); await expect(menu).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 20_000 });
  expect(await menu.getByRole('button').allTextContents()).toEqual(['Download', 'Share', 'Chat 3']);
  await shoot(page, 'block-more');
  // Each row presses the Block's own button: Download opens its sheet, "Compare these" and all.
  await menu.getByRole('button', { name: 'Download' }).click();
  const sheet = page.getByRole('dialog', { name: 'Download Dungeons and places' });
  await expect(sheet.getByRole('button', { name: /^Excel/ })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await more.click();
  await menu.getByRole('button', { name: 'Share' }).click();
  await expect(page.getByRole('dialog', { name: 'Share Dungeons and places · World' })).toBeVisible();
  // An open sheet holds the page still: the row still stands for the Block it was opened from.
  await expect(chip(page, 'dungeons-and-places')).toHaveAttribute('aria-current', 'true');
  expect(errors, 'console errors').toEqual([]);
});

test('on a phone the row of Blocks holds the tools of the one in view, and Add opens over the app', async ({ page }) => {
  test.skip(!phone(page), 'a phone\'s screen');
  const errors = watch(page);
  await page.goto(WORLD);
  const adds = chipsRow(page).getByRole('link', { name: /^Add to / });
  await expect(adds).toHaveAccessibleName('Add to Dungeons and places');
  await chip(page, 'foes').click();
  await expect(adds).toHaveCount(1);
  await expect(adds).toHaveAccessibleName('Add to Foes');
  // Landed: the row names it, and its own heading has just gone under the row.
  const row = (await chipsRow(page).boundingBox())!, own = (await page.locator('#foes:visible h2').first().boundingBox())!;
  expect(own.y + own.height).toBeLessThanOrEqual(row.y + row.height);
  await shoot(page, 'block-tab-second');
  await adds.click();
  await expect(page.getByRole('dialog').first()).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${WORLD}`));
  expect(errors, 'console errors').toEqual([]);
});

test('on a Page too short to scroll, the row starts on the first Block and a tap on a name moves to that one', async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1600 });
  await page.goto(`/g/${WALKS}/guides`);
  await expect(chip(page, 'howto')).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(500);
  await expect(chip(page, 'howto')).toHaveAttribute('aria-current', 'true');
  for (const [id, name] of [['tours', 'Tours'], ['howto', 'How to'], ['tours', 'Tours']]) {
    await chip(page, id).click();
    await page.waitForTimeout(1000);
    await expect(chip(page, id)).toHaveAttribute('aria-current', 'true');
    if (phone(page)) await expect(chipsRow(page).getByRole('link', { name: /^Add to / })).toHaveAccessibleName(`Add to ${name}`);
  }
});

/** How many times words show, on their own, in the top `px` of the Page (what's only for screen readers doesn't count). */
const shows = (page: Page, words: string, px: number) => page.locator('.page-field:visible').evaluate((field, [w, h]) => [...field.querySelectorAll('*')].filter((el) => {
  const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
  if (own !== w || el.closest('select')) return false;
  for (let p: Element | null = el; p && p !== field; p = p.parentElement) { const s = getComputedStyle(p); if (s.clipPath !== 'none' || s.clip !== 'auto' || s.visibility === 'hidden') return false; }
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && r.top < (h as number) && r.bottom > 0;
}).length, [words, px] as const);

for (const path of ['items', 'units', 'world']) {
  test(`on a phone nothing at the top of ${path} is said twice`, async ({ page }) => {
    test.skip(!phone(page), 'a phone\'s screen');
    await page.goto(`${FW}/${path}`);
    await expect(chipsRow(page)).toBeVisible();
    const names = await chipsRow(page).locator('[data-tab-name]').allTextContents();
    expect(names.length).toBeGreaterThan(1);
    for (const name of names) await expect.poll(() => shows(page, name, 281), { message: name }).toBe(1);
    const kind = page.locator('section.app-block:visible').first().locator('[data-section]').first();
    if (await kind.count()) {
      const name = (await kind.getAttribute('data-section'))!;
      await expect.poll(() => shows(page, name, 281), { message: name }).toBe(1);
      // It's still a heading to a screen reader, with its sort and filter in reach.
      await expect(kind.getByRole('heading', { level: 3 })).toContainText(name);
      // One of them, beside the columns' names, or at the end of the chips' row where there are none.
      const sort = page.locator('section.app-block:visible').first().getByRole('button', { name: 'Sort and filter' }).locator('visible=true');
      await expect(sort).toHaveCount(1);
      const heads = await kind.getByRole('group', { name: /^Sort .* by$/ }).count();
      await expect((heads ? kind : page.locator('[data-chips]:visible').first()).getByRole('button', { name: 'Sort and filter' }).locator('visible=true')).toHaveCount(1);
    }
  });
}

test('the builders\' faces open the full credits, and the credits line is at the Block\'s foot', async ({ page }) => {
  // On a phone with several Blocks there's no header for the faces (Build 71): the line at the foot says it all.
  if (phone(page)) {
    await page.goto(WORLD);
    await expect(page.locator('#dungeons-and-places:visible [data-block-credits]')).toContainText('Built by');
    await expect(page.locator('#dungeons-and-places:visible [data-builder-stack]')).toBeHidden();
    return;
  }
  await page.goto(WORLD);
  const block = page.locator('#dungeons-and-places:visible');
  const stack = block.locator('[data-block-head] [data-builder-stack]');
  await expect(stack).toBeVisible();
  expect(await stack.locator('[data-face]').count()).toBeLessThanOrEqual(3);
  // The line with names and badges: under everything else in the Block.
  const line = block.locator('[data-block-credits]');
  await expect(line).toContainText('Built by');
  expect(await line.evaluate((el) => el === el.parentElement!.lastElementChild)).toBe(true);
  expect((await line.boundingBox())!.y).toBeGreaterThan((await block.locator('[data-block-head]').boundingBox())!.y + 100);
  const all = page.getByRole('dialog', { name: 'Who built Dungeons and places' });
  await expect(async () => { if (!await all.isVisible()) await stack.click({ timeout: 1000 }); await expect(all).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 20_000 });
  await expect(all.getByRole('link', { name: 'Clover' })).toBeVisible();
  await expect(all.getByRole('link', { name: /Everyone who built this game/ })).toHaveAttribute('href', `${FW}/credits`);
});

// The first entry, list row or map: what the visitor came for.
const FIRST = '[data-entry], [role="application"]';
const TOPS = [['units', 'Units'], ['items', 'Items'], ['world', 'World'], ['last-chances', 'Last chances'], ['guides', 'Guides'], ['classes', 'Classes']].flatMap(([path, name]) =>
  (['items', 'units', 'classes'].includes(path) ? ['plain', 'pixel', 'fantasy'] : ['plain']).map((skin) => [path, name, skin]));
for (const [path, name, skin] of TOPS) {
  test(`on a phone the first entry starts in the top third on ${name}${skin === 'plain' ? '' : `, ${skin}`}`, async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', 'a phone\'s screen');
    await page.addInitScript((s) => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(s)), skin);
    await page.goto(`${FW}/${path}`);
    const first = page.locator('section.app-block:visible').first().locator(FIRST).first();
    await expect(first).toBeVisible();
    // Once the Page has settled (the route's chip, the builders' faces).
    await expect.poll(async () => Math.round((await first.boundingBox())!.y), { timeout: 10_000 }).toBeLessThanOrEqual(281);
    await page.waitForTimeout(1500);
    const y = Math.round((await first.boundingBox())!.y);
    info.annotations.push({ type: 'first entry', description: `${name}: ${y}px` });
    expect(y).toBeLessThanOrEqual(281);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'nothing wider than the screen').toBeLessThanOrEqual(0);
  });
}

test('Android: the chips slide sideways without moving the page, pinned or not, and the page still scrolls from them', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'touch');
  // Narrow, with names that don't all fit even on two lines (Build 71: World's own do), so the row has somewhere to go.
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(WORLD);
  await page.addStyleTag({ content: '[data-chip] { min-width: 170px !important; }' });
  // Started up: until then the row may still settle on the Block in view, which would undo a drag.
  await expect(blockMore(page, 'dungeons-and-places')).toBeVisible();
  const row = chipsRow(page).locator('.chip-strip');
  await expect(row).toBeVisible();
  const room = await row.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(room, 'room to slide').toBeGreaterThan(40);
  // A finger, as the phone sends it: down, a dozen moves, up.
  const cdp = await page.context().newCDPSession(page);
  const drag = async (dx: number, dy: number, from = 0.7) => {
    const at = (await row.boundingBox())!, x = Math.round(at.x + at.width * from), y = Math.round(at.y + at.height / 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 12, y: y + (dy * i) / 12 }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const left = () => row.evaluate((el) => Math.round(el.scrollLeft)), down = () => page.evaluate(() => Math.round(window.scrollY));
  // Dragged left along the chips: the row moves, the page doesn't.
  await drag(-60, 0);
  await expect.poll(left).toBeGreaterThan(30);
  expect(await down()).toBe(0);
  // Not quite level, as a thumb goes: still the row, still not the page.
  const was = await left();
  await drag(40, 10, 0.3);
  await expect.poll(left).toBeLessThan(was - 15);
  expect(await down()).toBe(0);
  // Dragged up, starting on the chips: the page scrolls, and the row stays where it was put.
  const put = await left();
  await drag(0, -300);
  await expect.poll(down).toBeGreaterThan(200);
  await expect(chipsRow(page)).toHaveAttribute('data-stuck', '');
  // Pinned, it slides the same, and the page holds still under it (once the flick's own glide is over).
  let y = -1;
  await expect.poll(async () => { const was = y; y = await down(); return y === was; }, { intervals: [300] }).toBe(true);
  await drag(-50, 0);
  await expect.poll(left).toBeGreaterThan(put + 20);
  expect(Math.abs(await down() - y)).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

// 2027-01-01: on a phone the box shares its row with the route. With words typed and a place picked, its room to type was 1 px.
for (const skin of ['plain', 'pixel', 'fantasy']) {
  test(`on a phone what was typed stays in view with every place picked, at 320, 375 and 430 px${skin === 'plain' ? '' : `, ${skin}`}`, async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', 'the row is shared on phones');
    test.setTimeout(120_000);
    await page.addInitScript((s) => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(s)), skin);
    // Two Blocks and a route; two Blocks, a route and spoilers; two Blocks; one Block.
    for (const [path, name] of [['units', 'Units'], ['world', 'World'], ['items', 'Items'], ['classes', 'Classes']]) {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`${FW}/${path}`);
      await search(page, name, 'the');
      const places = await scope(page).locator('option').allTextContents();
      for (const width of [320, 375, 430]) {
        await page.setViewportSize({ width, height: 812 });
        for (const place of places) {
          await scope(page).selectOption({ label: place });
          const at = `${name}, ${place}, ${width}px`;
          await expect.poll(async () => (await box(page, name).boundingBox())!.width, { message: `room to type on ${at}` }).toBeGreaterThanOrEqual(120);
          // Where it looks still has its 44px, inside the screen, and nothing makes the page slide sideways.
          const pick = (await scope(page).boundingBox())!;
          expect(pick.width, at).toBeGreaterThanOrEqual(44);
          expect(pick.x + pick.width, at).toBeLessThanOrEqual(width);
          expect(await page.evaluate(() => document.scrollingElement!.scrollWidth - innerWidth), `${at}: sideways`).toBeLessThanOrEqual(0);
        }
        // The last place is the whole game: its switch is one line.
        for (const side of await results(page).locator('[data-search-switch] button').all()) expect((await side.evaluate((b) => { const r = document.createRange(); r.selectNodeContents(b.firstChild!); return r.getClientRects().length; })), `${name}, ${width}px: the switch`).toBe(1);
      }
      // Put away, the row is shared again: the route is back where it was.
      if (path === 'units') {
        await shoot(page, `page-search-whole-game-${skin}`);
        await page.locator('main').click({ position: { x: 6, y: 600 } });
        await expect(results(page)).toHaveCount(0);
        await expect(page.getByRole('combobox', { name: 'Which Flame Lord are you playing?' }).locator('visible=true').first()).toBeInViewport();
      }
    }
  });
}
