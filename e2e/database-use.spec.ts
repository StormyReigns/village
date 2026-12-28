import { test, expect, type Page } from '@playwright/test';
import { fakeSignIn, supabaseUrl, watch } from './helpers';

// The site asks the database for no more than it needs (docs/database-use.md): who's signed in once a page, a chat once,
// a signed-out read without asking the browser's permission, and no live line for someone only reading.

const GAME = 'fortunes-weave', ME = '99999999-9999-4999-8999-999999999999';

/** What the page asks the database, as it asks it. */
function asks(page: Page) {
  const seen: { path: string; url: string; headers: Record<string, string> }[] = [];
  page.on('request', (r) => {
    if (r.method() === 'GET' && r.url().startsWith(`${supabaseUrl()}/rest/v1/`)) seen.push({ path: new URL(r.url()).pathname.split('/').pop()!, url: decodeURIComponent(r.url()), headers: r.headers() });
  });
  return seen;
}
const settled = (page: Page) => page.waitForLoadState('networkidle').catch(() => {});

test('who is signed in is asked once, however many parts of the page want to know, and not again on the next page', async ({ page }) => {
  await fakeSignIn(page);
  const errors = watch(page), seen = asks(page);
  const mine = () => [seen.filter((r) => r.path === 'profiles' && r.url.includes(`id=eq.${ME}`)).length, seen.filter((r) => r.path === 'moderators').length];
  await page.goto(`/g/${GAME}`);
  await expect(page.getByRole('button', { name: /Signed in as/ }).first()).toBeVisible();
  await settled(page);
  expect(mine()).toEqual([1, 1]);
  await page.getByRole('link', { name: /Items/ }).first().click();
  await page.waitForURL(`**/g/${GAME}/items`);
  await settled(page);
  expect(mine()).toEqual([1, 1]);
  expect(errors).toEqual([]);
});

test('the Workshop reads its chat and its Drafts once for someone signed in', async ({ page }) => {
  await fakeSignIn(page);
  const seen = asks(page);
  // The first page after signing in, this device doesn't know them yet.
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('village:me'))).not.toBeNull();
  seen.length = 0;
  await page.goto(`/g/${GAME}/workshop`);
  await expect(page.locator('li.msg').first()).toBeAttached();
  await settled(page);
  expect(seen.filter((r) => r.path === 'chat_messages' && r.url.includes('select=*') && r.url.includes('limit=300')).length).toBe(1);
  expect(seen.filter((r) => r.path === 'drafts' && r.url.includes('limit=200') && r.url.includes('content')).length).toBe(1);
  expect(seen.filter((r) => r.path === 'draft_scores').length).toBe(1);
});

test('a visitor reads a game with plain requests and holds no live line open', async ({ page }) => {
  let lines = 0;
  page.on('websocket', () => { lines += 1; });
  const errors = watch(page), seen = asks(page);
  await page.goto(`/g/${GAME}/items`);
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  await settled(page);
  for (const r of seen) {
    expect(r.url).toContain('apikey=');
    expect(Object.keys(r.headers).filter((h) => ['authorization', 'apikey', 'x-client-info', 'accept-profile'].includes(h)), r.url).toEqual([]);
  }
  expect(lines).toBe(0);
  expect(errors).toEqual([]);
});
