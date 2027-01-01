import { test, expect, type Locator, type Page } from '@playwright/test';
import { shoot, watch } from './helpers';

// Holding an entry on an iPhone brings up My play and nothing of the phone's own: no picture menu, no magnifier, no picked words, no
// link preview (docs/blocks/my-play.md, "On an iPhone"). No test browser has those, so this checks what they go by: what is under the
// finger isn't a picture, and can't be picked. The third thing, -webkit-touch-callout, exists on iPhones only: src/lib/rules.test.ts.
const GAME = '/g/fortunes-weave';
const start = (page: Page) => page.addInitScript(() => {
  localStorage.setItem('village:hints', JSON.stringify(Object.fromEntries(['my-play', 'my-play-card', 'entry-chat', 'chat-bubble'].map((k) => [k, { shown: 2, done: true }]))));
  localStorage.setItem('village:fortunes-weave:prefs', JSON.stringify({ route: 'theodora', spoilers: false }));
  localStorage.setItem('village:fortunes-weave:plan:your-party', JSON.stringify({ theodora: { party: ['anna'], at: 1 } }));
});
const shown = (page: Page, css: string) => page.locator(css).locator('visible=true');
const view = (name: string) => async (page: Page) => { await page.getByRole('button', { name, exact: true }).first().click(); };

/** Where an entry can be held, and its picture or piece there. */
const PLACES: { name: string; path: string; at: string; card?: boolean; first?: (page: Page) => Promise<void> }[] = [
  { name: 'a row of Items', path: `${GAME}/items`, at: '.items-block [data-entry][data-holds] [data-cut]' },
  { name: 'a row of a cast', path: `${GAME}/units`, at: '[data-entry][data-holds] [data-cut]', first: view('List') },
  { name: 'a portrait in Profiles', path: `${GAME}/units`, at: 'article [data-cut]', card: true, first: view('Profiles') },
  { name: 'a class', path: `${GAME}/classes`, at: '[data-entry][data-holds] [data-cut]' },
  { name: 'a grid of pictures', path: '/lab/long-list?view=grid', at: '[data-entry][data-holds] [data-cut]' },
  { name: "an item's card", path: `${GAME}/items/silver-shield`, at: '[role="dialog"] [data-card-icon] [data-cut]', card: true },
  { name: "a unit's card", path: `${GAME}/units?e=units.eshmel`, at: '[role="dialog"] [data-card-icon] [data-cut]' },
  { name: 'someone in the party', path: `${GAME}/party`, at: '[data-entry][data-holds] [data-cut]' },
  { name: 'a place on the map', path: '/g/ocarina-of-time/world', at: '[data-place-card] .entry-tile, [data-place-card] .piece' },
  { name: 'a link to an entry, on a card', path: `${GAME}/units?e=units.eshmel`, at: '[role="dialog"] a .entry-tile, [role="dialog"] a .piece' },
];
const under = (at: Locator) => at.evaluate((el) => {
  el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)!;
  return { inside: el.contains(hit) || hit.contains(el), tag: hit.tagName, select: getComputedStyle(hit).userSelect, picture: Boolean(el.querySelector('img')) };
});

for (const p of PLACES) test(`held: ${p.name}`, async ({ page }) => {
  test.skip(test.info().project.name !== 'phone', 'a finger only');
  const errors = watch(page);
  await start(page);
  await page.goto(p.path);
  await p.first?.(page);
  const at = shown(page, p.at).first();
  await expect(at).toBeVisible();
  await page.waitForTimeout(500);
  const got = await under(at);
  expect(got).toMatchObject({ inside: true, select: 'none' });
  expect(got.tag).not.toBe('IMG');
  // Held, a card's picture opens the card's menu; the words on the card can still be picked.
  if (p.card) {
    const menu = page.locator('[data-hold-menu]').locator('visible=true'), cdp = await page.context().newCDPSession(page);
    await expect(async () => {
      const b = (await at.boundingBox())!;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
      await page.waitForTimeout(650);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(menu).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 30_000 });
    await expect(menu.getByRole('switch', { name: 'I have it' })).toBeVisible();
    await shoot(page, `hold-quiet-${p.name.replace(/\W+/g, '-')}`);
    expect(await shown(page, 'article h2, [role="dialog"] h2').first().evaluate((el) => getComputedStyle(el).userSelect)).not.toBe('none');
  }
  expect(errors).toEqual([]);
});
