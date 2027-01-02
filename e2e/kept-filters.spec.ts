import { test, expect, type Page } from '@playwright/test';
import { pageSearch, shoot, watch } from './helpers';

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

/** The Page's search looks past every filter (Build 63), so a filter never hides a find: what it leaves out of the list is still found. */
const finds = async (page: Page, words: string) => (await pageSearch(page, words)).locator('[data-find]').filter({ hasText: words });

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
  test(`a search on ${block} finds what's on another route, and says whose it is`, async ({ page }, info) => {
    const errors = watch(page), phone = info.project.name !== 'desktop';
    await remember(page, 'cai');
    await page.goto(`/g/${FW}/${path}`);
    await expect(chip(page)).toHaveCount(1);
    await expect(chip(page)).toContainText('Flame Lord: Cai');
    // The Page's search looks at every route (Build 63): the find is there, marked, and the route stays as picked.
    const find = (await pageSearch(page, words)).locator('[data-find]').filter({ hasText: found }).first();
    await expect(find).toContainText(/Flame Lord: .+ only/);
    await fits(page);
    if (path === 'units') await shoot(page, 'kept-miss');
    // On a phone the search has the whole row while it's in use (docs/app-design.md, "Page search"): nothing is left out unsaid, since each find says
    // its route. On a computer the chip never leaves.
    await expect(chip(page)).toHaveCount(phone ? 0 : 1);
    await expect(find).toContainText(/Flame Lord: .+ only/);
    await page.locator('main').click({ position: { x: 6, y: 600 } });
    await expect(page.getByRole('region', { name: 'Search results' })).toHaveCount(0);
    await expect(chip(page)).toHaveCount(1);
    await expect(chip(page)).toContainText('Flame Lord: Cai');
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

test('the home search finds every route\'s matches, and says which route one is on', async ({ page }) => {
  await remember(page, 'cai');
  await page.goto(`/g/${FW}`);
  const box = page.getByRole('searchbox', { name: 'Search the app' });
  await expect(async () => {
    await box.fill('paralogue');
    await expect(page.getByRole('link', { name: /Paralogue/ }).first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  // Nothing falls off the end (Build 63): every match is in its Block's group, one tap from all of them, and one that isn't on
  // Cai's route says whose it is.
  const list = page.getByRole('region', { name: 'Search results' });
  for (const g of await list.locator('[data-found-group]').all()) {
    const more = g.getByRole('button', { name: /^Show all/ });
    if (await more.count()) await more.click();
    expect(await g.locator('li').count()).toBe(Number(await g.locator('[data-found-count]').textContent()));
  }
  await expect(list.getByText(/^Flame Lord: .+ only$/).first()).toBeVisible();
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

test('on a phone the board starts in the top third, and Next up opens its area', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'a phone\'s screen');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(OOT);
  const area = page.locator('li[id^="collect-"]').first();
  await expect(area).toBeVisible();
  expect((await area.boundingBox())!.y).toBeLessThanOrEqual(281);
  await expect(async () => { await page.getByRole('button', { name: /^Next up: / }).click(); await expect(page.locator('li[id^="collect-"] > [aria-expanded="true"]')).toHaveCount(1, { timeout: 1000 }); }).toPass();
});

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
  // An adult's one is out of the list, and the Page's search still finds it: it opens as a card, the filter left as it is.
  await expect(page.getByRole('checkbox', { name: 'Done: Sacred Grove east wall' })).toHaveCount(0);
  await expect(await finds(page, 'Sacred Grove east wall')).toHaveCount(1);
  await shoot(page, 'kept-child-search');
  await (await finds(page, 'Sacred Grove east wall')).click();
  await expect(page).toHaveURL(/e=collectibles\./);
  await expect(chip(page)).toHaveCount(1);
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
  await expect(chip(page)).toHaveCount(1);
  await expect(await finds(page, 'Sacred Grove east wall')).toHaveCount(1);
  expect(errors, 'console errors').toEqual([]);
});

test('both at once: each chip clears its own', async ({ page }) => {
  await page.goto(OOT);
  await expect(async () => { await child(page).click(); await expect(chip(page)).toHaveCount(1, { timeout: 1000 }); }).toPass();
  await page.getByRole('button', { name: 'With what I have', exact: true }).click();
  await expect(chip(page)).toHaveCount(2);
  await expect(await finds(page, 'Sacred Grove east wall')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await clear(page, 'Who and when: Child').click();
  await clear(page, 'With what I have').click();
  await expect(chip(page)).toHaveCount(0);
});

// Build 71 follow-up: on a phone the route's chip scrolls away with the search, so what's pinned says it (Matt: "I would have a route
// selected and not realize it").
const pin = (page: Page) => page.locator('[data-kept-pin]:visible');
const down = (page: Page, y: number) => page.evaluate((to) => window.scrollTo({ top: to, behavior: 'instant' }), y);

for (const path of ['units', 'world']) {
  test(`on a phone a remembered route stays in sight while ${path} scrolls, and clears in one tap`, async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', 'a phone\'s screen');
    const errors = watch(page);
    await remember(page, 'theodora');
    await page.goto(`/g/${FW}/${path}`);
    await expect(chip(page)).toContainText('Flame Lord: Theodora');
    await expect(pin(page), 'said once at the top').toHaveCount(0);
    await down(page, 500);
    await expect(pin(page)).toHaveText('Theodora');
    await expect(pin(page)).toBeInViewport({ ratio: 1 });
    // In the pinned row, over none of the Blocks' names and none of the tools.
    const row = page.locator('[data-block-chips]:visible'), at = (await pin(page).boundingBox())!, bar = (await row.boundingBox())!;
    expect(at.y).toBeGreaterThanOrEqual(bar.y);
    expect(at.y + at.height).toBeLessThanOrEqual(bar.y + bar.height);
    for (const other of await row.locator('[data-chip], [data-block-more], [data-tool="add"], .btn-add').locator('visible=true').all()) {
      const o = (await other.boundingBox())!;
      expect(o.x + o.width <= at.x + 1 || o.x >= at.x + at.width - 1, 'clear of the rest of the row').toBe(true);
      await expect(other).toBeInViewport({ ratio: 0.99 });
    }
    await fits(page);
    await shoot(page, `kept-pin-${path}`);
    // Back at the top the chip beside the search says it, and only that.
    await down(page, 0);
    await expect(pin(page)).toHaveCount(0);
    await down(page, 500);
    await clear(page, 'Flame Lord: Theodora').locator('visible=true').last().click();
    await expect(pin(page)).toHaveCount(0);
    await down(page, 0);
    await expect(chip(page)).toHaveCount(0);
    expect(errors, 'console errors').toEqual([]);
  });
}

test('on a phone\'s Page with one Block, filters that are on get a slim row of their own once scrolled away', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'a phone\'s screen');
  const errors = watch(page);
  // Nothing on: nothing pinned.
  await page.goto(`/g/${FW}/last-chances`);
  await expect(page.locator('[data-check-row]').first()).toBeVisible();
  await down(page, 500);
  await page.waitForTimeout(300);
  await expect(pin(page)).toHaveCount(0);
  // A Checklist's own filters, both by name.
  await page.goto(OOT);
  await expect(async () => { await child(page).click(); await expect(chip(page)).toHaveCount(1, { timeout: 1000 }); }).toPass();
  await page.getByRole('button', { name: 'With what I have', exact: true }).click();
  await expect(chip(page)).toHaveCount(2);
  await expect(pin(page)).toHaveCount(0);
  await down(page, 700);
  await expect(pin(page)).toHaveText(['Who and when: Child', 'With what I have']);
  const tall = await page.evaluate(() => document.documentElement.scrollHeight);
  await shoot(page, 'kept-strip');
  await pin(page).filter({ hasText: 'Child' }).click();
  await expect(pin(page)).toHaveText(['With what I have']);
  expect(tall).toBeGreaterThan(844);
  await fits(page);
  expect(errors, 'console errors').toEqual([]);
});
