import { expect, test, type Page } from '@playwright/test';
import { shoot } from './helpers';

// A page that breaks (src/components/Trouble.tsx): our own words in its place, the frame around it kept, and a way on. A part of
// the page is made to fail as it starts, by taking away something of the browser's that the page uses and its frame doesn't.
const trouble = (page: Page) => page.locator('[data-trouble]:visible');

async function breakable(page: Page) {
  await page.addInitScript(() => {
    const real = window.IntersectionObserver;
    window.IntersectionObserver = class extends real {
      constructor(...a: ConstructorParameters<typeof IntersectionObserver>) {
        // Next's own, for its links, made before any page is: left alone.
        if (a[1]?.rootMargin !== '200px' && !sessionStorage.getItem('mended')) {
          sessionStorage.setItem('broke', String(Number(sessionStorage.getItem('broke')) + 1));
          throw new Error('A secret detail of what broke');
        }
        super(...a);
      }
    };
  });
}
const mend = (page: Page) => page.evaluate(() => sessionStorage.setItem('mended', '1'));

async function saysSo(page: Page) {
  await expect(trouble(page).getByRole('heading', { name: "That didn't load" })).toBeVisible();
  await expect(trouble(page)).not.toContainText('secret');
  await expect(page.locator('.top-bar:visible'), 'one header, still there').toHaveCount(1);
}

test('a game’s Page that breaks keeps its frame and skin, and Try again brings it back', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify('pixel')));
  await breakable(page);
  await page.goto('/g/fortunes-weave/items');
  await saysSo(page);
  await expect(page.locator('[data-skin="pixel"] [data-trouble]')).toBeVisible();
  await expect(page.locator('a[href="/g/fortunes-weave/units"]:visible').first(), 'the other Pages are a tap away').toBeVisible();
  await expect(trouble(page).getByRole('link', { name: "Back to Fortune's Weave" })).toHaveAttribute('href', '/g/fortunes-weave');
  await shoot(page, 'trouble-game');
  // Still broken: it says so again, and the second press loads the page anew.
  // The first press has to have failed before it's mended, or it's the one that brings the page back.
  const tries = () => page.evaluate(() => Number(sessionStorage.getItem('broke')));
  const before = await tries();
  await trouble(page).getByRole('button', { name: 'Try again' }).click();
  await expect.poll(tries, 'tried, and broke again').toBeGreaterThan(before);
  await saysSo(page);
  await mend(page);
  await trouble(page).getByRole('button', { name: 'Try again' }).click();
  await expect(trouble(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Items' }).first()).toBeVisible();
});

test('the front page that breaks has a header and no way back to itself', async ({ page }) => {
  await breakable(page);
  await page.goto('/');
  await saysSo(page);
  await shoot(page, 'trouble-site');
  await mend(page);
  await trouble(page).getByRole('button', { name: 'Try again' }).click();
  await expect(trouble(page)).toHaveCount(0);
  await expect(page.locator('a[href="/g/fortunes-weave"]:visible').first()).toBeVisible();
});

test('a forum that breaks keeps the game’s header', async ({ page }) => {
  await breakable(page);
  await page.goto('/g/fortunes-weave/forum');
  await saysSo(page);
  await expect(page.locator('[data-forum-shell] [data-trouble]')).toBeVisible();
  await shoot(page, 'trouble-forum');
});
