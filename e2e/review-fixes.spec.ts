import { expect, test, type Page } from '@playwright/test';
import { asksItself, fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 63b: the small fixes from the brand and ease-of-use review. Words, labels and a few layout repairs.
const FW = '/g/fortunes-weave';
const phone = () => test.info().project.name === 'phone';
const WHAT = 'Companion guides for your games, written and checked by players';
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'nothing wider than the screen').toBeLessThanOrEqual(0);

test.beforeEach(async ({ page }) => { if (phone()) await page.setViewportSize({ width: 375, height: 812 }); });

test('the front page says what Village is to a visitor, above the games', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const line = page.getByText(WHAT);
  await expect(line).toBeVisible();
  // Still there once the page knows nobody is signed in.
  await expect(page.locator('[data-what-line="out"]')).toBeVisible();
  const games = (await page.locator('[data-game-tile]').first().boundingBox())!, feed = (await page.getByRole('heading', { name: "What's happening" }).boundingBox())!;
  expect((await line.boundingBox())!.y).toBeLessThan(games.y);
  expect(games.y).toBeLessThan(feed.y);
  await fits(page);
  await shoot(page, 'review-front');
  expect(errors).toEqual([]);
});

test('signed in, the front page doesn’t say it, not even for a moment on a device that knows you', async ({ page }) => {
  await fakeSignIn(page, 30);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign in' })).toHaveCount(0);
  await expect(page.locator('[data-game-tile]').first()).toBeVisible();
  await expect(page.getByText(WHAT)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Boolean(localStorage.getItem('village:me')))).toBe(true);
  await page.addInitScript(() => {
    const look = () => { const el = document.querySelector('[data-what-line]'); if (el?.getClientRects().length) (window as unknown as { flashed?: boolean }).flashed = true; requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  await page.reload();
  await expect(page.getByText(WHAT)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { flashed?: boolean }).flashed ?? false)).toBe(false);
});

test('a moderator seeing the site as a visitor is told what Village is, at once', async ({ page }) => {
  await fakeSignIn(page, 30);
  const me = { id: '99999999-9999-4999-8999-999999999999', username: 'admin', display_name: 'Admin', is_founder: true };
  await page.route(`${supabaseUrl()}/rest/v1/profiles*`, (r) => json(r, r.request().headers().accept?.includes('vnd.pgrst.object') ? me : [me]));
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('village:me') ?? 'null')?.isFounder)).toBe(true);
  await expect(page.getByText(WHAT)).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('village:view-as', 'visitor'));
  // Before the site's code runs: as the page's own HTML and its first script leave it.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    (window as unknown as { first?: number }).first = document.querySelector('[data-what-line]')?.getClientRects().length ?? 0;
  }));
  await page.reload();
  await expect(page.locator('[data-what-line="out"]')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { first?: number }).first)).toBeGreaterThan(0);
});

test('Founding Builder is spelled out where there’s room', async ({ page }) => {
  await page.goto(`${FW}/credits`);
  await expect(page.getByText(/^Founding Builder #1$/).locator('visible=true').first()).toBeVisible();
  await expect(page.getByText(/^FB #/).locator('visible=true')).toHaveCount(0);
  await fits(page);
  // One builder at a Block's foot: room on a phone too.
  await page.goto(`${FW}/world`);
  await expect(page.locator('#dungeons-and-places [data-block-credits]').getByText('Founding Builder #1')).toBeVisible();
});

for (const width of [320, 375]) {
  test(`sign-in puts Discord first, and its card fits at ${width} px`, async ({ page }) => {
    test.skip(!phone(), 'a phone\'s screen');
    await page.setViewportSize({ width, height: 640 });
    await page.goto('/');
    const card = page.getByRole('dialog', { name: 'Sign in' });
    await expect(async () => { await page.getByRole('button', { name: 'Sign in' }).first().click({ timeout: 1000 }); await expect(card).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 20_000 });
    const discord = card.getByRole('button', { name: 'New here? Join with Discord' }), email = card.getByLabel('Already a villager? Email me a link');
    await expect(card).toContainText('suggest fixes');
    await expect(card).not.toContainText('Drafts');
    expect((await discord.boundingBox())!.y).toBeLessThan((await email.boundingBox())!.y);
    // The card's rise, however long a busy computer takes over it: measured halfway, it's still a few px low.
    await card.evaluate(async (el) => { for (let e: Element | null = el; e; e = e.parentElement) await Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {}))); });
    const box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(8);
    expect(box.x + box.width).toBeLessThanOrEqual(width - 8);
    expect(box.y).toBeGreaterThanOrEqual(8);
    expect(box.y + box.height).toBeLessThanOrEqual(640 - 8);
    expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await shoot(page, `review-signin-${width}`);
  });
}

for (const path of ['units', 'last-chances', 'world', 'items']) {
  test(`the route filter and the spoiler eye say what they are on ${path}`, async ({ page }) => {
    await page.goto(`${FW}/${path}`);
    if (path !== 'items') await expect(page.getByText('Flame Lord: All', { exact: true }).locator('visible=true')).toHaveCount(1);
    if (path !== 'world') {
      const eye = page.getByRole('button', { name: 'Spoilers hidden' });
      await expect(eye).toHaveCount(1);
      await expect(eye).toHaveText('Spoilers');
      await eye.click();
      await expect(page.getByRole('button', { name: 'Spoilers shown' })).toHaveText('Spoilers');
    }
    await fits(page);
  });
}

test('Last chances: the ones that wait for a route are one line, and picking there opens them', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`${FW}/last-chances`);
  const line = page.locator('[data-route-locked]'), rows = page.locator('[data-check-row]');
  await expect(line).toHaveCount(1);
  await expect(line).toContainText(/^\s*\d+ more once you pick your Flame Lord/);
  await expect(page.getByText('Depends on your route')).toHaveCount(0);
  const n = Number(/\d+/.exec((await line.textContent())!)![0]), before = await rows.count();
  // The ring counts the ones in the line too.
  await expect(page.getByText(`${n + before} still to do`)).toBeVisible();
  await line.scrollIntoViewIfNeeded();
  await shoot(page, 'review-last-chances');
  await line.getByLabel('Pick your Flame Lord').selectOption('leda');
  await expect(line).toHaveCount(0);
  await expect(page.locator('[data-kept]:visible')).toContainText('Flame Lord: Leda');
  await expect(rows.filter({ hasText: "Cai's Paralogue: Great Escape" }).getByText(/^Ch 11/)).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(before);
  await fits(page);
  expect(errors).toEqual([]);
});

test('a Foe’s place is under its name on a phone, so the name keeps the row’s width', async ({ page }) => {
  await page.goto(`${FW}/world`);
  const row = page.locator('[data-entry^="foes."]').filter({ hasText: 'Il-Lara, the Piercer' });
  const name = row.locator('[data-row-name]'), place = row.locator('[data-row-place]');
  await row.scrollIntoViewIfNeeded();
  const n = (await name.boundingBox())!, p = (await place.boundingBox())!;
  expect(n.height, 'one line').toBeLessThan(28);
  if (phone()) expect(p.y).toBeGreaterThanOrEqual(n.y + n.height - 1);
  else expect(p.x).toBeGreaterThan(n.x + n.width - 1);
  await fits(page);
});

test('an item’s description keeps its line breaks', async ({ page }) => {
  await page.goto(`${FW}/items`);
  const row = page.locator('[data-entry^="items."]').filter({ hasText: 'Agave' }).first(), does = row.locator('[data-does]');
  await expect(async () => { if (!await does.isVisible()) await row.getByRole('button').first().click({ timeout: 1000 }); await expect(does).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 20_000 });
  const lines = (await does.innerText()).split('\n').filter(Boolean);
  expect(lines.length).toBeGreaterThan(1);
  expect(lines[0]).toMatch(/:$/);
  await shoot(page, 'review-item');
});

test('the Workshop: no Market Day, Add Block in Builder tools', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  await page.goto(`${FW}/workshop?page=units`);
  const tools = page.getByRole('button', { name: 'Builder tools for the Units Page' });
  await expect(tools).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Open for votes' }).or(page.getByText(/^Open for votes · \d+$/)).first()).toBeVisible();
  if (phone()) await page.getByRole('button', { name: /^Open the chat/ }).click();
  await expect(page.getByText('quiet in here').or(page.locator('[id^="msg-"]')).locator('visible=true').first()).toBeVisible();
  await expect(page.getByText(/Market Day/).locator('visible=true')).toHaveCount(0);
  if (phone()) await page.goto(`${FW}/workshop?page=units`);
  await expect(page.getByRole('button', { name: 'Add Block' })).toHaveCount(0);
  await expect(async () => { await tools.click({ timeout: 1000 }); await expect(page.getByRole('menuitem', { name: /^Add Block/ })).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 20_000 });
  await shoot(page, 'review-builder-tools');
  await page.getByRole('menuitem', { name: /^Add Block/ }).click();
  await expect(page.getByRole('dialog', { name: 'Add a Block' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('on a phone the Workshop’s one counter has the hammer’s number, with a label for each kind', async ({ page }) => {
  const base = supabaseUrl();
  await fakeSignIn(page, 30);
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, (r) => {
    const q = new URL(r.request().url()).searchParams;
    if (q.get('select')?.includes('mine:draft_votes(voter_id)')) return json(r, [{ id: 'a', mine: [] }, { id: 'b', mine: [] }, { id: 'c', mine: [{}] }]);
    if (q.get('author_id')?.startsWith('eq.') && q.get('select') === 'id') return json(r, [{ id: 'mine' }]);
    return r.fallback();
  });
  await page.route(`${base}/rest/v1/draft_batches*`, (r) => (/mine(%3A|:)batch_votes/.test(r.request().url()) ? json(r, []) : r.fallback()));
  await page.route(`${base}/rest/v1/inbox*`, (r) => (r.request().url().includes('draft_activity') ? json(r, [{ id: 1, type: 'draft_activity', game_id: 'fortunes-weave', payload: {} }]) : r.fallback()));
  await page.goto(`${FW}/units`);
  const hammer = page.locator('.top-bar').locator('visible=true').getByRole('link', { name: /^Workshop/ });
  await expect(hammer).toHaveAccessibleName('Workshop, 3 waiting');
  await hammer.click();
  await page.waitForURL(/\/workshop/);
  const chip = page.locator('[data-waiting-chip]');
  if (!phone()) { await expect(page.getByRole('button', { name: /^Builder tools for the/ })).toBeVisible(); await expect(chip).toBeHidden(); return; }
  await expect(chip).toHaveText('Waiting on you · 3');
  await chip.click();
  const list = page.getByRole('dialog', { name: 'Waiting on you' });
  await expect(list.locator('[data-waiting-kind="votes"]')).toContainText('To vote on · 2');
  await expect(list.locator('[data-waiting-kind="replies"]')).toContainText('Your updates, with news · 1');
  await expect(list.locator('[data-waiting-kind="staff"]')).toHaveCount(0);
  await fits(page);
  await shoot(page, 'review-waiting');
  await list.locator('[data-waiting-kind="votes"] button').first().click();
  await expect(list).toHaveCount(0);
  await expect(page.locator('[role="dialog"]').getByRole('button', { name: 'Looks right' })).toBeVisible();
});
