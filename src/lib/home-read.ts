// Reading the front page's "Just built" and creators' videos (docs/home.md), apart from the caching (home-data.ts) so it's
// tested. `ok` is false when any part couldn't be read, after asking twice: what's there still shows, but home-data.ts
// keeps it for about a minute instead of an hour, so one failed answer never leaves the front page without a section.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EntryContent } from '@/data/pages/types';
import type { BuiltRow } from './just-built';
import { twice } from './twice.ts';
import { isVideoId, oembedUrl, toVideoInfo } from './videos.ts';

/** On every question: while a page is built, Next answers an identical repeat with the first reply, so asking twice would
 *  get the same failure back. A request with a signal of its own is really sent (2026-12-26, found by rehearsing an outage). */
const really = () => AbortSignal.timeout(10_000);

export interface Read<T> { data: T; ok: boolean }

/** A published Draft and its game, with the version it was written on and what went live (Just built says what
 *  changed, Build 20). Either may be missing: a new entry has no base. */
export type GameBuiltRow = BuiltRow & { game_id: string; before?: EntryContent; after?: EntryContent };

/** How much is read of each game: its newest single changes, and a few entries of each of its newest pasted batches. */
export const BUILT = { singles: 12, batches: 4, ofBatch: 3 } as const;
/** Versions asked for at once: their ids go in the address, which has a length limit. */
const IDS = 100;
const BUILT_ROW = 'id, game_id, action, block_key, decided_at, base_revision_id, card:cards(slug), author:profiles!drafts_author_id_fkey(display_name, username)';

/** Rows found by a list of ids, a hundred at a time. */
async function byIds<T, I>(ids: I[], ask: (some: I[]) => PromiseLike<{ data: unknown; error: unknown }>, wait?: number): Promise<Read<T[]>> {
  const parts = await Promise.all(Array.from({ length: Math.ceil(ids.length / IDS) }, (_, i) => twice(() => ask(ids.slice(i * IDS, (i + 1) * IDS)), wait)));
  return { data: parts.flatMap((p) => (p.error ? [] : p.data ?? []) as T[]), ok: parts.every((p) => !p.error) };
}

/**
 * The newest published Drafts of each of these games, with who wrote them, newest first. Read game by game, and only a few
 * from any one batch: the newest 80 of all were once one paste of Pokopia's items, and no other game had anything here
 * (2026-12-27).
 */
export async function readBuilds(db: SupabaseClient, gameIds: string[], wait?: number): Promise<Read<GameBuiltRow[]>> {
  const newest = { ascending: false, nullsFirst: false };
  const [singles, batches] = await Promise.all([
    twice(() => db.from('games').select(`id, drafts(${BUILT_ROW})`).in('id', gameIds)
      .eq('drafts.status', 'stable').is('drafts.batch_id', null)
      .order('decided_at', { ...newest, referencedTable: 'drafts' }).limit(BUILT.singles, { referencedTable: 'drafts' }).abortSignal(really()), wait),
    twice(() => db.from('games').select(`id, draft_batches(id, drafts(${BUILT_ROW}))`).in('id', gameIds)
      .eq('draft_batches.status', 'stable').eq('draft_batches.drafts.status', 'stable')
      .order('decided_at', { ...newest, referencedTable: 'draft_batches' }).limit(BUILT.batches, { referencedTable: 'draft_batches' })
      .order('id', { referencedTable: 'draft_batches.drafts' }).limit(BUILT.ofBatch, { referencedTable: 'draft_batches.drafts' }).abortSignal(really()), wait),
  ]);
  // The square still shows everything else if these can't be read, or what one of them found.
  const rows = [
    ...((singles.error ? [] : singles.data ?? []) as unknown as { drafts: GameBuiltRow[] }[]).flatMap((g) => g.drafts),
    ...((batches.error ? [] : batches.data ?? []) as unknown as { draft_batches: { drafts: GameBuiltRow[] }[] }[]).flatMap((g) => g.draft_batches.flatMap((b) => b.drafts)),
  ].sort((a, b) => (b.decided_at ?? '').localeCompare(a.decided_at ?? ''));
  // Their versions, for what changed. Without them, rows keep their usual words.
  const entryRows = rows.filter((r) => (r.action ?? 'edit') === 'edit' && r.card);
  const baseIds = entryRows.map((r) => r.base_revision_id).filter((x): x is number => x != null);
  const [after, before] = await Promise.all([
    byIds<{ draft_id: string; content: EntryContent }, string>(entryRows.map((r) => r.id), (ids) => db.from('card_revisions').select('draft_id, content').in('draft_id', ids).abortSignal(really()), wait),
    byIds<{ id: number; content: EntryContent }, number>(baseIds, (ids) => db.from('card_revisions').select('id, content').in('id', ids).abortSignal(really()), wait),
  ]);
  const afterOf = new Map(after.data.map((r) => [r.draft_id, r.content]));
  const beforeOf = new Map(before.data.map((r) => [r.id, r.content]));
  return {
    ok: !singles.error && !batches.error && after.ok && before.ok,
    data: rows.map((r) => {
      const a = afterOf.get(r.id), b = r.base_revision_id != null ? beforeOf.get(r.base_revision_id) : undefined;
      return { ...r, ...(a ? { after: a } : {}), ...(b ? { before: b } : {}) };
    }),
  };
}

/** A video on an entry, with its creator as YouTube names them. */
export interface CreditedVideo { id: string; youtubeId: string; start: number; card: string; title: string; channel: string; channelUrl: string | null }

/** The newest videos on these games' entries, each with its creator. Videos YouTube no longer knows are left out; so are
 *  ones it couldn't answer about just now, but then `ok` is false, so they're asked about again soon. */
export async function readVideos(db: SupabaseClient, gameIds: string[], max: number, ask: typeof fetch = fetch, wait?: number): Promise<Read<CreditedVideo[]>> {
  const { data, error } = await twice(() => db.from('videos')
    .select('id, youtube_id, start_seconds, card_id')
    .in('game_id', gameIds).eq('status', 'live').order('created_at', { ascending: false }).limit(max * 2).abortSignal(really()), wait);
  if (error) return { data: [], ok: false };
  const rows = ((data ?? []) as { id: string; youtube_id: string; start_seconds: number | null; card_id: string }[])
    .filter((r) => isVideoId(r.youtube_id));
  let ok = true;
  const found = await Promise.all(rows.map(async (r): Promise<CreditedVideo | null> => {
    const { res } = await twice(async () => {
      const got = await ask(oembedUrl(r.youtube_id), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(4000) }).catch(() => null);
      // Busy, or no answer at all. A video that's gone or can't be played elsewhere is a real answer.
      return { res: got, error: !got || got.status === 429 || got.status >= 500 ? 'no answer' : null };
    }, wait);
    if (!res || res.status === 429 || res.status >= 500) { ok = false; return null; }
    const info = toVideoInfo(res.status, res.ok ? await res.json().catch(() => null) : null);
    return info.ok ? { id: r.id, youtubeId: r.youtube_id, start: r.start_seconds ?? 0, card: r.card_id, title: info.title, channel: info.channel, channelUrl: info.channelUrl } : null;
  }));
  return { data: found.filter((v): v is CreditedVideo => v !== null).slice(0, max), ok };
}
