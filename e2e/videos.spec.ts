import { test, expect, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { watch, shoot } from './helpers';

// Videos (docs/blocks/videos.md, "Many videos on one spot"): the database is stood in for (page.route), so a spot
// can have exactly the videos a test needs, and a test account can be new. Opened on Iron Sword's panel.

const ITEM = '/g/fortunes-weave/items/weapons-and-magic.iron-sword';

/** The Supabase address the site uses, from .env.local (the dev server's own). */
function supabaseUrl(): string {
  try {
    const env = readFileSync('.env.local', 'utf8');
    return /NEXT_PUBLIC_SUPABASE_URL=(\S+)/.exec(env)?.[1] ?? '';
  } catch { return ''; }
}

export interface FakeVideo { id: string; title: string; helped: number; notHelped: number; plays: number; day: number }

/** Five videos whose rank is plain from their numbers: votes, then plays, then newest. */
export const FIVE: FakeVideo[] = [
  { id: 'testvideo01', title: 'Second: 2 votes, 10 plays', helped: 2, notHelped: 0, plays: 10, day: 1 },
  { id: 'testvideo02', title: 'Fourth: no votes, 50 plays, newer', helped: 0, notHelped: 0, plays: 50, day: 5 },
  { id: 'testvideo03', title: 'First: 4 votes', helped: 5, notHelped: 1, plays: 0, day: 2 },
  { id: 'testvideo04', title: 'Fifth: no votes, 50 plays, older', helped: 1, notHelped: 1, plays: 50, day: 3 },
  { id: 'testvideo05', title: 'Third: 2 votes, 3 plays', helped: 2, notHelped: 0, plays: 3, day: 4 },
];
const COLORS = ['#e4572e', '#2e86ab', '#3bb273', '#7768ae', '#f3a712'];

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/**
 * Stands in for the database's videos and YouTube for one page. `onInsert` answers adding a video (the inserted row
 * in, the answer out); everything else of the database's goes through as a signed-out visitor.
 */
export async function fakeVideos(page: Page, videos: FakeVideo[], opts: { onInsert?: (row: Record<string, unknown>) => { status: number; body: unknown } } = {}) {
  const base = supabaseUrl();
  const plays: string[] = [];
  const backed: string[] = [];
  const rows = () => videos.map((v) => ({
    id: `00000000-0000-0000-0000-0000000000${v.id.slice(-2)}`, game_id: 'fortunes-weave', youtube_id: v.id, start_seconds: v.day === 2 ? 272 : 0,
    added_by: null, created_at: `2026-12-0${v.day}T12:00:00Z`,
  }));
  await page.route(`${base}/rest/v1/videos*`, async (route) => {
    if (route.request().method() === 'POST') {
      const row = JSON.parse(route.request().postData() ?? '{}');
      const a = opts.onInsert?.(row) ?? { status: 201, body: { id: '00000000-0000-0000-0000-0000000000ff' } };
      if (a.status < 300) videos.push({ id: row.youtube_id, title: 'Mine', helped: 0, notHelped: 0, plays: 0, day: 9 });
      return json(route, a.body, a.status);
    }
    return json(route, rows());
  });
  await page.route(`${base}/rest/v1/rpc/video_tallies`, (route) => json(route, videos.map((v, i) => ({
    video_id: rows()[i].id, helped: v.helped, not_helped: v.notHelped, plays: v.plays,
  }))));
  await page.route(`${base}/rest/v1/rpc/count_video_play`, (route) => { plays.push(JSON.parse(route.request().postData() ?? '{}').v); return json(route, null); });
  await page.route(`${base}/rest/v1/rpc/back_my_video`, (route) => { backed.push(JSON.parse(route.request().postData() ?? '{}').v); return json(route, null); });
  await page.route(`${base}/rest/v1/video_votes*`, (route) => json(route, []));
  await page.route('**/api/video-info/*', (route) => {
    const id = route.request().url().split('/').pop()!;
    const v = videos.find((x) => x.id === id);
    return json(route, { ok: true, title: v?.title ?? 'My better video', channel: v ? `Creator ${id.slice(-2)}` : 'Me', channelUrl: null });
  });
  // Thumbnails: a colored picture with the video's number, so the order shows in screenshots.
  await page.route('https://i.ytimg.com/**', (route) => {
    const id = route.request().url().split('/vi/')[1]?.split('/')[0] ?? '';
    const n = Number(id.slice(-2)) || 0;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="${COLORS[(n - 1 + 5) % 5] ?? '#555'}"/><text x="28" y="120" font-size="110" font-family="sans-serif" font-weight="bold" fill="#fff">${n ? '#' + n : 'new'}</text></svg>`;
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
  });
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body style="background:#000"></body></html>' }));
  return { plays, backed };
}

/**
 * Signs in a made-up account, `daysOld` days old: a session cookie (for the site being tested) its Supabase client reads, and the
 * database's answers about who that is. Other database requests go through as a signed-out visitor.
 */
export async function fakeSignIn(page: Page, daysOld = 1) {
  const base = supabaseUrl();
  const ref = new URL(base).hostname.split('.')[0];
  const id = '99999999-9999-4999-8999-999999999999';
  const created = new Date(Date.now() - daysOld * 86400000).toISOString();
  const user = { id, aud: 'authenticated', role: 'authenticated', email: 'new@example.test', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: created };
  const b64 = (s: string) => Buffer.from(s).toString('base64url');
  const token = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ sub: id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.sig`;
  const session = { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'fake', user };
  await page.context().addCookies([{ name: `sb-${ref}-auth-token`, value: 'base64-' + b64(JSON.stringify(session)), url: test.info().project.use.baseURL ?? 'http://localhost:3000' }]);
  await page.route(`${base}/auth/v1/**`, (route) => json(route, route.request().url().includes('/user') ? user : {}));
  await page.route(`${base}/rest/v1/profiles*`, (route) => {
    const profile = { id, username: 'newcomer', display_name: 'Newcomer', is_founder: false, created_at: created };
    return json(route, route.request().headers().accept?.includes('vnd.pgrst.object') ? profile : [profile]);
  });
  await page.route(`${base}/rest/v1/moderators*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/flags*`, (route) => json(route, []));
  // Anything else goes to the real database as a visitor (the made-up token would be refused).
  await page.route(`${base}/rest/v1/**`, (route) => {
    const h = route.request().headers();
    return route.fallback({ headers: { ...h, authorization: `Bearer ${h.apikey}` } });
  });
}

async function openItem(page: Page) {
  await page.goto(ITEM);
  const panel = page.getByRole('dialog', { name: 'Iron Sword' });
  await expect(panel).toBeVisible();
  return panel;
}

async function videosPart(page: Page) {
  const panel = await openItem(page);
  const part = panel.getByRole('region', { name: 'Videos' });
  await expect(part).toBeVisible();
  return part;
}

test('a spot with one video shows no "+N more"', async ({ page }) => {
  const errors = watch(page);
  await fakeVideos(page, [{ ...FIVE[2] }]);
  const part = await videosPart(page);
  await expect(part.getByRole('button', { name: /Play First: 4 votes/ }).first()).toBeVisible();
  await expect(part.getByRole('button', { name: /more videos?$/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a spot with 5 videos shows the top one and "+4 more", in rank order, and Back closes the sheet', async ({ page }) => {
  const errors = watch(page);
  await fakeVideos(page, FIVE.map((v) => ({ ...v })));
  const part = await videosPart(page);
  // Only the top one up front.
  await expect(part.locator('button[aria-label^="Play "]')).toHaveCount(1);
  await expect(part.getByRole('button', { name: 'Play First: 4 votes' }).first()).toBeVisible();
  const more = part.getByRole('button', { name: '4 more videos' });
  await expect(more).toHaveText('+4 more');
  await more.click();
  const sheet = page.getByRole('dialog', { name: 'More videos about Iron Sword' });
  await expect(sheet).toBeVisible();
  const order = () => sheet.locator('li button[aria-label^="Play "]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')!.slice(5)));
  await expect.poll(order).toEqual(['Second: 2 votes, 10 plays', 'Third: 2 votes, 3 plays', 'Fourth: no votes, 50 plays, newer', 'Fifth: no votes, 50 plays, older']);
  // Each with its vote buttons.
  await expect(sheet.getByText('This helped')).toHaveCount(4);
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Iron Sword' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the player loads only after a tap, and the tap counts a play', async ({ page }) => {
  const errors = watch(page);
  const fake = await fakeVideos(page, FIVE.map((v) => ({ ...v })));
  const part = await videosPart(page);
  await page.waitForTimeout(800);
  await expect(page.locator('iframe[src*="youtube"]')).toHaveCount(0);
  await part.getByRole('button', { name: 'Play First: 4 votes' }).first().click();
  const player = page.locator('iframe[src*="youtube-nocookie.com/embed/testvideo03"]');
  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute('src', /start=272/);
  await expect.poll(() => fake.plays.length).toBe(1);
  expect(errors).toEqual([]);
});

test('playing one from the sheet closes it and plays it up front', async ({ page }) => {
  const errors = watch(page);
  await fakeVideos(page, FIVE.map((v) => ({ ...v })));
  const part = await videosPart(page);
  await part.getByRole('button', { name: '4 more videos' }).click();
  const sheet = page.getByRole('dialog', { name: 'More videos about Iron Sword' });
  await sheet.getByRole('button', { name: 'Play Third: 2 votes, 3 plays' }).first().click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('iframe[src*="embed/testvideo05"]')).toHaveCount(1);
  await expect(part.getByRole('button', { name: '4 more videos' })).toBeVisible();
  expect(errors).toEqual([]);
});

async function pasteVideo(page: Page, part: ReturnType<Page['getByRole']>) {
  await part.getByRole('button', { name: 'Add a video' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add a video' });
  await sheet.getByLabel('YouTube link').fill('https://youtu.be/newvideo999');
  await expect(sheet.getByText('Is this the one?')).toBeVisible();
  return sheet;
}

test('"Is yours better than this one?" shows at 3 or more videos', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  const fake = await fakeVideos(page, FIVE.slice(0, 3).map((v) => ({ ...v })));
  const part = await videosPart(page);
  const sheet = await pasteVideo(page, part);
  await sheet.getByRole('button', { name: 'Add video' }).click();
  await expect(sheet.getByText('Is yours better than this one?')).toBeVisible();
  await expect(sheet.getByText('On top now')).toBeVisible();
  await shoot(page, 'videos-better');
  await sheet.getByRole('button', { name: 'Yes, mine’s better' }).click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => fake.backed.length).toBe(1);
  expect(errors).toEqual([]);
});

test('under 3 videos, adding works as before', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  const fake = await fakeVideos(page, FIVE.slice(0, 2).map((v) => ({ ...v })));
  const part = await videosPart(page);
  const sheet = await pasteVideo(page, part);
  await sheet.getByRole('button', { name: 'Add video' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('Is yours better than this one?')).toHaveCount(0);
  expect(fake.backed).toEqual([]);
  await expect(part.getByRole('button', { name: '2 more videos' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a new account\'s 4th video in a day is refused, saying when they can add again', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 1);
  const again = new Date(Date.now() + 5 * 3600000).toISOString();
  await fakeVideos(page, FIVE.slice(0, 1).map((v) => ({ ...v })), {
    onInsert: () => ({ status: 400, body: { code: 'P0001', message: 'New accounts can add 3 videos a day.', details: null, hint: `again:${again}` } }),
  });
  const part = await videosPart(page);
  const sheet = await pasteVideo(page, part);
  await sheet.getByRole('button', { name: 'Add video' }).click();
  await expect(sheet.getByRole('alert')).toHaveText(/^New accounts can add 3 videos a day\. You can add another (tomorrow )?at \d{1,2}:\d{2}\s?[AP]M\.$/i);
  // The refused request is the only console error (the browser logs the 400).
  expect(errors.filter((e) => !/400/.test(e))).toEqual([]);
});

for (const skin of ['clean', 'fantasy'] as const) {
  test(`after: a spot with several videos, and its sheet (${skin})`, async ({ page }) => {
    const errors = watch(page);
    if (skin !== 'clean') await page.addInitScript((s) => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(s)), skin);
    await fakeVideos(page, FIVE.map((v) => ({ ...v })));
    const part = await videosPart(page);
    await part.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await shoot(page, `videos-after-${skin}`);
    await part.getByRole('button', { name: '4 more videos' }).click();
    await expect(page.getByRole('dialog', { name: 'More videos about Iron Sword' })).toBeVisible();
    await page.waitForTimeout(600);
    await shoot(page, `videos-sheet-${skin}`);
    expect(errors).toEqual([]);
  });
}
