// "I saw this in my game": players checking a waiting update (Build 15, docs/blocks/ghosts.md). Every rule about
// what a check is and what it counts for lives here and nowhere else, because they will keep changing (Matt,
// 2026-12-20). Today a check is a "Looks right" vote (+1 in draft_votes); taking it back deletes that vote. Votes don't
// decide publishing: moderators publish, and votes feed sorting, credit and the inbox.

/** The smallest piece of a database client these calls need (Supabase's). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any };

/** The vote a check is today. */
const CHECK_VOTE = 1;

/** Who may check an update: anyone signed in but its author (the database refuses a vote on your own, too). */
export function canCheck(meId: string | null | undefined, authorId: string): boolean {
  return Boolean(meId) && meId !== authorId;
}

/** Checking an update also keeps it in your own view of the app (you can untick that; the check stays). */
export const CHECK_SHOWS_IT = true;

/** How a card says how many have checked it. */
export function checkWords(seen: number): string {
  if (seen <= 0) return 'Nobody has checked this yet';
  return `${seen} player${seen === 1 ? '' : 's'} saw this`;
}

export interface Checks { seen: number; mine: boolean }

/** How many players saw each update, and whether you did, for a list of Drafts. */
export async function loadChecks(db: Db, ids: string[], meId: string | null | undefined): Promise<Map<string, Checks>> {
  const out = new Map<string, Checks>(ids.map((id) => [id, { seen: 0, mine: false }]));
  if (!ids.length) return out;
  const [scores, mine] = await Promise.all([db.from('draft_scores').select('draft_id, ups').in('draft_id', ids), myChecks(db, ids, meId)]);
  for (const r of (scores.data ?? []) as { draft_id: string; ups: number }[]) out.get(r.draft_id)!.seen = Number(r.ups) || 0;
  for (const id of mine) out.get(id)!.mine = true;
  return out;
}

/** Which of these you saw. Nobody's, and nothing asked, signed out. */
export async function myChecks(db: Db, ids: string[], meId: string | null | undefined): Promise<Set<string>> {
  if (!meId || !ids.length) return new Set();
  const { data } = await db.from('draft_votes').select('draft_id, value').eq('voter_id', meId).in('draft_id', ids);
  return new Set(((data ?? []) as { draft_id: string; value: number }[]).flatMap((r) => (r.value === CHECK_VOTE ? [r.draft_id] : [])));
}

/** Says you saw it. Returns the database's message, or null. */
export async function confirmDraft(db: Db, draftId: string, meId: string): Promise<string | null> {
  const { error } = await db.from('draft_votes').upsert({ draft_id: draftId, voter_id: meId, value: CHECK_VOTE }, { onConflict: 'draft_id,voter_id' });
  return error?.message ?? null;
}

/** Takes your check back. */
export async function unconfirmDraft(db: Db, draftId: string, meId: string): Promise<string | null> {
  const { error } = await db.from('draft_votes').delete().eq('draft_id', draftId).eq('voter_id', meId).eq('value', CHECK_VOTE);
  return error?.message ?? null;
}
