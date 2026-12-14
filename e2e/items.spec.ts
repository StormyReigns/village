import { test, expect } from '@playwright/test';
import { watch, shoot } from './helpers';

// Items (docs/blocks/items.md, the 2026-12-13 redesign): a section's own sort and filter, Compare, and its Table.
test('Items: filter a section by a symbol, compare two, and sort its table', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/items');
  const block = page.locator('#weapons-and-magic');
  const spear = block.locator('section[aria-label="Spear"]');
  await expect(spear).toBeAttached();
  // The chip row jumps to the section; its header then has the controls.
  await block.locator('[data-chips]').getByRole('button', { name: /^Spear/ }).click();
  const controls = spear.locator('button[aria-label="Sort and filter"]:visible');
  await expect(controls).toHaveCount(1);

  // Filter by a symbol.
  await controls.click();
  const sheet = page.getByRole('dialog', { name: 'Spear: sort & filter' });
  await sheet.getByRole('button', { name: 'Effective vs cavalry' }).click();
  await expect(sheet.getByRole('button', { name: 'Effective vs cavalry' })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: /^Show \d+/ }).click();
  await expect(spear.locator('h3')).toContainText(/\d+ of 26/);
  await expect(spear.getByText('1 filter', { exact: true })).toBeVisible();

  // Compare two: open a row, tick Compare, the same for the next, then the tray's Compare.
  const rows = spear.locator('li > button[aria-expanded]');
  for (const i of [0, 1]) {
    await rows.nth(i).click();
    await spear.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(spear.getByRole('button', { name: 'In Compare' })).toBeVisible();
  }
  await block.locator('button.btn-primary', { hasText: 'Compare' }).click();
  const compare = page.getByRole('dialog', { name: 'Compare' });
  await expect(compare.getByRole('columnheader')).toHaveCount(3);
  await expect(compare.locator('[aria-label$="the best"]').first()).toBeVisible();
  await shoot(page, 'items-compare');
  await compare.getByRole('button', { name: 'Done' }).click();

  // The Table: sort it by a column.
  await spear.locator('button[aria-label="Sort and filter"]:visible').click();
  await sheet.getByRole('radio', { name: 'Table' }).click();
  await sheet.getByRole('button', { name: /^Show \d+/ }).click();
  await expect(spear.locator('table')).toBeVisible();
  await spear.locator('th[data-col="weight"] button').click();
  await expect(spear.locator('th[data-col="weight"]')).toHaveAttribute('aria-sort', /ascending|descending/);
  await expect(spear.getByText(/^Sorted by (Lowest|Best) weight/).first()).toBeVisible();
  await shoot(page, 'items-table');
  expect(errors, 'console errors on Items').toEqual([]);
});

test("Workshop: add a symbol to the game's set, and tag an item with one", async ({ page }) => {
  const errors = watch(page);
  // The game's set, in Game settings (a moderator saves it; anyone else sends a Draft).
  await page.goto('/g/fortunes-weave/workshop');
  await page.getByRole('button', { name: 'Game settings' }).click();
  await expect(page.locator('#symbols-title')).toBeVisible();
  await page.getByRole('button', { name: 'Add from the library' }).click();
  await page.getByRole('button', { name: 'Add Water' }).click();
  await expect(page.getByRole('textbox', { name: 'Name of the Water symbol' })).toHaveValue('Water');
  await shoot(page, 'symbol-set');

  // Tagging an item: the item form offers the game's symbols as chips.
  await page.goto('/g/fortunes-weave/workshop?fix=weapons-and-magic.iron-sword&field=section:Symbols');
  const form = page.locator('#entry-form');
  await expect(form).toBeVisible();
  const fire = form.getByRole('button', { name: 'Fire', exact: true });
  await expect(fire).toHaveAttribute('aria-pressed', 'false');
  await fire.click();
  await expect(fire).toHaveAttribute('aria-pressed', 'true');
  // "What changes" names the field and the symbol.
  await expect(page.getByText('What changes')).toBeVisible();
  await expect(form.getByText(/^Fire$/).first()).toBeVisible();
  await shoot(page, 'tag-item');
  expect(errors, 'console errors in the Workshop').toEqual([]);
});

for (const skin of ['pixel', 'fantasy'] as const) {
  test(`Items in the ${skin} skin, with a row open`, async ({ page }) => {
    const errors = watch(page);
    await page.addInitScript((s) => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(s)), skin);
    await page.goto('/g/fortunes-weave/items');
    await expect(page.locator(`[data-skin="${skin}"]`)).toHaveCount(1);
    const block = page.locator('#weapons-and-magic');
    await block.locator('[data-chips]').getByRole('button', { name: /^Black Magic/ }).click();
    const section = block.locator('section[aria-label="Black Magic"]');
    await section.locator('li > button[aria-expanded]').nth(2).click();
    await expect(section.getByRole('button', { name: 'Full card' })).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => {});
    await shoot(page, `items-${skin}`);
    expect(errors, `console errors on Items in the ${skin} skin`).toEqual([]);
  });
}

test("Items: tap a column's name to sort by it, then worst first", async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/items');
  const sword = page.locator('#weapons-and-magic section[aria-label="Sword"]');
  const might = sword.getByRole('button', { name: 'Sort by Might' });
  await might.click();
  await expect(might).toHaveAttribute('aria-pressed', 'true');
  await expect(sword.getByText(/^Sorted by Best might/).first()).toBeVisible();
  await might.click();
  await expect(sword.getByText(/^Sorted by Lowest might/).first()).toBeVisible();
  // Swords have no Uses, so there's no Uses column.
  await expect(sword.getByRole('button', { name: 'Sort by Uses' })).toHaveCount(0);
  expect(errors, 'console errors on Items').toEqual([]);
});

test('Items: a short section (Gauntlet, 17) has search and filter too', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/items');
  const block = page.locator('#weapons-and-magic');
  await block.locator('[data-chips]').getByRole('button', { name: /^Gauntlet/ }).click();
  const gauntlet = block.locator('section[aria-label="Gauntlet"]');
  await expect(gauntlet.locator('button[aria-label="Sort and filter"]:visible')).toHaveCount(1);
  await expect(gauntlet.getByRole('button', { name: 'Search Gauntlet' })).toBeVisible();
  expect(errors, 'console errors on Items').toEqual([]);
});
