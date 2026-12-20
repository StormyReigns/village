// How the Workshop reads lists that grow without end (audit 2026-12-20, finding 9).
//
// - Every open Draft is read, whatever its age, page by page: the database answers at most 1000 rows a
//   request, so one big read would quietly stop there. Decided Drafts keep the old cap: the newest 200.
// - Reactions and poll votes are read newest first, up to a cap, so a big game drops its oldest ones,
//   never the newest. They're handed back oldest first, the order the chat shows them in.

export interface Result<T> { data: T[] | null; error: { message: string } | null }

/** The part of a database query these readers use (Supabase's query builder has all of it). */
export interface Query<T> extends PromiseLike<Result<T>> {
  in(column: string, values: readonly string[]): Query<T>;
  not(column: string, op: string, value: string): Query<T>;
  order(column: string, options?: { ascending?: boolean }): Query<T>;
  range(from: number, to: number): Query<T>;
  limit(n: number): Query<T>;
}

/** The most rows one request returns (Supabase's default "max rows"). */
export const PAGE = 1000;
export const OPEN_STATUSES = ['open', 'checking'] as const;
/** Decided Drafts (in the app, declined, removed) shown in the Workshop: the newest this many. */
export const DECIDED_CAP = 200;
/** Reactions and poll votes kept per game. */
export const CHAT_CAP = 5000;

/** Reads page after page until one comes back short, or `max` rows are in. */
export async function allPages<T>(page: (from: number, to: number) => PromiseLike<Result<T>>, max = Infinity): Promise<Result<T>> {
  const out: T[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const to = Math.min(from + PAGE, max) - 1;
    const r = await page(from, to);
    if (r.error) return { data: null, error: r.error };
    const rows = r.data ?? [];
    out.push(...rows);
    if (rows.length < to - from + 1) break;
  }
  return { data: out, error: null };
}

/** Every open Draft, and the newest decided ones, newest first. `base` gives a fresh query with the game's
 *  filters on it. */
export async function reviewDrafts<T extends object>(base: () => Query<T>): Promise<Result<T>> {
  const [open, decided] = await Promise.all([
    allPages((from, to) => base().in('status', OPEN_STATUSES).order('created_at', { ascending: false }).order('id').range(from, to)),
    base().not('status', 'in', `(${OPEN_STATUSES.join(',')})`).order('created_at', { ascending: false }).limit(DECIDED_CAP),
  ]);
  const error = open.error ?? decided.error;
  if (error) return { data: null, error };
  const rows = [...(open.data ?? []), ...(decided.data ?? [])];
  const at = (r: T) => String((r as { created_at?: unknown }).created_at ?? '');
  return { data: rows.sort((a, b) => at(b).localeCompare(at(a))), error: null };
}

/** The newest `max` rows by `column`, handed back oldest first. `tiebreak` columns keep pages from overlapping. */
export async function newestRows<T>(base: () => Query<T>, column: string, tiebreak: string[] = [], max = CHAT_CAP): Promise<Result<T>> {
  const r = await allPages((from, to) => tiebreak.reduce((q, c) => q.order(c), base().order(column, { ascending: false })).range(from, to), max);
  return r.error ? r : { data: (r.data ?? []).reverse(), error: null };
}
