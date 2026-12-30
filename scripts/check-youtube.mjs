// Videos that fill themselves in, end to end on this PC: a built copy of the site with made-up keys, the real API of the
// database here, and a made-up YouTube that counts what it's asked (docs/blocks/videos.md, "What YouTube says"). Checks a
// pasted link, the daily job, the ranking as plays here grow, likes in a real browser (Build 60), and that neither key reaches the browser or a log. Puts everything back as it was.
//   npm run db:start, then: node scripts/check-youtube.mjs          (about a minute and a half; it builds the site first)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { onlyLocal } from './local/only-local.mjs';

const env = readFileSync('.env.local', 'utf8'), of = (k) => new RegExp(`^${k}=(\\S+)`, 'm').exec(env)?.[1];
const url = of('NEXT_PUBLIC_SUPABASE_URL'), pub = of('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), secret = of('SUPABASE_SECRET_KEY');
onlyLocal(url, 'This check');
const PORT = 3214, TUBE = 3215, DIST = `.next-test-${PORT}`, TSCONFIG = `tsconfig.next-test-${PORT}.json`, SITE = `http://localhost:${PORT}`;
const KEY = 'madeup-youtube-key-4711', CRON = 'madeup-cron-secret-0815';
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secret, opts), visitor = createClient(url, pub, opts);
let bad = 0;
const ok = (is, what, more = '') => { console.log(`${is ? 'ok  ' : 'BAD '} ${what}${is ? '' : ` ${JSON.stringify(more)}`}`); if (!is) bad++; };
const must = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

// YouTube, made up. `views` can change; a private or deleted video is missing from the answer, as with the real one.
const REAL = 'M7lc1UVf-VE', A = 'checkvideo1', B = 'checkvideo2', PRIVATE = 'checkvideo3', CH = `UC${'check'.padEnd(22, '0')}`;
const tube = { views: { [REAL]: 100, [A]: 5234, [B]: 10 }, asked: [], keys: new Set() };
const youtube = createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), ids = u.searchParams.get('id').split(',');
  tube.asked.push(u.pathname.split('/').pop());
  tube.keys.add(req.headers['x-goog-api-key']);
  const items = u.pathname.endsWith('/channels')
    ? ids.map((id) => ({ id, snippet: { title: 'Check Channel', customUrl: '@check', thumbnails: { medium: { url: 'https://yt3.ggpht.com/check' } } }, statistics: { subscriberCount: '12300', hiddenSubscriberCount: true } }))
    : ids.filter((id) => id in tube.views).map((id) => ({ id, snippet: { title: `Check ${id}`, channelId: CH, channelTitle: 'Check Channel', publishedAt: '2026-11-03T12:00:00Z', thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } } },
      contentDetails: { duration: 'PT12M34S' }, status: { privacyStatus: 'public', embeddable: true }, statistics: { viewCount: String(tube.views[id]) } }));
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ items }));
}).listen(TUBE);

// The site, built and started with the made-up keys, its questions to YouTube sent to the one above.
const sent = `data:text/javascript,${encodeURIComponent(`const f=globalThis.fetch;globalThis.fetch=(u,i)=>f(typeof u==='string'?u.replace('https://www.googleapis.com','http://localhost:${TUBE}'):u,i);`)}`;
const site = { ...process.env, VILLAGE_TEST_DIST: DIST, VILLAGE_TEST_TSCONFIG: TSCONFIG, YOUTUBE_API_KEY: KEY, CRON_SECRET: CRON, NODE_OPTIONS: `--import=${pathToFileURL('scripts/local/only-local.mjs').href} --import=${sent}` };
const shared = JSON.parse(readFileSync('tsconfig.json', 'utf8'));
writeFileSync(TSCONFIG, JSON.stringify({ extends: './tsconfig.json', include: shared.include.map((p) => p.replace(/^\.next\//, `${DIST}/`)), exclude: shared.exclude }, null, 2));
const said = [];
const next = (...args) => { const p = spawn(process.execPath, ['node_modules/next/dist/bin/next', ...args], { env: site }); for (const out of [p.stdout, p.stderr]) out.on('data', (d) => said.push(d.toString())); return p; };
for (const old of ['cache/fetch-cache', 'server/route-cache']) rmSync(join(DIST, old), { recursive: true, force: true });
if (await new Promise((done) => next('build').on('close', done)) !== 0) { console.error(said.join('').slice(-3000)); process.exit(1); }
const running = next('start', '-p', String(PORT));
for (let i = 0; i < 60 && !(await fetch(`${SITE}/api/cron/videos`).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 500));

/** Clover, signed in, with the cookie a browser would send. */
async function signIn(email) {
  const link = await must(admin.auth.admin.generateLink({ type: 'magiclink', email }));
  const jar = new Map();
  const db = createServerClient(url, pub, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (list) => list.forEach((c) => jar.set(c.name, c.value)) } });
  const { error } = await db.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token });
  if (error) throw error;
  return { db, id: (await db.auth.getUser()).data.user.id, jar, cookie: () => [...jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ') };
}
const answers = [];
const lookUp = async (id, cookie = '') => { const r = await fetch(`${SITE}/api/videos/lookup`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ id }) }); const t = await r.text(); answers.push(t); return JSON.parse(t); };
const refresh = async (key = CRON) => { tube.asked = []; const r = await fetch(`${SITE}/api/cron/videos`, { headers: key ? { authorization: `Bearer ${key}` } : {} }); const t = await r.text(); answers.push(t); return { status: r.status, body: r.status === 401 ? t : JSON.parse(t) }; };
const row = async (id) => (await must(visitor.from('youtube_videos').select('*, channel:youtube_channels(*)').eq('youtube_id', id)))[0];

const hadVideo = (await must(admin.from('youtube_videos').select('*').eq('youtube_id', REAL)))[0];
const hadChannels = await must(admin.from('youtube_channels').select('*'));
const hadLive = await must(admin.from('videos').select('youtube_id').eq('status', 'live'));
const clover = await signIn('clover@example.com');
try {
  if (hadLive.some((v) => v.youtube_id !== REAL)) throw new Error('There are other videos in the database here, which this check would mark as gone: not touching it.');
  // A pasted link
  ok('signIn' in await lookUp(A), 'signed out, a new link: asked to sign in');
  ok(tube.asked.length === 0, 'and YouTube hears nothing');
  const first = await lookUp(A, clover.cookie());
  ok(first.ok && first.title === `Check ${A}` && first.views === 5234 && first.seconds === 754 && first.channel === 'Check Channel' && first.channelUrl.endsWith('/@check'), 'signed in: the card is filled in', first);
  ok(first.likes === null && first.subscribers === null, 'hidden likes and subscribers are left off', first);
  ok((await row(A))?.channel?.id === CH, 'and saved, with its channel');
  const n = tube.asked.length;
  ok((await lookUp(A)).ok && tube.asked.length === n, 'the next person gets the saved one, signed in or not, without asking YouTube');
  const no = await lookUp(PRIVATE, clover.cookie());
  ok(no.ok === false && no.reason === 'gone' && !(await row(PRIVATE)), 'a private or deleted video: said so, and not saved', no);
  ok((await lookUp('nope', clover.cookie())).ok === false, 'not a video id: refused');
  await lookUp(B, clover.cookie());

  // The daily job
  const [card] = await must(visitor.from('cards').select('id').eq('game_id', 'fortunes-weave').eq('block_key', 'weapons-and-magic').eq('slug', 'iron-sword'));
  await must(clover.db.from('videos').insert([A, B].map((youtube_id) => ({ card_id: card.id, youtube_id, added_by: clover.id }))));
  ok((await refresh('')).status === 401 && (await refresh('wrong')).status === 401 && tube.asked.length === 0, 'the job turns away anyone without its secret');
  let r = await refresh();
  ok(r.status === 200 && r.body.asked === 3 && r.body.requests === 2, 'it asks about every video in 2 requests', r);
  const before = JSON.stringify([await row(A), await row(B), await row(REAL)]);
  r = await refresh();
  ok(r.body.written.videos === 0 && r.body.written.channels === 0 && before === JSON.stringify([await row(A), await row(B), await row(REAL)]), 'nothing new: nothing written', r);
  tube.views[A]++;
  r = await refresh();
  ok(r.body.written.videos === 1 && r.body.written.channels === 0 && (await row(A)).views === 5235, 'one new number: one row written', r);
  // The ranking (docs/blocks/videos.md, "Ranking"): A leads on YouTube's numbers; 20 plays here put B first, from the next day's job on.
  const ranked = async () => (await must(visitor.from('videos').select('youtube_id').eq('card_id', card.id).eq('status', 'live').in('youtube_id', [A, B]).order('score', { ascending: false }))).map((v) => v.youtube_id).join();
  ok(await ranked() === `${A},${B}`, 'with no plays here, the one with more views comes first', await ranked());
  // Likes (Build 60): Fennel's in a browser, six others' straight in. B passes A at the next job, and goes back without them.
  const [likedB] = await must(admin.from('videos').select('id').eq('card_id', card.id).eq('youtube_id', B));
  const likesOf = async () => (await must(visitor.rpc('video_tallies', { ids: [likedB.id] })))[0].helped;
  const reads = async (n) => { for (let i = 0; i < 40 && await likesOf() !== n; i++) await new Promise((r) => setTimeout(r, 100)); return likesOf(); };
  const fennel = await signIn('fennel@example.com');
  const web = await chromium.launch({ channel: 'chrome' });
  try {
    const visit = await web.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), page = await visit.newPage();
    await page.route(/ytimg|ggpht/, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
    const ITEM = `${SITE}/g/fortunes-weave/items/weapons-and-magic.iron-sword`, part = page.getByRole('region', { name: 'Videos', exact: true }), button = part.getByRole('button', { name: /^Like/ });
    // B up front: the last one tapped. The player itself isn't needed.
    await page.route(/youtube-nocookie/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
    const open = async () => { await page.goto(ITEM); await part.getByRole('button', { name: `Play Check ${B}` }).last().tap(); };
    await open();
    await button.tap();
    await page.getByRole('dialog', { name: 'Sign in' }).waitFor();
    ok(await likesOf() === 0, 'a visitor\'s Like asks to sign in, and saves nothing yet');
    await visit.addCookies([...fennel.jar].map(([name, value]) => ({ name, value, url: SITE })));
    await open();
    ok(await reads(1) === 1, 'once signed in it lands');
    await page.waitForFunction(() => document.querySelector('button[aria-label="Like, 1"][aria-pressed="true"]'));
    await button.tap();
    ok(await reads(0) === 0, 'a second tap takes it back');
    for (let i = 0; i < 5; i++) await button.tap();
    ok(await reads(1) === 1, 'five quick taps end where the last one said: liked, once');
    await open();
    await page.waitForFunction(() => document.querySelector('button[aria-label="Like, 1"][aria-pressed="true"]'));
    ok(await likesOf() === 1, 'and it\'s still there on the next visit');
    ok((await fennel.db.from('video_votes').insert({ video_id: likedB.id, voter_id: fennel.id, value: 1 })).error?.code === '23505', 'one like per account');

    const others = (await must(admin.from('profiles').select('id').not('id', 'in', `(${clover.id},${fennel.id})`).limit(6))).map((p) => p.id);
    await must(admin.from('video_votes').insert(others.map((voter_id) => ({ video_id: likedB.id, voter_id, value: 1 }))));
    ok(await ranked() === `${A},${B}`, 'likes move nothing until the job runs');
    await refresh();
    ok(await ranked() === `${B},${A}`, 'after it, 7 likes put B first', await ranked());
    await page.goto(ITEM);
    await part.getByRole('list', { name: 'Videos, best first' }).waitFor();
    ok(await part.getByRole('list', { name: 'Videos, best first' }).getByRole('button').first().getAttribute('aria-label') === `Play Check ${B}`, 'and first in the row');
    await must(admin.from('video_votes').delete().eq('video_id', likedB.id));
    await refresh();
    ok(await ranked() === `${A},${B}`, 'without them, A again', await ranked());

    // A guide: the village's moderator adds one with few views, Fennel one with many.
    const juniper = await signIn('juniper@example.com');
    const [guide] = await must(visitor.from('cards').select('id').eq('game_id', 'fortunes-weave').eq('block_key', 'how-to').eq('slug', 'change-class'));
    await must(juniper.db.from('videos').insert({ card_id: guide.id, youtube_id: B, added_by: juniper.id }));
    const { id: passed } = await must(fennel.db.from('videos').insert({ card_id: guide.id, youtube_id: A, added_by: fennel.id }).select('id').single());
    ok(JSON.stringify(await must(visitor.rpc('guide_passersby', { p_card: guide.id }))) === JSON.stringify([passed]), 'on a guide, only the one from someone who didn\'t build it is in passing');
    await page.goto(`${SITE}/g/fortunes-weave/guides?e=how-to.change-class`);
    const row = page.getByRole('region', { name: 'Videos related to this guide' }).getByRole('list', { name: 'Videos, best first' });
    await row.waitFor();
    const names = await row.getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    ok(names[0] === `Play Check ${B}` && names.at(-1) === `Play Check ${A}`, 'and it shows last, though its score is higher', names);
    await must(admin.from('videos').delete().eq('card_id', guide.id).in('youtube_id', [A, B]));
  } finally { await web.close(); }

  const [playedB] = await must(admin.from('videos').select('id').eq('card_id', card.id).eq('youtube_id', B));
  const viewer = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  await must(admin.from('video_plays').insert(Array.from({ length: 20 }, (_, n) => ({ video_id: playedB.id, viewer: viewer(n) }))));
  ok(await ranked() === `${A},${B}`, 'plays alone change nothing until the job runs');
  r = await refresh();
  ok(r.body.scored >= 1 && r.body.written.videos === 0 && await ranked() === `${B},${A}`, 'after it, the one played 20 times here comes first', [r, await ranked()]);
  delete tube.views[B];
  r = await refresh();
  ok(r.body.gone === 1 && (await row(B)).state === 'gone' && (await row(B)).title === null, 'one made private: marked, its details cleared', r);

  // The keys
  ok(tube.keys.size === 1 && tube.keys.has(KEY), 'YouTube got the key');
  const files = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
  const holds = (text) => [KEY, CRON, secret, 'YOUTUBE_API_KEY', 'SUPABASE_SECRET_KEY'].filter((s) => text.includes(s));
  const browser = files(join(DIST, 'static')), leaks = browser.filter((f) => holds(readFileSync(f, 'latin1')).length);
  ok(browser.length > 50 && !leaks.length, `none of the ${browser.length} files the browser gets holds a key, or its name`, leaks);
  ok(![KEY, CRON, secret].some((s) => said.join('').includes(s)), "neither does the site's log");
  ok(![KEY, CRON, secret].some((s) => answers.join('').includes(s)), 'nor any answer it gave');
} finally {
  running.kill();
  youtube.close();
  await must(admin.from('videos').delete().in('youtube_id', [A, B]));
  // The channels first: the job tidied away the ones no video used meanwhile.
  if (hadChannels.length) await must(admin.from('youtube_channels').upsert(hadChannels));
  await must(admin.from('youtube_videos').delete().in('youtube_id', hadVideo ? [A, B, PRIVATE] : [A, B, PRIVATE, REAL]));
  if (hadVideo) await must(admin.from('youtube_videos').upsert(hadVideo));
  await must(admin.from('youtube_channels').delete().eq('id', CH));
  ok(JSON.stringify((await must(admin.from('youtube_videos').select('*').eq('youtube_id', REAL)))[0]) === JSON.stringify(hadVideo), 'the database here is as it was');
}
if (existsSync(TSCONFIG)) rmSync(TSCONFIG);
console.log(bad ? `${bad} failed` : 'All fine.');
process.exit(bad ? 1 : 0);
