import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { asksItself, fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Steps you can tick (docs/blocks/guides.md, "Ticking off steps"), on the made-up game's guides (scripts/test-games.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const step = (page: Page, n: number) => page.getByRole('checkbox', { name: `Done: step ${n}` });
/** A tap before the page has started up is lost, so it's tried until it holds. */
const tick = (page: Page, n: number) => expect(async () => {
  if (await step(page, n).getAttribute('aria-checked') !== 'true') await step(page, n).click({ timeout: 1000 });
  await expect(step(page, n)).toHaveAttribute('aria-checked', 'true', { timeout: 1000 });
}).toPass({ timeout: 20_000 });

test('ticking off steps: how far you are, kept through a reload and shown in the list', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/guides?e=howto.light-the-tower`);
  await expect(page.getByText('Tick each one as you do it')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(4);
  await tick(page, 1);
  await expect(page.getByText('1 of 4 done')).toBeVisible();
  // A covered step can be ticked, and stays covered.
  await tick(page, 3);
  await expect(page.getByText('2 of 4 done')).toBeVisible();
  await expect(page.getByText('Wake the old keeper.')).toHaveCount(0);
  const box = (await step(page, 2).boundingBox())!;
  expect(Math.min(box.width, box.height), 'big enough for a thumb').toBeGreaterThanOrEqual(43);
  await shoot(page, 'guide-steps');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.reload();
  await expect(page.getByText('2 of 4 done')).toBeVisible();
  await expect(step(page, 2)).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'All guides' }).click();
  await expect(page.getByRole('button', { name: /Light the tower/ })).toContainText('2 of 4 done');
  await expect(page.getByRole('button', { name: /Ring the bell/ })).toContainText('1 step');
  await shoot(page, 'guide-steps-list');
  expect(errors, 'console errors').toEqual([]);
});

test('start over clears them, and undo puts them back', async ({ page }) => {
  await page.goto(`/g/${CAST}/guides?e=howto.light-the-tower`);
  for (const n of [1, 2, 3, 4]) await tick(page, n);
  await expect(page.getByText('All 4 done')).toBeVisible();
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(step(page, 1)).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('All 4 done')).toBeVisible();
  // One tap takes a single one back.
  await step(page, 4).click();
  await expect(page.getByText('3 of 4 done')).toBeVisible();
});

test('a guide of one step has nothing to tick', async ({ page }) => {
  await page.goto(`/g/${CAST}/guides?e=howto.ring-the-bell`);
  await expect(page.getByText('Pull the rope')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

// The Windmill is a spot to build and an item: the word after the name says which one (src/lib/text-names.ts).
test('a name two cards share links to the one the text means', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/guides?e=howto.ring-the-bell`);
  const link = page.getByRole('link', { name: 'Windmill', exact: true });
  await expect(link).toHaveAttribute('href', new RegExp(`/g/${CAST}/spots/windmill`));
  const card = page.getByRole('dialog');
  await expect(async () => {
    if (!await card.isVisible()) await link.click({ timeout: 1000 });
    await expect(card).toContainText('Shore', { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  expect(errors, 'console errors').toEqual([]);
});

test('a list has nothing to tick: no numbers, no boxes, and a covered line stays covered', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/guides?e=howto.what-each-oil-does`);
  await expect(page.getByRole('heading', { name: 'The list' })).toBeVisible();
  await expect(page.getByText('Thin oil, for a quick light')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByText('Tick each one as you do it')).toHaveCount(0);
  await expect(page.getByText('[list]')).toHaveCount(0);
  await expect(page.getByText('Black oil')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show this line (spoiler)' }).click();
  await expect(page.getByText('Black oil')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'guide-list');
  await page.getByRole('button', { name: 'All guides' }).click();
  await expect(page.getByRole('button', { name: /What each oil does/ })).toContainText('List');
  expect(errors, 'console errors').toEqual([]);
});

test('Fix: steps become a list, with every line kept', async ({ page }) => {
  const errors = watch(page);
  const sent: { content: { sections: { label: string; text: string }[] } }[] = [];
  await fakeSignIn(page, 30);
  const base = supabaseUrl();
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, (route) => {
    if (route.request().method() !== 'POST') return json(route, []);
    sent.push(route.request().postDataJSON());
    return json(route, { id: '00000000-0000-4000-8000-0000000000d2' }, 201);
  });
  for (const x of ['draft_credits', 'draft_scores', 'draft_votes']) await page.route(`${base}/rest/v1/${x}*`, (route) => json(route, []));
  await page.goto(`/g/${CAST}/guides?e=howto.light-the-tower`);
  await expect(page.getByText('Tick each one as you do it')).toBeVisible();
  await page.getByRole('link', { name: 'Fix', exact: true }).first().click();
  const as = page.getByRole('radiogroup', { name: 'Written as' });
  await expect(as.getByRole('radio', { name: 'Quick steps' })).toHaveAttribute('aria-checked', 'true');
  await as.getByRole('radio', { name: 'List', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'The list: line 2' })).toHaveValue('Fill the Lantern.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'guide-list-fix');
  await page.getByRole('button', { name: /^Post my update · 1 change/ }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].content.sections.find((s) => s.label === 'Steps')!.text).toBe('[list]\nFind the oil.\nFill the Lantern.\n||Wake the old keeper.||\nClimb to the top.');
  expect(errors, 'console errors').toEqual([]);
});
