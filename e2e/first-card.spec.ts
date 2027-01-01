import { test, expect, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { shoot, watch } from './helpers';

// An entry's own address opens its card over its Page, and closing it leaves you at its row; and a card says once what holding its picture
// is for (Build 85: docs/blocks/README.md, "An entry's own address", and docs/blocks/my-play.md, "The hint").
const FW = '/g/fortunes-weave';
const card = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const hints = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('village:hints') ?? '{}'));
const phone = () => test.info().project.name === 'phone';
const calm = { 'my-play': { shown: 2, done: true }, 'entry-chat': { shown: 2, done: true }, 'chat-bubble': { shown: 1, done: true } };
const keep = (page: Page, more: object) => page.addInitScript((h) => { if (!localStorage.getItem('village:hints')) localStorage.setItem('village:hints', JSON.stringify(h)); }, { ...calm, ...more });

for (const [path, name, key] of [['units/benditz', 'Benditz', 'units.benditz'], ['items/silver-shield', 'Silver Shield', '.silver-shield'], ['classes/gladiator', 'Gladiator', 'classes.gladiator']]) {
  test(`a link to ${name} opens the card over its Page, and closing it is at its row`, async ({ page }) => {
    const errors = watch(page);
    await keep(page, {});
    await page.goto(`${FW}/${path}`);
    await expect(card(page, name)).toBeVisible();
    await expect(page.getByText('This is Village, a fan-made')).toHaveCount(0);
    await shoot(page, `first-card-${name.toLowerCase().replace(' ', '-')}`);
    await card(page, name).getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(new URL(page.url()).search).toBe('');
    const row = page.locator(`main [data-entry$="${key}"]:visible`).first();
    await expect(row).toBeInViewport({ ratio: 1 });
    await expect(row).toHaveAttribute('data-found', '');
    await expect(page.getByText('This is Village, a fan-made')).toHaveCount(1);
    await shoot(page, `first-card-closed-${name.toLowerCase().replace(' ', '-')}`);
    expect(errors).toEqual([]);
  });
}

test('a row tapped and closed leaves the list where it was', async ({ page }) => {
  await keep(page, {});
  await page.goto(`${FW}/units`);
  const row = page.locator('[data-entry="units.hong-hua"]:visible').first();
  await row.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await row.locator('a').first().click();
  await expect(card(page, 'Hong Hua')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(Math.abs(await page.evaluate(() => scrollY) - y)).toBeLessThan(3);
  await expect(row).not.toHaveAttribute('data-found', '');
});

test('a card says once what holding its picture is for, and a mark ends it', async ({ page }) => {
  test.skip(!phone(), 'a finger');
  await keep(page, { 'my-play': { shown: 2, done: false } });
  await page.goto(`${FW}/items/silver-shield`);
  const icon = card(page, 'Silver Shield').locator('[data-card-icon]'), words = icon.locator('[data-play-peek]');
  await expect(words).toHaveText('Hold to say you have it');
  await expect(icon).toHaveAttribute('data-pressing', '');
  await page.waitForTimeout(600);
  await expect(words).toBeInViewport({ ratio: 1 });
  await shoot(page, 'first-card-hint');
  await expect(words).toHaveCount(0);
  expect((await hints(page))['my-play-card'].shown).toBe(1);
  await icon.click();
  await expect.poll(async () => (await hints(page))['my-play'].done).toBe(true);
  await page.goto(`${FW}/items/silver-shield`);
  await expect(card(page, 'Silver Shield')).toBeVisible();
  await page.waitForTimeout(3500);
  expect((await hints(page))['my-play-card'].shown).toBe(1);
});

test('it stops after two cards, and a list under an open card keeps its own', async ({ page }) => {
  test.skip(!phone(), 'a finger');
  await keep(page, { 'my-play': { shown: 0, done: false }, 'my-play-card': { shown: 1, done: false } });
  await page.goto(`${FW}/items/silver-shield`);
  await expect.poll(async () => (await hints(page))['my-play-card'].shown).toBe(2);
  await card(page, 'Silver Shield').getByRole('button', { name: 'Next' }).click();
  await page.waitForTimeout(4500);
  expect(await hints(page)).toMatchObject({ 'my-play': { shown: 0 }, 'my-play-card': { shown: 2 } });
});

test('a small cast, one profile at a time: a link opens the card, and closing it stays on them', async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
  const errors = watch(page);
  await keep(page, {});
  await page.goto(`/g/${CAST}/cast/cast.wick`);
  const wick = card(page, 'Wick');
  await expect(wick).toBeVisible();
  // Under it only a picture of the profile: one chat, one pencil.
  await expect(page.locator('#cast').getByRole('link', { name: 'Fix', exact: true })).toHaveCount(0);
  await wick.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const profile = page.locator('#cast [data-capture][data-entry]');
  await expect(profile.getByRole('heading', { level: 2 }).first()).toHaveText(/Wick/);
  await expect(profile).toHaveAttribute('data-found', '');
  await expect(page.locator('#cast [aria-current="true"]')).toContainText('Wick');
  // The strip and the arrows are the page's own, with no card over it.
  await profile.getByRole('button', { name: /^(On|Back) to / }).first().click();
  await expect(profile.getByRole('heading', { level: 2 }).first()).not.toHaveText(/Wick/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a guide is still read in the page', async ({ page }) => {
  await keep(page, {});
  await page.goto(`${FW}/guides/how-to.recruit-a-unit`);
  await expect(page.locator('#how-to').getByRole('heading', { name: 'Recruitment' }).first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('This is Village, a fan-made')).toBeVisible();
});

test('a shared address with a card on top of another has them in that order', async ({ page }) => {
  await keep(page, {});
  await page.goto(`${FW}/items/silver-shield?peek=units/units.alexandra`);
  await expect(card(page, 'Silver Shield')).toBeAttached();
  await card(page, 'Alexandra').getByRole('button', { name: 'Close', exact: true }).click();
  await expect(card(page, 'Alexandra')).toHaveCount(0);
  await card(page, 'Silver Shield').getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
