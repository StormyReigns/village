import { test, expect, type Page } from '@playwright/test';
import { shoot, watch } from './helpers';

// A big cast (docs/blocks/characters.md): it opens as a List, narrows by Child or Adult, and a search never gives away a
// spoiler. On Ocarina's People.
const OOT = 'ocarina-of-time', PEOPLE = `/g/${OOT}/characters`;
const rows = (page: Page) => page.locator('#people li button .font-bold.truncate');
const metAs = (page: Page) => page.getByRole('group', { name: 'Met as' });
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

async function search(page: Page, words: string) {
  const box = page.getByRole('searchbox', { name: 'Search people' });
  await expect(async () => {
    if (!await box.isVisible()) await page.getByRole('button', { name: 'Search people' }).click({ timeout: 1000 });
    await box.fill(words, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test('people open as a list, and Child and Adult both keep whoever is both', async ({ page }) => {
  const errors = watch(page);
  await page.goto(PEOPLE);
  await expect(page.locator('#people').getByRole('button', { name: 'List', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // A long line is cut short inside the card, never past its edge.
  expect(await page.locator('#people li:has(button .font-bold.truncate)').evaluateAll((all) => all.filter((li) => li.getBoundingClientRect().right > li.parentElement!.parentElement!.getBoundingClientRect().right + 1).length)).toBe(0);
  const all = await rows(page).count();
  expect(all).toBeGreaterThan(12);
  const pick = async (v: string) => {
    await expect(async () => {
      await metAs(page).getByRole('button', { name: v, exact: true }).click({ timeout: 1000 });
      await expect(metAs(page).getByRole('button', { name: v, exact: true })).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    return rows(page).allTextContents();
  };
  const child = await pick('Child');
  await fits(page);
  await shoot(page, 'cast-child');
  const adult = await pick('Adult');
  expect(child.length).toBeLessThan(all);
  expect(adult.length).toBeLessThan(all);
  // Someone met as both is under each.
  expect(child.filter((n) => adult.includes(n)).length).toBeGreaterThan(0);
  expect(await pick('All')).toHaveLength(all);

  // A row still opens the whole entry.
  await rows(page).first().click();
  await expect(page).toHaveURL(/e=people\./);
  expect(errors, 'console errors').toEqual([]);
});

test('a link to someone opens their profile, and List goes back to everyone', async ({ page }) => {
  await page.goto(`${PEOPLE}?e=people.darunia`);
  await expect(page.locator('#people [data-capture]').getByRole('heading', { level: 2, name: 'Darunia' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Profiles', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(async () => {
    await page.locator('#people').getByRole('button', { name: 'List', exact: true }).click({ timeout: 1000 });
    expect(await rows(page).count()).toBeGreaterThan(12);
  }).toPass({ timeout: 20_000 });
});

test('a search says who Child or Adult leaves out', async ({ page }) => {
  await page.goto(PEOPLE);
  // Someone met only as a child, whoever that is now: builders add to people.
  const pick = (v: string) => metAs(page).getByRole('button', { name: v, exact: true });
  const under = async (v: string) => { await pick(v).click(); await expect(pick(v)).toHaveAttribute('aria-pressed', 'true'); return rows(page).allTextContents(); };
  await expect(rows(page).first()).toBeVisible();
  const child = await under('Child'), adult = await under('Adult');
  const name = child.find((n) => !adult.includes(n) && /^\w+$/.test(n))!;
  expect(name, 'someone met only as a child').toBeTruthy();
  await pick('All').click();
  await search(page, name);
  await expect(rows(page).first()).toHaveText(name);
  await metAs(page).getByRole('button', { name: 'Adult', exact: true }).click();
  const miss = page.locator('[data-kept-miss]:visible');
  await expect(miss).toContainText(name);
  await miss.getByRole('button', { name: 'Show all' }).click();
  await expect(rows(page).first()).toHaveText(name);
});

test('a search never matches words under a spoiler cover', async ({ page }) => {
  await page.goto(PEOPLE);
  // One word that fits is enough, so only "sage": his card says "Fire Temple" in the open.
  await search(page, 'sage');
  await expect(rows(page).filter({ hasText: 'Rauru' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: 'Darunia' })).toHaveCount(0);
  await shoot(page, 'cast-spoiler-search');
});

test('with spoilers shown, the same search finds it', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ route: 'all', spoilers: true })), `village:${OOT}:prefs`);
  await page.goto(PEOPLE);
  await search(page, 'sage of fire');
  await expect(rows(page).first()).toHaveText('Darunia');
  await search(page, 'sage');
  await expect(rows(page).filter({ hasText: 'Darunia' })).toHaveCount(1);
});
