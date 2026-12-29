import { test, expect, type Page } from '@playwright/test';
import { watch, shoot, supabaseUrl, fakeSignIn, json } from './helpers';

// Videos (docs/blocks/videos.md, "Many videos on one spot"): the database is stood in for (page.route), so a spot
// can have exactly the videos a test needs, and a test account can be new. Opened on Iron Sword's panel.

const ITEM = '/g/fortunes-weave/items/weapons-and-magic.iron-sword';

export interface FakeVideo { id: string; title: string; helped: number; notHelped: number; plays: number; day: number; details?: Record<string, unknown> }

/** What the village saved about a video, as the database gives it. */
const saved = (id: string, title: string, channel: string, more: Record<string, unknown> = {}) => ({
  youtube_id: id, state: 'ok', title, thumb_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, seconds: 754, published_at: '2026-11-03T12:00:00Z', views: 5234, likes: 310,
  channel: { id: `UC${id.padEnd(22, 'x')}`, name: channel, handle: null, avatar_url: 'https://yt3.ggpht.com/test-avatar', subscribers: 12300 }, ...more,
});
/** What /api/videos/lookup answers for a video that can be added. */
const LOOKED_UP = {
  ok: true, title: 'My better video', thumb: 'https://i.ytimg.com/vi/newvideo999/hqdefault.jpg', seconds: 754, publishedAt: '2026-11-03T12:00:00Z', views: 5234, likes: 310,
  channel: 'Me', channelId: 'UCxxxxxxxxxxxxxxxxxxxxxx', channelUrl: 'https://www.youtube.com/@me', avatar: 'https://yt3.ggpht.com/test-avatar', subscribers: 12300,
};

/** Five videos whose rank is plain from their numbers: votes, then plays, then newest. */
export const FIVE: FakeVideo[] = [
  { id: 'testvideo01', title: 'Second: 2 votes, 10 plays', helped: 2, notHelped: 0, plays: 10, day: 1 },
  { id: 'testvideo02', title: 'Fourth: no votes, 50 plays, newer', helped: 0, notHelped: 0, plays: 50, day: 5 },
  { id: 'testvideo03', title: 'First: 4 votes', helped: 5, notHelped: 1, plays: 0, day: 2 },
  { id: 'testvideo04', title: 'Fifth: no votes, 50 plays, older', helped: 1, notHelped: 1, plays: 50, day: 3 },
  { id: 'testvideo05', title: 'Third: 2 votes, 3 plays', helped: 2, notHelped: 0, plays: 3, day: 4 },
];
const COLORS = ['#e4572e', '#2e86ab', '#3bb273', '#7768ae', '#f3a712'];

/**
 * Stands in for the database's videos and YouTube for one page. `onInsert` answers adding a video (the inserted row
 * in, the answer out); everything else of the database's goes through as a signed-out visitor.
 */
export async function fakeVideos(page: Page, videos: FakeVideo[], opts: { onInsert?: (row: Record<string, unknown>) => { status: number; body: unknown }; lookup?: (id: string) => { status?: number; body: unknown } } = {}) {
  const base = supabaseUrl();
  const plays: string[] = [];
  const backed: string[] = [];
  const lookedUp: string[] = [];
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
  await page.route(`${base}/rest/v1/youtube_videos*`, (route) => json(route, videos.map((v) => saved(v.id, v.title, `Creator ${v.id.slice(-2)}`, v.details))));
  await page.route('**/api/videos/lookup', (route) => {
    const { id } = JSON.parse(route.request().postData() ?? '{}');
    lookedUp.push(id);
    const a = opts.lookup?.(id) ?? { body: LOOKED_UP };
    return json(route, a.body, a.status ?? 200);
  });
  // The channels' pictures, stood in for.
  await page.route('https://yt3.ggpht.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88"><rect width="88" height="88" fill="#7768ae"/></svg>' }));
  // Thumbnails: a colored picture with the video's number, so the order shows in screenshots.
  await page.route('https://i.ytimg.com/**', (route) => {
    const id = route.request().url().split('/vi/')[1]?.split('/')[0] ?? '';
    const n = Number(id.slice(-2)) || 0;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="${COLORS[(n - 1 + 5) % 5] ?? '#555'}"/><text x="28" y="120" font-size="110" font-family="sans-serif" font-weight="bold" fill="#fff">${n ? '#' + n : 'new'}</text></svg>`;
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
  });
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body style="background:#000"></body></html>' }));
  return { plays, backed, lookedUp };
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

// The card fills itself (Build 56) -----------------------------------------------------------------------------------

test('a card says who made it and how it is doing, with a clear Subscribe button beside the name', async ({ page }) => {
  const errors = watch(page), google: string[] = [];
  page.on('request', (r) => { if (r.url().includes('apis.google.com')) google.push(r.url()); });
  // 390 wide, as an iPhone.
  if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
  await fakeVideos(page, FIVE.map((v) => ({ ...v })));
  const part = await videosPart(page);
  await part.scrollIntoViewIfNeeded();
  const creator = part.getByRole('link', { name: 'By Creator 03, on YouTube' });
  await expect(creator).toContainText('12.3K subscribers');
  await expect(part.locator('img[src*="yt3.ggpht.com"]')).toBeVisible();
  await expect(part.getByText(/5\.2K views · .*2026/)).toBeVisible();
  await expect(part.getByText('12:34')).toBeVisible();
  const subscribe = part.getByRole('link', { name: 'Subscribe to Creator 03 on YouTube' });
  const ready = async () => {
    await expect(subscribe).toHaveText('Subscribe');
    await expect(subscribe).toHaveAttribute('href', 'https://www.youtube.com/channel/UCtestvideo03xxxxxxxxxxx?sub_confirmation=1');
    await expect(subscribe).toHaveAttribute('target', '_blank');
    // Whole, beside the name and never over it.
    const [a, b] = [await creator.boundingBox(), await subscribe.boundingBox()];
    expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  };
  await ready();
  await shoot(page, 'videos-card');
  // Playing it: the big card has it too.
  await part.getByRole('button', { name: 'Play First: 4 votes' }).first().click();
  await expect(part.getByRole('button', { name: 'Close the video' })).toBeVisible();
  await ready();
  await shoot(page, 'videos-card-playing');
  // And each video in the sheet, for its own channel.
  await part.getByRole('button', { name: '4 more videos' }).click();
  await expect(page.getByRole('dialog', { name: 'More videos about Iron Sword' }).getByRole('link', { name: /^Subscribe to Creator/ })).toHaveCount(4);
  await expect(page.getByText('Featured on Village')).toHaveCount(0);
  expect(google).toEqual([]);
  expect(errors).toEqual([]);
});

test('hidden numbers are left off, and a video players can\'t watch any more isn\'t shown', async ({ page }) => {
  const errors = watch(page);
  await fakeVideos(page, [
    { ...FIVE[2], details: { state: 'gone', title: null, channel: null, views: null } },
    { ...FIVE[0], details: { views: null, likes: null, seconds: null } },
  ]);
  const part = await videosPart(page);
  await expect(part.getByRole('button', { name: /^Play Second/ }).first()).toBeVisible();
  await expect(part.getByText('First: 4 votes')).toHaveCount(0);
  await expect(part.getByRole('button', { name: /more videos?$/ })).toHaveCount(0);
  await expect(part.getByText(/views|\b0:00\b/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('every form of link fills the card in', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  const fake = await fakeVideos(page, [{ ...FIVE[2] }]);
  const part = await videosPart(page);
  await part.getByRole('button', { name: 'Add a video' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add a video' }), box = sheet.getByLabel('YouTube link');
  const forms: [string, string, string][] = [
    ['https://www.youtube.com/watch?v=linkform001', 'linkform001', ''],
    ['https://www.youtube.com/watch?v=linkform002&t=272s', 'linkform002', '4:32'],
    ['https://youtu.be/linkform003', 'linkform003', ''],
    ['youtu.be/linkform004?t=90', 'linkform004', '1:30'],
    ['https://youtube.com/shorts/linkform005', 'linkform005', ''],
    ['https://m.youtube.com/shorts/linkform006?t=5', 'linkform006', '0:05'],
  ];
  for (const [link, id, start] of forms) {
    await box.fill(link);
    await expect.poll(() => fake.lookedUp.at(-1)).toBe(id);
    await expect(sheet.getByText('My better video')).toBeVisible();
    await expect(sheet.getByText(/5\.2K views · .*2026/)).toBeVisible();
    await expect(sheet.getByText('310 likes · 12.3K subscribers')).toBeVisible();
    await expect(sheet.getByLabel(/^Start at/)).toHaveValue(start);
    await expect(sheet.getByRole('button', { name: 'Add video' })).toBeEnabled();
  }
  await shoot(page, 'videos-filled');
  expect(errors).toEqual([]);
});

test('a bad link, a private video and a tired YouTube each say so, and nothing can be added', async ({ page }) => {
  const errors = watch(page);
  await fakeSignIn(page, 30);
  let inserted = 0;
  await fakeVideos(page, [{ ...FIVE[2] }], {
    onInsert: () => { inserted++; return { status: 201, body: {} }; },
    lookup: (id) => (id === 'privatevid1' ? { body: { ok: false, reason: 'gone' } } : { status: 502, body: { error: 'Couldn’t reach YouTube. Try again in a moment.' } }),
  });
  const part = await videosPart(page);
  await part.getByRole('button', { name: 'Add a video' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add a video' }), box = sheet.getByLabel('YouTube link'), add = sheet.getByRole('button', { name: 'Add video' });
  await box.fill('https://www.youtube.com/@somechannel');
  await expect(sheet.getByText(/doesn’t look like a link to a YouTube video/)).toBeVisible();
  await expect(add).toBeDisabled();
  await box.fill('https://youtu.be/privatevid1');
  await expect(sheet.getByRole('alert')).toHaveText('That video is private, deleted, or the link is wrong, so it can’t be added.');
  await expect(add).toBeDisabled();
  await shoot(page, 'videos-private');
  await box.fill('https://youtu.be/youtubedown');
  await expect(sheet.getByRole('alert')).toHaveText('Couldn’t reach YouTube. Try again in a moment.');
  await expect(add).toBeDisabled();
  expect(inserted).toBe(0);
  expect(errors.filter((x) => !/502/.test(x))).toEqual([]);
});
