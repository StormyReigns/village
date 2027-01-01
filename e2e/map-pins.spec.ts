import { test, expect, type Locator, type Page } from '@playwright/test';
import { asksItself, fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 48 (docs/blocks/world.md): a map pin opens the place's full card, the same one its card under the map opens, with its pencil.
// The map stays put behind it, in the page or full screen. A phone 390 px wide, and a computer.
const GAME = 'fortunes-weave', BLOCK = 'dungeons-and-places';

test.beforeEach(async ({ page }, info) => {
  if (info.project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 });
});

const map = (page: Page) => page.locator('[aria-roledescription="map"]:visible');
const card = (page: Page) => page.locator('[data-capture][role="dialog"][aria-modal="true"]');
const pencil = (page: Page) => card(page).getByRole('link', { name: 'Fix', exact: true });

async function open(page: Page) {
  await page.goto(`/g/${GAME}/world`);
  await expect.poll(() => map(page).locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
}

/** Zooms the map in, so where it is and how close aren't what it opens with, and waits for the glide to end. */
async function zoomIn(page: Page) {
  const tools = map(page).getByRole('button', { name: 'Zoom and full screen' });
  await tools.click();
  await map(page).getByRole('button', { name: 'Zoom in', exact: true }).click();
  await map(page).getByRole('button', { name: 'Zoom in', exact: true }).click();
  await tools.click();
  await still(page);
}

/** Where the picture is and how big, and how far down the page is. */
const spot = (page: Page) => map(page).evaluate((el) => {
  const f = el.getBoundingClientRect(), i = el.querySelector('img')!.getBoundingClientRect();
  return { x: Math.round(i.x - f.x), y: Math.round(i.y - f.y), w: Math.round(i.width), top: Math.round(f.y) };
});
async function still(page: Page) {
  let last = '';
  await expect.poll(async () => { const now = JSON.stringify(await spot(page)), same = now === last; last = now; return same; }, { intervals: [150] }).toBe(true);
}

/** The pins that can be tapped now, the one nearest an edge first: the old card moved the map for those. Only pins wholly
 *  in the frame: Playwright scrolls a half-hidden one into view before it clicks, which slides the map itself. */
const pins = (page: Page) => map(page).evaluate((el) => {
  const f = el.getBoundingClientRect();
  return [...el.querySelectorAll<HTMLElement>('button[data-map-ui][aria-pressed][aria-label]')].flatMap((b) => {
    const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return document.elementFromPoint(x, y)?.closest('button') === b ? [{ name: b.getAttribute('aria-label')!, edge: Math.min(x - f.x, f.right - x, y - f.y, f.bottom - y) }] : [];
  }).filter((p) => p.edge > 30).sort((a, b) => a.edge - b.edge).map((p) => p.name);
});
const pin = (page: Page, name: string): Locator => map(page).getByRole('button', { name, exact: true });

test('a pin opens the full card, the same one its card under the map opens, and closing it leaves the map as it was', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await map(page).scrollIntoViewIfNeeded();
  await zoomIn(page);
  const [name] = await pins(page);
  const before = await spot(page);
  await pin(page, name).click();
  await expect(card(page)).toHaveCount(1);
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText(name);
  await expect(pencil(page)).toBeVisible();
  await expect(page.getByText('Open the full card')).toHaveCount(0);
  await page.waitForTimeout(400); // the card rises into place
  await shoot(page, 'map-pin-card');
  const words = await card(page).innerText();

  // The card's arrows step on; the map behind doesn't follow.
  const next = card(page).getByRole('button', { name: 'Next', exact: true }), prev = card(page).getByRole('button', { name: 'Previous', exact: true });
  const step = await next.isEnabled() ? next : prev;
  await step.click();
  await expect(card(page).getByRole('heading', { level: 2 })).not.toHaveText(name);
  await card(page).getByRole('button', { name: 'Close' }).click();
  await expect(card(page)).toHaveCount(0);
  await still(page);
  expect(await spot(page)).toEqual(before);

  // Back closes it too, with the map as it was.
  await pin(page, name).click();
  await expect(card(page)).toHaveCount(1);
  await page.goBack();
  await expect(card(page)).toHaveCount(0);
  await still(page);
  expect(await spot(page)).toEqual(before);
  await shoot(page, 'map-pin-closed');

  // It's still lit in the row under the map, so one tap there opens it: word for word the same.
  const lit = page.locator(`#${BLOCK} [data-place-card][data-lit]:visible`);
  await expect(lit.locator('[data-row-name]')).toHaveText(name);
  await lit.getByRole('button').click();
  await expect(pencil(page)).toBeVisible();
  await expect.poll(() => card(page).innerText()).toBe(words);
  expect(errors).toEqual([]);
});

test('full screen: the card opens over the map, and closing it stays in full screen', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await map(page).getByRole('button', { name: 'Zoom and full screen' }).click();
  await map(page).getByRole('button', { name: 'Full screen', exact: true }).click();
  const leave = page.getByRole('button', { name: 'Close full screen' });
  await expect(leave).toBeVisible();
  await zoomIn(page);
  const [name] = await pins(page);
  const before = await spot(page);
  for (const way of ['Close', 'Back', 'Escape']) {
    await pin(page, name).click();
    await expect(pencil(page)).toBeVisible();
    // In front of the map, not behind it.
    await pencil(page).click({ trial: true });
    if (way === 'Close') await card(page).getByRole('button', { name: 'Close' }).click();
    else if (way === 'Back') await page.goBack();
    else await page.keyboard.press('Escape');
    await expect(card(page), way).toHaveCount(0);
    await expect(leave, way).toBeVisible();
    await still(page);
    expect(await spot(page), way).toEqual(before);
  }
  // Then Back leaves full screen, as before.
  await page.goBack();
  await expect(leave).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/world$`));
  expect(errors).toEqual([]);
});

test('a place is fixed from its pin: the card turns into the editor and posts', async ({ page }) => {
  const errors = watch(page);
  const base = supabaseUrl();
  const posts: Record<string, unknown>[] = [];
  await fakeSignIn(page, 30);
  // The drafts tables, stood in: nothing reaches the real database.
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, async (route) => {
    const r = route.request();
    if (r.method() !== 'POST') return json(route, posts.map((b) => ({ ...b, id: '00000000-0000-4000-8000-000000000901', status: 'open', action: 'edit', created_at: new Date().toISOString(), author: { username: 'newcomer', display_name: 'Newcomer' } })));
    posts.push(r.postDataJSON());
    return json(route, { id: '00000000-0000-4000-8000-000000000901' }, 201);
  });
  for (const t of ['draft_credits', 'draft_scores', 'draft_votes']) await page.route(`${base}/rest/v1/${t}*`, (route) => json(route, [], route.request().method() === 'POST' ? 201 : 200));
  await open(page);
  await map(page).scrollIntoViewIfNeeded();
  await zoomIn(page);
  const [name] = await pins(page);
  const before = await spot(page);
  await pin(page, name).click();
  await pencil(page).click();
  const editor = card(page).locator('[data-card-editor]');
  await expect(editor).toContainText(`Fixing ${name}`);
  await editor.getByRole('textbox', { name: /Description|About/ }).first().fill('A place worth the walk.');
  await shoot(page, 'map-pin-editor');
  await editor.getByRole('button', { name: /^Post my update/ }).click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).toMatchObject({ block_key: BLOCK, title: name, content: { description: 'A place worth the walk.' } });
  await expect(editor).toHaveCount(0);
  // Once for the update shown over the card, once for the card, however many it takes to be back at the map.
  await expect(async () => {
    if (await card(page).count()) await card(page).getByRole('button', { name: 'Close', exact: true }).first().click({ timeout: 1000 });
    await expect(card(page)).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await still(page);
  expect(await spot(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('a link to a place still centers and zooms in on its pin', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  const [name] = await pins(page);
  const whole = await spot(page);
  await pin(page, name).click();
  await expect(card(page)).toHaveCount(1);
  const link = page.url();
  expect(link).toContain(`?e=${BLOCK}.`);
  await page.goto('about:blank');
  await page.goto(link);
  await expect(pencil(page)).toBeVisible();
  await expect.poll(async () => (await spot(page)).w).toBeGreaterThan(whole.w * 1.5);
  await card(page).getByRole('button', { name: 'Close' }).click();
  await expect(pin(page, name)).toBeInViewport();
  expect(errors).toEqual([]);
});
