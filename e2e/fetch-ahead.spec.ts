import { test, expect, type Page } from '@playwright/test';
import { watch } from './helpers';

// What a game Page fetches besides itself (audit A9-2, src/components/SoonLink.tsx): its game's own Pages, then the forum once the
// page is idle, and nothing of the Workshop, the front page or your account until a finger or the mouse reaches the way there.
const GAME = '/g/fortunes-weave';
const AWAY = new RegExp(`^(/|/me|/inbox|/staff|/forums?|${GAME}/(workshop|forum)(/.*)?)$`);

/** The screens this page asks the site for, as Next does for a link: by path, in order. */
function asked(page: Page) {
  const paths: string[] = [];
  page.on('request', (r) => { if (r.headers().rsc) paths.push(new URL(r.url()).pathname); });
  return paths;
}
const phone = () => test.info().project.name === 'phone';

test('a game Page fetches no other part of the site ahead, and the KB of scripts it sends', async ({ page }) => {
  const errors = watch(page), paths = asked(page), cdp = await page.context().newCDPSession(page);
  const scripts = new Map<string, number>();
  await cdp.send('Network.enable');
  cdp.on('Network.responseReceived', (e) => { if (e.type === 'Script' || /\.js(\?|$)/.test(e.response.url)) scripts.set(e.requestId, 0); });
  cdp.on('Network.loadingFinished', (e) => { if (scripts.has(e.requestId)) scripts.set(e.requestId, e.encodedDataLength); });
  for (const at of ['', '/items', '/units']) {
    scripts.clear(); paths.length = 0;
    // As a first visit: nothing kept from the last one.
    await cdp.send('Network.clearBrowserCache');
    await page.goto(GAME + at);
    test.skip(await page.evaluate(() => [...document.scripts].some((s) => s.src.includes('hmr-client'))), 'Next fetches links ahead only in a real build');
    await expect(page.locator('main h1:visible').first()).toBeVisible();
    // Long enough for the links on the screen, and for the fix form, which comes when the page is idle (FixSheet.tsx).
    await page.waitForTimeout(6000);
    await page.waitForLoadState('networkidle');
    console.log(`${test.info().project.name} ${GAME + at}: ${Math.round([...scripts.values()].reduce((a, b) => a + b, 0) / 1024)} KB of scripts in ${scripts.size} files`);
    expect(paths.filter((p) => AWAY.test(p)), `fetched ahead on ${at || 'the home'}`).toEqual([]);
  }
  expect(paths.some((p) => p.startsWith(`${GAME}/`)), 'the game’s own Pages still are').toBe(true);
  expect(errors).toEqual([]);
});

test('the forum comes by itself once the page is idle; the Workshop and the front page as they’re reached for, before the tap', async ({ page }) => {
  const errors = watch(page), paths = asked(page);
  await page.goto(`${GAME}/items`);
  await expect(page.locator('main h1:visible').first()).toBeVisible();
  await expect.poll(() => paths, { message: 'the forum, untouched' }).toContain(`${GAME}/forums`);
  const forum = phone() ? page.locator('[data-forum-tab]:visible').first() : page.locator('[data-forum-tile]:visible');
  for (const [link, to] of [[page.locator('.work-button:visible'), `${GAME}/workshop`], [page.locator('.header-logo:visible'), '/']] as const) {
    expect(paths, `${to} before it's touched`).not.toContain(to);
    if (phone()) await link.dispatchEvent('touchstart'); else await link.hover();
    await expect.poll(() => paths, { message: `${to} once it's touched` }).toContain(to);
  }
  // Nothing has been opened yet, and the tap still goes there.
  await expect(page).toHaveURL(new RegExp(`${GAME}/items$`));
  await forum.click();
  await expect(page).toHaveURL(/\/forums/);
  expect(errors).toEqual([]);
});

test('a Block’s "+" opens its sheet over the app and fetches no Workshop', async ({ page }) => {
  const paths = asked(page);
  await page.goto(`${GAME}/items`);
  const plus = page.getByRole('link', { name: /^Add to / }).locator('visible=true').first();
  if (phone()) await plus.dispatchEvent('touchstart'); else await plus.hover();
  await plus.click();
  await expect(page.getByRole('dialog').first()).toBeVisible();
  expect(paths.filter((p) => p.endsWith('/workshop'))).toEqual([]);
  await expect(page).toHaveURL(new RegExp(`${GAME}/items$`));
});
