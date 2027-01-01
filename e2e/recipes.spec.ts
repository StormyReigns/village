import { test, expect, type Locator, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// A Checklist that shows as recipes (docs/blocks/checklist.md, "Recipes"), on the made-up game's crafts (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const tile = (page: Page, name: string) => page.locator('[data-recipe]').filter({ has: page.getByRole('checkbox', { name: `Built: ${name}`, exact: true }) });

test('a tile says its number, what it needs and who comes, with nothing opened', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/crafts`);
  const brazier = tile(page, 'Brazier');
  await expect(brazier.locator('[data-recipe-number]')).toHaveText('1');
  await expect(brazier.locator('[data-needs] li')).toHaveText([/Logs ×3/, /Lantern/]);
  await expect(brazier.locator('[data-gives] li')).toHaveText([/Ember/, /Cinder/]);
  // What isn't an entry stays words; nothing marked, nothing said about it; how to make it is on the card.
  await expect(tile(page, 'Weather vane').locator('[data-needs] a')).toHaveCount(1);
  await expect(page.locator('[data-have]')).toHaveCount(0);
  await expect(brazier).not.toContainText('Stack the logs');
  // The board, its rows and both of its filters are gone here.
  await expect(page.getByRole('button', { name: /With what I have|Brings someone new/ })).toHaveCount(0);
  await expect(page.locator('[data-check-row], li[id^="collect-"]')).toHaveCount(0);
  const box = (await brazier.getByRole('checkbox').boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await shoot(page, 'recipes-grid');
  await fits(page);
  expect(errors, 'console errors').toEqual([]);
});

test('the tile opens its card, and each piece opens its own', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/crafts`);
  const card = page.getByRole('dialog', { name: 'Brazier' });
  await expect(async () => { await tile(page, 'Brazier').getByRole('button', { name: /Brazier/ }).click({ timeout: 1000 }); await expect(card).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 20_000 });
  await expect(card.locator('[data-recipe-number]')).toHaveText('1');
  // What it needs, how, then what it gives; the number isn't said again.
  await expect(card.locator('[data-recipe-card] h3')).toContainText(['What to bring', 'How to make it', 'Who comes']);
  // The name and its tick box never touch, however narrow the card.
  const name = (await card.getByRole('heading', { level: 2 }).locator('span').last().boundingBox())!, tick = (await card.getByRole('checkbox', { name: 'Built: Brazier' }).boundingBox())!;
  expect(name.x + name.width < tick.x - 4 || name.y + name.height <= tick.y).toBe(true);
  await shoot(page, 'recipes-card');
  await card.getByRole('checkbox', { name: 'Built: Brazier' }).click();
  await expect(card.getByRole('checkbox', { name: 'Built: Brazier' })).toHaveAttribute('aria-checked', 'true');
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);
  await expect(tile(page, 'Brazier').getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');
  await tile(page, 'Signal fire').getByRole('link', { name: /Kite/ }).click();
  await expect(page.getByRole('dialog', { name: 'Kite' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});

test('marking what it needs counts it on the tile, and an amount is never called enough', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/crafts`);
  const have = async (on: string, piece: string) => {
    await expect(async () => {
      await tile(page, on).getByRole('link', { name: new RegExp(piece) }).click({ button: 'right', timeout: 1000 });
      await expect(page.locator('[data-play-menu]')).toContainText(piece, { timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    await page.getByRole('switch', { name: 'I have it' }).click();
    await expect(page.locator('[data-play-menu]')).toHaveCount(0);
  };
  await have('Signal fire', 'Lantern');
  await expect(tile(page, 'Signal fire').locator('[data-have]')).toHaveText('You have 1 of 2');
  await expect(tile(page, 'Brazier').locator('[data-have]')).toHaveText('You have 1 of 2');
  await have('Signal fire', 'Kite');
  await expect(tile(page, 'Signal fire').locator('[data-have]')).toHaveText('You have it all');
  await have('Brazier', 'Logs');
  await expect(tile(page, 'Brazier').locator('[data-have]')).toHaveText('You have some of each');
  await shoot(page, 'recipes-have');
  // Once it's built, what it took is no longer said.
  await tile(page, 'Signal fire').getByRole('checkbox').click();
  await expect(tile(page, 'Signal fire').locator('[data-have]')).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});

test('holding a piece offers what its entry’s own hold does, on the tile and on the card', async ({ page }) => {
  const errors = watch(page), menu = page.locator('[data-play-menu]'), rows = menu.getByRole('switch').or(menu.getByRole('button'));
  const hold = (at: Locator) => expect(async () => { await at.click({ button: 'right', timeout: 1000 }); await expect(menu).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 20_000 });
  // What each offers on its own Page.
  const own = async (path: string, name: string) => {
    await page.goto(`/g/${CAST}/${path}`);
    const list = page.getByRole('button', { name: 'List', exact: true });
    if (path === 'cast') await list.first().click();
    await hold(page.locator('[data-entry][data-holds]:visible').filter({ hasText: name }).first());
    const said = await rows.allTextContents();
    await page.keyboard.press('Escape');
    return said;
  };
  const kite = await own('gear', 'Kite'), ember = await own('cast', 'Ember');
  expect(kite).toEqual(['I have it', 'Use with…']);
  expect(ember).toEqual(['I have it', 'In my party', 'Use with…']);
  await page.goto(`/g/${CAST}/crafts`);
  await hold(tile(page, 'Signal fire').getByRole('link', { name: /Kite/ }));
  await expect(rows).toHaveText(kite);
  await shoot(page, 'recipes-hold');
  // A tap elsewhere on the grid puts it away.
  await tile(page, 'Brazier').locator('.recipe-face').click();
  await expect(menu).toHaveCount(0);
  const card = page.getByRole('dialog', { name: 'Brazier' });
  if (!await card.isVisible()) await tile(page, 'Brazier').locator('.recipe-face').click();
  await hold(card.getByRole('link', { name: /Ember/ }));
  await expect(rows).toHaveText(ember);
  await menu.getByRole('switch', { name: 'In my party' }).click();
  // With both, it stays for the other; Escape puts the menu away, not the card.
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await card.getByRole('button', { name: 'Close' }).click();
  // The Kite is put with Ember from the tile, and both Pages say so.
  await hold(tile(page, 'Signal fire').getByRole('link', { name: /Kite/ }));
  await menu.getByRole('button', { name: /^Use with/ }).click();
  const picker = page.locator('[data-use-with]');
  await picker.getByRole('switch', { name: /Ember/ }).click();
  await expect(picker.getByRole('switch', { name: /Ember/ })).toHaveAttribute('aria-checked', 'true');
  await shoot(page, 'recipes-use-with');
  await page.keyboard.press('Escape');
  await page.goto(`/g/${CAST}/gear`);
  await expect(page.getByRole('img', { name: 'With Ember' }).filter({ visible: true }).first()).toBeVisible();
  await page.goto(`/g/${CAST}/cast`);
  await page.getByRole('button', { name: 'List', exact: true }).first().click();
  await expect(page.getByRole('img', { name: 'In your party' }).filter({ visible: true }).first()).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

test('a number or a name finds it, and says what it needs', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/crafts`);
  const search = page.getByRole('searchbox', { name: 'Search Crafts' });
  await search.fill('12');
  const find = page.locator('[data-find-number]').first();
  await expect(find).toHaveText('12');
  await expect(page.locator('[data-find-needs]').first()).toContainText('Windmill, Old rope');
  await search.fill('2');
  await expect(find).toHaveText('2');
  await expect(page.locator('[data-find-gives]').first()).toContainText('Gale');
  // One far down the list: the find lands on its tile.
  await search.fill('75');
  await expect(find).toHaveText('75');
  await find.click();
  await expect(tile(page, 'Plan F5')).toBeInViewport();
  expect(errors, 'console errors').toEqual([]);
});

test('its groups are chips that jump', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/crafts`);
  const chip = page.locator('[data-recipes] [data-chips]').getByRole('button', { name: 'At a bench' });
  await expect(async () => { await chip.click({ timeout: 1000 }); await expect(chip).toHaveAttribute('aria-current', 'true', { timeout: 1500 }); }).toPass({ timeout: 20_000 });
  await expect(tile(page, 'Weather vane')).toBeInViewport();
  await fits(page);
  expect(errors, 'console errors').toEqual([]);
});

test('in Set up, a tap on the sample tile finds what that part is, and opens the full list only when it’s there', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/workshop?page=crafts`);
  // A tap before the page has started up is lost, so it's tried until Set up is open.
  await expect(async () => {
    await page.getByRole('button', { name: /^In the app/ }).or(page.getByRole('tab', { name: /^In the app/ })).first().click({ timeout: 1000 });
    await page.getByRole('button', { name: 'Builder tools for Crafts' }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const setup = page.getByRole('dialog', { name: 'Set up Crafts' }), all = setup.getByRole('button', { name: /^All fields/ });
  const sample = setup.locator('[data-sheet] [data-recipe]'), found = setup.locator('[data-field-row][data-found]');
  await expect(setup.getByRole('radio', { name: /^A recipe/ })).toBeChecked();
  await sample.locator('[data-recipe-number]').click();
  await expect(found).toHaveAttribute('data-field-row', 'section:No');
  await sample.locator('[data-needs] li').first().click();
  await expect(found).toHaveAttribute('data-field-row', 'section:Needs');
  await expect(all).toBeVisible();
  await shoot(page, 'recipes-setup');
  // The name is no part to pick, so its row is in the full list.
  await sample.locator('[data-field-part="name"] span').click();
  await expect(found).toHaveAttribute('data-field-row', 'name');
  await expect(setup.getByRole('button', { name: 'Fewer settings' })).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});
