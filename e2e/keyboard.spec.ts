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
