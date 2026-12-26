import { test, expect, type Page } from '@playwright/test';
import { DRAFT, GAME, ME, message, NAME, post, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 26 (docs/forums.md): a game's forum, the site forum and Village talk, over the stand-in in forum-world.ts.
const chips = (page: Page) => page.getByRole('navigation', { name: 'Topics' });
const path = (page: Page) => page.locator('[data-chat-header]:visible').getByRole('navigation', { name: 'Where this is' });
const list = (page: Page) => page.getByRole('list', { name: 'Chats' });
/** No part of the page is wider than the screen. */
const fitsScreen = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('a game forum: its chips, posts, and the Workshop chats among them', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum`);
  await expect(chips(page).getByRole('link')).toHaveText(['All', 'Help', 'Story', 'Builds', 'Workshop']);
  await expect(list(page)).toContainText('Where do I find the second key?');
  await expect(list(page)).toContainText('1 reply');
  // An entry's chat is a window into it (chat-links.spec.ts).
  await expect(list(page).getByRole('region', { name: 'Chat: Eshmel' })).toContainText('Is her chapter 3 line right?');
  // A waiting update wears the ghost look, with its vote buttons.
  const ghost = page.locator('[data-ghost="waiting"]');
  await expect(ghost).toHaveClass(/ghost-part/);
  await expect(ghost).toContainText('Maud the Miller');
  await fitsScreen(page);
  await shoot(page, 'forum-game-all');
  await ghost.getByRole('button', { name: 'Looks right' }).click();
  await expect.poll(() => w.votes).toMatchObject([{ draft_id: DRAFT, value: 1 }]);
  await expect(ghost.getByRole('button', { name: 'Looks right' })).toHaveAttribute('aria-pressed', 'true');

  await chips(page).getByRole('link', { name: 'Builds' }).click();
  await expect(page).toHaveURL(/topic=builds/);
  await expect(list(page).getByRole('listitem')).toHaveCount(1);
  await expect(path(page).getByRole('link')).toHaveText(['Village', NAME, 'Builds']);
  await chips(page).getByRole('link', { name: 'Story' }).click();
  await expect(page.getByText('No theories yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start one' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a # in a post shows its name in the list, never "a thing"', async ({ page }) => {
  const errors = watch(page), w = await world();
  await stand(page, w);
  w.rows.push(post(800060, 'Who carries you?', `<#${GAME}:card:${w.card}> does, and <#${GAME}:block:units> is where I look.`, 1, 'builds'));
  for (const at of [`/g/${GAME}/forum`, '/forum']) {
    await page.goto(at);
    await expect(page.locator('[data-chat-row="post:800060"]')).toContainText('#Eshmel does, and #');
    await expect(page.locator('[data-chat-row="post:800060"]')).not.toContainText('a thing');
  }
  expect(errors).toEqual([]);
});

test('the Workshop setting: after_first_reply hides a chat from All until someone replies', async ({ page }) => {
  const errors = watch(page), w = await world();
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum?workshop_in_all=after_first_reply`);
  await expect(list(page)).toContainText('Tank Eshmel actually works');
  await expect(list(page)).not.toContainText('Is her chapter 3 line right?');
  await expect(page.locator('[data-ghost="waiting"]')).toHaveCount(0);
  // The Workshop topic always has them all.
  await chips(page).getByRole('link', { name: 'Workshop' }).click();
  await expect(list(page)).toContainText('Is her chapter 3 line right?');
  await expect(list(page)).toContainText('Maud the Miller');
  w.rows.push(message(800050, 'It is, I checked.', 1, { thread_key: `card:${w.card}` }), message(800051, 'Nice find.', 1, { thread_key: `draft:${DRAFT}`, linked_draft_id: DRAFT }));
  await page.goto(`/g/${GAME}/forum?workshop_in_all=after_first_reply`);
  await expect(list(page)).toContainText('It is, I checked.');
  await expect(page.locator('[data-ghost="waiting"]')).toContainText('Nice find.');
  expect(errors).toEqual([]);
});

test('a new post lands in its topic, opens, takes a reply, and its path goes to each level', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum`);
  await expect(list(page)).toBeVisible();
  await page.getByRole('button', { name: 'New post' }).click();
  const box = page.getByRole('region', { name: 'New post' });
  await expect(box.getByRole('radio', { name: 'Help' })).toBeChecked();
  await expect(box.getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
  await box.getByLabel('Title').fill('Did anyone else trust the baker?');
  await box.getByRole('combobox').fill('I did. I regret it.');
  await box.getByRole('radio', { name: 'Story' }).click();
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/chat=post:/);
  expect(w.rows.at(-1)).toMatchObject({ topic_id: 't-game-story', body: 'Did anyone else trust the baker?\n\nI did. I regret it.', scope: 'game', game_id: GAME });

  const room = page.getByRole('region', { name: 'Thread: Did anyone else trust the baker?' });
  await expect(room.getByRole('heading', { name: 'Did anyone else trust the baker?', level: 3 })).toBeVisible();
  const thread = w.rows.at(-1)!.thread_key;
  await room.getByRole('combobox', { name: 'Reply' }).fill('Never trust a baker.');
  await room.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(room).toContainText('Never trust a baker.');
  expect(w.rows.at(-1)).toMatchObject({ thread_key: thread, topic_id: null });
  await expect(path(page).getByRole('link')).toHaveText(['Village', NAME, 'Story', 'Did anyone else trust the baker?']);
  // The last part is never cut short.
  await expect(path(page).getByRole('link').last()).toHaveCSS('text-overflow', 'clip');
  await fitsScreen(page);
  await shoot(page, 'forum-chat');

  const chat = page.url();
  await path(page).getByRole('link', { name: 'Story' }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?topic=story$`));
  await expect(list(page)).toContainText('Did anyone else trust the baker?');
  await page.goto(chat);
  await path(page).getByRole('link', { name: NAME }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  await path(page).getByRole('link', { name: 'Village' }).click();
  await expect(page).toHaveURL(/\/forum$/);
  await expect(page.getByRole('heading', { name: 'Village forum' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the site forum: your games, rising posts that open at home, then its own topics', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.addInitScript(([g]) => localStorage.setItem('village:recent-games', JSON.stringify([g])), [GAME]);
  await page.goto('/forum');
  await expect(chips(page).getByRole('link')).toHaveText(['All', 'General', 'Ideas']);
  await expect(page.getByRole('region', { name: 'Your games' }).getByRole('link')).toHaveText([new RegExp(NAME)]);
  const up = page.getByRole('region', { name: 'Rising' }).getByRole('listitem');
  // The one with a reply and newer talk comes first.
  await expect(up.first()).toContainText('Where do I find the second key?');
  await expect(up.first()).toContainText(`${NAME} › Help`);
  await expect(list(page)).toContainText('What are you playing this week?');
  await fitsScreen(page);
  await shoot(page, 'forum-site');
  await up.first().getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=post:800001`));
  await expect(page.getByRole('region', { name: /^Thread: Where do I find/ })).toContainText('Third waterfall');
  expect(errors).toEqual([]);
});

test('Village talk: its chips, a post there, and a link to one message', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto('/talk');
  await expect(chips(page).getByRole('link')).toHaveText(['All', 'Blocks', 'Ideas', 'Bugs']);
  await expect(list(page)).toContainText('The map jumps when I zoom');
  await fitsScreen(page);
  await shoot(page, 'forum-talk');
  await chips(page).getByRole('link', { name: 'Blocks' }).click();
  await page.getByRole('button', { name: 'Start one' }).click();
  const box = page.getByRole('region', { name: 'New post' });
  await expect(box.getByRole('radio', { name: 'Blocks' })).toBeChecked();
  await box.getByLabel('Title').fill('Ties in tier lists?');
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(path(page).getByRole('link')).toHaveText(['Village', 'Village talk', 'Blocks', 'Ties in tier lists?']);
  expect(w.rows.at(-1)).toMatchObject({ scope: 'talk', game_id: null, topic_id: 't-talk-blocks' });
  await page.getByRole('combobox', { name: 'Reply' }).fill('Yes please.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.at(-1)).toMatchObject({ scope: 'talk', game_id: null, body: 'Yes please.' });
  // The inbox's address for a mention outside a game finds its chat.
  await page.goto('/forum?msg=800006');
  await expect(page).toHaveURL(/\/talk\?chat=post:800006&msg=800006/);
  await expect(page.getByRole('region', { name: 'Thread: The map jumps when I zoom' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('pictures outside a game: on a site post, and on a Village talk poll, each in its own folder', async ({ page }) => {
  const errors = watch(page), w = await world(), sent: string[] = [], pic = 'src/app/icon.png';
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.route(`${supabaseUrl()}/storage/v1/object/**`, (r) => {
    const at = new URL(r.request().url()).pathname.split('/storage/v1/object/')[1];
    if (r.request().method() !== 'POST') return r.fulfill({ path: pic });
    sent.push(at);
    return json(r, { Id: 'x', Key: at });
  });
  const box = page.getByRole('region', { name: 'New post' });
  await page.goto('/forum');
  await page.getByRole('button', { name: 'New post' }).click();
  await box.getByLabel('Title').fill('Look at my shelf');
  let pick = page.waitForEvent('filechooser');
  await box.getByRole('button', { name: 'Add a picture' }).click();
  await (await pick).setFiles(pic);
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  const room = page.getByRole('region', { name: 'Thread: Look at my shelf' });
  await expect(room.locator('img[src*="/chat-images/_site/"]')).toBeVisible();
  expect(sent[0]).toMatch(new RegExp(`^chat-images/_site/${ME}/[^/]+$`));
  expect(w.rows.at(-1)).toMatchObject({ scope: 'site', attachments: [{ path: sent[0].replace('chat-images/', '') }] });
  await fitsScreen(page);
  await shoot(page, 'forum-picture');

  await page.goto('/talk');
  await page.getByRole('button', { name: 'New post' }).click();
  await box.getByLabel('Title').fill('Which icon?');
  await box.getByRole('button', { name: /poll/i }).click();
  await box.getByLabel('Choice 1', { exact: true }).fill('This one');
  await box.getByLabel('Choice 2', { exact: true }).fill('The old one');
  pick = page.waitForEvent('filechooser');
  await box.getByRole('button', { name: 'Add a picture to choice 1' }).click();
  await (await pick).setFiles(pic);
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/\/talk\?chat=post:/);
  expect(sent[1]).toMatch(new RegExp(`^chat-images/_talk/${ME}/[^/]+$`));
  expect(w.rows.at(-1)).toMatchObject({ scope: 'talk', poll: { options: [{ label: 'This one', image: { path: sent[1].replace('chat-images/', '') } }, { label: 'The old one' }] } });
  expect(errors).toEqual([]);
});

test('a Workshop chat is the same in the Workshop and in the forum, and posts stay out of the Workshop', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum?chat=card:${w.card}`);
  const room = page.getByRole('region', { name: 'Thread: Eshmel' });
  await expect(room).toContainText('Is her chapter 3 line right?');
  await expect(path(page).getByRole('link')).toHaveText(['Village', NAME, 'Eshmel']);
  await room.getByRole('combobox', { name: 'Message about Eshmel' }).fill('Checking tonight.');
  await room.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(room).toContainText('Checking tonight.');
  expect(w.rows.at(-1)).toMatchObject({ thread_key: `card:${w.card}`, game_id: GAME });

  await page.goto(`/g/${GAME}/workshop?msg=800004`);
  const thread = page.getByRole('region', { name: 'Thread: Eshmel' });
  await expect(thread).toContainText('Checking tonight.');
  await expect(thread.getByRole('heading', { name: /Eshmel/ })).toBeVisible();
  await shoot(page, 'forum-workshop-chat');
  // The path is the way back, without leaving the Workshop.
  await expect(path(page).getByRole('link')).toHaveText(['Village', NAME, 'Workshop chat', 'Eshmel']);
  await path(page).getByRole('link', { name: 'Workshop chat' }).click();
  const stream = page.getByRole('region', { name: 'Chat', exact: true });
  await expect(stream.getByRole('button', { name: /Eshmel.*2 replies/ })).toBeVisible();
  await expect(stream).not.toContainText('second key');
  await expect(stream.getByRole('combobox', { name: 'Message everyone' })).toBeVisible();
  // A link to a forum post's message goes to the forum.
  await page.goto(`/g/${GAME}/workshop?msg=800002`);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=post:800001&msg=800002`));
  expect(errors).toEqual([]);
});
