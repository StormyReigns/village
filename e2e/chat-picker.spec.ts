import { test, expect, type Page } from '@playwright/test';
import { GAME, NAME, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, watch } from './helpers';

// Build 31 (docs/chat.md, "Step 8"): "#" picks any Block or entry in any game, "/" presses the chat's own buttons.
const OOT = 'ocarina-of-time';
const POST = `/g/${GAME}/forum?chat=post:800001`;
const box = (page: Page, name: string | RegExp = 'Reply') => page.getByRole('combobox', { name });
const list = (page: Page) => page.getByRole('listbox', { name: 'Point at something' });
const slash = (page: Page) => page.getByRole('listbox', { name: 'Shortcuts' });
const chips = (page: Page) => page.locator('[data-pick-chip]');
const send = (page: Page) => page.getByRole('button', { name: 'Send', exact: true }).last();

async function open(page: Page, at: string) {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(at);
  return { errors, w };
}

test('#Beth lists every Beth, this game first; keys move, Escape closes, and unpicked it sends as text', async ({ page }) => {
  const asked: string[] = [];
  const beth = (game: string, name: string, tag: string) => ({ game, key: `card:${game}-${name}`, name, tag, symbol: 'Users', tint: 'berry' });
  await page.route('**/api/things*', (r) => { asked.push(new URL(r.request().url()).searchParams.get('q')!); return json(r, [beth(GAME, 'Beth', 'Unit'), beth(OOT, 'Beth', 'Character'), beth(OOT, 'Bethany', 'Character')]); });
  const { errors, w } = await open(page, POST);
  await box(page).click();
  await page.keyboard.type('Ask #Beth', { delay: 20 });
  const rows = list(page).getByRole('option');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(NAME);
  await expect(rows.nth(0)).toContainText('Unit');
  await expect(rows.nth(1)).toContainText('Ocarina of Time');
  // One question for the pause, not one a letter.
  expect(asked).toEqual(['beth']);
  await expect(rows.nth(0)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(rows.nth(2)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(list(page)).toHaveCount(0);
  // Closed, it stays closed while the sentence goes on, and nothing more is asked.
  await page.keyboard.type(' about it');
  await expect(list(page)).toHaveCount(0);
  await expect(chips(page)).toHaveCount(0);
  await send(page).click();
  await expect.poll(() => w.rows.at(-1)!.body).toBe('Ask #Beth about it');
  await expect(page.getByText('Ask #Beth about it')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a space with nothing by that name closes the list', async ({ page }) => {
  const { errors } = await open(page, POST);
  await box(page).click();
  await page.keyboard.type('#Eshmel');
  await expect(list(page).getByRole('option').first()).toContainText('Eshmel');
  await page.keyboard.type(' is');
  await expect(list(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('picking from two games: chips in the box, live cards once sent', async ({ page, isMobile }) => {
  const { errors, w } = await open(page, POST);
  await box(page).click();
  await page.keyboard.type('Try #iron');
  const rows = list(page).getByRole('option');
  await expect(rows.filter({ hasText: 'Ocarina of Time' }).first()).toBeVisible();
  const said = await rows.allInnerTexts();
  expect(said.length).toBeLessThanOrEqual(8);
  // This game's, then the others'.
  const games = said.map((t) => t.includes('Ocarina of Time'));
  expect(games[0]).toBe(false);
  expect(games).toEqual([...games].sort((a, b) => Number(a) - Number(b)));
  await shoot(page, 'picker-hash');
  const boots = rows.filter({ hasText: 'Iron Boots' });
  if (isMobile) await boots.tap();
  else {
    for (let i = said.findIndex((t) => t.includes('Iron Boots')); i > 0; i--) await page.keyboard.press('ArrowDown');
    await expect(boots).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
  }
  await expect(box(page)).toHaveValue('Try #Iron Boots ');
  await expect(chips(page)).toContainText('Ocarina of Time');
  await page.keyboard.type('with #Eshmel');
  await rows.first().click();
  await expect(chips(page)).toHaveCount(2);
  await shoot(page, 'picker-chips');
  // Closing a chip takes its name out of the words.
  await page.keyboard.type('and #Units');
  await rows.filter({ hasText: 'Block' }).first().click();
  await expect(chips(page)).toHaveCount(3);
  await page.getByRole('button', { name: 'Take out Units' }).click();
  await expect(box(page)).toHaveValue('Try #Iron Boots with #Eshmel and ');
  await send(page).click();
  await expect.poll(() => w.rows.at(-1)!.body).toMatch(new RegExp(`^Try <#${OOT}:card:[^>]+> with <#${GAME}:card:${w.card}> and$`));
  await expect(chips(page)).toHaveCount(0);
  const sent = page.locator('[data-message]').last();
  // One look for both: a small card each, no chat inside the message.
  await expect(sent.locator('[data-link-card="entry"]')).toContainText(['Iron Boots', 'Eshmel']);
  await expect(sent.locator('textarea')).toHaveCount(0);
  await expect(sent.getByRole('link', { name: '#Iron Boots' })).toBeVisible();
  await sent.scrollIntoViewIfNeeded();
  await shoot(page, 'picker-sent');
  expect(errors).toEqual([]);
});

test('from the site forum: every game, and a lone # says what to do', async ({ page }) => {
  const { errors } = await open(page, '/forum?chat=post:800005');
  await expect(box(page)).toHaveAttribute('placeholder', 'Reply · # to add a Block');
  await box(page).click();
  await page.keyboard.type('#');
  await expect(page.getByText(/Type a name to add a Block/)).toBeVisible();
  await page.keyboard.type('shield');
  for (const name of [NAME, 'Ocarina of Time']) await expect(list(page).getByRole('option').filter({ hasText: name }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('spoilers stay out of the list until they are showing in that game, and covered in the message', async ({ page }) => {
  const { errors, w } = await open(page, POST);
  await box(page).click();
  await page.keyboard.type('#Violet Broo');
  await page.waitForResponse('**/api/things*');
  await expect(list(page)).toHaveCount(0);
  await page.evaluate((g) => localStorage.setItem(`village:${g}:prefs`, JSON.stringify({ route: 'all', spoilers: true })), GAME);
  await page.keyboard.type('c');
  await list(page).getByRole('option').filter({ hasText: 'Violet Brooch' }).click();
  await send(page).click();
  await expect.poll(() => w.rows.at(-1)!.body).toContain(`<#${GAME}:card:`);
  const sent = page.locator('[data-message]').last();
  await expect(sent.locator('[data-link-card="entry"]')).toContainText('Spoiler · tap to open');
  await expect(sent).not.toContainText('Violet Brooch');
  expect(errors).toEqual([]);
});

const offered = (page: Page) => slash(page).getByRole('option').evaluateAll((all) => all.map((o) => /^\/(\w+)/.exec(o.textContent ?? '')![1]));

test('/ lists only what fits each chat', async ({ page }) => {
  const { errors, w } = await open(page, `/g/${GAME}/forum`);
  const places: [string, string | RegExp, string[]][] = [
    [`/g/${GAME}/forum?chat=card:${w.card}`, 'Message about Eshmel', ['reply', 'entry', 'follow', 'chats', 'help', 'story', 'builds', 'feedback']],
    [POST, 'Reply', ['reply', 'follow', 'chats', 'help', 'story', 'builds']],
    ['/forum?chat=post:800005', 'Reply', ['reply', 'follow', 'chats', 'post', 'idea']],
    ['/talk?chat=post:800006', 'Reply', ['reply', 'follow', 'chats', 'idea', 'bug']],
  ];
  for (const [i, [at, name, want]] of places.entries()) {
    await page.goto(at);
    await expect(page.locator('[data-message]').first()).toBeVisible();
    await expect(page.locator('[data-command="follow"]')).toBeVisible();
    await box(page, name).click();
    await page.keyboard.type('/');
    await expect.poll(() => offered(page)).toEqual(want);
    if (i === 0) await shoot(page, 'picker-slash');
    // Anywhere but the start of an empty box it's just a "/".
    await box(page, name).fill('and/or /fo');
    await expect(slash(page)).toHaveCount(0);
    await box(page, name).fill('');
  }
  expect(errors).toEqual([]);
});

test('each shortcut does what its button does', async ({ page }) => {
  const { errors, w } = await open(page, `/g/${GAME}/forum`);
  const home = `/g/${GAME}/forum?chat=card:${w.card}`, say = async (word: string) => {
    await page.goto(home);
    await expect(page.locator('#msg-800004')).toBeVisible();
    await expect(page.locator('[data-command="follow"]')).toBeVisible();
    await box(page, 'Message about Eshmel').click();
    await page.keyboard.type(word);
    await expect(slash(page).getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
  };
  await say('/reply');
  await expect(page.getByText('Replying to Kestrel')).toBeVisible();
  await expect(box(page, 'Message about Eshmel')).toHaveValue('');

  const follow = page.waitForRequest('**/rpc/follow_chat_thread*');
  await say('/follow');
  await follow;

  await say('/chats');
  await expect(page.getByRole('dialog', { name: 'Chats' })).toBeVisible();

  // Where the header's own link goes.
  await page.goto(home);
  const href = await page.locator('a[data-command="entry"]').getAttribute('href');
  await say('/entry');
  await expect(page).toHaveURL(new RegExp(`${href!.split('/').at(-1)}`));

  for (const [word, topic] of [['/help', 'Help'], ['/story', 'Story'], ['/builds', 'Builds']]) {
    await say(word);
    const post = page.getByRole('region', { name: 'New post' });
    await expect(post.getByRole('radio', { name: topic })).toBeChecked();
  }
  // Closed, it's the plain list again, and a refresh doesn't start it over.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?topic=builds$`));
  await expect(page.getByRole('region', { name: 'New post' })).toHaveCount(0);

  await say('/feedback');
  await expect(page).toHaveURL(new RegExp(`/talk\\?topic=blocks&about=${GAME}/units/units`));
  await expect(page.getByRole('region', { name: 'Feedback on this Block' })).toBeVisible();
  expect(errors).toEqual([]);
});
