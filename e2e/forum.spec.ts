import { test, expect, type Page } from '@playwright/test';
import { fakeSignIn, json, shoot, supabaseKey, supabaseUrl, watch } from './helpers';

// Build 26 (docs/forums.md): a game's forum, the site forum and Village talk. The database's topics, chat and drafts are
// stood in, filters included, so what a page asks for is what it gets; posting adds to the stand-in.
const GAME = 'fortunes-weave', NAME = "Fortune's Weave";
const ME = '99999999-9999-4999-8999-999999999999', KESTREL = '77777777-7777-4777-8777-777777777777';
const DRAFT = '00000000-0000-4000-8000-0000000000c1';
const at = (h: number) => new Date(Date.now() - h * 3600000).toISOString();

type Row = Record<string, unknown> & { id: number; body: string; thread_key: string | null; scope: string; game_id: string | null; topic_id: string | null; created_at: string; author_id: string };
interface World { card: string; rows: Row[]; drafts: Record<string, unknown>[]; votes: Record<string, unknown>[] }
const TOPICS = [['game', 'help', 'Help'], ['game', 'story', 'Story'], ['game', 'builds', 'Builds'], ['site', 'general', 'General'], ['site', 'ideas', 'Ideas'], ['talk', 'blocks', 'Blocks'], ['talk', 'ideas', 'Ideas'], ['talk', 'bugs', 'Bugs']]
  .map(([scope, key, name], i) => ({ id: `t-${scope}-${key}`, scope, game_id: null, key, name, position: i }));

const message = (id: number, body: string, h: number, more: Partial<Row> = {}): Row => ({
  id, body, thread_key: null, scope: 'game', game_id: GAME, topic_id: null, created_at: at(h), author_id: KESTREL, linked_draft_id: null,
  block_key: null, spoiler: false, removed_at: null, kind: 'chat', event: null, attachments: [], reply_to: null, poll: null, ...more,
});
const post = (id: number, title: string, words: string, h: number, topic: string, scope = 'game') =>
  message(id, `${title}\n\n${words}`, h, { thread_key: `post:${id}`, topic_id: `t-${scope}-${topic}`, scope, game_id: scope === 'game' ? GAME : null });

async function world(): Promise<World> {
  const res = await fetch(`${supabaseUrl()}/rest/v1/card_pointers?select=card:cards!inner(id,slug,block_key,game_id),revision:card_revisions(id,content)&channel=eq.stable&card.game_id=eq.${GAME}&card.block_key=eq.units&card.slug=eq.eshmel`, { headers: { apikey: supabaseKey() } });
  const [e] = await res.json() as { card: { id: string }; revision: { id: number; content: Record<string, unknown> } }[];
  return {
    card: e.card.id, votes: [],
    drafts: [{
      id: DRAFT, game_id: GAME, status: 'open', card_id: null, block_key: 'units', base_revision_id: null, action: 'edit', kind: 'fact', theory: false, title: 'Maud the Miller',
      content: { ...e.revision.content, name: 'Maud the Miller' }, source: 'I saw it in my game', decline_reason: null, question_id: null, reply: null, batch_id: null,
      created_at: at(5), author_id: KESTREL, author: { id: KESTREL, username: 'kestrel_fw', display_name: 'Kestrel' },
    }],
    rows: [
      post(800001, 'Where do I find the second key?', 'I have looked behind every waterfall.', 6, 'help'),
      message(800002, 'Third waterfall, behind the statue.', 4, { thread_key: 'post:800001' }),
      post(800003, 'Tank Eshmel actually works', 'Hear me out.', 30, 'builds'),
      message(800004, 'Is her chapter 3 line right?', 3, { thread_key: `card:${e.card.id}` }),
      post(800005, 'What are you playing this week?', 'Me: too many things.', 8, 'general', 'site'),
      post(800006, 'The map jumps when I zoom', 'On my phone, every time.', 9, 'bugs', 'talk'),
    ],
  };
}

const author = (id: string) => (id === ME ? { id, username: 'newcomer', display_name: 'Newcomer' } : { id, username: 'kestrel_fw', display_name: 'Kestrel' });
const dress = (r: Row) => ({ ...r, author: author(r.author_id), topic: TOPICS.find((t) => t.id === r.topic_id) ?? null });

/** One PostgREST filter against a value: eq, is, in, like, gte and their not.s, as far as the forums use them. */
function fits(v: unknown, f: string): boolean {
  if (f.startsWith('not.')) return !fits(v, f.slice(4));
  const cut = f.indexOf('.'), op = f.slice(0, cut), want = f.slice(cut + 1);
  if (op === 'is') return want === 'null' ? v == null : String(v) === want;
  if (op === 'in') return want.slice(1, -1).split(',').includes(String(v));
  if (op === 'like') return typeof v === 'string' && v.startsWith(want.replace(/[%*]$/, ''));
  if (op === 'gte') return String(v) >= want;
  if (op === 'neq') return String(v) !== want;
  return String(v) === want;
}
function ask<T extends Record<string, unknown>>(url: string, rows: T[]): T[] {
  const p = new URL(url).searchParams;
  return rows.filter((r) => [...p].every(([k, f]) => {
    if (['select', 'order', 'limit', 'offset', 'columns'].includes(k)) return true;
    if (k === 'or') return f.slice(1, -1).split(/,(?![^(]*\))/).some((x) => fits(r[x.slice(0, x.indexOf('.'))], x.slice(x.indexOf('.') + 1)));
    return fits(r[k], f);
  }));
}

async function stand(page: Page, w: World) {
  const base = supabaseUrl();
  const none = (t: string) => page.route(`${base}/rest/v1/${t}*`, (r) => json(r, []));
  await Promise.all(['draft_scores', 'draft_shows', 'chat_reactions', 'chat_poll_votes', 'draft_credits'].map(none));
  await page.route(`${base}/rest/v1/chat_topics*`, (r) => json(r, TOPICS.filter((t) => fits(t.scope, new URL(r.request().url()).searchParams.get('scope') ?? ''))));
  await page.route(`${base}/rest/v1/drafts*`, (r) => json(r, ask(r.request().url(), w.drafts)));
  await page.route(`${base}/rest/v1/draft_votes*`, (r) => {
    if (r.request().method() === 'GET') return json(r, w.votes);
    if (r.request().method() === 'POST') w.votes.push(r.request().postDataJSON());
    return json(r, [], 201);
  });
  await page.route(`${base}/rest/v1/chat_messages*`, (route) => {
    const r = route.request(), one = r.headers().accept?.includes('vnd.pgrst.object');
    if (r.method() === 'POST') {
      const b = r.postDataJSON(), id = 800100 + w.rows.length;
      // As the database does: a post names its own thread.
      const row = message(id, b.body, 0, { ...b, scope: b.scope ?? 'game', thread_key: b.topic_id ? `post:${id}` : b.thread_key ?? null });
      w.rows.push(row);
      return json(route, dress(row), 201);
    }
    const list = ask(r.url(), w.rows).sort((a, b) => b.id - a.id).map(dress);
    return one ? (list[0] ? json(route, list[0]) : json(route, null, 406)) : json(route, list);
  });
}

const chips = (page: Page) => page.getByRole('navigation', { name: 'Topics' });
const path = (page: Page) => page.getByRole('navigation', { name: 'Where this is' });
const list = (page: Page) => page.getByRole('list', { name: 'Chats' });
/** No part of the page is wider than the screen. */
const fitsScreen = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('a game forum: its chips, posts, and the Workshop chats among them', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum`);
  await expect(chips(page).getByRole('link')).toHaveText(['All', 'Help', 'Story', 'Builds', 'Workshop']);
  await expect(list(page)).toContainText('Where do I find the second key?');
  await expect(list(page)).toContainText('1 reply');
  await expect(list(page).getByRole('link', { name: /Eshmel.*Is her chapter 3 line right/ })).toBeVisible();
  // A waiting update wears the ghost look, with its vote buttons.
  const ghost = page.locator('[data-ghost="waiting"]');
  await expect(ghost).toHaveClass(/ghost-part/);
  await expect(ghost).toContainText('Maud the Miller');
  await fitsScreen(page);
  await shoot(page, 'forum-game-all');
  await ghost.getByRole('button', { name: 'Looks right' }).click();
  await expect.poll(() => w.votes).toMatchObject([{ draft_id: DRAFT, value: 1 }]);
  await expect(ghost.getByRole('button', { name: 'Looks right' })).toHaveAttribute('aria-pressed', 'true');

  await chips(page).getByRole('link', { name: 'Builds' }).click();
  await expect(page).toHaveURL(/topic=builds/);
  await expect(list(page).getByRole('listitem')).toHaveCount(1);
  await expect(path(page).getByRole('link')).toHaveText(['Village', NAME, 'Builds']);
  await chips(page).getByRole('link', { name: 'Story' }).click();
  await expect(page.getByText('No theories yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start one' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the Workshop setting: after_first_reply hides a chat from All until someone replies', async ({ page }) => {
  const errors = watch(page), w = await world();
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum?workshop_in_all=after_first_reply`);
  await expect(list(page)).toContainText('Tank Eshmel actually works');
  await expect(list(page)).not.toContainText('Is her chapter 3 line right?');
  await expect(page.locator('[data-ghost="waiting"]')).toHaveCount(0);
  // The Workshop topic always has them all.
  await chips(page).getByRole('link', { name: 'Workshop' }).click();
  await expect(list(page)).toContainText('Is her chapter 3 line right?');
  await expect(list(page)).toContainText('Maud the Miller');
  w.rows.push(message(800050, 'It is, I checked.', 1, { thread_key: `card:${w.card}` }), message(800051, 'Nice find.', 1, { thread_key: `draft:${DRAFT}`, linked_draft_id: DRAFT }));
  await page.goto(`/g/${GAME}/forum?workshop_in_all=after_first_reply`);
  await expect(list(page)).toContainText('It is, I checked.');
  await expect(page.locator('[data-ghost="waiting"]')).toContainText('Nice find.');
  expect(errors).toEqual([]);
});

test('a new post lands in its topic, opens, takes a reply, and its path goes to each level', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum`);
  await expect(list(page)).toBeVisible();
  await page.getByRole('button', { name: 'New post' }).click();
  const box = page.getByRole('region', { name: 'New post' });
  await expect(box.getByRole('radio', { name: 'Help' })).toBeChecked();
  await expect(box.getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
  await box.getByLabel('Title').fill('Did anyone else trust the baker?');
  await box.getByRole('combobox').fill('I did. I regret it.');
  await box.getByRole('radio', { name: 'Story' }).click();
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/chat=post:/);
  expect(w.rows.at(-1)).toMatchObject({ topic_id: 't-game-story', body: 'Did anyone else trust the baker?\n\nI did. I regret it.', scope: 'game', game_id: GAME });

  const room = page.getByRole('region', { name: 'Thread: Did anyone else trust the baker?' });
  await expect(room.getByRole('heading', { name: 'Did anyone else trust the baker?', level: 3 })).toBeVisible();
  const thread = w.rows.at(-1)!.thread_key;
  await room.getByRole('combobox', { name: 'Reply' }).fill('Never trust a baker.');
  await room.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(room).toContainText('Never trust a baker.');
  expect(w.rows.at(-1)).toMatchObject({ thread_key: thread, topic_id: null });
  await expect(path(page).getByRole('link')).toHaveText(['Village', NAME, 'Story', 'Did anyone else trust the baker?']);
  // The last part is never cut short.
  await expect(path(page).getByRole('link').last()).toHaveCSS('text-overflow', 'clip');
  await fitsScreen(page);
  await shoot(page, 'forum-chat');

  const chat = page.url();
  await path(page).getByRole('link', { name: 'Story' }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?topic=story$`));
  await expect(list(page)).toContainText('Did anyone else trust the baker?');
  await page.goto(chat);
  await path(page).getByRole('link', { name: NAME }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  await path(page).getByRole('link', { name: 'Village' }).click();
  await expect(page).toHaveURL(/\/forum$/);
  await expect(page.getByRole('heading', { name: 'Village forum' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the site forum: your games, rising posts that open at home, then its own topics', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.addInitScript(([g]) => localStorage.setItem('village:recent-games', JSON.stringify([g])), [GAME]);
  await page.goto('/forum');
  await expect(chips(page).getByRole('link')).toHaveText(['All', 'General', 'Ideas']);
  await expect(page.getByRole('region', { name: 'Your games' }).getByRole('link')).toHaveText([new RegExp(NAME)]);
  const up = page.getByRole('region', { name: 'Rising' }).getByRole('listitem');
  // The one with a reply and newer talk comes first.
  await expect(up.first()).toContainText('Where do I find the second key?');
  await expect(up.first()).toContainText(`${NAME} › Help`);
  await expect(list(page)).toContainText('What are you playing this week?');
  await fitsScreen(page);
  await shoot(page, 'forum-site');
  await up.first().getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=post:800001`));
  await expect(page.getByRole('region', { name: /^Thread: Where do I find/ })).toContainText('Third waterfall');
  expect(errors).toEqual([]);
});

test('Village talk: its chips, a post there, and a link to one message', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto('/talk');
  await expect(chips(page).getByRole('link')).toHaveText(['All', 'Blocks', 'Ideas', 'Bugs']);
  await expect(list(page)).toContainText('The map jumps when I zoom');
  await fitsScreen(page);
  await shoot(page, 'forum-talk');
  await chips(page).getByRole('link', { name: 'Blocks' }).click();
  await page.getByRole('button', { name: 'Start one' }).click();
  const box = page.getByRole('region', { name: 'New post' });
  await expect(box.getByRole('radio', { name: 'Blocks' })).toBeChecked();
  await box.getByLabel('Title').fill('Ties in tier lists?');
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(path(page).getByRole('link')).toHaveText(['Village', 'Village talk', 'Blocks', 'Ties in tier lists?']);
  expect(w.rows.at(-1)).toMatchObject({ scope: 'talk', game_id: null, topic_id: 't-talk-blocks' });
  await page.getByRole('combobox', { name: 'Reply' }).fill('Yes please.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.at(-1)).toMatchObject({ scope: 'talk', game_id: null, body: 'Yes please.' });
  // The inbox's address for a mention outside a game finds its chat.
  await page.goto('/forum?msg=800006');
  await expect(page).toHaveURL(/\/talk\?chat=post:800006&msg=800006/);
  await expect(page.getByRole('region', { name: 'Thread: The map jumps when I zoom' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('pictures outside a game: on a site post, and on a Village talk poll, each in its own folder', async ({ page }) => {
  const errors = watch(page), w = await world(), sent: string[] = [], pic = 'src/app/icon.png';
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.route(`${supabaseUrl()}/storage/v1/object/**`, (r) => {
    const at = new URL(r.request().url()).pathname.split('/storage/v1/object/')[1];
    if (r.request().method() !== 'POST') return r.fulfill({ path: pic });
    sent.push(at);
    return json(r, { Id: 'x', Key: at });
  });
  const box = page.getByRole('region', { name: 'New post' });
  await page.goto('/forum');
  await page.getByRole('button', { name: 'New post' }).click();
  await box.getByLabel('Title').fill('Look at my shelf');
  let pick = page.waitForEvent('filechooser');
  await box.getByRole('button', { name: 'Add a picture' }).click();
  await (await pick).setFiles(pic);
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  const room = page.getByRole('region', { name: 'Thread: Look at my shelf' });
  await expect(room.locator('img[src*="/chat-images/_site/"]')).toBeVisible();
  expect(sent[0]).toMatch(new RegExp(`^chat-images/_site/${ME}/[^/]+$`));
  expect(w.rows.at(-1)).toMatchObject({ scope: 'site', attachments: [{ path: sent[0].replace('chat-images/', '') }] });
  await fitsScreen(page);
  await shoot(page, 'forum-picture');

  await page.goto('/talk');
  await page.getByRole('button', { name: 'New post' }).click();
  await box.getByLabel('Title').fill('Which icon?');
  await box.getByRole('button', { name: /poll/i }).click();
  await box.getByLabel('Choice 1', { exact: true }).fill('This one');
  await box.getByLabel('Choice 2', { exact: true }).fill('The old one');
  pick = page.waitForEvent('filechooser');
  await box.getByRole('button', { name: 'Add a picture to choice 1' }).click();
  await (await pick).setFiles(pic);
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/\/talk\?chat=post:/);
  expect(sent[1]).toMatch(new RegExp(`^chat-images/_talk/${ME}/[^/]+$`));
  expect(w.rows.at(-1)).toMatchObject({ scope: 'talk', poll: { options: [{ label: 'This one', image: { path: sent[1].replace('chat-images/', '') } }, { label: 'The old one' }] } });
  expect(errors).toEqual([]);
});

test('a Workshop chat is the same in the Workshop and in the forum, and posts stay out of the Workshop', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum?chat=card:${w.card}`);
  const room = page.getByRole('region', { name: 'Thread: Eshmel' });
  await expect(room).toContainText('Is her chapter 3 line right?');
  await expect(path(page).getByRole('link')).toHaveText(['Village', NAME, 'Eshmel']);
  await room.getByRole('combobox', { name: 'Message about Eshmel' }).fill('Checking tonight.');
  await room.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(room).toContainText('Checking tonight.');
  expect(w.rows.at(-1)).toMatchObject({ thread_key: `card:${w.card}`, game_id: GAME });

  await page.goto(`/g/${GAME}/workshop?msg=800004`);
  const thread = page.getByRole('region', { name: 'Thread: Eshmel' });
  await expect(thread).toContainText('Checking tonight.');
  await expect(thread.getByRole('heading', { name: /Eshmel/ })).toBeVisible();
  await shoot(page, 'forum-workshop-chat');
  await thread.getByRole('button', { name: 'Back to the whole chat' }).click();
  const stream = page.getByRole('region', { name: 'Chat', exact: true });
  await expect(stream.getByRole('button', { name: /Eshmel.*2 replies/ })).toBeVisible();
  await expect(stream).not.toContainText('second key');
  await expect(stream.getByRole('combobox', { name: 'Message everyone' })).toBeVisible();
  // A link to a forum post's message goes to the forum.
  await page.goto(`/g/${GAME}/workshop?msg=800002`);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=post:800001&msg=800002`));
  expect(errors).toEqual([]);
});
