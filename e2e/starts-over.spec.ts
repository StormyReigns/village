import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// A Checklist that starts over (docs/blocks/checklist.md), on the made-up game's list for every day, and what the home
// calls a last chance. The clock is the test's own.
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const NOON = '2026-12-27T12:00:00-05:00';
const box = (page: Page, name: string) => page.getByRole('checkbox', { name: `Done: ${name}` });
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const marks = (page: Page) => page.evaluate((g) => (JSON.parse(localStorage.getItem(`village:${g}:ticks`) ?? '[]') as string[]).sort(), CAST);
const comingUp = (page: Page) => page.getByRole('region', { name: 'Coming up' });
/** Starts with these marks on the device, once. */
const given = (page: Page, list: string[]) => page.addInitScript(([g, l]) => { const k = `village:${g}:ticks`; if (localStorage.getItem(k) === null) localStorage.setItem(k, l); }, [CAST, JSON.stringify(list)]);

test('ticks hold until 5:00, then every box is empty by itself, and the home says how far you are', async ({ page }) => {
  const errors = watch(page);
  await page.clock.install({ time: new Date(NOON) });
  await given(page, ['today.feed-the-owl@2026-12-20', 'today.feed-the-owl@2026-12-26', 'got:gear.lantern']);
  await page.goto(`/g/${CAST}/today`);
  await expect(page.getByText('3 still to do today')).toBeVisible();
  await expect(page.getByText('Starts over at 5:00 AM')).toBeVisible();
  // No order to a day: nothing is "Next up", and nothing says yesterday was missed.
  await expect(page.getByText('Next up')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start over now' })).toHaveCount(0);
  await box(page, 'Get your stamp').click();
  await expect(page.getByText('2 still to do today')).toBeVisible();
  await expect.poll(() => marks(page), 'today kept, the day before too, older ones gone').toEqual(['got:gear.lantern', 'today.feed-the-owl@2026-12-26', 'today.get-your-stamp@2026-12-27']);
  await fits(page);
  await shoot(page, 'starts-over-list');
  await page.reload();
  await expect(page.getByText('2 still to do today')).toBeVisible();

  await page.goto(`/g/${CAST}`);
  const line = comingUp(page).getByRole('link', { name: /Today/ });
  await expect(line).toContainText('1 of 3 done · Starts over at 5:00 AM');
  await expect(comingUp(page)).not.toContainText('Last chance');
  await fits(page);
  await shoot(page, 'starts-over-home');
  await line.click();
  await expect(page.getByText('2 still to do today')).toBeVisible();

  // The page stays open past 5:00.
  await page.clock.fastForward('16:59:00');
  await expect(page.getByText('2 still to do today')).toBeVisible();
  await page.clock.fastForward('01:30');
  await expect(page.getByText('3 still to do today')).toBeVisible();
  await expect(box(page, 'Get your stamp')).toHaveCount(1);
  await expect(box(page, 'Get your stamp')).toHaveAttribute('aria-checked', 'false');
  expect(errors, 'console errors').toEqual([]);
});

test('start over now, and undo; the home still has its line', async ({ page }) => {
  await page.clock.install({ time: new Date(NOON) });
  await given(page, ['today.get-your-stamp@2026-12-27', 'today.read-the-notice-board@2026-12-27', 'today.feed-the-owl@2026-12-27']);
  await page.goto(`/g/${CAST}/today`);
  await expect(page.getByText('All done for today')).toBeVisible();
  const again = page.getByRole('button', { name: 'Start over now' });
  await again.click();
  await expect(page.getByText('3 still to do today')).toBeVisible();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByText('All done for today')).toBeVisible();
  await again.click();
  await expect(page.getByText('3 still to do today')).toBeVisible();
  await page.goto(`/g/${CAST}`);
  await expect(comingUp(page).getByRole('link', { name: /Today/ })).toContainText('0 of 3 done');
});

test('someone who never used the list has no line for it, and no collectible is a last chance', async ({ page }) => {
  await given(page, ['got:gear.lantern']);
  await page.goto(`/g/${CAST}`);
  await expect(page.getByRole('link', { name: /Spots/ }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /^New to/ })).toHaveCount(0);
  await expect(page.getByText('Last chance')).toHaveCount(0);
  // Its party is there (the made-up game has a Planner); the list isn't.
  await expect(comingUp(page)).toContainText(/party/i);
  await expect(comingUp(page)).not.toContainText('Today');
});

test('signed in: only old days are thrown away in the account', async ({ page }) => {
  await page.clock.install({ time: new Date(NOON) });
  await fakeSignIn(page, 30);
  const saved = ['today.feed-the-owl@2026-12-01', 'today.get-your-stamp@2026-12-26', 'today.get-your-stamp@2026-12-27', 'got:gear.lantern'];
  const gone: string[] = [];
  await page.route(`${supabaseUrl()}/rest/v1/rpc/my_play*`, (route) => json(route, { marks: saved, links: [] }));
  await page.route(`${supabaseUrl()}/rest/v1/player_marks*`, (route) => {
    if (route.request().method() === 'DELETE') gone.push(new URL(route.request().url()).searchParams.get('mark') ?? 'EVERYTHING');
    return json(route, []);
  });
  await page.goto(`/g/${CAST}/today`);
  await expect(page.getByText('2 still to do today')).toBeVisible();
  await expect.poll(() => gone.length).toBe(1);
  expect(gone[0]).toContain('today.feed-the-owl@2026-12-01');
  expect(gone[0]).not.toMatch(/12-26|12-27|lantern/);
});

test('Set up: starts over, when, and by whose clock', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${CAST}/workshop?page=today`);
  await expect(async () => {
    await page.getByRole('button', { name: 'Builder tools for Today' }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const every = page.getByRole('combobox', { name: 'Starts over' });
  await expect(every.locator('option:checked')).toHaveText('every day');
  await expect(page.getByRole('combobox', { name: 'At what time' }).locator('option:checked')).toHaveText('5:00 am');
  const deadline = page.getByRole('switch', { name: 'Show Deadline' });
  await expect(deadline).toBeDisabled();
  await every.selectOption('every week');
  await expect(page.getByRole('combobox', { name: 'On which day' }).locator('option:checked')).toHaveText('Monday');
  await page.getByRole('combobox', { name: 'By whose clock' }).selectOption('UTC, for everyone at once');
  await expect(page.getByText('reset for everyone at the same moment')).toBeVisible();
  await fits(page);
  await shoot(page, 'starts-over-setup');
  await every.selectOption('never');
  await expect(page.getByRole('combobox', { name: 'At what time' })).toHaveCount(0);
  await expect(deadline).toBeEnabled();
  expect(errors, 'console errors').toEqual([]);
});
