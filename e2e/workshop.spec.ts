import { test, expect } from '@playwright/test';
import { watch, shoot, openAddBlock } from './helpers';

// The Workshop: the fix form, and framing a picture.

test('the fix form opens from a "Needs ..." prompt', async ({ page }) => {
  const errors = watch(page);
  // The Workshop opens on Drafts while any wait for votes (live data has some), so ask for the entries.
  await page.goto('/g/fortunes-weave/workshop?tab=app');
  // Any entry that still needs something (Anatolia: "Needs How to recruit").
  const needy = page.locator('button[aria-label^="Fix "][aria-label*=": needs "]').first();
  await expect(needy).toBeAttached();
  await needy.scrollIntoViewIfNeeded();
  await needy.click();
  await expect(page.locator('#entry-form')).toBeVisible();
  await expect(page.locator('#fix-label')).toHaveText(/^Add .+ for .+/);
  await expect(page.getByRole('button', { name: 'Edit other fields' })).toBeVisible();
  await shoot(page, 'fix-form');
  expect(errors, 'console errors in the Workshop').toEqual([]);
});

test('a picture\'s framing is kept, and survives a reload', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/workshop?tab=app');
  // A class with a picture (Diviner's full-body sprite was cut off by the shape: docs/workshop.md).
  const row = page.locator('button[aria-label^="Fix Diviner"]');
  await expect(row).toBeAttached();
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(page.locator('#entry-form')).toBeVisible();
  const more = page.getByRole('button', { name: 'Edit other fields' });
  if (await more.isVisible()) await more.click();
  await page.getByRole('button', { name: 'Adjust framing' }).click();
  const framer = page.getByRole('dialog', { name: /^Frame the picture/ });
  // The picture as the app shows it comes first; the shape share pictures cut it to is under a fold.
  await expect(framer.locator('[data-whole] img')).toBeVisible();
  await expect(framer.getByRole('slider', { name: 'Zoom' })).toBeHidden();
  await framer.getByText('On share pictures and map pins').click();
  await expect(framer.getByRole('slider', { name: 'Zoom' })).toBeVisible();
  await framer.getByText('Fit whole image').click();
  await framer.getByRole('button', { name: 'Turn 90 degrees right' }).click();
  await shoot(page, 'framer');
  await framer.getByRole('button', { name: 'Use this framing' }).click();
  await expect(framer).toHaveCount(0);
  const framed = page.locator('#entry-form [data-whole] img').first();
  await expect(framed).toHaveAttribute('style', /rotate\(90deg\)/);
  const style = await framed.getAttribute('style');

  // Kept on this device as an unsent Draft (signing in comes at submit): it comes back after a reload.
  await page.reload();
  await expect(page.locator('[data-unsent]')).toContainText('You have unsent work on Diviner');
  await page.locator('[data-unsent]').getByRole('button', { name: 'Resume' }).click();
  await expect(page.locator('#entry-form [data-whole] img').first()).toHaveAttribute('style', style!);
  expect(errors, 'console errors while framing').toEqual([]);
});

// "Suggest a fix" turns the card itself into the editor (Build 17): no sheet, no "What's wrong?" step. The fix sheet over
// the app stays for adding to a Block ("+").
const cardEditor = (page: import('@playwright/test').Page) => page.locator('[data-card-editor]');
const description = (page: import('@playwright/test').Page) => cardEditor(page).getByRole('textbox', { name: /^Description/ }).first();
/** Opens Gladiator's card and its edit mode, with every field showing. */
async function fixGladiator(page: import('@playwright/test').Page, id = 'gladiator') {
  await page.goto(`/g/fortunes-weave/classes?e=classes.${id}`);
  const fix = page.getByRole('link', { name: 'Fix', exact: true });
  await fix.scrollIntoViewIfNeeded();
  await fix.click();
  await expect(cardEditor(page)).toBeVisible();
  const more = cardEditor(page).getByRole('button', { name: 'More fields' });
  if (await more.isVisible()) await more.click();
}

test('"Suggest a fix" turns the card into the editor, over the app', async ({ page }) => {
  const errors = watch(page);
  await fixGladiator(page);
  // Still on the app's page: the card itself is the editor.
  expect(page.url()).not.toContain('/workshop');
  await expect(cardEditor(page)).toContainText('Fixing Gladiator');
  await expect(cardEditor(page).locator('#entry-form')).toBeVisible();
  await expect(cardEditor(page).getByPlaceholder('Where in the game, or a link')).toHaveValue('I saw it in my game');
  await expect(cardEditor(page).getByRole('button', { name: /^Post my update/ })).toBeVisible();
  await shoot(page, 'fix-sheet');
  await cardEditor(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#entry-form')).toHaveCount(0);
  expect(errors, 'console errors editing on the card').toEqual([]);
});

test('signing in to post opens a sheet over the card, and what was written stays', async ({ page }) => {
  const errors = watch(page);
  await fixGladiator(page);
  const box = description(page);
  await box.fill('Hits hard up close.');
  await cardEditor(page).getByRole('button', { name: /^Post my update/ }).click();
  const signIn = page.getByRole('dialog', { name: 'Sign in' });
  await expect(signIn.locator('#signin-email')).toBeVisible();
  await shoot(page, 'fix-sign-in');
  await signIn.getByRole('button', { name: 'Close' }).click();
  await expect(box).toHaveValue('Hits hard up close.');
  expect(page.url()).not.toContain('/signin');
  expect(errors, 'console errors signing in from the card').toEqual([]);
});

// Unsent work is kept per entry (Build 10): a second fix never overwrites the first, and each editor names the other.
test('two unsent fixes on two entries both survive a reload, and the editor shows the other one', async ({ page }) => {
  const errors = watch(page);
  const typed = () => page.$$eval('#entry-form textarea', (els) => els.map((e) => (e as HTMLTextAreaElement).value));
  for (const [id, text] of [['gladiator', 'Hits hard up close.'], ['diviner', 'Reads the stars.']]) {
    await fixGladiator(page, id);
    await description(page).fill(text);
    // Kept on the device as it's typed.
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), `village:draft:fortunes-weave:entry:classes:${id}`)).toContain(text);
  }
  await page.reload();

  // Gladiator's fix comes back on Gladiator, and its editor says Diviner has some too.
  await page.goto('/g/fortunes-weave/classes?e=classes.gladiator');
  await page.getByRole('link', { name: 'Fix', exact: true }).click();
  await expect(cardEditor(page).locator('#entry-form')).toBeVisible();
  await expect.poll(typed).toContain('Hits hard up close.');
  const other = cardEditor(page).locator('[data-unsent-other]');
  await expect(other).toHaveText(/You have unsent work on Diviner/);
  await shoot(page, 'unsent-other');
  // Resume opens Diviner's card in the app with its editor open, and that one names Gladiator.
  await other.getByRole('button', { name: 'Resume' }).click();
  await expect(cardEditor(page)).toContainText('Fixing Diviner');
  expect(page.url()).not.toContain('/workshop');
  await expect.poll(typed).toContain('Reads the stars.');
  await expect(cardEditor(page).locator('[data-unsent-other]')).toHaveText(/You have unsent work on Gladiator/);

  // The Workshop lists both.
  await page.goto('/g/fortunes-weave/workshop');
  await expect(page.locator('[data-unsent]')).toHaveCount(2);
  expect(errors, 'console errors keeping two fixes').toEqual([]);
});

// The three everyday jobs, as a first-time builder does them (taps counted in docs/workshop.md, "Simpler Workshop").
test('the three views say what they are, in words that fit', async ({ page }) => {
  const errors = watch(page);
  for (const width of test.info().project.name === 'phone' ? [390, 320] : [1280, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/g/fortunes-weave/workshop?page=units');
    const views = page.getByRole('tablist', { name: 'Show' });
    for (const name of ['Drafts', 'In the app', 'Questions']) {
      const tab = views.getByRole('tab', { name: new RegExp(`^${name}`) });
      await expect(tab.getByText(name)).toBeVisible();
      expect(await tab.evaluate((el) => el.scrollWidth - el.clientWidth), `${name} at ${width}`).toBeLessThanOrEqual(0);
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
    }
    const [v, column] = await views.evaluate((el) => [el.getBoundingClientRect().right, el.parentElement!.getBoundingClientRect().right]);
    expect(v).toBeLessThanOrEqual(column + 0.5);
    // Search and the Page's Builder tools stay side by side, beside its name.
    const top = async (name: string | RegExp) => (await views.locator('..').getByRole('button', { name }).first().boundingBox())!.y;
    expect(Math.abs(await top('Search') - await top(/^Builder tools/)), `search and tools at ${width}`).toBeLessThan(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await shoot(page, `workshop-views-${width}`);
  }
  expect(errors).toEqual([]);
});

test('walkthroughs: a fix, something new, a new Block', async ({ page }) => {
  const errors = watch(page);
  // A fix: open the card (1), Suggest a fix (2), type in the field, Post (3).
  await page.goto('/g/fortunes-weave/classes?e=classes.gladiator');
  const fix = page.getByRole('link', { name: 'Fix', exact: true });
  await fix.scrollIntoViewIfNeeded();
  await fix.click();
  await cardEditor(page).locator('#entry-form textarea, #entry-form input:not([type])').first().fill('On foot, and Riding once promoted');
  await expect(cardEditor(page).getByRole('button', { name: /^Post my update · \d+ changes?$/ })).toBeEnabled();
  await shoot(page, 'walk-fix');
  await cardEditor(page).getByRole('button', { name: 'Cancel' }).click();

  // Something new: + (1), the name, Send (2).
  await page.goto('/g/fortunes-weave/classes');
  await page.getByRole('link', { name: 'Add to Classes' }).click();
  await page.locator('#entry-name').fill('Lancer');
  await expect(page.getByRole('button', { name: /^More · \d+$/ })).toBeVisible();
  await shoot(page, 'walk-new-entry');
  await page.getByRole('dialog', { name: 'New entry' }).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();

  // A new Block, in the Workshop: Builder tools (1), Add Block (2), a type (3), the name, Send (4).
  await page.goto('/g/fortunes-weave/workshop?page=classes');
  await openAddBlock(page);
  await page.getByRole('listbox', { name: 'Block types' }).getByRole('option').filter({ hasText: 'Guides' }).click();
  await page.getByPlaceholder(/or your game's word/).fill('Class tips');
  await expect(page.getByRole('button', { name: /^More options/ })).toBeVisible();
  await shoot(page, 'walk-new-block');
  expect(errors, 'console errors in the walkthroughs').toEqual([]);
});

test('Back closes the card editor, leaving the card open on the same page', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/classes?e=classes.gladiator');
  const fix = page.getByRole('link', { name: 'Fix', exact: true });
  await fix.scrollIntoViewIfNeeded();
  await fix.click();
  await expect(cardEditor(page)).toBeVisible();
  await page.goBack();
  await expect(cardEditor(page)).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('?e=classes.gladiator');
  await expect(page.getByRole('link', { name: 'Fix', exact: true })).toBeVisible();
  expect(errors, 'console errors closing the card editor with Back').toEqual([]);
});

// The chat's activity lines (a week's "updated in the app" notes) open what they're about: the entry in the app, or
// the Draft when the entry was removed. Lines from weeks back are older than the Drafts the Workshop loads.
test('a chat activity line opens its entry, or its Draft when the entry was removed', async ({ page }) => {
  // The lines are hidden until the voting system is defined (Build 63b, SHOW_MARKET_DAY in HowItWorks.tsx). Take this out with it.
  test.skip(true, 'Market Day lines are hidden for now');
  test.skip(test.info().project.name !== 'desktop', 'the chat column shows beside the work on computers');
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/workshop');
  const week = (text: RegExp) => page.locator('li', { has: page.locator('button[aria-expanded]', { hasText: text }) }).first();
  const updated = week(/updated/);
  await updated.locator('button[aria-expanded]').first().click();
  const line = updated.locator('ul li button', { hasText: / was updated in the app$/ }).first();
  const name = (await line.textContent())!.replace(/ was updated in the app$/, '');
  await line.click();
  await page.waitForURL((u) => !u.pathname.endsWith('/workshop'));
  await expect(page.getByRole('heading', { name }).first()).toBeVisible();

  await page.goBack();
  const removed = week(/removed/);
  await removed.locator('button[aria-expanded]').first().click();
  await removed.locator('ul li button', { hasText: /was removed from the app/ }).first().click();
  await page.waitForURL(/\/workshop\?draft=/);
  await expect(page.getByRole('dialog').getByText('What was removed')).toBeVisible();
  expect(errors, 'console errors opening chat lines').toEqual([]);
});

// A new entry's form (Build 4): the fields its Block usually fills up front, the rest under "More", chips over
// typing, and a stats row that takes a pasted row of numbers.
test('a new Unit shows its usual fields, picks from chips, and takes a pasted row of stats', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/units');
  const add = page.getByRole('link', { name: 'Add to Units' }).first();
  await add.scrollIntoViewIfNeeded();
  await add.click();
  const form = page.locator('#entry-form');
  await expect(form).toBeVisible();
  await expect(form.getByText(/^0 of \d+ filled$/)).toBeVisible();
  await expect(form.getByRole('button', { name: /^More · \d+$/ })).toBeVisible();
  // Group: a tag without a list of choices, picked from what other units use.
  const group = form.getByRole('radiogroup', { name: 'Group' });
  await group.getByRole('radio', { name: 'Fiery Mane' }).click();
  await expect(group.getByRole('radio', { name: 'Fiery Mane' })).toHaveAttribute('aria-checked', 'true');
  await expect(form.getByText(/^1 of \d+ filled$/)).toBeVisible();
  // Typing narrows the chips, and Enter keeps a new value.
  const find = form.getByRole('textbox', { name: 'Group: type to find or add' });
  await find.fill('Rose');
  await expect(group.getByRole('radio', { name: 'Rose Tempest' })).toBeVisible();
  await expect(group.getByRole('radio', { name: 'Unaffiliated' })).toHaveCount(0);
  await find.fill('Wandering Knights');
  await find.press('Enter');
  await expect(group.getByRole('radio', { name: 'Wandering Knights' })).toHaveAttribute('aria-checked', 'true');
  // Stats: a pasted row fills them in order.
  const hp = form.getByRole('spinbutton', { name: 'HP' });
  await hp.focus();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '60 45 10');
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(hp).toHaveValue('60');
  await expect(form.getByRole('spinbutton', { name: 'STR' })).toHaveValue('45');
  await expect(form.getByRole('spinbutton', { name: 'MAG' })).toHaveValue('10');
  // "More" opens the rest.
  await form.getByRole('button', { name: /^More · \d+$/ }).click();
  await expect(form.getByRole('radiogroup', { name: 'Location' })).toBeVisible();
  await shoot(page, 'new-unit');
  expect(errors, 'console errors in the new entry form').toEqual([]);
});
