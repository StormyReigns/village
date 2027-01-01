import { test, expect, type Page } from '@playwright/test';
import { DRAFT, GAME, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Votes that count (Build 81a, docs/staff.md, "Levels"). Whose vote counts is the database's part:
// supabase/tests/votes-that-count-check.mjs. Here: who reads which number, and what a game's launch card says.

const SHEET = '00000000-0000-4000-8000-0000000000c1', BUILDING = 'made-up-cast';
test.beforeEach(async ({ page }) => { if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 }); });

const makeMod = (page: Page) => page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => json(r, [{ game_id: GAME, appointed_at: null }]));

for (const mod of [true, false]) {
  test(`an update's votes: ${mod ? 'a moderator reads the ones that count, and how many don’t yet' : 'a player sees what they saw before'}`, async ({ page }) => {
    const errors = watch(page), w = await world();
    await fakeSignIn(page, 30);
    await stand(page, w);
    if (mod) await makeMod(page);
    await page.route(`${supabaseUrl()}/rest/v1/draft_scores*`, (r) => json(r, [{ draft_id: DRAFT, ups: 5, downs: 1, viewers: 9, counted_ups: 3, counted_downs: 1 }]));
    await page.goto(`/g/${GAME}/forum`);
    const ghost = page.locator('[data-ghost="waiting"]');
    await expect(ghost.getByRole('button', { name: 'Looks right' })).toBeVisible();
    const split = ghost.getByText('3 right · 1 wrong · 2 more don’t count yet');
    // A phone's list has no room for the count beside the pair: it's in the chat.
    if (mod && page.viewportSize()!.width < 640) { await ghost.locator('[data-to-chat]').click(); await expect(page.locator('[data-draft-line]')).toBeVisible(); await expect(page.locator('[data-draft-line]').getByText('3 right · 1 wrong')).toBeVisible(); await shoot(page, 'votes-count-mod'); }
    else if (mod) { await expect(split).toBeVisible(); await shoot(page, 'votes-count-mod'); }
    else { await expect(ghost).not.toContainText('count yet'); await expect(split).toHaveCount(0); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test(`a sheet's votes: ${mod ? 'a moderator reads both numbers' : 'a player reads one'}`, async ({ page }) => {
    const errors = watch(page), base = supabaseUrl();
    await fakeSignIn(page, 30);
    if (mod) await makeMod(page);
    await page.route(`${base}/rest/v1/draft_batches*`, (r) => (r.request().url().includes('batch_votes') ? json(r, []) : json(r, [{ id: SHEET, block_key: 'units', title: 'Growth numbers', source: 'A spreadsheet', status: 'open',
      decline_reason: null, created_at: new Date().toISOString(), undone_at: null, author_id: '00000000-0000-4000-8000-0000000000c2', author: { username: 'juniper', display_name: 'Juniper' } }])));
    await page.route(`${base}/rest/v1/batch_votes*`, (r) => json(r, []));
    await page.route(`${base}/rest/v1/batch_scores*`, (r) => json(r, [{ batch_id: SHEET, ups: 6, downs: 0, standout: 0.1, counted_ups: 0, counted_downs: 0 }]));
    await page.goto(`/g/${GAME}/workshop?page=units`);
    await page.getByRole('button', { name: /^Drafts/ }).or(page.getByRole('tab', { name: /^Drafts/ })).first().click();
    const sheet = page.getByRole('listitem').filter({ hasText: 'Growth numbers' }).first();
    await expect(sheet).toContainText(mod ? '6 votes, none count yet' : '6 yes · 0 no');
    if (mod) await shoot(page, 'votes-count-sheet');
    else await expect(sheet).not.toContainText('count yet');
    expect(errors).toEqual([]);
  });
}

test('a game’s launch card shows the votes that count, and a vote that doesn’t yet only waits', async ({ page }) => {
  const errors = watch(page), base = supabaseUrl(), asked = { votes: 5, counted: 4 };
  let voted = false;
  await fakeSignIn(page, 30);
  await page.route(`${base}/rest/v1/rpc/launch_votes*`, (r) => json(r, asked));
  await page.route(`${base}/rest/v1/game_votes*`, (r) => {
    if (r.request().method() === 'GET') return json(r, voted ? [{ voter_id: 'me' }] : []);
    voted = r.request().method() === 'POST';
    asked.votes += voted ? 1 : -1;
    return json(r, [], 201);
  });
  await page.goto(`/g/${BUILDING}`);
  const card = page.getByRole('region', { name: /^Launching/ }).locator('visible=true');
  await expect(card).toContainText('4 of 5 players would use');
  await expect(card).toContainText('1 more vote counts once whoever cast it has a change in an app.');
  await card.getByRole('button', { name: 'I’d use this' }).click();
  // Six said yes and four count: it hasn't launched, and doesn't say it has.
  await expect(card.getByRole('button', { name: /You'd use it/ })).toBeVisible();
  await expect(card).toContainText('4 of 5 players would use');
  await expect(card).toContainText('2 more votes count once whoever cast them has a change in an app.');
  await expect(page.getByText(/has launched/)).toHaveCount(0);
  await shoot(page, 'votes-count-launch');
  await card.getByRole('button', { name: /You'd use it/ }).click();
  await expect(card).toContainText('1 more vote counts');
  expect(errors).toEqual([]);
});
