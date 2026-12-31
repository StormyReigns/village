import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// What links to a Checklist's entries, who's left of them, and the Block's own word for a tick (docs/blocks/checklist.md,
// "Count who's left"), on the made-up game's spots (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const group = (page: Page, name: string) => page.locator('li[id^="collect-"]').filter({ hasText: name });
const row = (page: Page, name: string) => page.locator('li li').filter({ has: page.getByRole('checkbox', { name: `Done: ${name}` }) });
async function open(page: Page, name: string) {
  // A tap before the page has started up is lost.
  await expect(async () => {
    const b = group(page, name).getByRole('button', { name: new RegExp('^' + name) });
    if (await b.getAttribute('aria-expanded') !== 'true') await b.click({ timeout: 1000 });
    await expect(b).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test('a spot says who comes, and opens them', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/spots`);
  await expect(page.getByText('0 of 4 built')).toBeVisible();
  await open(page, 'Fields');
  // Nobody is recruited yet: it says how many come, not that they're all left.
  await expect(row(page, 'Campfire').locator('[data-left]')).toHaveText('Who comes: 2');
  await row(page, 'Tall Grass').getByRole('button', { name: 'Tall Grass' }).click();
  const card = page.getByRole('dialog', { name: 'Tall Grass' });
  // In Set up's order: what to place, who comes, good to know.
  await expect(card.locator('section h3')).toContainText(['No.', 'What to place', 'Who comes', 'Good to know']);
  await card.getByRole('link', { name: /Ember/ }).click();
  await expect(page.getByRole('dialog', { name: 'Ember' })).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

test('a row links every part it can, even one called what the row is, and the rest of the row opens its card', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/spots`);
  await open(page, 'Shore');
  // The part, not the spot of the same name; "(any)" of an item is that item; what isn't an item stays words.
  await expect(row(page, 'Windmill').getByRole('link', { name: 'Windmill' })).toHaveAttribute('href', /gear/);
  await expect(row(page, 'Pond').getByRole('link')).toHaveText(['Lantern (any)']);
  await expect(row(page, 'Pond')).toContainText('Water ×2');
  await shoot(page, 'links-here-rows');
  await row(page, 'Windmill').getByRole('link', { name: 'Windmill' }).click();
  await expect(page.getByRole('dialog', { name: 'Windmill' }).locator('section').filter({ hasText: 'Placed in' }).getByRole('link', { name: /Windmill/ })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Its empty right side, by the arrow.
  await open(page, 'Shore');
  const box = (await row(page, 'Pond').boundingBox())!;
  await row(page, 'Pond').click({ position: { x: box.width - 16, y: box.height / 2 } });
  const card = page.getByRole('dialog', { name: 'Pond' });
  await expect(card.getByRole('link', { name: /Lantern/ })).toBeVisible();
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);
  // The tick box still only ticks.
  await page.getByRole('checkbox', { name: 'Done: Pond' }).click();
  await expect(page.getByRole('checkbox', { name: 'Done: Pond' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await fits(page);
  expect(errors, 'console errors').toEqual([]);
});

test('recruiting someone moves the count, and the filter keeps what brings someone new', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/cast?e=cast.ember`);
  await expect(async () => {
    await page.getByRole('button', { name: 'My play: Ember' }).filter({ visible: true }).first().click({ timeout: 1000 });
    await expect(page.getByRole('switch', { name: 'I have it' })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole('switch', { name: 'I have it' }).click();
  await expect(page.locator('[data-play-line]:visible').first()).toContainText('You have it');
  await page.goto(`/g/${CAST}/spots`);
  await open(page, 'Fields');
  await expect(row(page, 'Campfire').locator('[data-left]')).toHaveText('1 of 2 to meet');
  await expect(row(page, 'Tall Grass').locator('[data-left]')).toHaveText('None left to meet');
  await shoot(page, 'links-here-board');

  await page.getByRole('button', { name: 'Brings someone new', exact: true }).click();
  await expect(page.locator('[data-kept]:visible')).toHaveText(['Brings someone new']);
  await expect(group(page, 'Fields')).toContainText('1 matches');
  await expect(row(page, 'Tall Grass').getByText('None left to meet')).toHaveCount(1);
  await fits(page);
  await shoot(page, 'links-here-filter');
  await page.getByRole('button', { name: 'Clear Brings someone new' }).click();

  // The ones you have are marked on the card.
  await row(page, 'Campfire').getByRole('button', { name: 'Campfire' }).click();
  const card = page.getByRole('dialog', { name: 'Campfire' });
  await expect(card.getByRole('link', { name: /Ember/ }).getByRole('img', { name: 'You have this one' })).toBeVisible();
  await expect(card.getByRole('link', { name: /Cinder/ }).getByRole('img', { name: 'You have this one' })).toHaveCount(0);
  await shoot(page, 'links-here-card');
  await page.keyboard.press('Escape');

  // The Block's own word for a tick.
  await row(page, 'Campfire').getByRole('checkbox').click();
  await expect(page.getByText('1 of 4 built')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Built' })).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

test("a group goes by its number, not the order it was stored in", async ({ page }) => {
  await page.goto(`/g/${CAST}/spots`);
  const inside = (name: string) => group(page, name).getByRole('checkbox');
  await open(page, 'Fields');
  await expect(inside('Fields').first()).toHaveAccessibleName('Done: Campfire'); // 2, then 10
  await expect(inside('Fields').last()).toHaveAccessibleName('Done: Tall Grass');
  await open(page, 'Shore');
  await expect(inside('Shore').first()).toHaveAccessibleName('Done: Windmill'); // 3, then the one with none
  await expect(inside('Shore').last()).toHaveAccessibleName('Done: Pond');
});

test('an opened spot counts and steps in the order the list shows', async ({ page }) => {
  const errors = watch(page);
  // Stored: Tall Grass, Campfire, Pond, Windmill. Listed: Campfire 2, Tall Grass 10, then Shore's Windmill 3 and Pond.
  const steps = async () => {
    for (const [i, name] of ['Campfire', 'Tall Grass', 'Windmill', 'Pond'].entries()) {
      const card = page.getByRole('dialog', { name });
      await expect(card).toBeVisible();
      await expect(card.getByText(`${i + 1} of 4`)).toBeVisible();
      if (i < 3) await card.getByRole('button', { name: /^Next/ }).click();
    }
  };
  await page.goto(`/g/${CAST}/spots?e=spots.campfire`);
  await steps();
  // The same from someone's card, where it opens on top.
  await page.goto(`/g/${CAST}/cast?e=cast.ember`);
  await expect(async () => {
    await page.getByRole('link', { name: /Campfire/ }).filter({ visible: true }).first().click({ timeout: 1000 });
    await expect(page.getByRole('dialog', { name: 'Campfire' })).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 20_000 });
  await steps();
  expect(errors, 'console errors').toEqual([]);
});

test('a card open on top of another is still there after a reload, or from a shared address', async ({ page, context }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/cast?e=cast.ember`);
  await expect(async () => {
    await page.getByRole('link', { name: /Campfire/ }).filter({ visible: true }).first().click({ timeout: 1000 });
    await expect(page.getByRole('dialog', { name: 'Campfire' })).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 20_000 });
  const stays = async (p: Page) => {
    const card = p.getByRole('dialog', { name: 'Campfire' });
    await expect(p).toHaveURL(/\/cast\?e=cast\.ember&peek=/); // the usual address again, after the entry's own (src/proxy.ts)
    await expect(card.getByText('1 of 4')).toBeVisible();
    // Closing it shows the card it was opened from, and stays on this Page.
    await card.getByRole('button', { name: 'Close' }).click();
    await expect(card).toHaveCount(0);
    await expect(p).toHaveURL(/\/cast\?e=cast\.ember$/);
    await expect(p.getByRole('heading', { name: 'Ember', level: 2 }).filter({ visible: true }).first()).toBeVisible();
  };
  const address = page.url();
  await page.reload();
  await stays(page);
  const other = await context.newPage();
  await other.setViewportSize(page.viewportSize()!);
  const theirs = watch(other);
  await other.goto(address);
  await stays(other);
  expect([...errors, ...theirs], 'console errors').toEqual([]);
});

test('Set up: what to count, what to call it, and the word for a tick', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/workshop?page=spots`);
  await expect(async () => {
    await page.getByRole('button', { name: 'Builder tools for Spots' }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const count = page.getByRole('checkbox', { name: /^Count on each row how many/ });
  await expect(count).toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Name of the filter' })).toHaveValue('Brings someone new');
  const words = page.getByRole('textbox', { name: "Words for who's left" });
  await words.fill('to find');
  await expect(words).toHaveValue('to find');
  await words.scrollIntoViewIfNeeded();
  await fits(page);
  await shoot(page, 'links-here-setup');
  await count.uncheck();
  await expect(words).toHaveCount(0);
  const word = page.getByRole('textbox', { name: 'Word for a ticked thing' });
  await expect(async () => {
    if (!await word.isVisible()) await page.locator('button[aria-expanded]').getByText('Group', { exact: true }).first().click({ timeout: 1000 });
    await expect(word).toHaveValue('built', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByText('Each group goes by No., the number on its rows, smallest first.')).toBeVisible();
  await word.scrollIntoViewIfNeeded();
  await shoot(page, 'links-here-setup-word');
  expect(errors, 'console errors').toEqual([]);
});
