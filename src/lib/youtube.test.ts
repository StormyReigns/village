// Run with: npm test. YouTube's answers here are made up; the real thing was asked by hand (docs/blocks/videos.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { askYouTube, lengthOf, refreshVideos, toChannel, toVideo } from './youtube.ts';

const KEY = 'secret-key-123';
const id = (n: number) => `video${String(n).padStart(6, '0')}`;
const chan = (n: number) => `UC${String(n).padStart(22, '0')}`;
const video = (n: number, more: Record<string, unknown> = {}) => ({
  id: id(n), snippet: { title: ` Video ${n} `, channelId: chan(n), channelTitle: `Creator ${n}`, publishedAt: '2026-11-03T12:00:00Z', thumbnails: { high: { url: 'https://i.ytimg.com/vi/x/hqdefault.jpg' } } },
  contentDetails: { duration: 'PT12M34S', contentRating: {} }, statistics: { viewCount: '5234', likeCount: '310' }, status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: true }, ...more,
});
const channel = (cid: string, statistics: object = { subscriberCount: '12300', hiddenSubscriberCount: false }) =>
  ({ id: cid, snippet: { title: 'A creator', customUrl: '@acreator', thumbnails: { medium: { url: 'https://yt3.ggpht.com/a' } } }, statistics });

/** A YouTube that knows every video but `gone`, and counts what it's asked. */
function tube({ gone = [], down }: { gone?: string[]; down?: 'videos' | 'channels' } = {}) {
  const asked: { url: string; headers: Record<string, string>; ids: string[] }[] = [];
  const ask = (async (url: string, init: { headers: Record<string, string> }) => {
    const ids = new URL(url).searchParams.get('id')!.split(','), what = url.includes('/channels') ? 'channels' : 'videos';
    asked.push({ url, headers: init.headers, ids });
    if (what === down) return new Response(`{"error":"quota"}`, { status: 403 });
    return Response.json({ items: what === 'channels' ? ids.map((c) => channel(c)) : ids.filter((v) => !gone.includes(v)).map((v) => video(Number(v.slice(5)))) });
  }) as unknown as typeof fetch;
  return { ask, asked };
}

test('reads lengths', () => {
  assert.equal(lengthOf('PT12M34S'), 754);
  assert.equal(lengthOf('PT1H2M3S'), 3723);
  assert.equal(lengthOf('P1DT1S'), 86401);
  assert.equal(lengthOf('PT45S'), 45);
  assert.equal(lengthOf('P0D'), null);
  assert.equal(lengthOf(undefined), null);
});

test('fills a video and its channel in', () => {
  assert.deepEqual(toVideo(video(1)), {
    youtube_id: id(1), state: 'ok', channel_id: chan(1), title: 'Video 1', thumb_url: 'https://i.ytimg.com/vi/x/hqdefault.jpg',
    seconds: 754, published_at: '2026-11-03T12:00:00Z', views: 5234, likes: 310, channelName: 'Creator 1',
  });
  assert.deepEqual(toChannel(channel(chan(1))), { id: chan(1), name: 'A creator', handle: '@acreator', avatar_url: 'https://yt3.ggpht.com/a', subscribers: 12300 });
});

test('hidden numbers stay empty, never 0', () => {
  assert.equal(toVideo(video(1, { statistics: { viewCount: '10' } }))!.likes, null);
  assert.equal(toVideo(video(1, { statistics: { viewCount: '0', likeCount: '0' } }))!.views, 0);
  assert.equal(toChannel(channel(chan(1), { subscriberCount: '0', hiddenSubscriberCount: true }))!.subscribers, null);
});

test('private, deleted and YouTube-only videos', async () => {
  assert.equal(toVideo(video(1, { status: { privacyStatus: 'private' } }))!.state, 'gone');
  assert.equal(toVideo(video(1, { status: { privacyStatus: 'unlisted', embeddable: true } }))!.state, 'ok');
  assert.equal(toVideo(video(1, { status: { privacyStatus: 'public', embeddable: false } }))!.state, 'blocked');
  assert.equal(toVideo(video(1, { contentDetails: { contentRating: { ytRating: 'ytAgeRestricted' } } }))!.state, 'blocked');
  // Deleted and private ones are simply missing from YouTube's answer.
  const got = await askYouTube([id(1), id(2)], { key: KEY, ask: tube({ gone: [id(2)] }).ask });
  assert.deepEqual(got.videos.map((v) => v.state), ['ok', 'gone']);
});

test('requests: 27 videos take 2, 270 take 12, and the key is only ever in a header', async () => {
  for (const [n, requests] of [[27, 2], [270, 12]]) {
    const t = tube(), got = await askYouTube(Array.from({ length: n }, (_, i) => id(i)), { key: KEY, ask: t.ask });
    assert.equal(got.requests, requests);
    assert.equal(t.asked.length, requests);
    assert.equal(got.videos.length, n);
    assert.ok(t.asked.every((a) => a.ids.length <= 50 && !a.url.includes(KEY) && a.headers['x-goog-api-key'] === KEY));
    assert.ok(!JSON.stringify(got).includes(KEY));
  }
});

test("YouTube not answering says nothing about the videos: they're left as they were", async () => {
  const ids = [1, 2, 3, 4, 5, 6].map(id);
  const down = await askYouTube(ids, { key: KEY, ask: tube({ down: 'videos' }).ask });
  assert.deepEqual([down.videos, down.failed], [[], ['videos: YouTube answered 403']]);
  const half = await askYouTube(ids, { key: KEY, ask: tube({ down: 'channels' }).ask });
  assert.deepEqual([half.videos, half.failed], [[], ['channels: YouTube answered 403']]);
  const none = await askYouTube(ids, { key: KEY, ask: tube({ gone: ids }).ask });
  assert.deepEqual([none.videos, none.failed], [[], ['videos: YouTube knew none of them']]);
});

test('the daily job asks YouTube nothing when there are no videos', async () => {
  const calls: string[] = [], t = tube();
  const db = { rpc: async (name: string) => { calls.push(name); return { data: [], error: null }; } } as unknown as SupabaseClient;
  const done = await refreshVideos(db, { key: KEY, ask: t.ask });
  assert.deepEqual([done.asked, done.requests, t.asked.length, calls], [0, 0, 0, ['videos_to_refresh']]);
});
