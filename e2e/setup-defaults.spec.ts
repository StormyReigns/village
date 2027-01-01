import { test, expect, type Page } from '@playwright/test';
import { GALLERY, SIZES, SKINNED } from '../scripts/test-gallery.mjs';
import { asksItself, fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';
import { openLook } from './where';

// What a builder can set as a default (Build 53): a game's skin (docs/skins.md), the view a Block opens in, and how big
// its pictures show (docs/blocks/pictures.md). On two made-up games (scripts/test-gallery.mjs).
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const wide = () => test.info().project.name === 'desktop';
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const pictures = (page: Page, how: 'full' | 'small') => page.locator(`[data-picture="${how}"]`).filter({ visible: true });
const screen = (page: Page) => page.locator('[data-picture-screen]');
/** A tap before the page has started up is lost, so it's tried until it holds. */
const until = (what: () => Promise<void>) => expect(what).toPass({ timeout: 20_000 });
const skinOn = (page: Page) => page.evaluate(() => document.querySelector('.page-layer [data-skin], body [data-skin]')?.getAttribute('data-skin') ?? null);

/** How a picture is drawn, once it's here. */
async function drawn(page: Page, at: ReturnType<Page['locator']>) {
  // An opening guide keeps its top in place for 2 seconds, until a player's own scroll (src/lib/land.ts). This one isn't, so it's
  // tried again: a picture far down only loads once it's near the screen.
  await until(async () => {
    await at.scrollIntoViewIfNeeded();
    await expect.poll(() => at.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), { timeout: 1000 }).toBe(true);
  });
  return at.locator('img').evaluate((i: HTMLImageElement) => { const r = i.getBoundingClientRect(); return { w: r.width, h: r.height, left: r.left, right: r.right, src: i.currentSrc, fit: getComputedStyle(i).objectFit, room: i.closest('[data-picture]')!.parentElement!.clientWidth }; });
}

test("a fresh visitor sees the game's default skin, before the app starts", async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${SKINNED}`, { waitUntil: 'commit' });
  await expect(page.locator('[data-skin="pixel"]').first()).toBeAttached();
  // Nothing was picked for them: the game's default can still change under them.
  expect(await page.evaluate((g) => localStorage.getItem(`village:${g}:skin`), SKINNED)).toBeNull();
  await shoot(page, 'setup-defaults-skin');
  // A game without one is as it always was.
  await page.goto(`/g/${GALLERY}`);
  expect(await skinOn(page)).toBe('clean');
  expect(errors, 'console errors').toEqual([]);
});

for (const mine of ['Clean', 'Fantasy'] as const) {
  test(`your own pick wins over the default, and is remembered: ${mine}`, async ({ page }) => {
    const errors = watch(page);
    await page.goto(`/g/${SKINNED}`);
    const menu = await openLook(page);
    await menu.getByRole('button', { name: new RegExp(`^${mine}`) }).click();
    await expect(menu.getByRole('button', { name: new RegExp(`^${mine}`) })).toHaveAttribute('aria-pressed', 'true');
    for (const path of ['', '/cast']) {
      await page.goto(`/g/${SKINNED}${path}`);
      await expect(page.locator('h1').first()).toBeAttached();
      await expect.poll(() => skinOn(page)).toBe(mine.toLowerCase());
      await expect(page.locator('[data-skin="pixel"]')).toHaveCount(0);
    }
    expect(errors, 'console errors').toEqual([]);
  });
}

test("a Block opens in the view its builders picked, on every visit; one with none opens as it did", async ({ page }) => {
  const errors = watch(page);
  const as = (n: number) => page.getByRole('group', { name: 'Show as' }).nth(n);
  await page.goto(`/g/${SKINNED}/cast`);
  await expect(as(0).getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
  await expect(as(1).getByRole('button', { name: 'Profiles' })).toHaveAttribute('aria-pressed', 'true');
  await shoot(page, 'setup-defaults-view');
  // Players still switch, and it starts over the next time.
  await until(async () => {
    await as(0).getByRole('button', { name: 'Profiles' }).click({ timeout: 1000 });
    await expect(as(0).getByRole('button', { name: 'Profiles' })).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 });
  });
  await page.reload();
  await expect(as(0).getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto(`/g/${SKINNED}/jobs`);
  await expect(as(0).getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto(`/g/${SKINNED}/gear`);
  await expect(page.getByRole('table').first()).toBeVisible();
  await expect(page.getByRole('table').first()).toContainText('Might');
  await fits(page);
  expect(errors, 'console errors').toEqual([]);
});

test('a full width picture is whole, as wide as the card, and sent at the size it shows', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`/g/${GALLERY}/gear?e=gear.iron-key`);
  // The tall one, the hardest to keep whole.
  const tall = await drawn(page, pictures(page, 'full').first());
  const [w, h] = SIZES[4];
  expect(Math.abs(tall.w / tall.h - w / h), 'its own shape').toBeLessThan(0.01);
  expect(tall.w).toBeGreaterThan(tall.room - 4);
  expect(tall.left).toBeGreaterThanOrEqual(0);
  expect(tall.right).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(['fill', 'contain']).toContain(tall.fit);
  expect(tall.src).toContain('/_next/image');
  await fits(page);
  await shoot(page, 'setup-defaults-full');
  // The other Picture field on the same card is a thumbnail.
  const small = await drawn(page, pictures(page, 'small').first());
  expect(small.h).toBeLessThanOrEqual(130);
  expect(small.w).toBeLessThan(small.room);

  // In a guide's steps, from the card's edge to its edge: past the number, with nothing sticking out.
  await page.goto(`/g/${GALLERY}/guides?e=tours.cross-the-tower`);
  await expect(pictures(page, 'full')).toHaveCount(5);
  for (const i of [0, 4]) {
    const one = await drawn(page, pictures(page, 'full').nth(i));
    expect(Math.abs(one.w / one.h - SIZES[i][0] / SIZES[i][1])).toBeLessThan(0.01);
    const card = await page.getByText('In short').first().evaluate((el) => { const r = el.closest('div')!.getBoundingClientRect(); return { left: r.left, right: r.right }; });
    expect(Math.abs(one.left - card.left)).toBeLessThanOrEqual(2);
    expect(Math.abs(one.right - card.right)).toBeLessThanOrEqual(2);
  }
  await fits(page);
  await shoot(page, 'setup-defaults-steps');
  expect(errors, 'console errors').toEqual([]);
});

test("pictures already live show as they did: small, in their place, from the picture itself", async ({ page }) => {
  await page.goto(`/g/${GALLERY}/guides?e=howto.cross-the-tower`);
  await expect(pictures(page, 'small')).toHaveCount(5);
  await expect(pictures(page, 'full')).toHaveCount(0);
  const one = await drawn(page, pictures(page, 'small').nth(4));
  expect(one.h).toBeLessThanOrEqual(256);
  expect(one.src).not.toContain('/_next/image');
});

test('a tap opens a picture over the screen, whole; it can be zoomed, and a tap, Escape or the X closes it', async ({ page }) => {
  const errors = watch(page), size = page.viewportSize()!;
  await page.goto(`/g/${GALLERY}/guides?e=tours.cross-the-tower`);
  const first = pictures(page, 'full').first();
  const open = () => until(async () => {
    if (!await screen(page).isVisible()) await first.click({ timeout: 1000 });
    await expect(screen(page)).toBeVisible({ timeout: 1000 });
  });
  await open();
  const pic = screen(page).locator('img');
  await expect.poll(() => pic.evaluate((i: HTMLImageElement) => i.naturalWidth), { message: 'the picture itself, not a copy' }).toBe(SIZES[0][0]);
  const box = (await pic.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(size.width + 1); expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
  expect(Math.abs(box.width / box.height - SIZES[0][0] / SIZES[0][1])).toBeLessThan(0.02);
  await shoot(page, 'setup-defaults-screen');

  const zoom = async () => Number(await screen(page).getAttribute('data-zoom'));
  expect(await zoom()).toBe(1);
  if (wide()) {
    await page.mouse.move(size.width / 2, size.height / 2);
    await page.mouse.wheel(0, -500);
  } else {
    // Two fingers moving apart, from the middle.
    await screen(page).evaluate((el) => {
      const cx = innerWidth / 2, cy = innerHeight / 2;
      const send = (type: string, d: number) => {
        const list = d ? [-1, 1].map((s, i) => ({ identifier: i, target: el, clientX: cx + s * d, clientY: cy })) : [];
        const e = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(e, 'touches', { value: list });
        el.dispatchEvent(e);
      };
      send('touchstart', 40); send('touchmove', 80); send('touchmove', 120); send('touchend', 0);
    });
  }
  await expect.poll(zoom).toBeGreaterThan(1.5);
  if (!wide()) expect(await zoom()).toBeCloseTo(3, 1);
  await expect(screen(page)).toBeVisible();
  await shoot(page, 'setup-defaults-zoom');

  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveCount(0);
  await open();
  await page.getByRole('dialog', { name: 'Picture' }).getByRole('button', { name: 'Close' }).click();
  await expect(screen(page)).toHaveCount(0);
  await open();
  await page.waitForTimeout(400);
  if (wide()) await page.mouse.click(20, size.height / 2); else await page.touchscreen.tap(size.width / 2, 120);
  await expect(screen(page)).toHaveCount(0);
  // The guide is still there behind it.
  await expect(first).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

/** Set up, for one Block. */
async function setUp(page: Page, tab: string, name: string) {
  await page.goto(`/g/${GALLERY}/workshop?page=${tab}`);
  await until(async () => {
    await page.getByRole('button', { name: `Builder tools for ${name}` }).first().click({ timeout: 1000 });
    await page.getByRole('menuitem', { name: /^Set up/ }).click({ timeout: 1000 });
  });
}
/** What a suggestion sends, kept here instead of the database. */
async function drafts(page: Page) {
  const sent: { block_key: string; action: string; content: Record<string, never> }[] = [];
  await asksItself(page);
  await page.route(`${supabaseUrl()}/rest/v1/drafts*`, (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    sent.push(r.request().postDataJSON());
    return json(r, { id: '00000000-0000-4000-8000-0000000000da' }, 201);
  });
  let credited = 0;
  await page.route(`${supabaseUrl()}/rest/v1/draft_views*`, (r) => (r.request().method() === 'POST' ? json(r, [], 201) : r.fallback()));
  await page.route(`${supabaseUrl()}/rest/v1/draft_credits*`, (r) => { if (r.request().method() !== 'POST') return r.fallback(); credited++; return json(r, [], 201); });
  // Who gets the credit goes right after it: a test that ended in between would let that one through.
  return { sent, posted: () => expect.poll(() => [sent.length, credited]).toEqual([1, 1]) };
}

test('Set up: the default view as chips, and Thumbnail or Full width for each picture; sent as a suggestion', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  const { sent, posted } = await drafts(page);
  await setUp(page, 'cast', 'Cast');
  const views = page.getByRole('radiogroup', { name: 'Default view' });
  await expect(views.getByRole('radio')).toHaveText(['Auto', 'Profiles', 'Grid', 'List']);
  await expect(views.getByRole('radio', { name: 'Auto' })).toHaveAttribute('aria-checked', 'true');
  await views.getByRole('radio', { name: 'List' }).click();
  const small = page.getByRole('radiogroup', { name: 'How big Up close shows' });
  await until(async () => {
    if (!await small.isVisible()) await page.locator('button[aria-expanded]').getByText('Up close', { exact: true }).first().click({ timeout: 1000 });
    await expect(small).toBeVisible({ timeout: 1000 });
  });
  await expect(small.getByRole('radio', { name: 'Thumbnail' })).toHaveAttribute('aria-checked', 'true');
  await small.getByRole('radio', { name: 'Full width' }).click();
  await fits(page);
  await small.scrollIntoViewIfNeeded();
  await shoot(page, 'setup-defaults-setup');
  await page.locator('#entry-actions').getByRole('button', { name: 'Send', exact: true }).click();
  await posted();
  expect(sent[0]).toMatchObject({ block_key: 'cast', action: 'setup', content: { setup: { view: 'list' }, before: { view: null } } });
  const fields = (sent[0].content as unknown as { setup: { fields: { key: string; kind: string; full?: boolean }[] } }).setup.fields;
  expect(fields.filter((f) => f.kind === 'picture').map((f) => [f.key, f.full])).toEqual([['Map', true], ['Shape', true]]);
  expect(errors, 'console errors').toEqual([]);
});

test('Game settings: the default skin, from small pictures of each', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  const { sent, posted } = await drafts(page);
  await page.goto(`/g/${GALLERY}/workshop`);
  const skins = page.getByRole('radiogroup', { name: 'Default skin' });
  await until(async () => {
    if (!await skins.isVisible()) await page.getByRole('button', { name: 'Game settings' }).click({ timeout: 1000 });
    await expect(skins).toBeVisible({ timeout: 2000 });
  });
  await expect(skins.getByRole('radio')).toHaveText([/Clean/, /Pixel/, /Fantasy/]);
  await expect(skins.getByRole('radio', { name: 'Clean' })).toHaveAttribute('aria-checked', 'true');
  await skins.scrollIntoViewIfNeeded();
  await skins.getByRole('radio', { name: 'Fantasy' }).click();
  await fits(page);
  // Each is drawn in its own skin: Fantasy's card is dark glass, though its stylesheet isn't the Workshop's.
  const card = (name: string) => skins.getByRole('radio', { name }).locator('.app-block').evaluate((el) => getComputedStyle(el).backgroundImage + getComputedStyle(el).backgroundColor);
  expect(new Set([await card('Clean'), await card('Pixel'), await card('Fantasy')]).size).toBe(3);
  await shoot(page, 'setup-defaults-skins');
  // Choosing it changes nothing here yet.
  await expect(page.getByRole('button', { name: 'Save settings' })).toHaveCount(0);
  await page.locator('#entry-actions').getByRole('button', { name: 'Send', exact: true }).click();
  await posted();
  expect(sent[0]).toMatchObject({ block_key: '@game', action: 'game', content: { game: { defaultSkin: 'fantasy' }, before: { defaultSkin: null } } });
  expect(errors, 'console errors').toEqual([]);
});

test('a moderator saves the default skin straight away', async ({ page }) => {
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => json(r, [{ game_id: GALLERY }]));
  const saved: unknown[] = [];
  await page.route(`${supabaseUrl()}/rest/v1/games*`, (r) => {
    if (r.request().method() !== 'PATCH') return r.fallback();
    saved.push(r.request().postDataJSON());
    return r.fulfill({ status: 204 });
  });
  await page.goto(`/g/${GALLERY}/workshop`);
  const skins = page.getByRole('radiogroup', { name: 'Default skin' });
  await until(async () => {
    if (!await skins.isVisible()) await page.getByRole('button', { name: 'Game settings' }).click({ timeout: 1000 });
    await expect(skins).toBeVisible({ timeout: 2000 });
  });
  await skins.getByRole('radio', { name: 'Pixel' }).click();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect.poll(() => saved).toEqual([{ default_skin: 'pixel' }]);
});

test('adding a picture: the box takes one, and keeps its size with it', async ({ page }) => {
  await fakeSignIn(page, 30);
  const { sent, posted } = await drafts(page);
  await page.route(`${supabaseUrl()}/storage/v1/object/guide-pictures/**`, (r) => (r.request().method() === 'POST' ? json(r, { Key: 'x' }) : r.fallback()));
  await page.goto(`/g/${GALLERY}/cast?e=cast.rowan`);
  const box = page.getByLabel('Upload a picture for Up close');
  await until(async () => {
    if (!await box.count()) await page.getByRole('link', { name: 'Fix', exact: true }).first().click({ timeout: 1000 });
    await expect(box).toBeAttached({ timeout: 2000 });
  });
  // A real picture, 60 by 40, made in the page.
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; c.getContext('2d')!.fillRect(0, 0, 60, 40); return c.toDataURL('image/png').split(',')[1]; });
  await box.setInputFiles({ name: 'map.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const post = page.getByRole('button', { name: /^Post my update · 1 change/ });
  await expect(post).toBeVisible();
  await fits(page);
  await box.locator('..').scrollIntoViewIfNeeded();
  await shoot(page, 'setup-defaults-upload');
  await post.click();
  await posted();
  const { sections } = sent[0].content as unknown as { sections: { label: string; text: string }[] };
  expect(sections.find((s) => s.label === 'Shape')!.text).toMatch(new RegExp(`^\\[picture:${GALLERY}/99999999-[^#]+#60x40\\]$`));
});

test("a card with none of its pictures yet: Fix opens a box for each, and the fold names what it holds", async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  await drafts(page);
  await page.goto(`/g/${GALLERY}/cast?e=cast.wren`);
  const editor = page.locator('[data-card-editor]');
  await until(async () => {
    if (!await editor.count()) await page.getByRole('link', { name: 'Fix', exact: true }).first().click({ timeout: 1000 });
    await expect(editor).toContainText('Fixing Wren', { timeout: 2000 });
  });
  // One tap from the card, both Picture fields are there, empty.
  for (const label of ['Where it is', 'Up close']) await expect(editor.getByRole('group', { name: label, exact: true }).getByRole('button', { name: 'Upload a picture' })).toBeVisible();
  // The empty words stay folded, and the fold says so.
  const words = editor.getByRole('textbox', { name: 'What it does' }), more = editor.getByRole('button', { name: /^More fields · What it does/ });
  await expect(words).toHaveCount(0);
  await more.scrollIntoViewIfNeeded();
  await fits(page);
  await shoot(page, 'setup-defaults-card-fold');
  await more.click();
  await expect(words).toBeVisible();
  await expect(more).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});
