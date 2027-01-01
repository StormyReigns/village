// Checking a waiting update on its entry's card (docs/blocks/ghosts.md). A check is the same vote as anywhere else: a row in
// draft_votes, +1 "Looks right" or -1 "Looks wrong", and taking it back deletes the row. Votes don't decide publishing: moderators
// publish, and votes feed sorting, credit and the inbox. The Workshop and the chats have theirs in useWorkshop.ts.
import { withVote, type Votes } from './votes.ts';

/** The smallest piece of a database client these calls need (Supabase's). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any };

export type Side = 0 | 1 | -1;

/** "Looks right" also keeps the update in your own view of the app, and "Looks wrong" takes it out (you can tick it yourself after). */
export const showsAfter = (v: Side): boolean | null => (v === 1 ? true : v === -1 ? false : null);

export interface Checks extends Votes { mine: Side }
export const NO_CHECKS: Checks = { ups: 0, downs: 0, countedUps: 0, countedDowns: 0, mine: 0 };

/** With your vote changed, until the database answers. */
export const afterVote = (c: Checks, v: Side, counts: boolean): Checks => ({ ...withVote(c, c.mine, v, counts), mine: v });

/** Each update's votes, and which way yours went. */
export async function loadChecks(db: Db, ids: string[], meId: string | null | undefined): Promise<Map<string, Checks>> {
  const out = new Map<string, Checks>(ids.map((id) => [id, { ...NO_CHECKS }]));
  if (!ids.length) return out;
  const [scores, mine] = await Promise.all([db.from('draft_scores').select(VOTE_COLUMNS).in('draft_id', ids), myChecks(db, ids, meId)]);
  for (const [id, v] of Object.entries(votesOf((scores.data ?? []) as VoteRow[]))) if (out.has(id)) Object.assign(out.get(id)!, v);
  for (const [id, v] of mine) if (out.has(id)) out.get(id)!.mine = v;
  return out;
}

export const VOTE_COLUMNS = 'draft_id, ups, downs, counted_ups, counted_downs';
export interface VoteRow { draft_id: string; ups?: number; downs?: number; counted_ups?: number; counted_downs?: number }
/** Each update's votes, as the database gives them. */
export const votesOf = (rows: VoteRow[]): Record<string, Votes> => Object.fromEntries(rows.map((r) => [r.draft_id,
  { ups: Number(r.ups) || 0, downs: Number(r.downs) || 0, countedUps: Number(r.counted_ups) || 0, countedDowns: Number(r.counted_downs) || 0 }]));

/** Which way you voted on these. Nothing, and nothing asked, signed out. */
export async function myChecks(db: Db, ids: string[], meId: string | null | undefined): Promise<Map<string, Side>> {
  if (!meId || !ids.length) return new Map();
  const { data } = await db.from('draft_votes').select('draft_id, value').eq('voter_id', meId).in('draft_id', ids);
  return new Map(((data ?? []) as { draft_id: string; value: number }[]).map((r) => [r.draft_id, r.value === 1 ? 1 : r.value === -1 ? -1 : 0]));
}

/** Saves your vote; 0 takes it back. Returns the database's message, or null. */
export async function castVote(db: Db, draftId: string, meId: string, v: Side): Promise<string | null> {
  const { error } = v === 0
    ? await db.from('draft_votes').delete().eq('draft_id', draftId).eq('voter_id', meId)
    : await db.from('draft_votes').upsert({ draft_id: draftId, voter_id: meId, value: v }, { onConflict: 'draft_id,voter_id' });
  return error?.message ?? null;
}
