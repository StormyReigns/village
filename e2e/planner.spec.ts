import { test, expect, type Page } from '@playwright/test';
import { shoot, watch } from './helpers';

// The Planner drawn from what the player put together (docs/blocks/planner.md, "Cards"; Build 78b): a card for each member, a table of
// gems, what's outside the party folded under it, and its Set up. My play's own holds are in my-play.spec.ts.
const GAME = 'fortunes-weave', PARTY = `/g/${GAME}/party`;
const hints = { 'my-play': { shown: 2, done: true }, 'entry-chat': { shown: 2, done: true }, 'chat-bubble': { shown: 1, done: true } };
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const phone = () => test.info().project.name === 'phone';
const set = (page: Page, more: Record<string, unknown> = {}) => page.addInitScript((o) => { for (const [k, v] of Object.entries(o)) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v)); },
  { 'village:hints': hints, [`village:${GAME}:prefs`]: { route: 'theodora', spoilers: false }, ...more });
const party = (ids: string[], builds?: object) => ({ [`village:${GAME}:plan:your-party`]: { theodora: { party: ids, ...(builds ? { builds } : {}), at: 1 } } });
const plan = (page: Page) => page.evaluate((g) => JSON.parse(localStorage.getItem(`village:${g}:plan:your-party`) ?? 'null')?.theodora, GAME);
const card = (page: Page, id: string) => page.locator(`#member-${id}:visible`);
const picker = (page: Page) => page.locator('[data-use-with]');
/** The first item a slot takes, as the Items Page lists it. */
async function anItem(page: Page) {
  await page.goto(`/g/${GAME}/items`);
  const at = page.locator('.items-block [data-entry^="weapons-and-magic."]:visible').first();
  const key = (await at.getAttribute('data-entry'))!;
  return { key, name: key };
}

test('a card has a pale gem for each empty place, and a tap on it picks with the same sheet as "Use with…"', async ({ page }) => {
  const errors = watch(page);
  await set(page, party(['anna']));
  await page.goto(PARTY);
  const anna = card(page, 'anna');
  await expect(anna.locator('[data-cut="pale"]')).not.toHaveCount(0);
  await expect(page.getByText('Your plan for')).toHaveCount(0);
  // A class: one tap on the place, one on the class, and the sheet is gone again.
  await anna.getByRole('button', { name: 'Pick a class for Anna' }).click();
  await expect(picker(page)).toBeVisible();
  await shoot(page, 'planner-pick-class');
  const cls = picker(page).getByRole('switch').first(), name = (await cls.locator('.truncate').textContent())!;
  await cls.click();
  await expect(picker(page)).toHaveCount(0);
  await expect(anna.getByRole('button', { name: `Anna’s classes: ${name}, planned` })).toBeVisible();
  // Gear: the sheet stays while there's room.
  await anna.getByRole('button', { name: /^Add to / }).click();
  const item = picker(page).getByRole('switch').first(), sword = (await item.locator('.truncate').textContent())!;
  await item.click();
  await expect(item).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(anna.getByRole('button', { name: `${sword}, still to get` }).or(anna.getByRole('link', { name: `${sword}, still to get` }))).toBeVisible();
  const kept = await plan(page);
  expect([Object.keys(kept.builds.anna.classes).length, Object.values(kept.builds.anna.gear).flat().length]).toEqual([1, 1]);
  await fits(page);
  await shoot(page, 'planner-cards');
  expect(errors).toEqual([]);
});

test('picking several units in a row: nothing moves under the finger', async ({ page }) => {
  const errors = watch(page);
  await set(page);
  await page.goto(PARTY);
  await page.getByRole('button', { name: 'Pick units' }).click();
  const pick = page.getByRole('region', { name: /^Pick from/ }), done = pick.getByRole('button', { name: 'Done' });
  const units = pick.getByRole('listitem').getByRole('button'), was = [await done.boundingBox(), await units.nth(5).boundingBox()];
  for (const i of [0, 2, 3]) {
    await units.nth(i).click();
    await expect(units.nth(i)).toHaveAttribute('aria-pressed', 'true');
    expect([await done.boundingBox(), await units.nth(5).boundingBox()], `after unit ${i + 1}`).toEqual(was);
  }
  await expect(pick).toContainText(/^.*3 (of \d+ )?picked/);
  await shoot(page, 'planner-pick-units');
  await done.click();
  await expect(page.locator('[id^="member-"]:visible')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('a member’s line is ticked there, and the next thing takes its place', async ({ page }) => {
  await set(page, party(['benditz', 'fianna']));
  await page.goto(PARTY);
  const line = card(page, 'benditz').locator('[data-next-line]'), tick = line.getByRole('checkbox');
  await expect(line).toBeVisible();
  const said = await line.textContent();
  await tick.click();
  await expect(line).not.toHaveText(said!);
  expect(await page.evaluate((g) => localStorage.getItem(`village:${g}:ticks`), GAME)).toContain('recruited:units.benditz');
  // What's next is said once: a box for a last chance, or a yellow line, never both.
  expect(await page.getByRole('region', { name: 'Next up' }).filter({ visible: true }).count() + await page.locator('[data-hot]:visible').count()).toBeLessThanOrEqual(1);
});

test('the class on a card opens its steps, with a tick for reached', async ({ page }) => {
  await set(page, party(['anna']));
  await page.goto(PARTY);
  await card(page, 'anna').getByRole('button', { name: 'Pick a class for Anna' }).click();
  await picker(page).getByRole('switch').first().click();
  await card(page, 'anna').getByRole('button', { name: /^Anna’s classes/ }).click();
  const steps = page.getByRole('dialog', { name: 'Anna’s classes' });
  await steps.getByRole('checkbox', { name: /^Reached/ }).click();
  await expect(steps.getByRole('checkbox', { name: /^Reached/ })).toHaveAttribute('aria-checked', 'true');
  await shoot(page, 'planner-steps');
  // Another tier from here, and back here after.
  await steps.getByRole('button', { name: /^Pick a / }).first().click();
  await picker(page).getByRole('switch').first().click();
  await expect(steps.getByRole('checkbox', { name: /^Reached/ })).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(steps).toHaveCount(0);
});

test('put together anywhere, seen here: gear on a member’s card, others folded under the party', async ({ page }) => {
  const errors = watch(page), link = (a: string, b: string, an: string, bn: string) => (a < b ? { a, b, an, bn, run: '' } : { a: b, b: a, an: bn, bn: an, run: '' });
  await set(page, party(['anna']));
  const item = await anItem(page);
  await page.evaluate(([g, l]) => localStorage.setItem(`village:${g}:links`, JSON.stringify(l)), [GAME, [link(item.key, 'units.anna', item.name, 'Anna'), link(item.key, 'units.fianna', item.name, 'Fianna')]] as const);
  await page.goto(PARTY);
  await expect(card(page, 'anna').locator(`[data-entry="${item.key}"]`)).toBeVisible();
  const out = page.getByRole('region', { name: 'Not in your party' }).filter({ visible: true });
  await expect(out).toContainText('Not in your party · 1');
  await expect(out).toContainText('Fianna');
  await expect(out.locator('[data-entry]')).toHaveCount(0);
  await out.getByRole('button', { expanded: false }).click();
  await expect(out.locator(`[data-entry="${item.key}"]`)).toBeVisible();
  await shoot(page, 'planner-outside');
  // Held here, it comes apart like anywhere else.
  if (!phone()) {
    await card(page, 'anna').locator(`[data-entry="${item.key}"]`).click({ button: 'right' });
    await page.locator('[data-play-menu]').getByRole('button', { name: /Use with/ }).click();
    await picker(page).getByRole('region', { name: 'Together now' }).getByRole('switch', { name: /^Anna/ }).click();
    await page.keyboard.press('Escape');
    await expect(card(page, 'anna').locator(`[data-entry="${item.key}"]`)).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('Table: the same party in gems, and Reset goes back to cards', async ({ page }) => {
  const errors = watch(page);
  await set(page, party(['anna', 'fianna']));
  await page.goto(PARTY);
  await expect(card(page, 'fianna')).toBeVisible();
  await page.getByRole('button', { name: 'Table', exact: true }).filter({ visible: true }).click();
  const table = page.locator('[data-party-table]:visible');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(table.getByRole('button', { name: 'Pick a class for Fianna' })).toBeVisible();
  // No names in it: a mouse gets each on hover.
  if (!phone()) {
    await table.getByRole('button', { name: 'Pick a class for Fianna' }).hover();
    await expect(page.locator('.tip')).toContainText('Class');
    await page.mouse.move(0, 0);
  }
  await fits(page);
  await shoot(page, 'planner-table');
  await page.getByRole('button', { name: /^Reset ?: Shown as a table/ }).filter({ visible: true }).click();
  await expect(table).toHaveCount(0);
  await expect(page.locator('[data-member-card]:visible')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('Set up: today’s Planner opens ticked, and a slip is undone by ticking again', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${GAME}/workshop?page=party`);
  await page.getByRole('button', { name: /^In the app/ }).or(page.getByRole('tab', { name: /^In the app/ })).first().click();
  await expect(async () => {
    await page.getByRole('button', { name: 'Builder tools for Your party' }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const at = (id: string) => page.locator(`[data-plans-with="${id}"]`);
  const arms = at('weapons-and-magic');
  for (const id of ['units', 'classes', 'weapons-and-magic']) await expect(at(id).getByRole('checkbox').first()).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('spinbutton', { name: 'Party size' })).toHaveValue('15');
  await expect(arms.getByRole('spinbutton')).toHaveValue('3');
  await fits(page);
  await shoot(page, 'planner-setup');
  await arms.getByRole('checkbox').first().click();
  await expect(arms.getByRole('textbox')).toHaveCount(0);
  await arms.getByRole('checkbox').first().click();
  await expect(arms.getByRole('textbox', { name: 'Slot name' })).toHaveValue('Weapons and magic');
  await expect(arms.getByRole('spinbutton')).toHaveValue('3');
  expect(errors, 'console errors').toEqual([]);
});
