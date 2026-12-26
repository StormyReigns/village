import { test, expect, type Locator, type Page } from '@playwright/test';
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
  const compare = page.getByRole('dialog', { name: /^Compare/ });
  await expect(compare.locator('thead th[scope="col"]')).toHaveCount(2);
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
  // The form is drawn on the server, so its chips show before the page's code is ready; a tap in that gap does
  // nothing. Under the full run's load that gap is long enough to catch (2026-12-15), so wait for the page first.
  await page.waitForLoadState('networkidle').catch(() => {});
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
    await expect(page.locator(`[data-skin="${skin}"]`).first()).toBeAttached();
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

/** A tooltip sits right beside what it describes: within a short gap above or below it, not over it. */
async function nextTo(tip: Locator, thing: Locator) {
  const t = (await tip.boundingBox())!, h = (await thing.boundingBox())!;
  const gap = t.y >= h.y + h.height ? t.y - (h.y + h.height) : h.y - (t.y + t.height);
  expect(gap, 'the tooltip sits beside what it describes').toBeGreaterThanOrEqual(0);
  expect(gap, 'the tooltip sits beside what it describes').toBeLessThan(30);
}

/** A touch on a spot of the page, held for `ms` before lifting (a plain tap at 0), as a phone sends it. */
async function touch(page: Page, target: Locator, ms = 0) {
  const box = (await target.boundingBox())!;
  const at = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, pointerType: 'touch', isPrimary: true, pointerId: 7, bubbles: true };
  await target.dispatchEvent('pointerdown', at);
  if (ms) await page.waitForTimeout(ms);
  await target.dispatchEvent('pointerup', at);
  await target.dispatchEvent('click', at);
}

// Tooltips on touch (CLAUDE.md, "Tooltips", 2026-12-14): a tap on a control only acts; holding it shows its tip just
// above it (2026-12-15: not at the screen's edge), and the tap after the hold is cancelled.
test('Items on touch: tapping a column name sorts with no tooltip; holding it explains without sorting', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/items');
  const sword = page.locator('#weapons-and-magic section[aria-label="Sword"]');
  const might = sword.getByRole('button', { name: 'Sort by Might' });
  await expect(might).toBeVisible();
  await touch(page, might);
  await expect(might).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(500);
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  const hit = sword.getByRole('button', { name: 'Sort by Hit' });
  await touch(page, hit, 700);
  const tip = page.getByRole('tooltip');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('Sort by Hit');
  await nextTo(tip, hit);
  // The hold didn't sort; Might still is.
  await expect(hit).toHaveAttribute('aria-pressed', 'false');
  await expect(might).toHaveAttribute('aria-pressed', 'true');
  await shoot(page, 'tip-hold');
  // The next tap anywhere closes it.
  await touch(page, sword.locator('h3').first());
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  expect(errors, 'console errors on Items').toEqual([]);
});

// Compare (Matt, 2026-12-14): more than three items, every field, Stats and Details, and Differences only.
test('Items: compare five swords, every field, and only the differences', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/items');
  const block = page.locator('#weapons-and-magic');
  const sword = block.locator('section[aria-label="Sword"]');
  await block.locator('[data-chips]').getByRole('button', { name: /^Sword/ }).click();
  const rows = sword.locator('li > button[aria-expanded]');
  for (const i of [0, 1, 2, 3, 4]) {
    await rows.nth(i).click();
    await sword.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(sword.getByRole('button', { name: 'In Compare' })).toBeVisible();
  }
  await expect(block.getByText(/^Comparing 5/)).toBeVisible();
  await block.locator('button.btn-primary', { hasText: 'Compare' }).click();
  const compare = page.getByRole('dialog', { name: 'Compare · 5' });
  // Five items, each a column, with the row names beside them.
  await expect(compare.locator('thead th[scope="col"]')).toHaveCount(5);
  await expect(compare.getByRole('rowheader', { name: /^Might/ })).toBeVisible();
  await shoot(page, 'items-compare-stats');
  // Every sword has a Crit of 0: Differences only hides that row.
  await expect(compare.getByRole('rowheader', { name: /^Crit/ })).toBeVisible();
  await compare.getByRole('switch', { name: 'Differences only' }).click();
  await expect(compare.getByRole('rowheader', { name: /^Crit/ })).toHaveCount(0);
  await expect(compare.getByText(/matching rows? hidden/)).toBeVisible();
  // Details: the words, side by side.
  await compare.getByRole('tab', { name: 'Details' }).click();
  await expect(compare.getByRole('rowheader', { name: 'Where to get it' })).toBeVisible();
  // Scrolled sideways, the pinned names stay solid: nothing scrolled shows to their left (Matt, 2026-12-15).
  const box = compare.locator('table').locator('..');
  await box.evaluate((el) => { el.scrollLeft = 120; });
  const label = compare.getByRole('rowheader', { name: 'Where to get it' });
  const labelBox = (await label.boundingBox())!, boxBox = (await box.boundingBox())!;
  expect(Math.round(labelBox.x)).toBe(Math.round(boxBox.x));
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('th')?.getAttribute('scope'), [labelBox.x + 2, labelBox.y + labelBox.height / 2]);
  expect(hit, 'the pinned name covers its whole column').toBe('row');
  await shoot(page, 'items-compare-details');
  // A symbol's name shows right beside it when tapped, inside the sheet, not at the top of the screen.
  const symbol = compare.locator('tbody [role="img"]').first();
  if (await symbol.count()) {
    await symbol.scrollIntoViewIfNeeded();
    await touch(page, symbol);
    const tip = page.getByRole('tooltip');
    await expect(tip).toBeVisible();
    await nextTo(tip, symbol);
    await shoot(page, 'items-compare-symbol-tip');
    await touch(page, label);
  }
  await compare.getByRole('button', { name: 'Done' }).click();
  expect(errors, 'console errors on Items').toEqual([]);
});

// The mouse wheel moves Compare sideways, as every sideways row on the site does (Matt, 2026-12-15).
test('Items: the mouse wheel scrolls Compare sideways', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'a mouse wheel');
  const errors = watch(page);
  await page.setViewportSize({ width: 700, height: 800 });
  await page.goto('/g/fortunes-weave/items');
  const block = page.locator('#weapons-and-magic');
  const sword = block.locator('section[aria-label="Sword"]');
  await block.locator('[data-chips]').getByRole('button', { name: /^Sword/ }).click();
  const rows = sword.locator('li > button[aria-expanded]');
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) {
    await rows.nth(i).click();
    await sword.getByRole('button', { name: 'Compare', exact: true }).click();
  }
  await block.locator('button.btn-primary', { hasText: 'Compare' }).click();
  const compare = page.getByRole('dialog', { name: /^Compare/ });
  await compare.getByRole('tab', { name: 'Details' }).click();
  const box = compare.locator('table').locator('..');
  expect(await box.evaluate((el) => el.scrollWidth > el.clientWidth), 'eight wide columns overflow').toBe(true);
  await box.hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(() => box.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect(errors, 'console errors on Items').toEqual([]);
});

// Items without stats (Build 5): rows like the Weapons list, with what each does and where to get it, and a generic glyph
// for an item with no picture or type symbol. Set up says what Stats would add.
test('OoT Items: rows with what each does and where to get it, glyphs instead of initials', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/ocarina-of-time/items');
  const block = page.locator('#items');
  const row = block.locator('section[aria-label="Item"] li > button[aria-expanded]').first();
  await expect(row).toBeVisible();
  await expect(row.locator('svg path').first()).toBeAttached();
  await expect(row.getByLabel('Where to get it')).toBeVisible();
  await row.click();
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  // The section chips still jump.
  await block.locator('[data-chips]').getByRole('button', { name: /^Equipment/ }).click();
  await expect(block.locator('[data-chips] [aria-current="true"]')).toContainText('Equipment');
  await shoot(page, 'oot-items-rows');
  expect(errors, 'console errors on OoT Items').toEqual([]);
});

test('Set up for an Items Block without Stats says what turning them on gives', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/ocarina-of-time/workshop?page=items');
  await page.getByRole('button', { name: 'Builder tools for Items' }).first().click();
  await page.getByRole('menuitem', { name: /^Set up/ }).click();
  await expect(page.getByText('Turn on Stats to get columns you can sort and compare.')).toBeVisible();
  expect(errors, 'console errors in Set up').toEqual([]);
});
