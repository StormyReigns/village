import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import { fakeSignIn, shoot, supabaseUrl, watch } from './helpers';

// Deleting a Block (docs/workshop.md, "Deleting a Block"): always a suggestion, with a reason. The database's part:
// supabase/tests/delete-blocks-check.mjs, and scripts/check-delete-block.mjs with real accounts.
test.beforeEach(async ({ page }) => { if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 }); });

async function openDelete(page: Page, at: string, title: string) {
  await page.goto(`/g/fortunes-weave/workshop?page=${at}`);
  await page.getByRole('button', { name: /^In the app/ }).or(page.getByRole('tab', { name: /^In the app/ })).first().click();
  const tools = page.getByRole('button', { name: `Builder tools for ${title}`, exact: true });
  await tools.scrollIntoViewIfNeeded();
  // The menu closes when the page moves, so a click while it's still settling is tried again.
  const del = page.getByRole('menuitem', { name: /^Delete/ });
  await expect(async () => { if (!(await del.isVisible())) await tools.click(); await expect(del).toBeVisible({ timeout: 1000 }); }).toPass();
  await del.click();
  return page.getByRole('dialog', { name: `Delete ${title}` });
}

test('a builder suggests deleting a Block, saying why', async ({ page }) => {
  const errors = watch(page), sent: Record<string, unknown>[] = [];
  await page.route(`${supabaseUrl()}/rest/v1/drafts*`, async (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ json: [] });
    sent.push(r.request().postDataJSON());
    return r.fulfill({ status: 201, json: { id: randomUUID() } });
  });
  await page.route(`${supabaseUrl()}/rest/v1/draft_credits*`, (r) => r.fulfill({ status: 201, body: '' }));
  await fakeSignIn(page, 30);
  const ask = await openDelete(page, 'party', 'Your party');
  await expect(ask).toContainText('Their parties are kept');
  await ask.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(ask.getByRole('status')).toHaveText(/Say why/);
  await ask.getByLabel('Why should it go?').fill('Added twice by mistake');
  await shoot(page, 'delete-block-ask');
  await ask.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect([sent[0]].flat()[0]).toMatchObject({ action: 'remove_block', block_key: 'your-party', title: 'Delete Your party', source: 'Added twice by mistake' });
  expect(errors).toEqual([]);
});

test('a Block a Tier list or Planner works from says what has to go first', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  const ask = await openDelete(page, 'units', 'Units');
  await expect(ask).toContainText(/works from this Block, so .+ has to go first/);
  await expect(ask.getByRole('button', { name: 'Send' })).toHaveCount(0);
  expect(errors).toEqual([]);
});
