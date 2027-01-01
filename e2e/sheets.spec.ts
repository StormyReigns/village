import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import { HERD, herdCard, SHEETS } from '../scripts/test-sheets.mjs';
import { GAME, stand, world } from './forum-world';
import { asksItself, fakeSignIn, shoot, supabaseUrl, watch, openAddBlock } from './helpers';

// Sheets (Build 59, docs/blocks/planner.md, "Sheets"), on a made-up game that keeps each made-up player's sheets (scripts/test-sheets.mjs).
// A phone 390 px wide, and a computer. The database's rules: supabase/tests/sheets-check.mjs, and scripts/check-sheets.mjs with real accounts.
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
const phone = () => test.info().project.name === 'phone';
test.beforeEach(async ({ page }) => { if (phone()) await page.setViewportSize({ width: 390, height: 844 }); });

const PLANNER = `/g/${SHEETS}/planner`;
async function signIn(page: Page, id: string = randomUUID()) {
  await fakeSignIn(page, 30, id);
  await reach(page);
}
/** The made-up sheets are kept for whoever is asking; every other table still has its own stand-in. */
async function reach(page: Page) {
  for (const t of ['player_sheets*', 'rpc/save_sheet', 'rpc/share_sheet', 'rpc/shared_sheet']) await page.route(`${supabaseUrl()}/rest/v1/${t}`, (r) => r.continue());
}
const row = (page: Page, name: string) => page.locator(`[data-row="${name}"]`);
const chip = (page: Page, name: string, word: string) => row(page, name).locator('[data-own-chip]').filter({ hasText: word });
const groups = (page: Page) => page.locator('[data-group]').evaluateAll((l) => l.map((g) => (g as HTMLElement).dataset.group));
const saved = (page: Page) => expect(page.locator('[data-save="saved"]')).toBeVisible();
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

/** A sheet with these picked, by hand. */
async function make(page: Page, names: string[]) {
  await page.goto(PLANNER);
  await page.getByRole('button', { name: 'New sheet' }).click();
  // One Block to pick from here, so it isn't asked which: the picker is what opens.
  const picker = page.getByRole('dialog', { name: 'Pick Herd' });
  for (const n of names) await picker.getByRole('button', { name: n, exact: true }).click();
  await expect(picker.getByRole('status')).toHaveText(`${names.length} picked`);
  await shoot(page, 'sheets-picker');
  await picker.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('[data-row]')).toHaveCount(names.length);
}
async function column(page: Page, name: string, chips: string) {
  await page.getByRole('button', { name: 'Column', exact: true }).click();
  const made = page.getByRole('dialog', { name: 'A column of your own' });
  await made.getByLabel('Name').fill(name);
  await made.getByLabel('New chip').fill(chips);
  await made.getByRole('button', { name: 'Add column' }).click();
}

test('pick, tap, group: a sheet fills itself, and comes back as it was left', async ({ page }) => {
  const errors = watch(page);
  await signIn(page);
  await make(page, ['Bramble', 'Clod', 'Dapple', 'Ember']);
  // Its columns are the Block's own, filled in; a spoiler one isn't offered as if it were nothing.
  await expect(row(page, 'Bramble')).toContainText('Soft stuff');
  await expect(row(page, 'Bramble')).toContainText('Tall grass');
  await expect(page.getByText('The Bramble')).toHaveCount(0);
  await expect(page.locator(phone() ? '[data-sheet="cards"]' : '[data-sheet="table"]')).toBeVisible();

  await column(page, 'Which farm', 'North, Beach, north');
  await expect(row(page, 'Clod').locator('[data-own-chip]')).toHaveText(['North', 'Beach']);
  await chip(page, 'Bramble', 'North').click();
  await chip(page, 'Clod', 'Beach').click();
  await chip(page, 'Dapple', 'North').click();
  // The row being tapped stays as it is under the finger.
  await expect(chip(page, 'Bramble', 'Beach')).toBeVisible();
  await page.getByLabel('Group by').selectOption({ label: 'By Which farm' });
  await expect.poll(() => groups(page)).toEqual(['Which farm: not set', 'North', 'Beach']);
  // Grouped, what's picked shows and the rest folds away behind a "+".
  await expect(chip(page, 'Bramble', 'Beach')).toBeHidden();
  await fits(page);
  await shoot(page, 'sheets-grouped');

  // A tap moves it to the other group, says so, and can be taken back.
  await page.getByRole('button', { name: 'Change Which farm for Dapple' }).click();
  await chip(page, 'Dapple', 'North').click();
  await expect(page.locator('[data-undo]')).toContainText('Dapple is out of North');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(chip(page, 'Dapple', 'North')).toHaveAttribute('aria-pressed', 'true');

  // Removing one can be taken back too.
  await row(page, 'Ember').getByRole('button', { name: 'Take Ember out of this sheet' }).click({ force: true });
  await expect(row(page, 'Ember')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, 'Ember')).toHaveCount(1);

  await page.getByLabel('The sheet\'s name').fill('Farm plan');
  await page.keyboard.press('Enter');
  await page.getByLabel('Sort by').selectOption({ label: 'Sort: Name' });
  await saved(page);
  await expect(page.getByText('Only you can see it')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('The sheet\'s name')).toHaveValue('Farm plan');
  await expect.poll(() => groups(page)).toEqual(['Which farm: not set', 'North', 'Beach']);
  // Back leaves the sheet, and it's in the list.
  await page.getByRole('button', { name: 'Your sheets', exact: true }).click();
  await expect(page.getByRole('button', { name: /Farm plan/ })).toBeVisible();
  await shoot(page, 'sheets-list');
  await page.getByRole('button', { name: /Farm plan/ }).click();
  await page.getByRole('button', { name: 'Delete sheet' }).click();
  await page.getByRole('button', { name: 'Delete it for good' }).click();
  await expect(page.getByRole('button', { name: 'New sheet' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Farm plan/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('what rows share is tinted the same, and a tap shows who shares it', async ({ page }) => {
  const errors = watch(page);
  await signIn(page);
  await make(page, ['Bramble', 'Clod', 'Gust']);
  // Bramble and Gust both live in tall grass; Clod's pond is nobody else's.
  const tall = page.locator('[data-match="Tall grass"]');
  await expect(tall).toHaveCount(2);
  const looks = await tall.evaluateAll((l) => l.map((x) => getComputedStyle(x).backgroundColor));
  expect(looks[0]).toBe(looks[1]);
  await expect(page.locator('[data-match="Campfire"]')).toHaveCount(0);
  await tall.first().click();
  const who = page.getByRole('dialog', { name: 'Tall grass' });
  await expect(who.getByRole('listitem')).toHaveText([/Bramble/, /Gust/]);
  await shoot(page, 'sheets-shares');
  // From there, its card.
  await who.getByRole('button', { name: /Gust/ }).click();
  await expect(who).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Gust' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('columns: hidden, shown, moved, and back to the usual ones; spoilers say what they are', async ({ page }) => {
  await signIn(page);
  await make(page, ['Bramble', 'Clod']);
  await page.getByRole('button', { name: 'Choose columns' }).click();
  const pop = page.getByRole('dialog', { name: 'Columns' });
  await pop.getByRole('button', { name: 'Hide Likes' }).click();
  await pop.getByRole('button', { name: 'Move Habitats earlier' }).click();
  await expect(pop.getByRole('list', { name: 'Columns that show', exact: true }).getByRole('listitem')).toHaveText([/Habitats/, /Job/]);
  await expect(pop.getByRole('list', { name: 'Columns that don\'t show' }).getByText('spoiler')).toBeVisible();
  await shoot(page, 'sheets-columns');
  await pop.getByRole('button', { name: 'Done' }).click();
  await expect(row(page, 'Bramble')).not.toContainText('Soft stuff');
  await page.getByRole('button', { name: 'Choose columns' }).click();
  await pop.getByRole('button', { name: 'Back to the usual columns' }).click();
  await pop.getByRole('button', { name: 'Done' }).click();
  await expect(row(page, 'Bramble')).toContainText('Soft stuff');
});

test('an entry is fixed: the sheet shows the fix, untouched itself', async ({ page }) => {
  await signIn(page);
  await make(page, ['Bramble', 'Clod']);
  await saved(page);
  await page.route('**/api/sheet-source/**', async (route) => {
    const r = await route.fetch(), src = await r.json(), at = src.columns.findIndex((c: { key: string }) => c.key === 'field:Job');
    src.rows.find((x: { c: string }) => x.c === herdCard(1)).v[at] = ['Lullaby'];
    await route.fulfill({ response: r, json: src });
  });
  await page.reload();
  await expect(row(page, 'Bramble')).toContainText('Lullaby');
});

test('private until shared; the link is read-only for others and signed out, and stops when it is private again', async ({ page, browser }) => {
  const errors = watch(page);
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as { copied?: string }).copied = t; } } }); });
  await signIn(page);
  await make(page, ['Bramble', 'Gust']);
  await column(page, 'Purpose', 'Berries');
  await chip(page, 'Gust', 'Berries').click();
  await saved(page);
  const id = new URL(page.url()).searchParams.get('sheet'), link = `/g/${SHEETS}/sheets/${id}`;
  const elsewhere = async (who?: string) => {
    const c = await browser.newContext(phone() ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {}), p = await c.newPage();
    if (who) await signIn(p, who);
    return p;
  };
  const before = await elsewhere();
  await before.goto(link);
  await expect(before.getByRole('heading', { name: 'This sheet isn\'t shared' })).toBeVisible();
  await before.context().close();

  await page.locator('[data-own-sheet]').getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.locator('[data-shared]')).toBeVisible();
  await expect(page.getByText('Link copied.')).toBeVisible();
  expect(new URL((await page.evaluate(() => (window as { copied?: string }).copied))!).pathname).toBe(link);
  await shoot(page, 'sheets-shared');
  for (const who of [undefined, randomUUID()]) {
    const other = await elsewhere(who), wrong = watch(other);
    await other.goto(link);
    await expect(other.getByRole('heading', { name: 'Herd that go together' })).toBeVisible();
    await expect(other.locator('[data-row]')).toHaveCount(2);
    await expect(row(other, 'Gust')).toContainText('Berries');
    // Nothing to change it with. Grouping it another way is only for whoever's looking.
    await expect(other.locator('[data-own-chip]')).toHaveCount(0);
    await expect(other.getByRole('button', { name: /Take .* out/ })).toHaveCount(0);
    await other.getByLabel('Group by').selectOption({ label: 'By Purpose' });
    await expect.poll(() => groups(other)).toEqual(['Purpose: not set', 'Berries']);
    await fits(other);
    await shoot(other, `sheets-visitor-${who ? 'signed-in' : 'signed-out'}`);
    // Its own address in the Planner opens nothing for them.
    await other.goto(`${PLANNER}?sheet=${id}`);
    await expect(other.getByText(who ? 'This sheet isn’t there any more, or it’s somebody else’s.' : 'Sign in to open your sheet.')).toBeVisible();
    expect(wrong).toEqual([]);
    await other.context().close();
  }
  await page.getByRole('button', { name: 'Make it private' }).click();
  await expect(page.locator('[data-shared]')).toHaveCount(0);
  const after = await elsewhere();
  await after.goto(link);
  await expect(after.getByRole('heading', { name: 'This sheet isn\'t shared' })).toBeVisible();
  await after.context().close();
  expect(errors).toEqual([]);
});

test('a shared sheet goes into a chat as a # card', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30, randomUUID());
  await stand(page, w);
  await reach(page);
  await make(page, ['Bramble', 'Clod']);
  await saved(page);
  await page.locator('[data-own-sheet]').getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.locator('[data-shared]')).toBeVisible();
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  await page.getByRole('combobox', { name: 'Reply' }).click();
  await page.keyboard.type('Look: #herd th', { delay: 20 });
  await page.getByRole('listbox', { name: 'Point at something' }).getByRole('option', { name: /Herd that go together/ }).click();
  await page.getByRole('button', { name: 'Send', exact: true }).last().click();
  await expect.poll(() => w.rows.at(-1)!.body).toMatch(new RegExp(`^Look: <#${SHEETS}:sheet:[0-9a-f-]{36}>$`));
  const made = page.getByRole('link', { name: /Herd that go together/ }).last();
  await expect(made).toContainText('2 rows');
  await expect(made).toHaveAttribute('href', new RegExp(`^/g/${SHEETS}/sheets/`));
  await made.scrollIntoViewIfNeeded();
  await shoot(page, 'sheets-chat-card');
  expect(errors).toEqual([]);
});

test('signed out: what a sheet is, and signing in to make one; beside a party they’re a Block of their own', async ({ page }) => {
  const errors = watch(page);
  await page.goto(PLANNER);
  // What a sheet is, shown: a few of the game's own entries, laid out as one would be.
  await expect(page.getByText(/go together|side by side/).first()).toBeVisible();
  await expect(page.locator('[data-example] [data-row]').first()).toBeVisible();
  await page.getByRole('button', { name: 'New sheet' }).click();
  await expect(page.getByText(/make a sheet and keep it in your account/)).toBeVisible();
  await page.goto('/g/fortunes-weave/party');
  await expect(page.getByRole('button', { name: 'New sheet' }), 'once, in the Sheets Block').toHaveCount(1);
  await expect(page.getByRole('button', { name: /Start a Cai run/ })).toBeVisible();
  await fits(page);
  await shoot(page, 'sheets-beside-a-party');
  expect(errors).toEqual([]);
});

test('a hundred rows, picked at once with a filter', async ({ page }) => {
  await signIn(page);
  await page.goto(PLANNER);
  await page.getByRole('button', { name: 'New sheet' }).click();
  const picker = page.getByRole('dialog', { name: 'Pick Herd' });
  for (const job of ['Grow', 'Water']) {
    await picker.getByLabel('Filter by Job').selectOption(job);
    await picker.getByRole('button', { name: /^Add these/ }).click();
  }
  await expect(picker.getByRole('status')).toHaveText(/^10\d picked$/);
  // The last of the herd is a spoiler: out of the list, and said.
  await expect(picker.getByText('1 hidden as spoilers.')).toBeVisible();
  await picker.getByRole('button', { name: 'Done' }).click();
  expect(await page.locator('[data-row]').count()).toBeGreaterThan(100);
  expect(HERD).toBeGreaterThan(100);
});

// Sheets as a Block any builder can add (the Workshop's Add Block). The database's part: supabase/tests/structure-check.mjs.
const types = (page: Page) => page.getByRole('listbox', { name: 'Block types' });
async function addBlock(page: Page, at: string) {
  await fakeSignIn(page, 30);
  await page.goto(at);
  await openAddBlock(page);
}

test('a builder suggests Sheets for a game without a Planner, seeing a filled-in example first', async ({ page }) => {
  const errors = watch(page), sent: Record<string, unknown>[] = [];
  await asksItself(page);
  await page.route(`${supabaseUrl()}/rest/v1/drafts*`, async (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ json: [] });
    sent.push(r.request().postDataJSON());
    return r.fulfill({ status: 201, json: { id: randomUUID() } });
  });
  await page.route(`${supabaseUrl()}/rest/v1/draft_credits*`, (r) => r.fulfill({ status: 201, body: '' }));
  await addBlock(page, '/g/ocarina-of-time/workshop?page=items');
  await shoot(page, 'sheets-block-list');
  await types(page).getByRole('option').filter({ hasText: 'Sheets' }).click();
  await page.getByPlaceholder(/or your game's word/).fill('Your sheets');
  // The example: the made-up crew, grouped by a column a player might add, and never the player's own sheets.
  await expect(page.locator('[data-group]').first()).toBeVisible();
  await expect(row(page, 'Tomas')).toContainText('Front line');
  await expect(page.getByRole('button', { name: 'New sheet' })).toHaveCount(0);
  await shoot(page, 'sheets-block-preview');
  await page.getByRole('dialog', { name: 'Add a Block' }).getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  const draft = [sent[0]].flat()[0] as { action: string; content: { pageKey: string; block: Record<string, unknown> } };
  expect(draft.action).toBe('add_block');
  expect(draft.content.pageKey).toBe('items');
  expect(draft.content.block).toMatchObject({ title: 'Your sheets', type: 'planner', sheets: true, byRoute: false });
  expect(draft.content.block).not.toHaveProperty('roster');
  expect(errors).toEqual([]);
});

test('where a game has Sheets already, the list says where', async ({ page }) => {
  const errors = watch(page);
  await addBlock(page, '/g/fortunes-weave/workshop?page=classes');
  const sheets = types(page).getByRole('option').filter({ hasText: 'Sheets' });
  await expect(sheets).toHaveAttribute('aria-disabled', 'true');
  await expect(sheets).toContainText('Already in the app: players’ sheets are in Your sheets, on Party');
  expect(errors).toEqual([]);
});
