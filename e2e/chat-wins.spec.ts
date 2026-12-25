import { test, expect, type Page } from '@playwright/test';
import { author, DRAFT, GAME, KESTREL, ME, message, post, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 42 (docs/forums.md, "Wins"): a short burst of confetti from the win itself, once per win per person.
const ASHA = '66666666-6666-4666-8666-666666666666', HELP = 842300, REPLY = 842302, WIN = 842310;
const who = (id: string) => (id === ASHA ? { id, username: 'asha', display_name: 'Asha' } : author(id));
const bursts = (page: Page) => page.evaluate(() => (window as unknown as { bursts: number }).bursts);
const row = (page: Page, id: number) => page.locator(`[data-message="${id}"]`);

/** Counts every burst drawn on a page. */
async function count(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { bursts: number };
    w.bursts = 0;
    new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.matches('[data-confetti]')) w.bursts++; }).observe(document, { childList: true, subtree: true });
  });
}
async function start(page: Page, { asker, by, best = false }: { asker: string; by: string; best?: boolean }): Promise<World> {
  const w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w, who);
  await count(page);
  w.rows.push({ ...post(HELP, 'How do I get the Iron Boots back?', 'I sold them, and now the lake is laughing at me.', 6, 'help'), author_id: asker },
    message(REPLY - 1, 'Have you tried asking nicely?', 5, { thread_key: `post:${HELP}`, author_id: ASHA }),
    message(REPLY, 'The shop in the square buys and sells: go at night and the price drops.', 4, { thread_key: `post:${HELP}`, author_id: by }));
  if (best) w.best[HELP] = REPLY;
  return w;
}
/** My own update's win line, or one that isn't mine. */
async function line(page: Page, builders: string[]) {
  const w = await start(page, { asker: ASHA, by: KESTREL });
  await page.route(`${supabaseUrl()}/rest/v1/profiles*`, (r) => {
    const f = new URL(r.request().url()).searchParams.get('id') ?? '';
    return f.startsWith('in.') ? json(r, [author(ME), author(KESTREL)].filter((p) => f.includes(p.id))) : r.fallback();
  });
  w.rows.push(message(WIN, '14 entries went live.', 0.2, { kind: 'system', thread_key: `line:${WIN}`, event: { type: 'win', batch: DRAFT, block: 'units', count: 14, builders } }));
  await page.goto(`/g/${GAME}/forum`);
  await expect(page.locator('[data-forum-line="win"]')).toContainText('went live');
}
/** One burst, then none: not a moment later, and not on the next visit. */
async function once(page: Page, picture: string) {
  await page.locator('[data-confetti]').waitFor({ state: 'attached' });
  await page.waitForTimeout(180);
  await shoot(page, picture);
  await expect(page.locator('[data-confetti]')).toHaveCount(0);
  await page.waitForTimeout(800);
  expect(await bursts(page)).toBe(1);
  await page.reload();
  await expect(page.locator('[data-cheer]').first()).toBeVisible();
  await page.waitForTimeout(1800);
  expect(await bursts(page)).toBe(0);
}

test('your update going live: confetti from its win line, once', async ({ page }) => {
  const errors = watch(page);
  await line(page, [KESTREL, ME]);
  await once(page, 'win-line-confetti');
  expect(errors).toEqual([]);
});

test("someone else's win has none", async ({ page }) => {
  await line(page, [KESTREL]);
  await page.waitForTimeout(1500);
  expect(await bursts(page)).toBe(0);
  await expect(page.locator('[data-cheer]')).toHaveCount(0);
});

test('your reply marked best answer: confetti, once', async ({ page }) => {
  const errors = watch(page);
  await start(page, { asker: ASHA, by: ME, best: true });
  await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
  await once(page, 'win-best-answer-confetti');
  expect(errors).toEqual([]);
});

test("marking someone's best answer: confetti, once", async ({ page }) => {
  const errors = watch(page);
  await start(page, { asker: ME, by: KESTREL });
  await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
  await expect(row(page, REPLY)).toBeVisible();
  await page.addStyleTag({ content: 'nextjs-portal { display: none; }' });
  await page.waitForTimeout(600);
  expect(await bursts(page)).toBe(0);
  const words = row(page, REPLY).locator('.whitespace-pre-wrap').first();
  if (test.info().project.name !== 'phone') await words.click({ button: 'right', position: { x: 10, y: 8 } });
  else {
    const at = (await words.boundingBox())!, touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x + 20, y: at.y + 8 }] });
    await page.waitForTimeout(700);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await page.getByRole('dialog', { name: 'Message options' }).getByRole('button', { name: 'Best answer' }).click();
  await page.locator('[data-confetti]').waitFor({ state: 'attached' });
  await page.waitForTimeout(180);
  await shoot(page, 'win-marked-confetti');
  await page.waitForTimeout(1600);
  expect(await bursts(page)).toBe(1);
  await page.reload();
  await expect(page.locator('[data-best-answer]')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await bursts(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('with reduced motion, a still sparkle instead', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, { asker: ASHA, by: ME, best: true });
  await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
  await expect(page.locator('[data-sparkle]')).toHaveCount(1);
  await page.waitForTimeout(1200);
  expect(await bursts(page)).toBe(0);
  await shoot(page, 'win-sparkle');
});
