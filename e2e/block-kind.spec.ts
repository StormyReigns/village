import { test, expect } from '@playwright/test';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// What kind of Block each one is, readable without a tap (docs/workshop.md, "A Block's kind"). Every kind's word: block-types.test.ts.
test.beforeEach(async ({ page }) => { if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 }); });

for (const [at, title, kind] of [['units', 'Units', 'Characters'], ['party', 'Your party', 'Planner'], ['items', 'Items', 'Items']]) {
  test(`the Workshop says ${title} is ${kind}, on the Block and in its Set up`, async ({ page }) => {
    const errors = watch(page);
    await fakeSignIn(page, 30);
    await page.goto(`/g/fortunes-weave/workshop?page=${at}`);
    await page.getByRole('button', { name: /^In the app/ }).or(page.getByRole('tab', { name: /^In the app/ })).first().click();
    const tools = page.getByRole('button', { name: `Builder tools for ${title}`, exact: true });
    await tools.scrollIntoViewIfNeeded();
    const badge = page.locator('section', { has: tools }).last().locator('[data-block-kind]');
    await expect(badge).toHaveText(kind);
    // Whole, inside the screen, and clear of the row's buttons.
    const [box, wrench] = [(await badge.boundingBox())!, (await tools.boundingBox())!];
    expect(box.x + box.width).toBeLessThanOrEqual(wrench.x);
    await shoot(page, `block-kind-${at}`);
    const setUp = page.getByRole('menuitem', { name: /^Set up/ });
    // The menu closes when the page moves, so a click while it's still settling is tried again.
    await expect(async () => { if (!(await setUp.isVisible())) await tools.click(); await expect(setUp).toBeVisible({ timeout: 1000 }); }).toPass();
    await setUp.click();
    await expect(page.getByRole('dialog', { name: `Set up ${title}` }).locator('[data-block-kind]').first()).toHaveText(kind);
    // On a phone the bar has no room for "Set up" as well: the Block's name shows, whole.
    const name = page.getByRole('dialog', { name: `Set up ${title}` }).getByRole('heading', { name: `Set up ${title}`, exact: true });
    await expect(name).toBeVisible();
    if (test.info().project.name === 'phone') {
      expect((await name.getByText('Set up', { exact: true }).boundingBox())!.width).toBeLessThanOrEqual(1);
      expect(await name.evaluate((el) => el.scrollWidth - el.clientWidth + Math.max(0, el.scrollHeight - el.clientHeight - 2))).toBeLessThanOrEqual(0);
    }
    await shoot(page, `block-kind-${at}-set-up`);
    expect(errors).toEqual([]);
  });
}

test("a moderator's Set up on a narrow phone shows a long name whole, beside Save", async ({ page }) => {
  test.skip(test.info().project.name !== 'phone', 'a phone’s bar');
  await page.setViewportSize({ width: 360, height: 740 });
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => json(r, [{ game_id: null, appointed_at: new Date().toISOString() }]));
  await page.goto('/g/fortunes-weave/workshop?page=items');
  await page.getByRole('button', { name: /^In the app/ }).or(page.getByRole('tab', { name: /^In the app/ })).first().click();
  const tools = page.getByRole('button', { name: 'Builder tools for Weapons and magic', exact: true }), setUp = page.getByRole('menuitem', { name: /^Set up/ });
  await tools.scrollIntoViewIfNeeded();
  await expect(async () => { if (!(await setUp.isVisible())) await tools.click(); await expect(setUp).toBeVisible({ timeout: 1000 }); }).toPass();
  await setUp.click();
  await expect(page.getByRole('button', { name: 'Save setup', exact: true })).toBeVisible();
  const name = page.getByRole('heading', { name: 'Set up Weapons and magic', exact: true });
  await expect.poll(() => name.evaluate((el) => [el.scrollWidth - el.clientWidth, Math.max(0, el.scrollHeight - el.clientHeight - 2)])).toEqual([0, 0]);
  await shoot(page, 'set-up-long-name-360');
});
