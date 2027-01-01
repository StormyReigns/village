import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { asksItself, watch, shoot, supabaseUrl, fakeSignIn, json, VILLAGER } from './helpers';

// Builder credit (docs/rewards.md, "Credit from what's live"): an entry's "Added by · fixed by" line, the game's
// "Built by N builders" and its Builders page, the profile headline and "Share my builder card", and the front
// page's "Built by the village" row, in each skin. Which fixes still count, and that votes on your own Drafts
// never do, is checked in the database's own test (supabase/tests/credit-check.mjs).

const ENTRY = '/g/fortunes-weave/units/units.sirocco';
const SKINS = ['clean', 'pixel', 'fantasy'] as const;
const skin = async (page: Page, s: (typeof SKINS)[number]) => {
  if (s !== 'clean') await page.addInitScript((v) => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(v)), s);
};
/** Waits for the skin to apply: its frame is marked and its heading font has loaded (each skin's font loads only once
 *  the page uses it), instead of waiting on the network to go quiet, which under load could still be early. */
const skinApplied = async (page: Page, s: (typeof SKINS)[number]) => {
  if (s === 'clean') return;
  await expect(page.locator(`[data-skin="${s}"]`).first()).toBeAttached();
  const font = s === 'fantasy' ? 'cinzel' : 'pixelify';
  await expect.poll(() => page.evaluate(async (f) => {
    await document.fonts.ready;
    return [...document.fonts].some((x) => x.status === 'loaded' && x.family.toLowerCase().includes(f));
  }, font), { message: `the ${s} skin's font loads` }).toBe(true);
};

/** The game's credit as /api/builders/<game> sends it, with made-up builders on Sirocco. */
async function fakeEntryCredit(page: Page) {
  await page.route('**/api/builders/fortunes-weave', async (route) => {
    const real = await (await route.fetch()).json();
    const people = { a: { id: 'a', name: 'Alex', username: 'alex' }, s: { id: 's', name: 'Sam', username: 'sam' }, k: { id: 'k', name: 'Kai' }, l: { id: 'l', name: 'Lu' } };
    // Every entry gets the same made-up credit, so whichever card is Sirocco's shows it.
    const entries = Object.fromEntries(Object.keys(real.entries.entries).map((id) => [id, ['a', ['s', 'k', 'l']]]));
    return json(route, { ...real, entries: { people, entries } });
  });
}

for (const s of SKINS) {
  test(`an entry shows who built it (${s})`, async ({ page }) => {
    const errors = watch(page);
    await skin(page, s);
    await fakeEntryCredit(page);
    await page.goto(ENTRY);
    const line = page.locator('[data-entry-credit]').first();
    await expect(line).toHaveText('Added by Alex · fixed by Sam and 2 others');
    // Names open their profile; "2 others" names the rest in a tooltip.
    await expect(line.getByRole('link', { name: 'Alex' })).toHaveAttribute('href', '/u/alex');
    await expect(line.getByRole('link', { name: 'Sam' })).toHaveAttribute('href', '/u/sam');
    await line.scrollIntoViewIfNeeded();
    await shoot(page, `entry-credit-${s}`);
    expect(errors, `console errors on the entry (${s})`).toEqual([]);
  });
}

test('an entry\'s line comes from the real credit too', async ({ page }) => {
  await page.goto(ENTRY);
  // Sirocco was fixed by the founder: a line that names someone, with no made-up data.
  await expect(page.locator('[data-entry-credit]').first()).toContainText(/(Added|Fixed) by \S/);
});

test('the footer count matches the Builders page', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave');
  const footer = page.locator('[data-built-by]');
  await expect(footer).toBeVisible();
  const n = Number(await footer.getAttribute('data-built-by'));
  expect(n).toBeGreaterThan(0);
  await expect(footer).toHaveText(new RegExp(`Built by ${n} builders?`));
  await footer.click();
  await expect(page).toHaveURL(/\/g\/fortunes-weave\/credits$/);
  await expect(page.getByRole('heading', { name: 'Builders', exact: true })).toBeVisible();
  await expect(page.locator('[data-builders] > li')).toHaveCount(n);
  expect(errors).toEqual([]);
});

for (const s of SKINS) {
  test(`the Builders page shows builders, this week and creators (${s})`, async ({ page }) => {
    const errors = watch(page);
    await skin(page, s);
    await page.goto('/g/fortunes-weave/credits');
    await expect(page.getByRole('heading', { name: 'Everyone who built it' })).toBeVisible();
    await expect(page.locator('[data-builders] > li').first()).toContainText(/live|confirmed|answer/);
    await expect(page.getByRole('heading', { name: 'Creators' })).toBeVisible();
    await skinApplied(page, s);
    await shoot(page, `builders-${s}`);
    expect(errors, `console errors on the Builders page (${s})`).toEqual([]);
  });
}

/** A made-up villager's credit, as the database sends it. */
async function fakeCredit(page: Page, rows: { game_id: string; entries: number; fixes: number; confirmed: number; answers: number }[]) {
  await page.route(`${supabaseUrl()}/rest/v1/rpc/builder_credit`, (route) => json(route, rows.map((r) => ({ ...r, profile_id: 'x', week: 0, moderator: false }))));
}

test('the profile headline hides zero lines', async ({ page }) => {
  await fakeSignIn(page, 30);
  await fakeCredit(page, [{ game_id: 'fortunes-weave', entries: 0, fixes: 3, confirmed: 0, answers: 2 }]);
  await page.goto('/u/newcomer');
  const card = page.locator('[data-builder-card]');
  await expect(card.locator('[data-headline]')).toHaveText('3 fixes live');
  await expect(card).toContainText('3 fixes live in Fortune');
  await expect(page.locator('[data-answers]')).toHaveText('Answers that became entries: 2');
  await expect(page.locator('[data-confirmed]')).toHaveCount(0);
  // Votes cast and active weeks aren't in the headline; on your own profile they're lower down, just for you.
  await expect(card).not.toContainText(/vote|week/i);
  await expect(page.getByLabel('Just for you')).toBeVisible();
});

test('someone else\'s profile has no votes or weeks, and no share button', async ({ page }) => {
  await fakeCredit(page, [{ game_id: 'fortunes-weave', entries: 2, fixes: 0, confirmed: 4, answers: 0 }]);
  await page.goto(`/u/${VILLAGER}`);
  await expect(page.locator('[data-headline]')).toHaveText('2 entries live');
  await expect(page.locator('[data-confirmed]')).toHaveText('Confirmed by others: 4');
  await expect(page.getByLabel('Just for you')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Share my builder card' })).toHaveCount(0);
});

// A failed answer never reads as 'nothing there' (2026-12-26): asked once more, then it says so, with Try again.
/** Fails a question's first `times` answers the way a timeout does, then lets it through. Says how often it was asked. */
async function failing(page: Page, path: string, times: number) {
  const asked = { n: 0, times };
  await page.route(`${supabaseUrl()}/rest/v1/${path}`, (route) => {
    if (route.request().method() === 'OPTIONS' || ++asked.n > asked.times) return route.fallback();
    return route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout' }) });
  });
  return asked;
}
const lost = (page: Page, what: string) => page.locator('[data-load-failed]').filter({ hasText: `Couldn't load ${what} just now.` });

test('a profile asks once more when an answer fails, and says nothing about it', async ({ page }) => {
  await fakeCredit(page, [{ game_id: 'fortunes-weave', entries: 2, fixes: 0, confirmed: 0, answers: 0 }]);
  const asked = [await failing(page, 'rpc/builder_credit', 1), await failing(page, 'profiles?select=*&username*', 1), await failing(page, 'rpc/profile_counts', 1)];
  await page.goto(`/u/${VILLAGER}`);
  await expect(page.locator('[data-headline]')).toHaveText('2 entries live');
  await expect(page.getByRole('heading', { name: 'In the app' })).toBeVisible();
  await expect(page.locator('[data-load-failed]')).toHaveCount(0);
  expect(asked.map((a) => a.n)).toEqual([2, 2, 2]);
});

test('a profile that keeps failing says so, never that there is nothing, and Try again brings it back', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await fakeCredit(page, [{ game_id: 'fortunes-weave', entries: 2, fixes: 0, confirmed: 0, answers: 0 }]);
  const who = await failing(page, 'profiles?select=*&username*', 99);
  const credit = await failing(page, 'rpc/builder_credit', 99), counts = await failing(page, 'rpc/profile_counts', 99);
  await page.goto(`/u/${VILLAGER}`);
  await expect(lost(page, `@${VILLAGER}`)).toBeVisible();
  await expect(page.getByText('No villager by that name')).toHaveCount(0);
  expect(who.n).toBe(2);
  who.times = 0;
  await lost(page, `@${VILLAGER}`).getByRole('button', { name: 'Try again' }).click();

  await expect(page.getByRole('heading', { name: VILLAGER, level: 1 })).toBeVisible();
  await expect(lost(page, 'what they built')).toBeVisible();
  await expect(lost(page, 'their badges')).toBeVisible();
  await expect(page.getByText(/Nothing of theirs|added to a game yet/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shoot(page, 'profile-failed-375');
  credit.times = 0;
  await lost(page, 'what they built').getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('[data-headline]')).toHaveText('2 entries live');
  counts.times = 0;
  await lost(page, 'their badges').getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'In the app' })).toBeVisible();
  await expect(page.locator('[data-load-failed]')).toHaveCount(0);
});

test('your own profile says so too', async ({ page }) => {
  await fakeSignIn(page, 30);
  await fakeCredit(page, []);
  const counts = await failing(page, 'rpc/profile_counts', 99), credit = await failing(page, 'rpc/builder_credit', 99);
  await page.goto('/me');
  for (const what of ['what you built', 'your title', 'your badges', "what you've added"]) await expect(lost(page, what)).toBeVisible();
  await expect(page.getByText(/Nothing yet|Nothing of yours|0 weeks so far/)).toHaveCount(0);
  await shoot(page, 'me-failed');
  counts.times = credit.times = 0;
  await lost(page, 'what you built').getByRole('button', { name: 'Try again' }).click();
  await lost(page, 'your title').getByRole('button', { name: 'Try again' }).click();
  // Nothing really there reads as before.
  await expect(page.getByText('Nothing of yours is in an app yet.')).toBeVisible();
  await expect(page.locator('[data-load-failed]')).toHaveCount(0);
});

test('the builder card fits a 375px screen and shares as a small picture', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await fakeSignIn(page, 30);
  await fakeCredit(page, [
    { game_id: 'fortunes-weave', entries: 12, fixes: 1234, confirmed: 3, answers: 0 },
    { game_id: 'ocarina-of-time', entries: 361, fixes: 4, confirmed: 0, answers: 0 },
  ]);
  await page.goto('/u/newcomer');
  const card = page.locator('[data-builder-card]');
  await expect(card.locator('[data-headline]')).toHaveText('373 entries live · 1,238 fixes live');
  const fits = await card.evaluate((el) => ({ right: el.getBoundingClientRect().right, over: el.scrollWidth - el.clientWidth }));
  expect(fits.right).toBeLessThanOrEqual(375);
  expect(fits.over).toBeLessThanOrEqual(0);
  await card.scrollIntoViewIfNeeded();
  await shoot(page, 'builder-card-375');

  // Phones save the picture (computers copy it): 440px wide, drawn at twice the size.
  const share = page.getByRole('button', { name: 'Share my builder card' });
  if (test.info().project.name === 'phone') {
    const [file] = await Promise.all([page.waitForEvent('download'), share.click()]);
    const png = readFileSync(await file.path());
    expect(png.readUInt32BE(16), 'picture width').toBe(880);
    await file.saveAs('test-results/smoke/builder-card-picture.png');
    await expect(page.getByRole('status')).toContainText('Saved');
  } else {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await share.click();
    await expect(page.getByRole('status')).toContainText('Copied', { timeout: 20000 });
  }
});

test('the old front page has a small "Built by the village" row and the Founding spots left', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?home=old');
  const row = page.locator('section[aria-labelledby="built-by-village"]');
  await expect(row).toBeVisible();
  await expect(row).toContainText(/Founding Builder spots left: \d+ of \d+/);
  await row.scrollIntoViewIfNeeded();
  await shoot(page, 'home-built-by-village');
  await row.getByRole('link', { name: /Built by the village/ }).click();
  await expect(page).toHaveURL(/\/builders$/);
  await expect(page.getByRole('heading', { name: 'Builders', exact: true })).toBeVisible();
  // Each game's Builders page is listed.
  await expect(page.locator('a[href="/g/fortunes-weave/credits"]').first()).toBeVisible();
  await shoot(page, 'village-builders');
  expect(errors).toEqual([]);
});

test("Just built on a game's home asks once more when its list fails", async ({ page }) => {
  await asksItself(page);
  const asked = await failing(page, 'drafts?*limit=60*', 1);
  await page.goto('/g/fortunes-weave');
  await expect(page.locator('#just-built')).toBeVisible();
  expect(asked.n).toBe(2);
});

// A game that was taken down has no pages to open (2027-01-01): what someone built there keeps its title, and that's all.
for (const [whose, at] of [['a builder', '/u/newcomer'], ['your own', '/me']]) {
  test(`${whose} profile never links to a game that was taken down, or names it`, async ({ page }) => {
    const errors = watch(page);
    await fakeSignIn(page, 30);
    await fakeCredit(page, [{ game_id: 'fortunes-weave', entries: 2, fixes: 0, confirmed: 0, answers: 0 }, { game_id: 'gone-game', entries: 5, fixes: 1, confirmed: 3, answers: 0 }]);
    const draft = (n: number, game_id: string, title: string, status: string) => ({ id: `77777777-7777-4777-8777-77777777777${n}`, game_id, title, status, created_at: new Date(Date.now() - n * 3600_000).toISOString(), card_id: null, action: 'edit' });
    await page.route(`${supabaseUrl()}/rest/v1/drafts*`, (r) => json(r, [draft(1, 'gone-game', 'Old lantern', 'stable'), draft(2, 'fortunes-weave', 'New lantern', 'stable'), draft(3, 'gone-game', 'Waiting lantern', 'open')]));
    await page.goto(at);
    await expect(page.getByRole('link', { name: /New lantern/ })).toBeVisible();
    await expect(page.getByText('Old lantern')).toBeVisible();
    await expect(page.getByRole('link', { name: /Old lantern|Waiting lantern/ })).toHaveCount(0);
    await expect(page.locator('main a[href*="gone-game"]')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('gone-game');
    // Yours still says what's waiting; on someone else's page it would ask for votes nobody can give.
    await expect(page.getByText('Waiting lantern')).toHaveCount(at === '/me' ? 1 : 0);
    await expect(page.locator('[data-headline]')).toHaveText('2 entries live');
    await expect(page.locator('[data-confirmed]')).toHaveText('Confirmed by others: 3');
    await shoot(page, `profile-gone-game${at === '/me' ? '-me' : ''}`);
    expect(errors).toEqual([]);
  });
}
