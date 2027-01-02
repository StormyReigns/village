import type { Page } from '@playwright/test';
import type { EntryChat } from '../src/lib/front';
import { asksItself, json, supabaseKey, supabaseUrl } from './helpers';

// The forums' stand-in database (forum.spec.ts, chat-links.spec.ts): topics, chat and drafts, filters included, so what a
// page asks for is what it gets; posting adds to it. Pages, Blocks and entries are the real ones.
export const GAME = 'fortunes-weave', NAME = "Fortune's Weave";
export const ME = '99999999-9999-4999-8999-999999999999', KESTREL = '77777777-7777-4777-8777-777777777777';
export const DRAFT = '00000000-0000-4000-8000-0000000000c1';
export const at = (h: number) => new Date(Date.now() - h * 3600000).toISOString();

export type Row = Record<string, unknown> & { id: number; body: string; thread_key: string | null; scope: string; game_id: string | null; topic_id: string | null; created_at: string; author_id: string };
export interface World { card: string; rows: Row[]; drafts: Record<string, unknown>[]; votes: Record<string, unknown>[]; /** Signed in as a moderator: only they are given removed messages, as the database does. */ staff?: boolean;
  /** Taps on messages (This helped, Agree, Disagree), and each Help post's best answer. */ taps: { message: number; who: string; value: 1 | -1 }[]; best: Record<number, number>;
  /** Entries' chats that hold a poll or a picture, as entry_chats gives them (Build 93). */
  chats?: EntryChat[];
  /** Pinned in a forum, by the post. */
  pins?: { message_id: number; created_at: string; key?: string }[];
  /** Given to messages before the page opened: they come with a list's posts and the chats read ahead (Build 77). */
  reactions?: { message_id: number; emoji: string; profile_id: string; created_at: string }[]; pollVotes?: { message_id: number; choice: number; profile_id: string; voted_at: string }[] }
export const TOPICS = [['game', 'help', 'Help'], ['game', 'story', 'Story'], ['game', 'builds', 'Builds'], ['site', 'general', 'General'], ['site', 'ideas', 'Ideas'], ['talk', 'blocks', 'Blocks'], ['talk', 'ideas', 'Ideas'], ['talk', 'bugs', 'Bugs']]
  .map(([scope, key, name], i) => ({ id: `t-${scope}-${key}`, scope, game_id: null, key, name, position: i, kind: `${scope}/${key}` === 'game/help' ? 'help' : ['game/story', 'game/builds', 'site/ideas', 'talk/blocks', 'talk/ideas'].includes(`${scope}/${key}`) ? 'opinion' : null }));

export const message = (id: number, body: string, h: number, more: Partial<Row> = {}): Row => ({
  id, body, thread_key: null, scope: 'game', game_id: GAME, topic_id: null, created_at: at(h), author_id: KESTREL, linked_draft_id: null,
  block_key: null, spoiler: false, removed_at: null, kind: 'chat', event: null, attachments: [], reply_to: null, poll: null, ...more,
});
export const post = (id: number, title: string, words: string, h: number, topic: string, scope = 'game') =>
  message(id, `${title}\n\n${words}`, h, { thread_key: `post:${id}`, topic_id: `t-${scope}-${topic}`, scope, game_id: scope === 'game' ? GAME : null });

export async function world(): Promise<World> {
  const res = await fetch(`${supabaseUrl()}/rest/v1/card_pointers?select=card:cards!inner(id,slug,block_key,game_id),revision:card_revisions(id,content)&channel=eq.stable&card.game_id=eq.${GAME}&card.block_key=eq.units&card.slug=eq.eshmel`, { headers: { apikey: supabaseKey() } });
  const [e] = await res.json() as { card: { id: string }; revision: { id: number; content: Record<string, unknown> } }[];
  return {
    card: e.card.id, votes: [], taps: [], best: {},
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

export const author = (id: string) => (id === ME ? { id, username: 'newcomer', display_name: 'Newcomer' } : { id, username: 'kestrel_fw', display_name: 'Kestrel' });
type Who = (id: string) => object | null;
export const dress = (r: Row, who?: Who) => ({ ...r, author: who?.(r.author_id) ?? author(r.author_id), topic: TOPICS.find((t) => t.id === r.topic_id) ?? null });

/** One PostgREST filter against a value: eq, is, in, like, gte and their not.s, as far as the forums use them. */
export function fits(v: unknown, f: string): boolean {
  if (f.startsWith('not.')) return !fits(v, f.slice(4));
  const cut = f.indexOf('.'), op = f.slice(0, cut), want = f.slice(cut + 1);
  if (op === 'is') return want === 'null' ? v == null : String(v) === want;
  if (op === 'in') return want.slice(1, -1).split(',').some((x) => x.replace(/^"(.*)"$/, '$1') === String(v));
  if (op === 'like') return typeof v === 'string' && v.startsWith(want.replace(/[%*]$/, ''));
  if (op === 'gte') return String(v) >= want;
  if (op === 'neq') return String(v) !== want;
  return String(v) === want;
}
/** The parts of "(a,b.in.(c,d),and(e,f))", split at its own commas. */
function parts(list: string): string[] {
  let deep = 0;
  return [...list.slice(1, -1)].reduce((out, c) => {
    if (c === '(') deep++; else if (c === ')') deep--;
    if (c === ',' && !deep) out.push(''); else out[out.length - 1] += c;
    return out;
  }, ['']);
}
const one = (r: Record<string, unknown>, x: string): boolean => (x.startsWith('and(') ? parts(x.slice(3)).every((y) => one(r, y)) : fits(r[x.slice(0, x.indexOf('.'))], x.slice(x.indexOf('.') + 1)));
const any = (r: Record<string, unknown>, f: string) => parts(f).some((x) => one(r, x));
export function ask<T extends Record<string, unknown>>(url: string, rows: T[]): T[] {
  const p = new URL(url).searchParams;
  return rows.filter((r) => [...p].every(([k, f]) => {
    if (['select', 'order', 'limit', 'offset', 'columns', 'apikey'].includes(k)) return true;
    if (k === 'or') return any(r, f);
    // A filter on what comes along with a row, not on the row.
    if (k.includes('.')) return true;
    return fits(r[k], f);
  }));
}

/** The names a message tags, as the database gives them along with it: the real entry here, and these two people. */
export const tagsOf = (w: World, body: string) => ({
  cards: body.includes(`:card:${w.card}>`) ? [{ game: GAME, card: w.card, name: 'Eshmel', spoiler: false }] : [],
  people: [ME, KESTREL].filter((id) => body.includes(`<@${id}>`)).map(author),
});
/** forum_list, as the database answers it (supabase/migrations/20270130000000_forum_list.sql). */
export function forumList(w: World, p: URLSearchParams, who?: Who) {
  const scope = p.get('p_scope'), game = p.get('p_game'), days = Number(p.get('p_days')) || null, seed = (r: Row) => p.get('p_player') === 'true' && r.author_id.startsWith('5eed0000');
  const inIt = (r: Row) => scope === 'everywhere' || (r.scope === 'game' ? ['games', 'elsewhere'].includes(scope!) || (scope === 'game' && r.game_id === game) : scope === r.scope || (scope === 'elsewhere' && r.scope === 'site'));
  const posts = w.rows.filter((r) => r.topic_id && !r.removed_at && inIt(r) && !seed(r)).flatMap((r) => {
    const replies = w.rows.filter((x) => x.thread_key === `post:${r.id}` && x.id !== r.id && !x.removed_at && !seed(x)).sort((a, b) => a.id - b.id), last = replies.at(-1) ?? r;
    if ((days && !(last.created_at >= at(days * 24))) || (scope === 'elsewhere' && !replies.length)) return [];
    const { key, name, kind } = TOPICS.find((t) => t.id === r.topic_id)!, pin = ['game', 'site', 'talk'].includes(scope!) ? w.pins?.find((x) => x.message_id === r.id) : undefined;
    const person = (id: string) => ({ avatar_url: null, ...(who?.(id) ?? author(id)) }) as unknown as { username: string; display_name?: string | null };
    return [{ id: r.id, body: r.body, spoiler: r.spoiler, created_at: r.created_at, scope: r.scope, game_id: r.game_id, topic: { key, name, kind }, author: person(r.author_id),
      replies: replies.length, last_at: last.created_at, last_by: replies.length ? person(last.author_id).display_name || person(last.author_id).username : null,
      reactions: (w.reactions ?? []).filter((x) => x.message_id === r.id).length, pinned_at: pin?.created_at ?? null, starter: Boolean(pin?.key), answered: Boolean(w.best[r.id]) }];
  }).sort((a, b) => b.last_at.localeCompare(a.last_at));
  return { posts, topics: TOPICS.filter((t) => t.scope === scope).map(({ id, key, name }) => ({ id, key, name })), names: tagsOf(w, posts.filter((x) => !x.spoiler).map((x) => x.body).join()).cards };
}

/** `who`: names for people other than these two. */
export async function stand(page: Page, w: World, who?: Who) {
  const base = supabaseUrl();
  const none = (t: string) => page.route(`${base}/rest/v1/${t}*`, (r) => json(r, []));
  await Promise.all(['draft_scores', 'draft_shows', 'chat_reactions', 'chat_poll_votes', 'draft_credits', 'pinned_posts'].map(none));
  await page.route(`${base}/rest/v1/chat_topics*`, (r) => json(r, TOPICS.filter((t) => fits(t.scope, new URL(r.request().url()).searchParams.get('scope') ?? ''))));
  await asksItself(page);
  await page.route(`${base}/rest/v1/rpc/forum_list*`, (r) => json(r, forumList(w, new URL(r.request().url()).searchParams, who)));
  await page.route(`${base}/rest/v1/rpc/entry_chats*`, (r) => json(r, w.chats ?? []));
  // Votes and best answers (Build 39), counted as chat_vote_counts counts them: a split only for whoever voted, or from 5.
  const counts = (ids: number[]) => ids.flatMap((id) => {
    const on = w.taps.filter((t) => t.message === id), mine = on.find((t) => t.who === ME)?.value ?? null, topic = TOPICS.find((t) => t.id === w.rows.find((x) => x.id === id)?.topic_id);
    const opinion = topic?.kind === 'opinion', open = opinion && (mine !== null || on.length >= 5);
    return on.length ? [{ message_id: id, helped: opinion ? 0 : on.length, agree: open ? on.filter((t) => t.value === 1).length : null, disagree: open ? on.filter((t) => t.value === -1).length : null, votes: on.length, mine }] : [];
  });
  await page.route(`${base}/rest/v1/rpc/chat_vote_counts*`, (r) => json(r, counts(r.request().postDataJSON().ids)));
  await page.route(`${base}/rest/v1/rpc/vote_chat*`, (r) => {
    const { p_message, p_value } = r.request().postDataJSON();
    w.taps = w.taps.filter((t) => t.message !== p_message || t.who !== ME);
    if (p_value) w.taps.push({ message: p_message, who: ME, value: p_value });
    return json(r, counts([p_message]));
  });
  await page.route(`${base}/rest/v1/rpc/mark_best_answer*`, (r) => {
    const { p_message, p_on } = r.request().postDataJSON(), post = Number(w.rows.find((x) => x.id === p_message)!.thread_key!.slice(5));
    if (p_on) w.best[post] = p_message; else delete w.best[post];
    return json(r, null);
  });
  await page.route(`${base}/rest/v1/chat_answers*`, (r) => json(r, ask(r.request().url(), Object.entries(w.best).map(([post_id, message_id]) => ({ post_id: Number(post_id), message_id, game_id: GAME })))));
  await page.route(`${base}/rest/v1/drafts*`, (r) => json(r, ask(r.request().url(), w.drafts).map((d) => ({ ...d, mine: w.votes.filter((v) => v.draft_id === d.id) }))));
  await page.route(`${base}/rest/v1/draft_votes*`, (r) => {
    if (r.request().method() === 'GET') return json(r, w.votes);
    if (r.request().method() === 'POST') w.votes.push(r.request().postDataJSON());
    return json(r, [], 201);
  });
  /** A post is read with its best answer, its reactions and its poll's votes, as the database embeds them. */
  const full = (x: Row) => ({ ...dress(x, who), answer: w.best[x.id] ? { message_id: w.best[x.id] } : null,
    reactions: (w.reactions ?? []).filter((r) => r.message_id === x.id), votes: (w.pollVotes ?? []).filter((v) => v.message_id === x.id) });
  await page.route(`${base}/rest/v1/chat_messages*`, (route) => {
    const r = route.request(), one = r.headers().accept?.includes('vnd.pgrst.object');
    const readable = w.rows.filter((x) => w.staff || !x.removed_at);
    if (r.method() === 'POST') {
      const b = r.postDataJSON(), id = 800100 + w.rows.length;
      // As the database does: a post names its own thread.
      const row = message(id, b.body, 0, { ...b, scope: b.scope ?? 'game', thread_key: b.topic_id ? `post:${id}` : b.thread_key ?? null });
      w.rows.push(row);
      return json(route, dress(row, who), 201);
    }
    if (r.method() === 'HEAD') {
      // A count, in a header the page may read across origins.
      const n = ask(r.url(), readable).length;
      return route.fulfill({ status: 200, headers: { 'content-range': `0-${Math.max(n - 1, 0)}/${n}`, 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' }, body: '' });
    }
    const list = ask(r.url(), readable).sort((a, b) => b.id - a.id).map(full);
    return one ? (list[0] ? json(route, list[0]) : json(route, null, 406)) : json(route, list);
  });
}
