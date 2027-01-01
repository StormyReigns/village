import { expect, type Page } from '@playwright/test';
import { ask, author, ME, message, stand, tagsOf, TOPICS, world, type Row, type World } from './forum-world';
import { fakeSignIn, json, supabaseUrl } from './helpers';

// Read marks, follows and mentions over the forums' stand-in database (chat-reach.spec.ts, reading.spec.ts). The real
// one's side (what counts, who may) is checked in supabase/tests/chat-data-check.mjs; this answers as it does.
export interface Mark { scope: string; game_id: string | null; thread_key: string | null; follow: string | null; posted: boolean; last_read_id: number }
export interface Mention { message_id: number; why: 'tag' | 'reply'; scope: string; game_id: string | null; thread_key: string | null; read_at: string | null; created_at: string }
export interface Reach extends World { marks: Mark[]; mentions: Mention[] }

const same = (a: Pick<Mark, 'scope' | 'game_id' | 'thread_key'>, b: Pick<Mark, 'scope' | 'game_id' | 'thread_key'>) => a.scope === b.scope && a.game_id === b.game_id && a.thread_key === b.thread_key;
const rowsOf = (w: Reach, m: Pick<Mark, 'scope' | 'game_id' | 'thread_key'>) => w.rows.filter((r) => same(r as unknown as Mark, m));
const fresh = (w: Reach, m: Mark) => rowsOf(w, m).filter((r) => r.id > m.last_read_id && r.author_id !== ME);

/** Kestrel says something, as the database would record it: a tag or a reply is a mention. */
export function says(w: Reach, row: Row, why?: 'tag' | 'reply') {
  w.rows.push(row);
  if (why) w.mentions.push({ message_id: row.id, why, scope: row.scope, game_id: row.game_id, thread_key: row.thread_key, read_at: null, created_at: row.created_at });
}

export async function reach(page: Page): Promise<Reach> {
  const w: Reach = { ...await world(), marks: [], mentions: [] }, base = supabaseUrl();
  await fakeSignIn(page, 30);
  await stand(page, w);
  // What the database does as you post, caught up on before each answer: the first message of a thread follows it, and
  // any message moves your mark.
  let done = w.rows.length;
  const catchUp = () => {
    for (; done < w.rows.length; done++) {
      const row = w.rows[done];
      if (row.author_id !== ME) continue;
      const had = w.marks.find((m) => same(m, row as unknown as Mark));
      if (had) { had.posted = true; had.last_read_id = row.id; continue; }
      const started = rowsOf(w, row as unknown as Mark)[0] === row;
      w.marks.push({ scope: row.scope, game_id: row.game_id, thread_key: row.thread_key, follow: started ? 'auto' : null, posted: true, last_read_id: row.id });
    }
  };
  await page.route(`${base}/rest/v1/chat_thread_marks*`, (r) => { catchUp(); return json(r, ask(r.request().url().replace(/follow=in\.\([^)]*\)/, 'limit=1'), w.marks as unknown as Record<string, unknown>[])
    .filter((m) => !r.request().url().includes('follow=in') || m.follow === 'self' || m.follow === 'auto')); });
  await page.route(`${base}/rest/v1/chat_mentions*`, (r) => json(r, w.mentions.filter((m) => !r.request().url().includes('read_at=is.null') || !m.read_at).sort((a, b) => b.message_id - a.message_id)));
  const rpc = (name: string, answer: (args: Record<string, never>) => unknown) => page.route(`${base}/rest/v1/rpc/${name}*`, (r) => { catchUp(); return json(r, answer(r.request().postDataJSON() ?? {})); });
  const following = (m: Mark) => m.follow === 'self' || m.follow === 'auto';
  await rpc('my_chat_counts', () => {
    const ids = new Set([...w.marks.filter(following).flatMap((m) => fresh(w, m).map((r) => r.id)), ...w.mentions.filter((m) => !m.read_at).map((m) => m.message_id)]);
    return [{ threads: 0, mentions: 0, total: ids.size }];
  });
  /** What a chat's line says: a post, the one real entry, or (anything else) left for the app to ask. */
  const line = (m: Pick<Mark, 'scope' | 'game_id' | 'thread_key'>, told = 0) => {
    const last = rowsOf(w, m).filter((r) => !r.removed_at).sort((a, b) => a.id - b.id).at(-1), root = w.rows.find((r) => m.thread_key === `post:${r.id}` && !r.removed_at), entry = m.thread_key === `card:${w.card}`;
    const mine = w.mentions.filter((x) => same(x, m)), unread = mine.filter((x) => !x.read_at), by = last && author(last.author_id), topic = TOPICS.find((t) => t.id === root?.topic_id);
    return {
      last_id: last?.id ?? (told || null), last_at: last?.created_at ?? null, fresh: unread.length, tagged: unread.some((x) => x.why === 'tag'), fresh_from: unread.length ? Math.min(...unread.map((x) => x.message_id)) : null,
      looked: entry, home: entry ? m.thread_key : null, title: entry ? 'Eshmel' : null, page: entry ? 'Units' : null,
      root: root ? { body: root.body, topic: topic ? { key: topic.key, name: topic.name } : null } : null,
      last: last ? { body: last.body, spoiler: last.spoiler, kind: last.kind, by: by!.display_name, pictures: (last.attachments as unknown[]).length } : null,
      names: last && !last.spoiler ? tagsOf(w, last.body) : null,
    };
  };
  await rpc('my_chats', () => [
    ...w.marks.filter((m) => following(m) || (m.posted && m.follow !== 'off')).map((m) => ({ ...m, unread: fresh(w, m).length, ...line(m) })),
    // The ones you're only tagged in, or that answer you and you haven't read.
    ...w.mentions.filter((x, n) => w.mentions.findIndex((y) => same(x, y)) === n && !w.marks.some((m) => same(m, x) && (following(m) || (m.posted && m.follow !== 'off'))) && w.mentions.some((y) => same(x, y) && (!y.read_at || y.why === 'tag')))
      .map(({ scope, game_id, thread_key, message_id }) => ({ scope, game_id, thread_key, follow: null, posted: false, last_read_id: 0, unread: 0, ...line({ scope, game_id, thread_key }, message_id) })),
  ].sort((a, b) => String(b.last_at).localeCompare(String(a.last_at))));
  const markOf = (a: Record<string, never>) => {
    const at = { scope: a.p_scope as string, game_id: a.p_game as string | null, thread_key: a.p_thread as string | null };
    let m = w.marks.find((x) => same(x, at));
    if (!m) { m = { ...at, follow: null, posted: false, last_read_id: 0 }; w.marks.push(m); }
    return m;
  };
  await rpc('follow_chat_thread', (a) => { const m = markOf(a); m.follow = a.p_follow ? 'self' : 'off'; if (!m.last_read_id) m.last_read_id = Math.max(0, ...rowsOf(w, m).map((r) => r.id)); return null; });
  await rpc('mark_chat_read', (a) => {
    const m = markOf(a), upto = Math.min(a.p_upto as number, Math.max(0, ...rowsOf(w, m).map((r) => r.id)));
    if (upto <= m.last_read_id) return null;
    m.last_read_id = upto;
    for (const x of w.mentions) if (same(x, m) && x.message_id <= upto) x.read_at ??= new Date().toISOString();
    return null;
  });
  return w;
}
export const mark = (thread_key: string | null, more: Partial<Mark> = {}): Mark => ({ scope: 'site', game_id: null, thread_key, follow: null, posted: true, last_read_id: 800005, ...more });
export const inSite = (id: number, body: string, h: number, more: Partial<Row> = {}) => message(id, body, h, { scope: 'site', game_id: null, thread_key: 'post:800005', ...more });

export const bubble = (page: Page) => page.locator('.chat-bubble:visible');
export const badge = (page: Page) => bubble(page).locator('[data-badge]');
/** The forum home (Build 62), the one on screen: Next keeps a page you left, hidden. */
export const panel = (page: Page) => page.locator('[data-forums-home]:visible');
/** The way to it: the bubble, or in a game on a phone the Forum tab. */
export const wayIn = (page: Page) => page.locator('.chat-bubble:visible, .app-tabs > li:not(.app-tab-copy) [data-forum-tab]:visible').first();
/** Goes to the forum home; a tap before the page has started up is lost. */
export const open = (page: Page) => expect(async () => { if (!await panel(page).isVisible()) await wayIn(page).click({ timeout: 1000 }); await expect(panel(page)).toBeVisible({ timeout: 3000 }); }).toPass();
