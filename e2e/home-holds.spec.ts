import { test, expect, type Page, type Route } from '@playwright/test';
import { dress, forumList, GAME, KESTREL, message, post, stand, world, type Row, type World } from './forum-world';
import { refToken } from '../src/lib/refs';
import { fakeSignIn, json, supabaseUrl, watch } from './helpers';

// What a post holds, on the front page (Build 90, docs/home.md): its picture, its poll, its card, its video, drawn by the chat's own components,
// each as tall from the first draw as it ends up. Which one is drawn, and the words beside it: src/lib/post-holds.test.ts.
const YT = 'dQw4w9WgXcQ', GONE = 'aaaaaaaaaaa';
const feed = (page: Page) => page.locator('[data-home-feed]');
const row = (page: Page, title: string) => feed(page).locator('[data-feed-row="thread"]').filter({ has: page.getByRole('heading', { name: title }) });
const holds = (page: Page, title: string) => row(page, title).locator('[data-holds]');
const art = (name: string, w: number, h: number) => ({ path: `${GAME}/${KESTREL}/${name}-${w}x${h}.webp`, w, h });
const say = (id: number, title: string, words: string, h: number, more: Partial<Row> = {}) => ({ ...post(id, title, words, h, 'help'), ...more });
const answers = (to: number, n: number, h: number, body = 'Past chapter 10, yes.') => Array.from({ length: n }, (_, i) => message(to * 100 + i, body, h, { thread_key: `post:${to}` }));
const choices = (...labels: string[]) => ({ options: labels.map((label) => ({ label })), ends_at: new Date(Date.now() + 40 * 3600000).toISOString() });
const votes = (id: number, picks: number[]) => picks.map((choice, i) => ({ message_id: id, choice, profile_id: `6666666${i}-7777-4777-8777-777777777777`, voted_at: new Date(Date.now() - 1000 * (9 - i)).toISOString(), profile: { username: `v${i}`, display_name: `Voter ${i}` } }));

/** One post of each kind, the picture leading. `more`: a second four. */
async function kinds(more = false): Promise<World> {
  const w = await world(), card = refToken({ game: GAME, key: `card:${w.card}` });
  w.rows = more ? [
    say(1, 'Three rooms', '', 1, { attachments: [art('a', 600, 1400), art('b', 800, 600), art('c', 800, 600)] }), ...answers(1, 4, 1),
    say(2, 'Four ways in', '', 2, { poll: choices('Through the marsh and the old mill, the long way round', 'The gate', 'The well', 'Nobody knows') }), ...answers(2, 3, 2),
    say(3, 'This run shows it', `https://youtu.be/${YT}`, 3), ...answers(3, 2, 3, `So does https://youtu.be/${YT}`),
    say(4, 'Head or shoulders?', '', 4, { poll: { ...choices('Head', 'Shoulders'), options: [{ label: 'Head', image: art('h', 800, 600) }, { label: 'Shoulders', image: art('s', 800, 600) }] } }), ...answers(4, 1, 4),
  ] : [
    say(1, 'My Cai party', 'Two healers this time.', 1, { attachments: [art('party', 1200, 800)] }), ...answers(1, 4, 1, 'Swap Peppe in, trust me.'),
    say(2, 'Which temple first?', '', 2, { poll: choices('Forest', 'Fire', 'Water, and I regret it') }), ...answers(2, 3, 2, 'I always end up in the same one.'),
    say(3, 'Is she worth a slot?', `She keeps missing. ${card}`, 3), ...answers(3, 2, 3),
    say(4, 'The Water Temple without tears', `<yt:${YT}>`, 4), ...answers(4, 1, 4, 'This is the one that finally made it click.'),
  ];
  w.pollVotes = votes(2, [0, 0, 1, 0, 2]);
  return w;
}
const VIDEO = { youtube_id: YT, state: 'ok', title: 'Water Temple in 6 minutes', thumb_url: `https://i.ytimg.com/vi/${YT}/hqdefault.jpg`, seconds: 372, published_at: null, views: 1, likes: 1, channel: { id: 'UC1', name: 'Juniper Plays', handle: '@juniper', avatar_url: null, subscribers: 5200 } };
const svg = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#1d4e63"/><circle cx="50%" cy="50%" r="20%" fill="#7fd1c0"/></svg>`;
/** The pictures and the videos' details, answered here; the names of every script fetched from YouTube's own player. */
async function media(page: Page) {
  const draw = (r: Route) => { const [, a, b] = /(\d+)x(\d+)/.exec(decodeURIComponent(r.request().url())) ?? ['', '480', '360']; return r.fulfill({ contentType: 'image/svg+xml', body: svg(Number(a), Number(b)) }); };
  await page.route(`${supabaseUrl()}/storage/v1/object/public/chat-images/**`, draw);
  await page.route(/\/_next\/image\?url=[^&]*chat-images/, draw);
  await page.route('https://i.ytimg.com/**', draw);
  await page.route(`${supabaseUrl()}/rest/v1/youtube_videos*`, (r) => json(r, [VIDEO, { youtube_id: GONE, state: 'gone', channel: null }]));
  const player: string[] = [];
  page.on('request', (r) => { if (/youtube(-nocookie)?\.com\//.test(r.url())) player.push(r.url()); });
  await page.route(/youtube(-nocookie)?\.com\//, (r) => r.fulfill({ contentType: 'text/html', body: '' }));
  return player;
}
const beenHere = (page: Page) => page.addInitScript(() => localStorage.setItem('village:home-played', '1'));
/** What moved that nobody's finger did, counted from the page's start. */
const watchShift = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { moved: number };
  w.moved = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) w.moved += e.value; }).observe({ type: 'layout-shift', buffered: true });
});
const moved = (page: Page) => page.evaluate(() => (window as unknown as { moved: number }).moved);

for (const second of [false, true]) test(`every post shows what it holds${second ? ', the other kinds' : ''}, and nothing moves`, async ({ page }) => {
  const errors = watch(page);
  await beenHere(page);
  await watchShift(page);
  const player = await media(page);
  await stand(page, await kinds(second));
  await page.goto('/');
  await expect(feed(page).locator('[data-holds]')).toHaveCount(4);
  const tall = () => feed(page).locator('[data-feed-row="thread"]').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().height)));
  const first = await tall();
  if (!second) {
    await expect(holds(page, 'Which temple first?').getByRole('group', { name: 'Poll: Which temple first?' })).toContainText('5 votes');
    await expect(holds(page, 'Is she worth a slot?').locator('[data-link-card="entry"]')).toContainText('Eshmel');
    const video = holds(page, 'The Water Temple without tears');
    await expect(video).toContainText('Juniper Plays'); await expect(video).toContainText('Water Temple in 6 minutes');
    // Said once: what's drawn isn't in the words again, and no stand-in is left.
    await expect(row(page, 'Is she worth a slot?')).not.toContainText('#Eshmel');
  } else {
    await expect(holds(page, 'Three rooms').locator('[data-holds-rest]')).toHaveText('See all 3 pictures');
    await expect(holds(page, 'This run shows it').getByRole('link', { name: /YouTube/ })).toBeVisible();
    await expect(row(page, 'This run shows it')).toContainText('So does a video');
    await expect(holds(page, 'Head or shoulders?').locator('.poll-picture')).toHaveCount(2);
  }
  for (const gone of ['youtu.be', 'A poll', 'A picture', '<']) await expect(feed(page).locator('[data-feed-row="thread"]').filter({ hasText: gone })).toHaveCount(0);
  // Each comes in as it's reached, and only then.
  for (const h of await feed(page).locator('[data-holds]').all()) { await h.scrollIntoViewIfNeeded(); await page.waitForTimeout(250); }
  // A picture is whole: its box has its own shape.
  for (const s of await feed(page).locator('.chat-picture img').evaluateAll((all) => all.map((i) => { const el = i as HTMLImageElement, r = el.getBoundingClientRect(); return [r.width / r.height, el.naturalWidth / el.naturalHeight, r.height]; }))) {
    expect(Math.abs(s[0] - s[1])).toBeLessThan(0.05); expect(s[2]).toBeLessThanOrEqual(169);
  }
  expect(await tall(), 'every card is as tall as it was at first').toEqual(first);
  expect(player, 'nothing of YouTube’s player').toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  expect(await moved(page)).toBeLessThan(0.02);
  // The place held for a poll is the card's own height.
  for (const [held, is] of await feed(page).locator('[data-holds="poll"] > div').evaluateAll((all) => all.map((el) => [parseFloat((el as HTMLElement).style.minHeight), el.firstElementChild!.getBoundingClientRect().height]))) expect(Math.abs(held - is)).toBeLessThanOrEqual(1);
  // The whole feed in one picture, with nothing pinned over it.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 2600 });
  await page.waitForTimeout(300);
  await feed(page).screenshot({ path: `test-results/smoke/${test.info().project.name}-home-holds${second ? '-2' : ''}.png` });
  expect(errors).toEqual([]);
});

test('signed out it all comes in one answer: the same cards, no question to the database, and a poll says to sign in', async ({ page }) => {
  await beenHere(page);
  await media(page);
  const w = await kinds(), asked: string[] = [];
  // A test's browser never listens for who's here (here.ts), so this one says it isn't one.
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  page.on('websocket', (ws) => { if (ws.url().includes('/realtime/')) asked.push(ws.url()); });
  await stand(page, w);
  const rows = w.rows.map((r) => ({ ...dress(r), votes: w.pollVotes!.filter((v) => v.message_id === r.id) })).sort((a, b) => b.id - a.id);
  const eshmel = { kind: 'entry', game: GAME, key: `card:${w.card}`, title: 'Eshmel', draftId: null, href: `/g/${GAME}/units/eshmel`, page: { id: 'units', title: 'Units', tint: 'berry', icon: 'Users', blocks: [] },
    block: { id: 'units', type: 'characters', title: 'Units', icon: 'Users', entries: [] }, entry: { id: 'eshmel', name: 'Eshmel', categories: {}, sections: [] } };
  await page.route('**/api/asked/front', (r) => json(r, { list: forumList(w, new URLSearchParams({ p_scope: 'games' })), rows, things: { [`${GAME}|card:${w.card}`]: eshmel }, talk: {}, more: false,
    videos: { [YT]: { ok: true, title: VIDEO.title, thumb: VIDEO.thumb_url, seconds: 372, publishedAt: null, views: 1, likes: 1, channel: 'Juniper Plays', channelId: 'UC1', channelUrl: 'https://www.youtube.com/@juniper', avatar: null, subscribers: 5200 } } }));
  await page.route('**/api/asked/wanted', (r) => json(r, []));
  page.on('request', (r) => { if (r.url().startsWith(`${supabaseUrl()}/rest/`)) asked.push(decodeURIComponent(r.url())); });
  await page.goto('/');
  await expect(feed(page).locator('[data-holds]')).toHaveCount(4);
  await expect(holds(page, 'Is she worth a slot?')).toContainText('Eshmel');
  await expect(holds(page, 'The Water Temple without tears')).toContainText('Juniper Plays');
  const poll = holds(page, 'Which temple first?');
  await expect(poll).toContainText('Sign in to vote');
  await expect(poll.getByRole('button', { name: 'Forest: 3 votes' })).toBeDisabled();
  await page.waitForTimeout(600);
  expect(asked).toEqual([]);
  // What can't be tapped is the card's way into the chat.
  await poll.getByText('Forest').first().click({ force: true });
  await expect(page).toHaveURL(/chat=post(:|%3A)2$/);
});

test('a poll of three pictures shows its choices, and says where the pictures are', async ({ page }) => {
  await beenHere(page);
  await media(page);
  const w = await world();
  w.rows = [say(1, 'Which look?', '', 1, { poll: { ...choices('a'), options: ['One', 'Two', 'Three'].map((label, i) => ({ label, image: art(`p${i}`, 800, 600) })) } })];
  await stand(page, w);
  await page.goto('/');
  await expect(holds(page, 'Which look?')).toContainText('Three');
  await expect(holds(page, 'Which look?').locator('.poll-picture')).toHaveCount(0);
  await expect(holds(page, 'Which look?').getByRole('link', { name: 'See the pictures' })).toHaveAttribute('href', /post(:|%3A)1$/);
});

test('signed in, a vote is made here, moved and taken back', async ({ page }) => {
  await beenHere(page);
  await fakeSignIn(page, 30);
  await media(page);
  await stand(page, await kinds());
  const sent: string[] = [];
  await page.route(`${supabaseUrl()}/rest/v1/chat_poll_votes*`, (r) => { const q = r.request(); if (q.method() === 'GET') return json(r, []); sent.push(q.method() === 'DELETE' ? 'DELETE' : `${q.method()} ${q.postDataJSON().choice}`); return json(r, [], 201); });
  await page.goto('/');
  const poll = holds(page, 'Which temple first?'), pick = (name: string) => poll.getByRole('button', { name: new RegExp(`^${name}`) });
  await expect(pick('Fire')).toBeEnabled();
  expect((await pick('Fire').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await pick('Fire').click();
  await expect(pick('Fire')).toHaveAttribute('aria-label', /2 votes, your vote/);
  await pick('Forest').click();
  await expect(pick('Forest')).toHaveAttribute('aria-label', /4 votes, your vote/);
  await pick('Forest').click();
  await expect(pick('Forest')).toHaveAttribute('aria-label', 'Forest: 3 votes');
  expect(sent).toEqual(['POST 1', 'PATCH 0', 'DELETE']);
  await expect(page).toHaveURL(/[^/]\/$/);
});

test('a picture, a card and a video open right here; the video’s player only then', async ({ page }) => {
  const errors = watch(page);
  await beenHere(page);
  const player = await media(page);
  await stand(page, await kinds());
  await page.goto('/');
  await holds(page, 'My Cai party').getByRole('button', { name: /Open the picture/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await holds(page, 'Is she worth a slot?').getByRole('button', { name: 'Open Eshmel' }).click();
  await expect(page.getByRole('dialog', { name: 'Eshmel', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(player).toEqual([]);
  await holds(page, 'The Water Temple without tears').getByRole('button', { name: /^Play / }).click();
  await expect.poll(() => player.length).toBeGreaterThan(0);
  await expect(page).toHaveURL(/[^/]\/$/);
  expect(errors).toEqual([]);
});

test('a spoiler post shows only its title, a hidden message nothing, and a video that’s gone says so', async ({ page }) => {
  await beenHere(page);
  await media(page);
  const w = await world();
  w.rows = [say(1, 'The ending', 'He dies.', 1, { spoiler: true, attachments: [art('end', 800, 600)] }), ...answers(1, 2, 1, 'No way.'),
    say(2, 'Watch this', `<yt:${GONE}>`, 2), message(21, 'Something rude', 1, { thread_key: 'post:2', removed_at: new Date().toISOString(), attachments: [art('rude', 800, 600)] })];
  await stand(page, w);
  await page.goto('/');
  await expect(row(page, 'The ending')).toContainText('Spoilers inside');
  await expect(holds(page, 'The ending')).toHaveCount(0);
  await expect(row(page, 'The ending')).not.toContainText('No way.');
  await expect(holds(page, 'Watch this')).toContainText('This video can’t be played here any more.');
  await expect(feed(page)).not.toContainText('rude');
});

