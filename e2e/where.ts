import { expect, type Page } from '@playwright/test';

// The header (docs/forums.md, "On every page"), as the specs use it: the path, its arrows, and the Look in the Home button's menu.
export const header = (page: Page) => page.locator('.top-bar').locator('visible=true');
export const backTo = (page: Page) => header(page).locator('button.ch-back');
export const aheadTo = (page: Page) => header(page).locator('button.ch-ahead');

/** Every part of the path, those folded into "…" too (a phone folds the middle). */
export const wherePath = async (page: Page, parts: string[]) =>
  expect.poll(() => header(page).locator('.bar-path').evaluate((ol) => [...ol.querySelectorAll('.bar-root a, .game-name, .bar-mid a, .bar-end a')].map((e) => e.textContent)).catch(() => null)).toEqual(parts);

/** Follows a part of the path: from the row where it shows, else from the whole path "…" opens. */
export async function follow(page: Page, name: string) {
  const inRow = header(page).locator('.bar-path').getByRole('link', { name, exact: true });
  const all = page.getByRole('group', { name: 'Full path' });
  // A path still arriving may fold just as it's tapped.
  await expect(async () => {
    if (await inRow.isVisible()) return inRow.click({ timeout: 1000 });
    if (!(await all.isVisible())) await header(page).getByRole('button', { name: 'Show the full path' }).click({ timeout: 1000 });
    await all.getByRole('link', { name, exact: true }).click({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
}

/** From a chat up to its forum: the forum's name opens the list of forums, that one first (Build 62). On a phone the chat's title has that room, so the name is in "…". */
export async function toForum(page: Page) {
  const list = page.getByRole('dialog', { name: 'Switch forums' }), all = page.getByRole('group', { name: 'Full path' }), name = header(page).locator('.bar-game button');
  await expect(async () => {
    if (!(await name.isVisible()) && !(await list.isVisible())) {
      if (!(await all.isVisible())) await header(page).getByRole('button', { name: 'Show the full path' }).click({ timeout: 1000 });
      return all.getByRole('link').nth(1).click({ timeout: 1000 });
    }
    if (!(await list.isVisible())) await name.click({ timeout: 1000 });
    await list.getByRole('link').first().click({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
}

/** The Look, in the Home button's menu (on a computer, the menu of "App home"). A tap before the page has started up does nothing. */
export async function openLook(page: Page) {
  const menu = page.getByRole('menu', { name: 'Home button menu' }), home = page.locator('[data-home-stick], aside a:has-text("App home")').locator('visible=true').first();
  await expect(async () => {
    if (!(await menu.isVisible())) await home.click({ button: 'right', timeout: 1000 });
    await menu.getByRole('button', { name: /^Look:/ }).click({ timeout: 1000 });
    await expect(menu.getByRole('button', { name: /^Clean/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
  return menu;
}
