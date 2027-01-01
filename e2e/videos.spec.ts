import { test, expect, type Locator, type Page } from '@playwright/test';
import { CAST } from '../scripts/test-games.mjs';
import { asksItself, watch, shoot, supabaseUrl, fakeSignIn, json } from './helpers';

// Videos (docs/blocks/videos.md, "Several videos on one spot"): the database is stood in for (page.route), so a spot
// can have exactly the videos a test needs, and a test account can be new. Opened on Iron Sword's panel.

const ITEM = '/g/fortunes-weave/items/weapons-and-magic.iron-sword';

/** `score` and `pinned` as the database worked them out; `on`: a video on another entry, for a guide that links to it. */
export interface FakeVideo { id: string; title: string; score: number; pinned?: number; helped?: number; /** On a guide: added by someone who didn't build it. */ passing?: boolean; /** You like it. */ liked?: boolean; day: number; on?: { page: string; block: string; slug: string }; details?: Record<string, unknown> }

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

/** Five videos, out of order: the row sorts them by score. */
export const FIVE: FakeVideo[] = [
  { id: 'testvideo01', title: 'Second film', score: 600, day: 1 },
  { id: 'testvideo02', title: 'Fourth film, newer', score: 200, day: 5 },
  { id: 'testvideo03', title: 'First film', score: 700, helped: 5, day: 2 },
  { id: 'testvideo04', title: 'Fifth film, older', score: 200, day: 3 },
  { id: 'testvideo05', title: 'Third film', score: 500, day: 4 },
];
const IN_ORDER = ['First film', 'Second film', 'Third film', 'Fourth film, newer', 'Fifth film, older'];
const COLORS = ['#e4572e', '#2e86ab', '#3bb273', '#7768ae', '#f3a712'];

/** YouTube's player, stood in for: it says which video it's on, and answers the messages the real one does (YouTubeFrame). */
const PLAYER = `<html><body style="background:#000;color:#fff;font:40px sans-serif"><script>
  let id = location.pathname.split('/').pop(); const say = (m) => parent.postMessage(JSON.stringify(m), '*');
  const show = () => { document.body.dataset.video = id; say({ event: 'infoDelivery', info: { videoData: { video_id: id } } }); };
  show();
  onmessage = (e) => { const m = JSON.parse(e.data); if (m.event === 'listening') { say({ event: 'onReady' }); show(); } if (m.func === 'loadVideoById') { id = m.args[0]; show(); } };
</script></body></html>`;

/**
 * Stands in for the database's videos and YouTube for one page. `onInsert` answers adding a video (the inserted row
 * in, the answer out); everything else of the database's goes through as a signed-out visitor.
 */
export async function fakeVideos(page: Page, videos: FakeVideo[], opts: { /** A pasted video was here before: who took it down, and the likes it comes back with. */ removed?: { by: 'yours' | 'player' | 'staff'; helped?: number }; onInsert?: (row: Record<string, unknown>) => { status: number; body: unknown }; lookup?: (id: string) => { status?: number; body: unknown }; /** Saving a like: how long it takes, or why it's refused. */ saveLike?: () => Promise<string | void> } = {}) {
  const base = supabaseUrl();
  const plays: string[] = [];
  const backed: string[] = [];
  const lookedUp: string[] = [];
  const pins: { v: string; p_on: boolean }[] = [];
  const asked: string[] = [];
  const likes: string[] = [];
  const rows = () => videos.map((v) => ({
    id: `00000000-0000-0000-0000-0000000000${v.id.slice(-2)}`, game_id: 'fortunes-weave', score: v.score, pinned: v.pinned ?? null,
    ...(v.on ? { card: { slug: v.on.slug, block_key: v.on.block, block: { page_key: v.on.page } } } : {}), youtube_id: v.id, start_seconds: v.day === 2 ? 272 : 0,
    added_by: null, created_at: `2026-12-0${v.day}T12:00:00Z`,
  }));
  await page.route(`${base}/rest/v1/videos*`, async (route) => {
    const q = new URL(route.request().url()).searchParams, slugs = q.get('card.slug');
    asked.push(slugs ?? q.get('block_key') ?? 'own');
    // The entry's own, or those on the entries a guide links to.
    return json(route, q.get('block_key') ? [] : rows().filter((_, i) => (slugs ? Boolean(videos[i].on && slugs.includes(videos[i].on!.slug)) : !videos[i].on)));
  });
  // Adding one, new or taken down earlier: one function does both.
  await page.route(`${base}/rest/v1/rpc/add_video`, (route) => {
    const p = route.request().postDataJSON(), a = opts.onInsert?.({ card_id: p.p_card, youtube_id: p.p_youtube_id, start_seconds: p.p_start });
    if (a && a.status >= 300) return json(route, a.body, a.status);
    videos.push({ id: p.p_youtube_id, title: 'Mine', score: 0, day: 9, helped: opts.removed?.helped });
    return json(route, '00000000-0000-0000-0000-0000000000ff');
  });
  await page.route(`${base}/rest/v1/rpc/video_removed_here`, (route) => json(route, opts.removed?.by ?? null));
  await page.route(`${base}/rest/v1/rpc/pin_video`, (route) => { pins.push(route.request().postDataJSON()); return json(route, null); });
  await page.route(`${base}/rest/v1/rpc/video_tallies`, (route) => json(route, videos.map((v, i) => ({
    video_id: rows()[i].id, helped: v.helped ?? 0, not_helped: 0, plays: 0,
  }))));
  await page.route(`${base}/rest/v1/rpc/count_video_play`, (route) => { plays.push(JSON.parse(route.request().postData() ?? '{}').v); return json(route, null); });
  await page.route(`${base}/rest/v1/rpc/back_my_video`, (route) => { backed.push(JSON.parse(route.request().postData() ?? '{}').v); return json(route, null); });
  // Your likes: read, saved and taken back.
  await page.route(`${base}/rest/v1/video_votes*`, async (route) => {
    const r = route.request(), method = r.method();
    if (method === 'GET') return json(route, rows().filter((_, i) => videos[i].liked).map((v) => ({ video_id: v.id })));
    const id = method === 'POST' ? r.postDataJSON().video_id : new URL(r.url()).searchParams.get('video_id')?.slice(3);
    likes.push(method === 'POST' ? 'like' : 'take back');
    const no = await opts.saveLike?.();
    if (no) return json(route, { code: 'P0001', message: no }, 400);
    const v = videos[rows().findIndex((x) => x.id === id)];
    if (v && Boolean(v.liked) !== (method === 'POST')) { v.liked = method === 'POST'; v.helped = (v.helped ?? 0) + (v.liked ? 1 : -1); }
    return route.fulfill({ status: method === 'POST' ? 201 : 204 });
  });
  await page.route(`${base}/rest/v1/rpc/guide_passersby`, (route) => json(route, rows().filter((_, i) => videos[i].passing).map((v) => v.id)));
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
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: PLAYER }));
  return { plays, backed, lookedUp, pins, asked, likes };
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

const frames = (page: Page) => page.locator('iframe[src*="youtube"]');
const thumbs = (part: Locator) => part.getByRole('list', { name: 'Videos, best first' });
const order = (part: Locator) => thumbs(part).getByRole('button', { name: /^Play / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')!.slice(5)));
/** The one player is on this video, and nothing lies over it (in a sheet it was behind the sheet until 2026-12-29). */
const playing = async (page: Page, id: string) => {
  await expect(frames(page)).toHaveCount(1);
  await expect.poll(() => frames(page).evaluate((f) => { const r = f.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === f; })).toBe(true);
  await expect(page.frameLocator('iframe[src*="youtube"]').locator('body')).toHaveAttribute('data-video', id);
};

test('one video: the large card, no row, its saved thumbnail before play, and closing it changes nothing', async ({ page }) => {
  const errors = watch(page);
  if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
  await fakeVideos(page, [{ ...FIVE[2], details: { thumb_url: 'https://i.ytimg.com/vi/testvideo03/sddefault.jpg' } }]);
  const part = await videosPart(page);
  await expect(part.locator('button[aria-label^="Play "]')).toHaveCount(1);
  await expect(part.locator('img[src$="/testvideo03/sddefault.jpg"]')).toHaveCount(1);
  await expect(thumbs(part)).toHaveCount(0);
  await expect(frames(page)).toHaveCount(0);
  // As wide as the part, with what a card has: when it starts, and the way to YouTube.
  const player = part.getByRole('button', { name: 'Play First film' });
  const wide = async () => [Math.round((await player.boundingBox())!.width), Math.round((await part.boundingBox())!.width)];
  const [w, all] = await wide();
  expect(w).toBe(all);
  await expect(part.getByText('Starts at 4:32')).toBeVisible();
  await expect(part.getByRole('link', { name: 'Watch on YouTube' })).toBeVisible();
  const tall = (await part.boundingBox())!.height;
  test.info().annotations.push({ type: 'height of a lone video', description: `${Math.round(tall)} px` });
  await part.scrollIntoViewIfNeeded();
  await shoot(page, 'videos-one');
  await player.click();
  await playing(page, 'testvideo03');
  await expect(thumbs(part)).toHaveCount(0);
  await part.getByRole('button', { name: 'Close the video' }).click();
  await expect(frames(page)).toHaveCount(0);
  expect(await wide()).toEqual([w, all]);
  expect((await part.boundingBox())!.height).toBeCloseTo(tall, 0);
  expect(errors).toEqual([]);
});

test('several: the best in the big player, all of them in a row that swipes, and a tap plays one up there', async ({ page }) => {
  const errors = watch(page);
  if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
  const fake = await fakeVideos(page, FIVE.map((v) => ({ ...v })));
  const part = await videosPart(page), where = page.url();
  expect(await order(part)).toEqual(IN_ORDER);
  await expect(thumbs(part).locator('[aria-current]')).toHaveAttribute('aria-label', 'Play First film');
  await expect(thumbs(part).getByText('Creator 01')).toBeAttached();
  await expect(thumbs(part).getByText('12:34').first()).toBeAttached();
  await part.scrollIntoViewIfNeeded();
  await shoot(page, 'videos-row');
  // Nothing of YouTube's player before a tap.
  await page.waitForTimeout(500);
  await expect(frames(page)).toHaveCount(0);

  // The big player first, from its moment; the tap counts a play.
  await part.getByRole('button', { name: 'Play First film' }).first().click();
  await playing(page, 'testvideo03');
  await expect(frames(page)).toHaveAttribute('src', /start=272/);
  await expect.poll(() => fake.plays.length).toBe(1);

  // Swiped along, with a finger on the phone.
  const row = thumbs(part);
  await row.scrollIntoViewIfNeeded();
  const box = (await row.boundingBox())!;
  if (test.info().project.name === 'phone') {
    const cdp = await page.context().newCDPSession(page), x = Math.round(box.x + box.width - 60), y = Math.round(box.y + 40);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', by = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x - by, y }] });
    await touch('touchStart');
    for (let i = 1; i <= 12; i++) { await touch('touchMove', i * 20); await page.waitForTimeout(16); }
    await touch('touchEnd');
  } else { await page.mouse.move(box.x + 60, box.y + 40); await page.mouse.wheel(0, 400); }
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(80);

  // The same player goes on to the next video: no second one, no new one, and nothing under it moved.
  const at = (await row.boundingBox())!, opened = await frames(page).getAttribute('src');
  await row.getByRole('button', { name: 'Play Third film' }).click();
  await playing(page, 'testvideo05');
  await expect(frames(page)).toHaveAttribute('src', opened!);
  await expect(row.locator('[aria-current]')).toHaveAttribute('aria-label', 'Play Third film');
  await expect(part.getByRole('link', { name: 'By Creator 05, on YouTube' })).toBeVisible();
  expect((await row.boundingBox())!.y).toBeCloseTo(at.y, 0);
  await expect.poll(() => fake.plays.length).toBe(2);
  expect(page.url()).toBe(where);
  await shoot(page, 'videos-row-playing');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

for (const many of [true, false]) {
  test(`the entry's sheet holds still when its videos arrive late (${many ? 'five' : 'none'})`, async ({ page }) => {
    await fakeVideos(page, many ? FIVE.map((v) => ({ ...v })) : []);
    let arrive = () => {};
    const wait = new Promise<void>((done) => { arrive = done; });
    await page.route(`${supabaseUrl()}/rest/v1/videos*`, async (route) => { await wait; await route.fallback(); });
    const panel = await openItem(page);
    await expect(panel.locator('[data-videos-loading]')).toBeAttached();
    await page.waitForTimeout(700);
    const places = async () => {
      const top = Math.round((await panel.boundingBox())!.y), name = Math.round((await panel.getByRole('heading', { name: /Iron Sword/ }).first().boundingBox())!.y);
      return { top, name, got: many ? 0 : Math.round((await panel.getByRole('button', { name: 'My play: Iron Sword' }).boundingBox())!.y) };
    };
    const before = await places();
    arrive();
    await expect(panel.getByRole('region', { name: 'Videos' })).toBeVisible();
    if (many) await expect(thumbs(panel.getByRole('region', { name: 'Videos' })).getByRole('listitem')).toHaveCount(5);
    await page.waitForTimeout(400);
    expect(await places()).toEqual(before);
    await shoot(page, `videos-late-${many ? 'five' : 'none'}`);
  });
}

test('scrolled away in the sheet it plays on in the corner, in view, and a sheet on top covers it', async ({ page }) => {
  await fakeVideos(page, FIVE.map((v) => ({ ...v })));
  const part = await videosPart(page);
  await part.getByRole('button', { name: 'Play First film' }).first().click();
  await playing(page, 'testvideo03');
  await part.getByRole('button', { name: 'Pop out' }).click();
  await expect(part.getByText('Playing in the corner')).toBeVisible();
  await playing(page, 'testvideo03');
  await part.getByRole('button', { name: 'Bring it back' }).click();
  await playing(page, 'testvideo03');
  await part.getByRole('button', { name: 'Add a video' }).click();
  await expect(page.getByLabel('YouTube link')).toBeVisible();
  await expect.poll(() => page.getByRole('region', { name: /^Video: / }).evaluate((el) => el.style.zIndex)).toBe('');
});

test('a player that doesn\'t answer is replaced: still one, on the new video', async ({ page }) => {
  await fakeVideos(page, FIVE.map((v) => ({ ...v })));
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body></body></html>' }));
  const part = await videosPart(page);
  await part.getByRole('button', { name: 'Play First film' }).first().click();
  await expect(frames(page)).toHaveAttribute('src', /embed\/testvideo03/);
  await thumbs(part).getByRole('button', { name: 'Play Second film' }).click();
  await expect(frames(page)).toHaveAttribute('src', /embed\/testvideo01/);
  await expect(frames(page)).toHaveCount(1);
});

test('a pinned video shows first whatever its score, and a moderator pins and unpins', async ({ page }) => {
  const errors = watch(page), base = supabaseUrl();
  await fakeSignIn(page, 30);
  await page.route(`${base}/rest/v1/profiles*`, (route) => {
    const me = { id: '99999999-9999-4999-8999-999999999999', username: 'newcomer', display_name: 'Newcomer', is_founder: true, created_at: '2026-11-01T00:00:00Z' };
    return json(route, route.request().headers().accept?.includes('vnd.pgrst.object') ? me : [me]);
  });
  await page.route(`${base}/rest/v1/moderators*`, (route) => json(route, [{ game_id: null, appointed_at: '2026-11-01T00:00:00Z' }]));
  const fake = await fakeVideos(page, FIVE.map((v) => ({ ...v, pinned: v.id === 'testvideo04' ? 1 : undefined })));
  const part = await videosPart(page);
  expect(await order(part)).toEqual(['Fifth film, older', ...IN_ORDER.slice(0, 4)]);
  await expect(part.getByRole('link', { name: 'By Creator 04, on YouTube' })).toBeVisible();
  await part.getByRole('button', { name: 'Unpin this video' }).click();
  await expect.poll(() => order(part)).toEqual(IN_ORDER);
  // Another one, playing: now it leads.
  await thumbs(part).getByRole('button', { name: 'Play Third film' }).click();
  await part.getByRole('button', { name: 'Show this video first' }).click();
  await expect.poll(async () => (await order(part))[0]).toBe('Third film');
  expect(fake.pins).toEqual([{ v: '00000000-0000-0000-0000-000000000004', p_on: false }, { v: '00000000-0000-0000-0000-000000000005', p_on: true }]);
  await shoot(page, 'videos-pinned');
  expect(errors).toEqual([]);
});

test('players see no pin button', async ({ page }) => {
  await fakeSignIn(page, 30);
  await fakeVideos(page, FIVE.map((v) => ({ ...v })));
  const part = await videosPart(page);
  await expect(part.getByRole('button', { name: 'Report this video' })).toBeVisible();
  await expect(part.getByRole('button', { name: 'Show this video first' })).toHaveCount(0);
});

// Likes (Build 60) ---------------------------------------------------------------------------------------------------

const likeOf = (part: Locator) => part.getByRole('button', { name: /^Like/ });

test('one tap likes and a second takes it back, shown before it\'s saved', async ({ page }) => {
  const errors = watch(page);
  if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
  await fakeSignIn(page, 30);
  let save = () => {};
  const fake = await fakeVideos(page, FIVE.map((v) => ({ ...v })), { saveLike: () => new Promise<void>((done) => { save = done; }) });
  const part = await videosPart(page), like = likeOf(part);
  await expect(like).toHaveText('Like5');
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  // From the tap to the new count on the page, with the save still waiting.
  const ms = await like.evaluate(async (el: HTMLElement) => { const t = performance.now(); el.click(); while (el.getAttribute('aria-pressed') !== 'true') await new Promise((r) => setTimeout(r)); return performance.now() - t; });
  expect(ms).toBeLessThan(100);
  await expect(like).toHaveText('Like6');
  await shoot(page, 'videos-liked');
  // Taps while it saves: only where they end up is saved, after it.
  await like.click(); await like.click(); await like.click();
  await expect(like).toHaveText('Like5');
  expect(fake.likes).toEqual(['like']);
  save();
  await expect.poll(() => fake.likes).toEqual(['like', 'take back']);
  save();
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  // The row's order is the daily job's: a like moves nothing now.
  expect(await order(part)).toEqual(IN_ORDER);
  await expect(part.getByRole('button', { name: /helped|Didn’t help/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('a like that can\'t be saved comes undone, with a quiet note', async ({ page }) => {
  await fakeSignIn(page, 30);
  await fakeVideos(page, [{ ...FIVE[2] }], { saveLike: async () => 'Slow down a little: 120 votes an hour at most.' });
  const part = await videosPart(page), like = likeOf(part);
  await like.click();
  await expect(part.getByRole('status')).toHaveText('Slow down a little: 120 votes an hour at most.');
  await expect(like).toHaveText('Like5');
  await expect(like).toHaveAttribute('aria-pressed', 'false');
});

test('signed out, a Like asks to sign in over the page, and lands after', async ({ page }) => {
  const fake = await fakeVideos(page, [{ ...FIVE[2] }]);
  let part = await videosPart(page);
  await likeOf(part).click();
  const sheet = page.getByRole('dialog', { name: 'Sign in' });
  await expect(sheet.getByText('Sign in to like this video.')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'New here? Join with Discord' })).toBeVisible();
  await shoot(page, 'videos-like-sign-in');
  expect(fake.likes).toEqual([]);
  await fakeSignIn(page, 30);
  part = await videosPart(page);
  await expect(likeOf(part)).toHaveAttribute('aria-pressed', 'true');
  await expect(likeOf(part)).toHaveText('Like6');
  // Once: the next visit finds it liked, and saves nothing again.
  part = await videosPart(page);
  await expect(likeOf(part)).toHaveText('Like6');
  expect(fake.likes).toEqual(['like']);
});

// On a guide --------------------------------------------------------------------------------------------------------
// The made-up game's "Light the tower" names the Lantern, and in a covered step the keeper (scripts/test-games.mjs).

const GUIDE = `/g/${CAST}/guides?e=howto.light-the-tower`, LANTERN = { page: 'gear', block: 'gear', slug: 'lantern' };
const onGuide = (page: Page) => page.getByRole('region', { name: 'Videos related to this guide' });
test.describe('on a guide', () => {
  test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
  test.beforeEach(async ({ page }) => { if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 }); });

  test('its own first in the writer\'s order, then the related ones by score, no repeats', async ({ page }) => {
    const errors = watch(page);
    await fakeVideos(page, [
      { id: 'testvideo01', title: 'Related, low', score: 300, day: 1, on: LANTERN }, { id: 'testvideo02', title: 'Own two', score: 10, pinned: 2, day: 2 },
      { id: 'testvideo03', title: 'Own one', score: 5, pinned: 1, day: 3 }, { id: 'testvideo04', title: 'Related, best', score: 900, day: 4, on: LANTERN },
      // The guide's own, on the Lantern too; and one on another Block's Lantern, which isn't the one linked to.
      { id: 'testvideo02', title: 'Own two', score: 999, day: 5, on: LANTERN }, { id: 'testvideo05', title: 'Somewhere else', score: 950, day: 6, on: { ...LANTERN, page: 'other', block: 'other' } },
    ]);
    await page.goto(GUIDE);
    const part = onGuide(page);
    await expect(part).toBeVisible();
    expect(await order(part)).toEqual(['Own one', 'Own two', 'Related, best', 'Related, low']);
    await expect(page.getByText('See it done')).toHaveCount(0);
    await thumbs(part).getByRole('button', { name: 'Play Related, best' }).click();
    await playing(page, 'testvideo04');
    await expect(part.getByText('on Lantern')).toBeVisible();
    await shoot(page, 'videos-guide');
    expect(errors).toEqual([]);
  });

  test('one added in passing goes last, whatever its score, until a builder takes it in', async ({ page }) => {
    const errors = watch(page), own = { id: 'testvideo01', title: 'Own', score: 5, pinned: 1, day: 1 }, passing = { id: 'testvideo05', title: 'In passing', score: 1000, day: 6, passing: true };
    const videos: FakeVideo[] = [own, passing, { id: 'testvideo02', title: 'In passing, less liked', score: 700, day: 7, passing: true },
      { id: 'testvideo03', title: 'From a builder', score: 100, day: 3 }, { id: 'testvideo04', title: 'Related', score: 300, day: 4, on: LANTERN }];
    await fakeVideos(page, videos);
    await page.goto(GUIDE);
    await expect(onGuide(page)).toBeVisible();
    expect(await order(onGuide(page))).toEqual(['Own', 'From a builder', 'Related', 'In passing', 'In passing, less liked']);
    await shoot(page, 'videos-guide-passing');
    // Added in the editor and published, it's one of the guide's own (the database pins it).
    Object.assign(passing, { passing: false, pinned: 2 });
    await page.reload();
    await expect(onGuide(page)).toBeVisible();
    expect(await order(onGuide(page))).toEqual(['Own', 'In passing', 'From a builder', 'Related', 'In passing, less liked']);
    expect(errors).toEqual([]);
  });

  test('none of its own: the related ones are in the player', async ({ page }) => {
    await fakeVideos(page, [{ id: 'testvideo04', title: 'Related', score: 900, day: 4, on: LANTERN }]);
    await page.goto(GUIDE);
    await expect(onGuide(page).getByRole('button', { name: 'Play Related' })).toHaveCount(1);
    await expect(thumbs(onGuide(page))).toHaveCount(0);
  });

  test('neither: no video section', async ({ page }) => {
    const fake = await fakeVideos(page, []);
    await page.goto(GUIDE);
    await expect(page.getByRole('button', { name: 'Add a video' })).toBeVisible();
    await expect(onGuide(page)).toHaveCount(0);
    // It looked on the Lantern, and not on what a covered step names.
    expect(fake.asked.some((a) => a.includes('lantern'))).toBe(true);
    expect(fake.asked.some((a) => a.includes('keeper'))).toBe(false);
  });

  test('the editor: paste, put in order, use a player\'s, and it goes with the update', async ({ page }) => {
    const errors = watch(page), sent: { content: { videos?: unknown } }[] = [], base = supabaseUrl();
    await fakeSignIn(page, 30);
    await fakeVideos(page, [{ id: 'testvideo01', title: 'A player\'s find', score: 300, day: 2 }]);
    await asksItself(page);
    await page.route(`${base}/rest/v1/drafts*`, (route) => {
      if (route.request().method() !== 'POST') return json(route, []);
      sent.push(route.request().postDataJSON());
      return json(route, { id: '00000000-0000-4000-8000-0000000000d2' }, 201);
    });
    for (const x of ['draft_credits', 'draft_scores', 'draft_votes']) await page.route(`${base}/rest/v1/${x}*`, (route) => json(route, []));
    await page.goto(GUIDE);
    await expect(page.getByText('Tick each one as you do it')).toBeVisible();
    await page.getByRole('link', { name: 'Fix', exact: true }).first().click();
    const box = page.getByRole('group', { name: 'Videos' }), list = box.getByRole('list', { name: 'This guide’s videos' });
    await box.getByLabel('YouTube link').fill('https://youtu.be/newvideo999?t=90');
    await expect(list.getByText('My better video')).toBeVisible();
    await expect(list.getByLabel(/^Start at/)).toHaveValue('1:30');
    await expect(box.getByLabel('YouTube link')).toHaveValue('');
    await box.getByRole('button', { name: /^Make it one of the guide’s own/ }).click();
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await list.getByRole('button', { name: 'Move up: A player\'s find' }).click();
    await expect(list.getByRole('listitem').first()).toContainText('A player\'s find');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await box.scrollIntoViewIfNeeded();
    await shoot(page, 'videos-guide-editor');
    await page.getByRole('button', { name: /^Post my update · 1 change/ }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].content.videos).toEqual([{ id: 'testvideo01', start: 272 }, { id: 'newvideo999', start: 90 }]);
    expect(errors).toEqual([]);
  });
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
  await expect(thumbs(part).getByRole('listitem')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test.describe('one that was here before', () => {
  test.beforeEach(async ({ page }) => {
    if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
    await fakeSignIn(page, 30);
  });
  /** Pastes it and waits for what's said above it, which stands where "Is this the one?" would. */
  const paste = async (page: Page, part: Locator, says: RegExp) => {
    await part.getByRole('button', { name: 'Add a video' }).click();
    const sheet = page.getByRole('dialog', { name: 'Add a video' });
    await sheet.getByLabel('YouTube link').fill('https://youtu.be/newvideo999');
    await expect(sheet.locator('[data-video-removed]')).toHaveText(says);
    await expect(sheet.getByText('Is this the one?')).toHaveCount(0);
    return sheet;
  };

  test('your own: "Put it back", in one tap at any number of videos, and it says it\'s back', async ({ page }) => {
    const errors = watch(page), sent: Record<string, unknown>[] = [];
    await fakeVideos(page, FIVE.slice(0, 3).map((v) => ({ ...v })), { removed: { by: 'yours', helped: 3 }, onInsert: (row) => { sent.push(row); return { status: 200, body: null }; } });
    const part = await videosPart(page), sheet = await paste(page, part, /^You took this one down earlier\./);
    await sheet.getByLabel(/^Start at/).fill('4:32');
    await shoot(page, 'videos-back-yours');
    await sheet.getByRole('button', { name: 'Put it back' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(part.getByRole('status')).toHaveText('It’s back, with its 3 likes.');
    expect(sent).toMatchObject([{ youtube_id: 'newvideo999', start_seconds: 272 }]);
    await expect(thumbs(part).locator('[aria-current]')).toHaveAttribute('aria-label', 'Play Mine');
    await shoot(page, 'videos-back');
    // Picking another one ends the note.
    await thumbs(part).getByRole('button', { name: 'Play First film' }).click();
    await expect(part.getByText(/^It’s back/)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('another player\'s: it can still be added', async ({ page }) => {
    const errors = watch(page);
    await fakeVideos(page, FIVE.slice(0, 1).map((v) => ({ ...v })), { removed: { by: 'player' } });
    const part = await videosPart(page), sheet = await paste(page, part, /^Another player added this, then took it back\./);
    await shoot(page, 'videos-back-player');
    await sheet.getByRole('button', { name: 'Add video' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(thumbs(part).getByRole('listitem')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  // The chat itself isn't stood in for here, so its own refused requests aren't counted.
  test('a moderator\'s takedown: a plain no, and one tap opens the entry\'s chat with a note to the staff', async ({ page }) => {
    await fakeVideos(page, FIVE.slice(0, 1).map((v) => ({ ...v })), { removed: { by: 'staff' } });
    const part = await videosPart(page), sheet = await paste(page, part, /^A moderator took this video off Iron Sword\. So it can’t be added here again\.$/), where = page.url();
    await expect(sheet.getByRole('button', { name: /Add video|Put it back/ })).toHaveCount(0);
    await shoot(page, 'videos-back-staff');
    await sheet.getByRole('button', { name: 'Ask the staff' }).click();
    await expect(sheet).toHaveCount(0);
    const chat = page.getByRole('dialog', { name: 'Discussion: Iron Sword' });
    await expect(chat.getByRole('combobox', { name: 'Message about Iron Sword' })).toHaveValue(/^@mods Could this video come back on Iron Sword\? “My better video” https:\/\/www\.youtube\.com\/watch\?v=newvideo999$/);
    await shoot(page, 'videos-ask-staff');
    // Back leads to the card it came from.
    await page.goBack();
    await expect(chat).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Iron Sword' })).toBeVisible();
    expect(page.url()).toBe(where);
  });

  test('a moderator can put a takedown back', async ({ page }) => {
    const errors = watch(page), base = supabaseUrl();
    await page.route(`${base}/rest/v1/moderators*`, (route) => json(route, [{ game_id: null, appointed_at: '2026-11-01T00:00:00Z' }]));
    await page.route(`${base}/rest/v1/profiles*`, (route) => {
      const me = { id: '99999999-9999-4999-8999-999999999999', username: 'newcomer', display_name: 'Newcomer', is_founder: true, created_at: '2026-11-01T00:00:00Z' };
      return json(route, route.request().headers().accept?.includes('vnd.pgrst.object') ? me : [me]);
    });
    await fakeVideos(page, FIVE.slice(0, 1).map((v) => ({ ...v })), { removed: { by: 'staff' } });
    const part = await videosPart(page), sheet = await paste(page, part, /You’re a moderator here, so you can put it back\.$/);
    await expect(sheet.getByRole('button', { name: 'Ask the staff' })).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Put it back' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(part.getByRole('status')).toHaveText('It’s back.');
    expect(errors).toEqual([]);
  });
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
  test(`after: a spot with several videos (${skin})`, async ({ page }) => {
    const errors = watch(page);
    if (skin !== 'clean') await page.addInitScript((s) => localStorage.setItem('village:fortunes-weave:skin', JSON.stringify(s)), skin);
    await fakeVideos(page, FIVE.map((v) => ({ ...v })));
    const part = await videosPart(page);
    await part.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    // The one up front is ringed in yellow, whatever the skin does to edges.
    await expect(thumbs(part).locator('[aria-current] > span').first()).toHaveCSS('outline', /3px solid rgb\(255, 197, 61\)/);
    await shoot(page, `videos-after-${skin}`);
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
  await expect(part.getByText('12:34').first()).toBeVisible();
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
  await part.getByRole('button', { name: 'Play First film' }).first().click();
  await expect(part.getByRole('button', { name: 'Close the video' })).toBeVisible();
  await ready();
  await shoot(page, 'videos-card-playing');
  // And for the next one, its own channel.
  await thumbs(part).getByRole('button', { name: 'Play Second film' }).click();
  await expect(part.getByRole('link', { name: 'Subscribe to Creator 01 on YouTube' })).toBeVisible();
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
  await expect(part.getByRole('button', { name: /^Play Second/ })).toBeVisible();
  await expect(part.getByText('First film')).toHaveCount(0);
  await expect(thumbs(part)).toHaveCount(0);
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

test('the Start box is there before a link, says back what it understood, and keeps what you typed', async ({ page }) => {
  const errors = watch(page), sent: Record<string, unknown>[] = [];
  if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
  await fakeSignIn(page, 30);
  await fakeVideos(page, [{ ...FIVE[2] }], { onInsert: (row) => { sent.push(row); return { status: 201, body: { id: '00000000-0000-0000-0000-0000000000ff' } }; } });
  const part = await videosPart(page);
  await part.getByRole('button', { name: 'Add a video' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add a video' }), box = sheet.getByLabel('YouTube link'), start = sheet.getByLabel(/^Start at/), add = sheet.getByRole('button', { name: 'Add video' });
  await expect(start).toBeVisible();
  // Not the number keys, which have no colon on an iPhone.
  await expect(start).not.toHaveAttribute('inputmode', /.*/);
  for (const [typed, said] of [['4:32', 'Starts at 4 minutes 32'], ['1:02:03', 'Starts at 1 hour 2 minutes 3'], ['90', 'Starts at 1 minute 30']]) {
    await start.fill(typed);
    await expect(sheet.getByText(said, { exact: true })).toBeVisible();
  }
  // Typed first, it stays when the link comes, even one with its own time.
  await box.fill('https://youtu.be/newvideo999?t=272');
  await expect(sheet.getByText('Is this the one?')).toBeVisible();
  await expect(start).toHaveValue('90');
  await shoot(page, 'videos-start-at');
  await start.fill('soon');
  await expect(sheet.getByText('Write it like 4:32, 1:02:03 or 90.')).toBeVisible();
  await expect(add).toBeDisabled();
  // Another video: its own time, not the last one's.
  await start.fill('5:00');
  await box.fill('https://youtu.be/othervideo1?t=272');
  await expect(start).toHaveValue('4:32');
  await expect(add).toBeEnabled();
  await add.click();
  await expect(sheet).toHaveCount(0);
  expect(sent.map((r) => [r.youtube_id, r.start_seconds])).toEqual([['othervideo1', 272]]);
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
