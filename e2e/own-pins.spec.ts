import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import { BARE, MAPPED, OVER } from '../scripts/test-mymap.mjs';
import { shoot, watch } from './helpers';
import { at, card, elsewhere, fits, map, picker, pin, pins, press, saved, signIn, wide } from './map-pins';

// Your own pins over the community's map (Build 57, docs/blocks/world.md, "Your pins"), on a made-up game with My map off, whose
// community map has a picture. The database's rules: supabase/tests/my-map-check.mjs, and scripts/check-my-map.mjs with real accounts.
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (!wide()) await page.setViewportSize({ width: 390, height: 844 }); });

const mine = (page: Page) => page.locator('[data-my-pins]:visible');
const start = (page: Page) => mine(page).getByRole('button', { name: 'Add my own pin' });
async function open(page: Page) {
  await page.goto(`/g/${OVER}/world`);
  await expect(pin(page, 'Harbor')).toBeVisible();
  await map(page).scrollIntoViewIfNeeded();
}
/** "Add my own pin", then a tap at a share of the map. */
async function place(page: Page, x: number, y: number) {
  await expect(async () => { if (await page.locator('[data-placing]').count() === 0) await start(page).click({ timeout: 1000 }); await expect(page.locator('[data-placing]')).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 15_000 });
  // In the middle of the screen, clear of the header and the Page's pinned chips (Build 63).
  await map(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const f = (await map(page).boundingBox())!;
  await page.mouse.click(f.x + f.width * x, f.y + f.height * y);
  await expect(picker(page)).toBeVisible();
}
async function note(page: Page, x: number, y: number, words: string) {
  await place(page, x, y);
  await picker(page).getByRole('textbox', { name: 'Write a note' }).fill(words);
  await picker(page).getByRole('button', { name: 'Pin it' }).click();
  await expect(picker(page)).toHaveCount(0);
  await expect(pin(page, words)).toBeVisible();
}
async function thing(page: Page, x: number, y: number, list: string, name: string) {
  await place(page, x, y);
  await picker(page).getByRole('group', { name: 'Look in' }).getByRole('button', { name: list }).click();
  await picker(page).getByRole('group', { name: 'Pin this' }).getByRole('button', { name, exact: true }).click();
  await expect(pin(page, name)).toBeVisible();
}
const done = (page: Page) => page.getByRole('button', { name: 'Done with this pin' }).click();

test('until there is a pin of your own, the community map only gains a button', async ({ page }) => {
  const errors = watch(page), asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/map-things/')) asked.push(r.url()); });
  await open(page);
  await expect(page.getByRole('group', { name: 'Whose map' })).toHaveCount(0);
  await expect(map(page).locator('img')).toHaveCSS('opacity', '1');
  await expect(pins(page)).toHaveCount(0);
  await expect(mine(page).getByRole('button')).toHaveCount(1);
  await expect(mine(page).getByText('Only you will see it.')).toBeVisible();
  // Under the row of places, which stays right under the map (Build 80).
  const row = (await page.locator('[data-place-cards]:visible').boundingBox())!;
  expect(row.y).toBeGreaterThanOrEqual((await map(page).boundingBox())!.y + (await map(page).boundingBox())!.height);
  expect((await start(page).boundingBox())!.y).toBeGreaterThanOrEqual(row.y + row.height - 1);
  // A place still opens its card.
  await expect(async () => { await pin(page, 'Harbor').click({ timeout: 1000 }); await expect(card(page)).toHaveCount(1, { timeout: 2000 }); }).toPass({ timeout: 15_000 });
  await card(page).getByRole('button', { name: 'Close' }).click();
  await expect(card(page)).toHaveCount(0);
  await shoot(page, 'own-pins-none');
  expect(asked).toEqual([]);
  // Changed your mind: the button again, or Escape.
  await start(page).click();
  await expect(page.locator('[data-placing]')).toBeVisible();
  await page.getByRole('button', { name: 'Stop adding a pin' }).click();
  await expect(page.locator('[data-placing]')).toHaveCount(0);
  await start(page).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-placing]')).toHaveCount(0);
  await fits(page);
  // Games with My map on, with a picture or without, have that instead.
  for (const g of [MAPPED, BARE]) {
    await page.goto(`/g/${g}/world`);
    await expect(page.getByRole('group', { name: 'Whose map' })).toBeVisible();
    await expect(page.locator('[data-my-pins]')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('a note and an entry go over the community map: read, changed, moved, removed, and there next time', async ({ page }) => {
  const errors = watch(page);
  await signIn(page, randomUUID());
  await open(page);
  await place(page, 0.45, 0.75);
  await page.waitForTimeout(400);
  await shoot(page, 'own-pins-picker');
  await picker(page).getByRole('button', { name: 'Close' }).click();
  await note(page, 0.45, 0.75, 'Locked door, come back with the key');
  // The pin low on the map isn't under its own bar.
  const [bar, low] = [(await page.locator('[data-pin-bar]').boundingBox())!, await at(page, pin(page, 'Locked door, come back with the key'))];
  expect(low.py < bar.y || low.py > bar.y + bar.height).toBe(true);
  await shoot(page, 'own-pins-note');
  // Its words are changed where they're read. Emptied, it keeps them.
  const words = page.getByRole('textbox', { name: 'Your note' });
  await words.fill('Locked  door');
  await page.keyboard.press('Enter');
  await expect(pin(page, 'Locked door')).toBeVisible();
  await words.fill('');
  await page.keyboard.press('Enter');
  await expect(words).toHaveValue('Locked door');
  await done(page);

  await thing(page, 0.8, 0.25, 'Habitats', 'Campfire');
  await page.getByRole('textbox', { name: 'Label for Campfire' }).first().fill('Farm here');
  await page.keyboard.press('Enter');
  await expect(pin(page, 'Farm here')).toBeVisible();
  await done(page);
  await saved(page);
  await expect(pins(page)).toHaveCount(2);
  // The community's own pins are still there, and don't move.
  await expect(pin(page, 'Harbor')).toBeVisible();
  await expect(pin(page, 'Harbor')).not.toHaveAttribute('data-pin-moves');
  await shoot(page, 'own-pins-two');

  // Dragged, it stays where it was let go, and the page stays still.
  const from = await at(page, pin(page, 'Locked door')), top = await page.evaluate(() => scrollY);
  await press(page, from, { x: -45, y: -35 });
  const to = await at(page, pin(page, 'Locked door'));
  expect(Math.abs(to.x - from.x + 45)).toBeLessThan(3);
  expect(Math.abs(to.y - from.y + 35)).toBeLessThan(3);
  expect(await page.evaluate(() => scrollY)).toBe(top);
  await done(page);
  // A tap opens the entry's card; a tap on a note, its words; a tap on a place, the place.
  await pin(page, 'Farm here').click();
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('Campfire');
  await card(page).getByRole('button', { name: 'Close' }).click();
  await expect(card(page)).toHaveCount(0);
  await pin(page, 'Locked door').click();
  await expect(words).toBeVisible();
  await pin(page, 'Harbor').click();
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('Harbor');
  await card(page).getByRole('button', { name: 'Close' }).click();
  await expect(words).toHaveCount(0);

  // Held, it's removed, and can be put back.
  await press(page, await at(page, pin(page, 'Locked door')), null, 700);
  await expect(pins(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(pins(page)).toHaveCount(2);
  await done(page);
  await saved(page);
  // From the account, on a device without a copy.
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes(':my-map:')) localStorage.removeItem(k); });
  await open(page);
  await expect(pins(page)).toHaveCount(2);
  await expect(pin(page, 'Farm here')).toBeVisible();
  // Listed and hidden, which is said, and the next visit shows them again.
  await mine(page).getByRole('button', { name: /My pins · 2/ }).click();
  await expect(mine(page).getByRole('list', { name: 'Your pins' }).getByRole('listitem')).toHaveCount(2);
  await shoot(page, 'own-pins-list');
  await mine(page).getByRole('button', { name: 'Hide them' }).click();
  await expect(pins(page)).toHaveCount(0);
  await expect(pin(page, 'Harbor')).toBeVisible();
  await expect(mine(page).getByText('My pins hidden').first()).toBeVisible();
  await mine(page).getByRole('button', { name: /^Reset/ }).click();
  await expect(pins(page)).toHaveCount(2);
  await fits(page);
  expect(errors).toEqual([]);
});

test('in full screen too, by its own tool', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await expect(async () => { if (await page.getByRole('button', { name: 'Full screen', exact: true }).count() === 0) await page.getByRole('button', { name: 'Zoom and full screen' }).click({ timeout: 1000 }); await page.getByRole('button', { name: 'Full screen', exact: true }).click({ timeout: 1000 }); await expect(page.getByRole('button', { name: 'Close full screen' })).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 15_000 });
  await map(page).getByRole('button', { name: 'Add my own pin' }).click();
  await expect(page.locator('[data-placing]')).toBeVisible();
  const f = (await map(page).locator('img').boundingBox())!;
  await page.mouse.click(f.x + f.width * 0.5, f.y + f.height * 0.5);
  await picker(page).getByRole('textbox', { name: 'Write a note' }).fill('Good fishing');
  await page.keyboard.press('Enter');
  await expect(pin(page, 'Good fishing')).toBeVisible();
  await shoot(page, 'own-pins-full');
  await page.getByRole('button', { name: 'Close full screen' }).click();
  await expect(pin(page, 'Good fishing')).toBeVisible();
  await expect(page.getByText('Kept on this device. Sign in to keep them in your account.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('private until shared; a link shows the entries on the full map, never the notes', async ({ page, browser }) => {
  const errors = watch(page);
  await signIn(page, randomUUID());
  await open(page);
  await note(page, 0.45, 0.75, 'Secret stash');
  await done(page);
  await mine(page).getByRole('button', { name: /My pins · 1/ }).click();
  await expect(mine(page).getByRole('button', { name: 'Share', exact: true })).toBeDisabled();
  await expect(mine(page).getByText('Notes aren’t shared, so there’s nothing to share yet.')).toBeVisible();
  await thing(page, 0.8, 0.25, 'Habitats', 'Windmill');
  await done(page);
  await saved(page);
  const sent = page.waitForResponse((r) => r.url().includes('/rpc/share_my_map'));
  await mine(page).getByRole('button', { name: 'Share', exact: true }).click();
  const id = await (await sent).json();
  await expect(page.locator('[data-shared]')).toContainText('Notes and labels stay yours');
  const link = `/g/${OVER}/my-map/${id}`;
  for (const who of [undefined, randomUUID()]) {
    const other = await elsewhere(browser, who), wrong = watch(other);
    await other.goto(link);
    await expect(pin(other, 'Windmill')).toBeVisible();
    await expect(map(other).locator('img')).toHaveCSS('opacity', '1');
    expect(await other.content()).not.toContain('Secret stash');
    await expect(pins(other)).toHaveCount(0);
    await expect(other.getByRole('button', { name: 'Add my own pin' })).toHaveCount(0);
    await expect(other.getByRole('link', { name: 'Add your own pins' })).toHaveAttribute('href', `/g/${OVER}/world`);
    await fits(other);
    await shoot(other, `own-pins-visitor-${who ? 'signed-in' : 'signed-out'}`);
    // Their own visit to the map has nothing of it.
    await open(other);
    await expect(pins(other)).toHaveCount(0);
    expect(wrong).toEqual([]);
    await other.context().close();
  }
  await page.getByRole('button', { name: 'Make it private' }).click();
  await expect(page.locator('[data-shared]')).toHaveCount(0);
  const after = await elsewhere(browser);
  await after.goto(link);
  await expect(after.getByRole('heading', { name: 'This map isn\'t shared' })).toBeVisible();
  await after.context().close();
  expect(errors).toEqual([]);
});

test('pins on a map that is gone never stop the rest from saving', async ({ page }) => {
  const kept = { map: { pins: [{ x: 5, y: 5, note: 'Old', on: 'gone-map' }] }, at: Date.now(), dirty: true };
  const me = randomUUID();
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [`village:${OVER}:my-map:${me}`, JSON.stringify(kept)] as const);
  await signIn(page, me);
  await open(page);
  await note(page, 0.5, 0.5, 'Still saves');
  await done(page);
  await saved(page);
  await expect(pins(page)).toHaveCount(1);
  // Still on this device, in case the map comes back.
  expect(await page.evaluate((k) => localStorage.getItem(k), `village:${OVER}:my-map:${me}`)).toContain('gone-map');
});
