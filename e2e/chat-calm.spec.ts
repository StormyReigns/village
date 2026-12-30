import { test, expect } from '@playwright/test';
import { GAME, KESTREL, stand, world } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';
import { backTo } from './where';

// The chat check's Run B (docs/forums.md): the small things that made a chat busier than it needs to be. Small cards, one time
// per message and the tint are in chat-links, chat-polish and reading; Busy now is in ways-in.

test('Escape on the sign-in sheet closes only the sheet', async ({ page }) => {
  await stand(page, await world());
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  const sheet = page.getByRole('dialog', { name: 'Sign in' }), room = page.getByRole('region', { name: /^Thread: Where do I find/ });
  await expect(room).toBeVisible();
  const ways = room.getByRole('button', { name: /^(Sign in|Follow)/ });
  expect(await ways.count()).toBeGreaterThan(0);
  for (let i = 0; i < await ways.count(); i++) {
    await expect(async () => { if (!await sheet.isVisible()) await ways.nth(i).click({ timeout: 1000 }); await expect(sheet).toBeVisible({ timeout: 1000 }); }).toPass();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(room).toBeVisible();
    await expect(page).toHaveURL(/chat=post:800001/);
  }
});

for (const [n, text] of [[7, '7'], [20, '20'], [250, '99+']] as const) {
  test(`the bubble's number clears what's beside it: ${text}`, async ({ page }) => {
    await fakeSignIn(page, 30);
    await stand(page, await world());
    await page.route(`${supabaseUrl()}/rest/v1/rpc/my_chat_counts*`, (r) => json(r, [{ threads: n, mentions: 0, total: n }]));
    // An open chat: on a phone the header has the bubble there.
    await page.goto(`/g/${GAME}/forum?chat=post:800001`);
    const number = page.locator('.chat-bubble:visible [data-badge]');
    await expect(number).toHaveText(text);
    const gap = await number.evaluate((el) => {
      const right = el.getBoundingClientRect().right, bubble = el.closest('.chat-bubble')!, bar = el.closest('.bar-row')!; // its own row: the path is on the strip below
      const beside = [...bar.querySelectorAll<HTMLElement>('a, button')].filter((x) => !bubble.contains(x) && !x.contains(bubble) && (bubble.compareDocumentPosition(x) & 4) && x.checkVisibility() && x.getBoundingClientRect().width > 4);
      return Math.min(...beside.map((x) => x.getBoundingClientRect().left)) - right;
    });
    expect(Number.isFinite(gap)).toBe(true);
    expect(gap).toBeGreaterThanOrEqual(2);
    await shoot(page, `calm-number-${n}`);
  });
}

test('the site forum has one way back: its own arrow, to the game it was reached from and then to each chat', async ({ page }) => {
  const errors = watch(page), arrow = backTo(page);
  await fakeSignIn(page, 30);
  await stand(page, await world());
  await page.goto(`/g/${GAME}/units`);
  await expect(page.locator('#units')).toBeVisible();
  await page.waitForTimeout(500);
  await page.goto('/forum');
  await expect(arrow).toHaveAccessibleName('Back to Units');
  await page.locator('[data-chat-row="post:800005"] a').first().click();
  await expect(page).toHaveURL(/chat=post:800005/);
  await expect(arrow).toHaveAccessibleName('Back to Village forum');
  await arrow.click();
  await expect(page).toHaveURL(/\/forum$/);
  await arrow.click();
  await expect(page).toHaveURL(/\/units/);
  expect(errors).toEqual([]);
});

test('no star count beside a name in the forums or the feed', async ({ page }) => {
  await page.route('**/api/builders', (r) => json(r, { [KESTREL]: { changes: 565, username: 'kestrel_fw', founding: 12 } } satisfies Record<string, object>));
  await stand(page, await world());
  for (const at of [`/g/${GAME}/forum`, '/forum']) {
    await page.goto(at);
    const title = page.locator('[data-chat-row], [data-feed-row]').getByText(/^Keeper/).first();
    await expect(title).toBeVisible();
    for (const words of await page.locator('[data-chat-row], [data-feed-row]').getByText(/^Keeper/).allInnerTexts()) expect(words.trim()).toBe('Keeper');
  }
  // The home's cards show names as chats do, with no title beside them (Build 45).
  await page.goto('/?home=new');
  await expect(page.locator('[data-feed-row] [data-bubble]').first()).toContainText('Kestrel');
  await expect(page.locator('[data-feed-row="thread"]').getByText(/Keeper/)).toHaveCount(0);
});
