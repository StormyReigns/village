import { test, expect } from '@playwright/test';
import { watch, shoot } from './helpers';

// The Workshop: the fix form, and framing a picture.

test('the fix form opens from a "Needs ..." prompt', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/workshop');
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
  await page.goto('/g/fortunes-weave/workshop');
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
  await expect(framer.getByRole('slider', { name: 'Zoom' })).toBeVisible();
  await framer.getByText('Fit whole image').click();
  await framer.getByRole('button', { name: 'Turn 90 degrees right' }).click();
  await shoot(page, 'framer');
  await framer.getByRole('button', { name: 'Use this framing' }).click();
  await expect(framer).toHaveCount(0);
  const framed = page.locator('#entry-form .piece-frame img').first();
  await expect(framed).toHaveAttribute('style', /rotate\(90deg\)/);
  const style = await framed.getAttribute('style');

  // Kept on this device as an unsent Draft (signing in comes at submit): it comes back after a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('#entry-form .piece-frame img').first()).toHaveAttribute('style', style!);
  expect(errors, 'console errors while framing').toEqual([]);
});

test('"Suggest a fix" opens a sheet over the app, starting with "What\'s wrong?"', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/classes?e=classes.gladiator');
  const fix = page.getByRole('link', { name: 'Suggest a fix' });
  await fix.scrollIntoViewIfNeeded();
  await fix.click();
  const chips = page.getByRole('group', { name: "What's wrong?" });
  await expect(chips).toBeVisible();
  // Still on the app's page: the fix opens over it.
  expect(page.url()).not.toContain('/workshop');
  await chips.getByRole('button', { name: 'Moves' }).click();
  await expect(page.locator('#entry-form')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit other fields' })).toBeVisible();
  await expect(page.getByPlaceholder('Where in the game, or a link')).toHaveValue('I saw it in my game');
  await shoot(page, 'fix-sheet');
  await page.getByRole('dialog', { name: 'Fix Gladiator' }).getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('#entry-form')).toHaveCount(0);
  expect(errors, 'console errors in the fix sheet').toEqual([]);
});

test('signing in to send opens a sheet over the form, and what was written stays', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/classes?e=classes.gladiator');
  const fix = page.getByRole('link', { name: 'Suggest a fix' });
  await fix.scrollIntoViewIfNeeded();
  await fix.click();
  await page.getByRole('group', { name: "What's wrong?" }).getByRole('button', { name: 'Description' }).click();
  const box = page.locator('#fix-focus textarea');
  await box.fill('Hits hard up close.');
  await page.getByRole('dialog', { name: 'Fix Gladiator' }).getByRole('button', { name: 'Send' }).click();
  const signIn = page.getByRole('dialog', { name: 'Sign in' });
  await expect(signIn.locator('#signin-email')).toBeVisible();
  await shoot(page, 'fix-sign-in');
  await signIn.getByRole('button', { name: 'Close' }).click();
  await expect(box).toHaveValue('Hits hard up close.');
  expect(page.url()).not.toContain('/signin');
  expect(errors, 'console errors signing in from the fix sheet').toEqual([]);
});

// The three everyday jobs, as a first-time builder does them (taps counted in docs/workshop.md, "Simpler Workshop").
test('walkthroughs: a fix, something new, a new Block', async ({ page }) => {
  const errors = watch(page);
  // A fix: open the card (1), Suggest a fix (2), What's wrong? Moves (3), type, Send (4).
  await page.goto('/g/fortunes-weave/classes?e=classes.gladiator');
  const fix = page.getByRole('link', { name: 'Suggest a fix' });
  await fix.scrollIntoViewIfNeeded();
  await fix.click();
  await page.getByRole('group', { name: "What's wrong?" }).getByRole('button', { name: 'Moves' }).click();
  await page.locator('#fix-focus input, #fix-focus textarea').first().fill('On foot, and Riding once promoted');
  await shoot(page, 'walk-fix');
  await page.getByRole('dialog', { name: 'Fix Gladiator' }).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();

  // Something new: + (1), the name, Send (2).
  await page.goto('/g/fortunes-weave/classes');
  await page.getByRole('link', { name: 'Add to Classes' }).click();
  await page.locator('#entry-name').fill('Lancer');
  await expect(page.getByRole('button', { name: 'Add more details' })).toBeVisible();
  await shoot(page, 'walk-new-entry');
  await page.getByRole('dialog', { name: 'New entry' }).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();

  // A new Block, in the Workshop: Add Block (1), a type (2), the name, Send (3).
  await page.goto('/g/fortunes-weave/workshop?page=classes');
  await page.getByRole('button', { name: 'Add Block' }).first().click();
  await page.getByRole('listbox', { name: 'Block types' }).getByRole('option').filter({ hasText: 'Guides' }).click();
  await page.getByPlaceholder(/or your game's word/).fill('Class tips');
  await expect(page.getByRole('button', { name: /^More options/ })).toBeVisible();
  await shoot(page, 'walk-new-block');
  expect(errors, 'console errors in the walkthroughs').toEqual([]);
});

test('Back closes the fix sheet, leaving the card open on the same page', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/classes?e=classes.gladiator');
  const fix = page.getByRole('link', { name: 'Suggest a fix' });
  await fix.scrollIntoViewIfNeeded();
  await fix.click();
  await expect(page.getByRole('group', { name: "What's wrong?" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('group', { name: "What's wrong?" })).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('?e=classes.gladiator');
  await expect(page.getByRole('link', { name: 'Suggest a fix' })).toBeVisible();
  expect(errors, 'console errors closing the fix sheet with Back').toEqual([]);
});

// The chat's activity lines (a week's "updated in the app" notes) open what they're about: the entry in the app, or
// the Draft when the entry was removed. Lines from weeks back are older than the Drafts the Workshop loads.
test('a chat activity line opens its entry, or its Draft when the entry was removed', async ({ page }) => {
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
