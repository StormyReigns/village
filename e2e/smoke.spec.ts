import { test, expect, type Page } from '@playwright/test';

// The smoke test: the pages people land on most, each at computer and phone width (the two projects
// in playwright.config.ts). Each must load with no console errors, and leaves a screenshot in
// test-results/smoke/<width>-<page>.png. Run before calling a change done: npm run smoke.

/** Console errors and uncaught exceptions while the page is open. */
function watch(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/smoke/${test.info().project.name}-${name}.png` });
}

const PAGES: { name: string; path: string; ready: (page: Page) => Promise<void> }[] = [
  { name: 'home', path: '/', ready: async (p) => { await expect(p.getByRole('link', { name: /Fortune's Weave/ }).first()).toBeVisible(); } },
  { name: 'game', path: '/g/fortunes-weave', ready: async (p) => { await expect(p.getByRole('link', { name: /Units/ }).first()).toBeVisible(); } },
  { name: 'units', path: '/g/fortunes-weave/units', ready: async (p) => { await expect(p.locator('#units')).toBeVisible(); } },
  { name: 'items', path: '/g/fortunes-weave/items', ready: async (p) => { await expect(p.locator('section[aria-label="Sword"]')).toBeVisible(); } },
  { name: 'unit', path: '/g/fortunes-weave/units/alexandra', ready: async (p) => { await expect(p.getByRole('heading', { name: 'Alexandra' }).first()).toBeVisible(); } },
  { name: 'item', path: '/g/fortunes-weave/items/weapons-and-magic.iron-sword', ready: async (p) => { await expect(p.getByRole('dialog', { name: 'Iron Sword' })).toBeVisible(); } },
  { name: 'credits', path: '/g/fortunes-weave/credits', ready: async (p) => { await expect(p.getByRole('heading', { name: 'Builders' })).toBeVisible(); } },
];

for (const pg of PAGES) {
  test(`${pg.name} loads with no console errors`, async ({ page }) => {
    const errors = watch(page);
    await page.goto(pg.path);
    await pg.ready(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    await shoot(page, pg.name);
    expect(errors, `console errors on ${pg.path}`).toEqual([]);
    // Nothing grabbed focus and popped a tooltip over the page on its own (the Download button did, 2026-12-11).
    await expect(page.locator('.tip'), 'a tooltip open on load').toHaveCount(0);
  });
}

test('the fix form opens from a "Needs ..." prompt', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/workshop');
  // Any entry that still needs something (Anatolia: "Needs How to recruit").
  const needy = page.locator('button[aria-label^="Fix "][aria-label*=": needs "]').first();
  await expect(needy).toBeAttached();
  await needy.scrollIntoViewIfNeeded();
  await needy.click();
  await expect(page.locator('#entry-form')).toBeVisible();
  await expect(page.locator('#fix-label')).toHaveText(/^Add .+ for .+/);
  await expect(page.getByRole('button', { name: 'Edit other fields' })).toBeVisible();
  await shoot(page, 'fix-form');
  expect(errors, 'console errors in the Workshop').toEqual([]);
});

test('the pixel skin is on before the app starts, with no console errors', async ({ page }) => {
  const errors = watch(page);
  // This device picked Pixel for the game earlier (docs/skins.md).
  await page.addInitScript(() => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify('pixel')));
  await page.goto('/g/fortunes-weave/units');
  await expect(page.locator('#units')).toBeVisible();
  await expect(page.locator('[data-skin="pixel"]')).toHaveCount(1);
  // The chevron beside the game's name says which look is on.
  await expect(page.getByRole('button', { name: 'Look: Pixel' })).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'units-pixel');
  expect(errors, 'console errors in the pixel skin').toEqual([]);
});

test('the fantasy skin is on before the app starts, with no console errors', async ({ page }) => {
  const errors = watch(page);
  // This device picked Fantasy for the game earlier (docs/skins-fantasy.md).
  await page.addInitScript(() => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify('fantasy')));
  await page.goto('/g/fortunes-weave/units');
  await expect(page.locator('#units')).toBeVisible();
  await expect(page.locator('[data-skin="fantasy"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Look: Fantasy' })).toBeVisible();
  // The skin's own stylesheet arrived: Blocks are dark glass, not the clean look's white.
  await expect(page.locator('#units')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'units-fantasy');
  expect(errors, 'console errors in the fantasy skin').toEqual([]);
});

test('the Look menu beside the game\'s name changes the look at once', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave');
  // A tap before the page has started up does nothing, so tap until the menu shows (a slow phone run needed it).
  const menu = page.getByRole('group', { name: 'Look' });
  await expect(async () => {
    if (!(await menu.isVisible())) await page.getByRole('button', { name: 'Look: Clean' }).click();
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
  await menu.getByRole('button', { name: /^Fantasy/ }).click();
  await expect(page.locator('[data-skin="fantasy"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Look: Fantasy' })).toBeVisible();
  // It stays open to compare; Escape puts it away.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Look' })).toHaveCount(0);
  expect(errors, 'console errors switching the look').toEqual([]);
});

test('a picture\'s framing is kept, and survives a reload', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/g/fortunes-weave/workshop');
  // A class with a picture (Diviner's full-body sprite was cut off by the shape: docs/workshop.md).
  const row = page.locator('button[aria-label^="Fix Diviner"]');
  await expect(row).toBeAttached();
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(page.locator('#entry-form')).toBeVisible();
  const more = page.getByRole('button', { name: 'Edit other fields' });
  if (await more.isVisible()) await more.click();
  await page.getByRole('button', { name: 'Adjust framing' }).click();
  const framer = page.getByRole('dialog', { name: /^Frame the picture/ });
  await expect(framer.getByRole('slider', { name: 'Zoom' })).toBeVisible();
  await framer.getByText('Fit whole image').click();
  await framer.getByRole('button', { name: 'Turn 90 degrees right' }).click();
  await shoot(page, 'framer');
  await framer.getByRole('button', { name: 'Use this framing' }).click();
  await expect(framer).toHaveCount(0);
  const framed = page.locator('#entry-form .piece-frame img').first();
  await expect(framed).toHaveAttribute('style', /rotate\(90deg\)/);
  const style = await framed.getAttribute('style');

  // Kept on this device as an unsent Draft (signing in comes at submit): it comes back after a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('#entry-form .piece-frame img').first()).toHaveAttribute('style', style!);
  expect(errors, 'console errors while framing').toEqual([]);
});

test('a map can be trimmed and turned, and its pins stay on their places', async ({ page }) => {
  const errors = watch(page);
  // The map sample (signing in isn't needed there): the same framing view the Workshop's map editor opens.
  await page.goto('/lab/map');
  const pins = page.locator('[aria-roledescription="map"] button[aria-label="Old Wood Shrine"]');
  await expect(pins).toBeAttached();
  await page.getByRole('button', { name: 'Adjust framing' }).click();
  const framer = page.getByRole('dialog', { name: 'Frame the map' });
  const box = framer.locator('[aria-roledescription="framing box"]');
  await expect(box).toHaveAttribute('aria-label', /100% wide and 100% tall/);
  // Trim the top-left corner with the mouse (a finger on a phone sends the same pointer events).
  // Once the dialog has finished rising into place.
  await framer.locator('[data-handle="nw"]').hover();
  const corner = (await framer.locator('[data-handle="nw"]').boundingBox())!;
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + 60, corner.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(box).not.toHaveAttribute('aria-label', /100% wide and 100% tall/);
  await framer.getByRole('button', { name: 'Turn right' }).click();
  await expect(framer).toContainText('turned 90°');
  await shoot(page, 'map-framer');
  await framer.getByRole('button', { name: 'Use this framing' }).click();
  await expect(framer).toHaveCount(0);
  await expect(page.locator('[data-lab-crop]')).toContainText('turned 90°');
  // Old Wood Shrine is in the middle of the map, so it's still in the framing, on its place.
  await expect(pins).toBeAttached();
  await shoot(page, 'map-framed');
  expect(errors, 'console errors while framing a map').toEqual([]);
});
