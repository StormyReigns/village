import { test, expect, type APIRequestContext } from '@playwright/test';

// What a pasted link and a search engine read (Build 74, docs/forums.md, "What a pasted link says", and docs/games.md, "Found by
// search"): every page as it's sent, with no scripts run. A long Page and its chats are the made-up creatures (scripts/test-creatures.mjs).
const FW = '/g/fortunes-weave', TOWER = '/g/made-up-creatures', BOT = { 'user-agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' };
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'fetches only; once is enough'); });

const plain = (s?: string) => s?.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
async function read(request: APIRequestContext, path: string, headers: Record<string, string> = BOT) {
  const res = await request.get(path, { headers });
  const html = await res.text(), body = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const meta = (k: string) => plain(html.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`))?.[1]);
  return { status: res.status(), body, title: plain(html.match(/<title>([^<]*)/)?.[1]), line: meta('description'), shared: meta('og:title'), x: meta('twitter:title'), card: meta('twitter:card'), image: meta('og:image'),
    robots: meta('robots'), at: new URL(plain(html.match(/rel="canonical" href="([^"]*)"/)?.[1]) ?? 'http://none/none') };
}
const links = (body: string, page: string) => new Set([...body.matchAll(new RegExp(`href="(${page}/[^"?#]+)"`, 'g'))].map((m) => m[1]));

/** [address, tab title, its one address, noindex] */
const PAGES: [string, string, string, boolean?][] = [
  ['/', 'Village', '/'], ['/forums', 'Forums · Village', '/forums'], ['/forum', 'Village forum · Village', '/forum'], ['/talk', 'Village talk · Village', '/talk'],
  ['/builders', 'Builders · Village', '/builders'], ['/start', 'Start a game · Village', '/start'], ['/concern', 'Report a concern · Village', '/concern'],
  ['/u/lettuce_lena', '@lettuce_lena · Village', '/u/lettuce_lena', true],
  [FW, "Fortune's Weave · Village", FW], [`${FW}/items`, "Items · Fortune's Weave · Village", `${FW}/items`],
  [`${FW}/items/killing-edge?v=abc1234`, "Killing Edge · Fortune's Weave · Village", `${FW}/items/killing-edge`],
  [`${FW}/guides/change-class`, "Change class · Fortune's Weave · Village", `${FW}/guides/change-class`],
  [`${FW}/forum`, "Forum · Fortune's Weave · Village", `${FW}/forum`], [`${FW}/forums`, 'Forums · Village', '/forums'], [`${FW}/credits`, "Builders · Fortune's Weave · Village", `${FW}/credits`],
  // Not launched: every page of it, not only its home.
  [TOWER, 'Tower · Village', TOWER, true], [`${TOWER}/creatures`, 'Creatures · Tower · Village', `${TOWER}/creatures`, true], [`${TOWER}/creatures/albat`, 'Albat · Tower · Village', `${TOWER}/creatures/albat`, true],
  [`${TOWER}/forum`, 'Forum · Tower · Village', `${TOWER}/forum`, true], [`${TOWER}/credits`, 'Builders · Tower · Village', `${TOWER}/credits`, true], [`${TOWER}/workshop`, 'Tower Workshop · Village', `${TOWER}/workshop`, true],
];

test('every kind of page has its own title, line, picture and address', async ({ request }) => {
  const problems: string[] = [], lines = new Map<string, string>();
  await Promise.all(PAGES.map(async ([path, title, at, hidden]) => {
    const p = await read(request, path), say = (s: string) => problems.push(`${path}: ${s}`);
    if (p.status !== 200) say(`answered ${p.status}`);
    if (p.title !== title) say(`title is "${p.title}"`);
    if (!p.line) say('no description');
    if (!p.shared || p.x !== p.shared) say(`shared as "${p.shared}" and "${p.x}"`);
    if (p.card !== 'summary_large_image') say(`twitter card is ${p.card}`);
    if (p.at.pathname !== at || p.at.search) say(`its address is ${p.at.pathname}${p.at.search}`);
    if (Boolean(p.robots?.includes('noindex')) !== Boolean(hidden)) say(`robots: ${p.robots}`);
    if (p.line && p.at.pathname !== '/forums') { if (lines.has(p.line)) say(`the same line as ${lines.get(p.line)}`); lines.set(p.line, path); }
    if (!p.image) { say('no picture'); return; }
    const u = new URL(p.image), pic = await request.get(u.pathname + u.search), b = await pic.body();
    if (pic.status() !== 200 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(16) !== 1200 || b.readUInt32BE(20) !== 630) say(`its picture isn't a 1200 by 630 PNG: ${pic.status()}`);
  }));
  expect(problems, problems.join('\n')).toEqual([]);
});

test('a made-up game, Page or entry is a true 404 to whoever goes by that, and what moved or is real is not', async ({ request }) => {
  const nowhere = ['/g/no-such-game', '/g/no-such-game/items', '/g/no-such-game/items/x', '/g/no-such-game/forum', `${FW}/no-such-page`, `${FW}/items/no-such-entry`, `${FW}/items/items.no-such-entry`];
  for (const path of nowhere) {
    const r = await read(request, path);
    expect(r.status, path).toBe(404);
    expect(r.body, path).toContain('This path leads nowhere');
    expect(r.robots, path).toContain('noindex');
  }
  // A plain reader with no name of its own, and a robot that says what a browser would.
  expect((await read(request, nowhere[4], { 'user-agent': 'curl/8' })).status).toBe(404);
  expect((await read(request, nowhere[4], { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'sec-fetch-dest': 'document' })).status).toBe(404);
  for (const path of [FW, `${FW}/items`, `${FW}/items/killing-edge`, `${FW}/workshop`, `${FW}/forum`, '/g/ocarina-of-time/items']) expect((await read(request, path)).status, path).toBe(200);
});

test('without scripts, a Page has every entry as a link and an entry has its words', async ({ request }) => {
  const items = await read(request, `${FW}/items`);
  expect(links(items.body, `${FW}/items`).size).toBeGreaterThan(370);
  // One of the 394 is a spoiler: neither its name nor its link is there to be found.
  const creatures = await read(request, `${TOWER}/creatures`);
  expect(links(creatures.body, `${TOWER}/creatures`).size).toBe(393);
  for (const page of ['units', 'classes', 'last-chances', 'story', 'world', 'guides']) expect(links((await read(request, `${FW}/${page}`)).body, `${FW}/${page}`).size, page).toBeGreaterThan(4);
  // The first visit makes the page and the next ones are given the saved copy: both have them.
  for (let i = 0; i < 2; i++) {
    const { body } = await read(request, `${FW}/items/killing-edge`);
    const words = body.match(/<article data-entry-words[\s\S]*?<\/article>/)?.[0] ?? '';
    for (const w of ['<h1>Killing Edge</h1>', 'C-rank Sword', 'Where to get it', 'Weapon shops around Dagda']) expect(words).toContain(w);
  }
  expect((await read(request, `${FW}/guides/change-class`)).body).toMatch(/data-spot=|<ol/);
});

test('a spoiler is never named', async ({ request }) => {
  // The one spoiler among them, by the name it would have.
  const all = links((await read(request, `${TOWER}/creatures`)).body, `${TOWER}/creatures`), slug = 'ulugora';
  expect(all.has(`${TOWER}/creatures/${slug}`)).toBe(false);
  const p = await read(request, `${TOWER}/creatures/${slug}`);
  expect(p.title).toBe('Spoiler: Creatures · Tower · Village');
  expect([p.shared, p.line, p.body.match(/<article data-entry-words[\s\S]*?<\/article>/)?.[0]].join(' ')).not.toMatch(/ulugora/i);
});

test('a link to a chat says which chat', async ({ request }) => {
  const chat = `${TOWER}/forum`;
  const post = await read(request, `${chat}?chat=post:970`);
  expect([post.title, post.shared, post.line, post.at.pathname + post.at.search]).toEqual(['Where does the first one sleep? · Tower › Help · Village', 'Where does the first one sleep?',
    'Tower › Help: I looked by #Albat and the … pond.', `${chat}?chat=post:970`]);
  expect(post.robots).toContain('noindex');
  expect((await request.get(new URL(post.image!).pathname)).headers()['content-type']).toBe('image/png');
  // One message: the chat it's in, and what it says. However it's addressed.
  for (const at of [`${chat}?msg=971`, `${chat}?chat=post:970&msg=971`]) {
    const m = await read(request, at);
    expect([m.shared, m.line, m.at.search]).toEqual(['Where does the first one sleep?', 'Tower › Help: Under the bridge, at night.', '?chat=post:970']);
  }
  const spoiler = await read(request, `${chat}?chat=post:972`);
  expect(spoiler.line).toBe('Tower › Story: Spoilers inside. Open it to read.');
  // Removed, never there, or another forum's: the forum's own.
  for (const at of [`${chat}?chat=post:979`, `${chat}?msg=979`, `${chat}?chat=nonsense`]) expect((await read(request, at)).shared).toBe('Forum · Tower');
  for (const [at, own] of [['/forum?chat=post:970', 'Village forum'], ['/talk?msg=970', 'Village talk'], [`${FW}/forum?chat=post:970`, "Forum · Fortune's Weave"]]) expect((await read(request, at)).shared).toBe(own);
});

test('robots.txt and the sitemap', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text(), everyone = robots.split(/\n\n/)[0];
  for (const p of ['/api/', '/og/', '/embed/', '/g/*/workshop', '/staff', '/lab/', '/signin']) expect(everyone).toContain(`Disallow: ${p}`);
  // The apps that draw a pasted link's card are let at its picture.
  expect(robots).toMatch(/User-Agent: Twitterbot[\s\S]*Allow: \//);
  const at = [...(await (await request.get('/sitemap.xml')).text()).matchAll(/<loc>([^<]*)/g)].map((m) => new URL(m[1]).pathname);
  for (const p of ['/', '/forums', FW, `${FW}/items`, `${FW}/guides/change-class`, `${FW}/forum`, '/g/ocarina-of-time']) expect(at).toContain(p);
  // Not one entry each, and nothing of a game that isn't launched.
  expect(at.filter((p) => p.startsWith(TOWER) || p.startsWith(`${FW}/items/`))).toEqual([]);
  expect(new Set(at).size).toBe(at.length);
});
