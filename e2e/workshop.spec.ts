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
