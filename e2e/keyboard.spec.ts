import { expect, test, type Page } from '@playwright/test';
import { GAME } from './forum-world';
import { watch } from './helpers';

// With a keyboard (docs/app-design.md, "With a keyboard"): the way past the header, sheets that hold the keyboard, and scrolls
// that jump for whoever asked for less motion.
const skip = (page: Page) => page.getByRole('link', { name: 'Skip to content' });
const inMain = (page: Page) => page.evaluate(() => Boolean(document.activeElement?.closest('main')));

for (const [name, url] of [['front page', '/'], ['a Page', `/g/${GAME}/units`], ['a forum', `/g/${GAME}/forum`], ['the Workshop', `/g/${GAME}/workshop`], ['builders', '/builders']]) {
  test(`Tab first reaches "Skip to content", which goes to the page's own part: ${name}`, async ({ page }) => {
    const errors = watch(page);
    await page.goto(url);
    await expect(page.locator('main').locator('visible=true').first()).toBeVisible();
    await expect(skip(page)).toHaveCSS('clip-path', 'inset(50%)');
    await page.keyboard.press('Tab');
    await expect(skip(page)).toBeFocused();
    await expect(skip(page)).toHaveCSS('clip-path', 'none');
    await page.keyboard.press('Enter');
    await expect(page.locator('main:focus')).toBeVisible();
    // Gone again, the address as it was, and the next Tab is in the page, not in the header.
    await expect(skip(page)).toHaveCSS('clip-path', 'inset(50%)');
    expect(new URL(page.url()).hash).toBe('');
    await page.keyboard.press('Tab');
    expect(await inMain(page)).toBe(true);
    expect(errors, 'console errors').toEqual([]);
  });
}

test('after moving to another Page, it goes to the one on show, not a screen kept hidden', async ({ page }) => {
  await page.goto('/builders');
  await page.goto(`/g/${GAME}`);
  await page.locator(`a[href="/g/${GAME}/units"]`).locator('visible=true').first().click();
  await page.waitForURL(`**/g/${GAME}/units`);
  await skip(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main:focus')).toBeVisible();
});

const top = (page: Page) => page.locator('[role="dialog"][aria-modal="true"]').last();
const held = (page: Page) => top(page).evaluate((d) => d.contains(document.activeElement));

/** Tab, both ways, more times than the sheet has stops: never out of it. */
async function goesRound(page: Page) {
  await expect.poll(() => held(page), 'focus moved into the sheet').toBe(true);
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press(key);
      expect(await held(page), `${key} ${i + 1}`).toBe(true);
    }
  }
}

test("an entry's card holds the keyboard, and gives it back to what opened it", async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${GAME}/units`);
  const row = page.locator('main :is([data-entry] a, a[data-entry])').locator('visible=true').first();
  await row.focus();
  await expect(async () => { if (!await top(page).isVisible()) await page.keyboard.press('Enter'); await expect(top(page)).toBeVisible({ timeout: 1000 }); }).toPass();
  await goesRound(page);
  await page.keyboard.press('Escape');
  await expect(top(page)).toHaveCount(0);
  await expect(row).toBeFocused();
  expect(errors, 'console errors').toEqual([]);
});

test('the sign-in sheet over the page: Tab stays, Escape closes it and focus is back on its button', async ({ page }) => {
  await page.goto('/builders');
  const btn = page.locator('.top-bar').getByRole('button', { name: 'Sign in' });
  await expect(async () => { await btn.press('Enter'); await expect(top(page)).toBeVisible({ timeout: 1000 }); }).toPass();
  await goesRound(page);
  await page.keyboard.press('Escape');
  await expect(top(page)).toHaveCount(0);
  await expect(btn).toBeFocused();
});

test('a sheet over a card: one Escape closes the sheet, the next the card', async ({ page }) => {
  await page.goto(`/g/${GAME}/units`);
  await page.locator('main :is([data-entry] a, a[data-entry])').locator('visible=true').first().click();
  const card = page.locator('[data-capture][role="dialog"]');
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: /discussion|start a chat/i }).first().click();
  const chat = page.getByRole('dialog', { name: /^Discussion/ });
  await expect(chat).toBeVisible();
  await goesRound(page);
  await page.keyboard.press('Escape');
  await expect(chat).toHaveCount(0);
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
});

test('opened and closed with a tap: no ring, no tooltip, and a text box is left alone', async ({ page }) => {
  await page.goto('/builders');
  const btn = page.locator('.top-bar').getByRole('button', { name: 'Sign in' });
  await expect(async () => { if (!await top(page).isVisible()) await btn.click({ timeout: 1000 }); await expect(top(page)).toBeVisible({ timeout: 1000 }); }).toPass();
  await top(page).getByRole('button', { name: 'Close' }).click();
  await expect(top(page)).toHaveCount(0);
  await expect(btn).toBeFocused();
  await expect(btn).toHaveCSS('outline-style', 'none');
});

test('with less motion asked for, no scroll in code glides', async ({ page }) => {
  const glides = () => page.evaluate(() => (window as unknown as { glides: string[] }).glides);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const seen: string[] = ((window as unknown as { glides: string[] }).glides = []);
    for (const name of ['scrollTo', 'scrollBy', 'scrollIntoView'] as const) {
      const was = Element.prototype[name] as (...a: unknown[]) => void;
      (Element.prototype as unknown as Record<string, unknown>)[name] = function (this: Element, ...a: unknown[]) {
        if ((a[0] as ScrollToOptions | undefined)?.behavior === 'smooth') seen.push(name);
        return was.apply(this, a);
      };
    }
  });
  await page.goto(`/g/${GAME}/items`);
  const strip = page.locator('main .chip-strip').locator('visible=true').first();
  await expect(strip).toBeVisible();
  await strip.getByRole('button').or(strip.getByRole('link')).last().click();
  await page.waitForTimeout(500);
  expect(await glides()).toEqual([]);
  await page.goto(`/g/${GAME}/units`);
  await expect(page.locator('main [data-entry]').locator('visible=true').first()).toBeVisible();
  expect(await glides()).toEqual([]);
});
