import { test, expect, type Page } from '@playwright/test';
import { at, GAME, KESTREL, message, post, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// An entry's own chat with a poll or a picture, among the front page's posts (Build 93, docs/home.md, "An entry's chat"). Which ones and where:
// src/lib/home-feed.test.ts; what the database gives: supabase/tests/entry-chats-check.mjs.
const feed = (page: Page) => page.locator('[data-home-feed]');
const cards = (page: Page) => feed(page).locator('[data-feed-row="thread"]');
const about = (page: Page) => feed(page).locator('[data-entry-chat]');

/** Five posts, and Eshmel's chat: a poll, two answers, and a word from before it. */
async function talked() {
  const w = await world(), thread_key = `card:${w.card}`;
  w.rows = [
    ...Array.from({ length: 5 }, (_, i) => post(100 + i, `Question ${i + 1}`, 'Words.', i + 1, 'help')),
    message(900, 'Said long before.', 50, { thread_key }),
    message(901, 'Which class suits her best?', 9, { thread_key, poll: { options: [{ label: 'Archer' }, { label: 'Dancer' }, { label: 'Cavalier' }], ends_at: at(-40) } }),
    message(902, 'Archer. Look at her speed.', 2, { thread_key }), message(903, 'Dancer, and I will not explain.', 1, { thread_key }),
  ];
  w.chats = [{ id: 901, card: w.card, game_id: GAME, name: 'Eshmel', page: 'Units', keys: [thread_key], body: 'Which class suits her best?', created_at: at(9),
    author: { id: KESTREL, username: 'kestrel_fw', display_name: 'Kestrel', avatar_url: null }, replies: 2, last_at: at(1), last_by: 'Kestrel' }];
  return w;
}
const ready = (page: Page) => page.addInitScript(() => localStorage.setItem('village:home-played', '1'));

test('an entry’s poll is the second card, named after the entry, and leads to its chat', async ({ page }) => {
  const errors = watch(page), w = await talked();
  await ready(page);
  await stand(page, w);
  await page.goto('/');
  await expect(about(page)).toHaveCount(1);
  await expect(cards(page).nth(1)).toHaveAttribute('data-entry-chat', '');
  const card = about(page);
  await expect(card.getByRole('heading', { name: 'Eshmel' })).toBeVisible();
  await expect(card).toContainText('Units');
  await expect(card.getByRole('group', { name: 'Poll: Which class suits her best?' })).toContainText('Archer');
  // Said once, and nothing from before it.
  await expect(card.getByText('Which class suits her best?')).toHaveCount(1);
  await expect(card.getByRole('list', { name: 'Latest messages' })).toContainText('I will not explain');
  await expect(card).not.toContainText('Said long before');
  await expect(card.getByRole('link', { name: 'Eshmel', exact: true })).toHaveAttribute('href', `/g/fortunes-weave/forum?chat=card:${w.card}`);
  await shoot(page, 'home-entry-chat');
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: `test-results/smoke/home-entry-chat-card-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
  // The whole conversation is a tap away, the words from before the poll too.
  await card.getByRole('link', { name: 'Eshmel', exact: true }).click();
  await expect(page.getByText('Said long before.')).toBeVisible();
});

test('signed in, a vote is cast right there', async ({ page }) => {
  const w = await talked(), cast: unknown[] = [];
  await ready(page);
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.route(`${supabaseUrl()}/rest/v1/chat_poll_votes*`, (r) => { if (r.request().method() !== 'GET') cast.push(r.request().postDataJSON()); return json(r, []); });
  await page.goto('/');
  await about(page).getByRole('button', { name: /Archer/ }).click();
  await expect.poll(() => cast.length).toBe(1);
  expect(JSON.stringify(cast[0])).toContain('901');
});

test('with no such chats the posts are as they were', async ({ page }) => {
  const w = await talked();
  w.chats = [];
  await ready(page);
  await stand(page, w);
  await page.goto('/');
  await expect(cards(page)).toHaveCount(5);
  await expect(about(page)).toHaveCount(0);
});
