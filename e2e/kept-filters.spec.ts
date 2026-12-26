import { test, expect, type Page } from '@playwright/test';
import { shoot, watch } from './helpers';

// Build 47 (CLAUDE.md, "Remembered filters"): a filter that's on shows a chip that clears it in one tap, and a list or
// search it leaves something out of says what, with one tap to show it.
const FW = 'fortunes-weave';
const chip = (page: Page) => page.locator('[data-kept]:visible');
const clear = (page: Page, label: string) => page.getByRole('button', { name: `Clear ${label}` });
const miss = (page: Page) => page.locator('[data-kept-miss]:visible');
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

/** A route picked on an earlier visit. Only set once, so what the page saves after that stays. */
const remember = (page: Page, route: string) => page.addInitScript(([key, r]) => {
  if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ route: r, spoilers: false }));
}, [`village:${FW}:prefs`, route] as const);

/** Types in a Block's search. The box opens once the page has started up. */
async function search(page: Page, block: string, words: string) {
  const box = page.getByRole('searchbox', { name: `Search ${block}` });
  await expect(async () => {
    if (!await box.isVisible()) await page.getByRole('button', { name: `Search ${block}` }).click({ timeout: 1000 });
    await box.fill(words, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test.beforeEach(async ({ page }, info) => {
  if (info.project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 });
});

for (const [path, name] of [['units', 'Units'], ['last-chances', 'Last chances'], ['story', 'Story'], ['world', 'World'], ['party', 'Party'], ['', 'the home']] as const) {
  test(`a remembered route shows its chip on ${name}, and one tap clears it for good`, async ({ page }) => {
    const errors = watch(page);
    await remember(page, 'cai');
    await page.goto(`/g/${FW}${path && `/${path}`}`);
    await expect(chip(page)).toHaveCount(1);
    await expect(chip(page)).toContainText('Flame Lord: Cai');
    // Near the top: on the first screen.
    expect((await chip(page).boundingBox())!.y).toBeLessThan(500);
    await fits(page);
    if (path === 'units') await shoot(page, 'kept-chip');
    if (!path) await shoot(page, 'kept-home');
    await clear(page, 'Flame Lord: Cai').click();
    await expect(chip(page)).toHaveCount(0);
    await expect(miss(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByLabel('Which Flame Lord are you playing?').first()).toHaveValue('all');
    await expect(chip(page)).toHaveCount(0);
    expect(errors, 'console errors').toEqual([]);
  });
}

test('the chip still changes the route', async ({ page }) => {
  await remember(page, 'cai');
  await page.goto(`/g/${FW}/units`);
  await page.getByLabel('Which Flame Lord are you playing?').selectOption('leda');
  await expect(chip(page)).toContainText('Flame Lord: Leda');
});

for (const [path, block, words, found] of [
  ['units', 'Units', 'Tobias', 'Tobias'],
  ['last-chances', 'Last chances', 'Sealed-Off Past', 'Dietrich\'s Paralogue: Sealed-Off Past'],
  ['story', 'Story', 'Leda\'s Path', 'Leda\'s Path'],
  ['world', 'Foes', 'Borges', 'Borges'],
] as const) {
  test(`a search on ${block} points at other routes, and Show all shows it`, async ({ page }) => {
    const errors = watch(page);
    await remember(page, 'cai');
    await page.goto(`/g/${FW}/${path}`);
    await search(page, block, words);
    const at = page.locator('section.app-block').filter({ has: page.getByRole('heading', { name: block, exact: true }) });
    const hint = at.locator('[data-kept-miss]');
    await expect(hint).toHaveCount(1);
    await expect(hint).toContainText(/Also on \d other routes?: /);
    await expect(hint).toContainText(words);
    await fits(page);
    if (path === 'units') await shoot(page, 'kept-miss');
    await hint.getByRole('button', { name: 'Show all' }).click();
    await expect(hint).toHaveCount(0);
    await expect(chip(page)).toHaveCount(0);
    await expect(at.getByText(found).first()).toBeVisible();
    expect(errors, 'console errors').toEqual([]);
  });
}

test('a list says what its route leaves out, without a search', async ({ page }) => {
  await remember(page, 'cai');
  await page.goto(`/g/${FW}/last-chances`);
  await expect(miss(page)).toContainText(/Also on \d other routes?: .+/);
  await miss(page).getByRole('button', { name: 'Show all' }).click();
  await expect(miss(page)).toHaveCount(0);
  await expect(chip(page)).toHaveCount(0);
});

test('the home search says when another route\'s matches fall off its end', async ({ page }) => {
  await remember(page, 'cai');
  await page.goto(`/g/${FW}`);
  const box = page.getByRole('searchbox', { name: 'Search the app' });
  await expect(async () => {
    await box.fill('paralogue');
    await expect(page.getByRole('link', { name: /Paralogue/ }).first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  // Every route's match is either in the list or named in the hint.
  await expect(page.getByText(/Sealed-Off Past|Also on \d other routes?/).first()).toBeVisible();
});

test('a class card says which units its route leaves out', async ({ page }) => {
  const errors = watch(page);
  await remember(page, 'cai');
  await page.goto(`/g/${FW}/classes?e=classes.rogue`);
  const card = page.getByRole('dialog');
  await expect(card.locator('[data-kept]')).toContainText('Flame Lord: Cai');
  await expect(card.locator('[data-kept-miss]')).toContainText(/Also on \d other routes: /);
  await card.getByRole('button', { name: 'Show all' }).click();
  await expect(card.locator('[data-kept], [data-kept-miss]')).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});

test('the party picker points at the run someone joins on', async ({ page }) => {
  await remember(page, 'cai');
  await page.goto(`/g/${FW}/party`);
  const box = page.getByRole('textbox', { name: 'Search Units' });
  await expect(async () => {
    if (!await box.isVisible()) await page.getByRole('button', { name: /Pick|Add/ }).first().click({ timeout: 1000 });
    await box.fill('Tobias', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(miss(page)).toContainText('Also on 1 other route: Tobias');
  await miss(page).getByRole('button', { name: 'See every run' }).click();
  await expect(page.getByText('Theodora run').first()).toBeVisible();
});

const OOT = '/g/ocarina-of-time/collectibles';
const child = (page: Page) => page.getByRole('group', { name: 'Who and when' }).getByRole('button', { name: 'Child' });

test('Child: a chip, a hint for what only an adult can get, and Show all', async ({ page }) => {
  const errors = watch(page);
  await page.goto(OOT);
  await expect(child(page)).toBeVisible();
  await expect(chip(page), 'no chip at the default').toHaveCount(0);
  await expect(async () => { await child(page).click(); await expect(chip(page)).toHaveCount(1, { timeout: 1000 }); }).toPass();
  await expect(chip(page)).toContainText('Who and when: Child');
  await fits(page);
  await shoot(page, 'kept-child');
  await clear(page, 'Who and when: Child').click();
  await expect(chip(page)).toHaveCount(0);
  await child(page).click();
  // It holds in a search too.
  await search(page, 'Collectibles', 'Sacred Grove east wall');
  await expect(chip(page)).toHaveCount(1);
  await expect(miss(page)).toContainText(/Also \d+ as Adult: .*Sacred Grove east wall/);
  await expect(page.getByRole('checkbox', { name: 'Done: Sacred Grove east wall' })).toHaveCount(0);
  await shoot(page, 'kept-child-miss');
  await miss(page).getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByRole('checkbox', { name: 'Done: Sacred Grove east wall' })).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
  await expect(miss(page)).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});

test('With what I have: the same chip and the same hint', async ({ page }) => {
  const errors = watch(page);
  await page.goto(OOT);
  const have = page.getByRole('button', { name: 'With what I have', exact: true });
  await expect(have).toBeVisible();
  await expect(async () => { await have.click(); await expect(chip(page)).toHaveCount(1, { timeout: 1000 }); }).toPass();
  await expect(chip(page)).toContainText('With what I have');
  await clear(page, 'With what I have').click();
  await expect(chip(page)).toHaveCount(0);
  await have.click();
  await search(page, 'Collectibles', 'Sacred Grove east wall');
  await expect(miss(page)).toContainText(/Also \d+ that needs? something you don’t have: .*Sacred Grove east wall/);
  await miss(page).getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByRole('checkbox', { name: 'Done: Sacred Grove east wall' })).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});

test('both at once: Show all clears both', async ({ page }) => {
  await page.goto(OOT);
  await expect(async () => { await child(page).click(); await expect(chip(page)).toHaveCount(1, { timeout: 1000 }); }).toPass();
  await page.getByRole('button', { name: 'With what I have', exact: true }).click();
  await expect(chip(page)).toHaveCount(2);
  await search(page, 'Collectibles', 'Sacred Grove east wall');
  await miss(page).getByRole('button', { name: 'Show all' }).click();
  await expect(chip(page)).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Done: Sacred Grove east wall' })).toBeVisible();
});
