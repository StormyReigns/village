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
  const [scores, mine] = await Promise.all([
    db.from('draft_scores').select('draft_id, ups, downs, counted_ups, counted_downs').in('draft_id', ids),
    meId ? db.from('draft_votes').select('draft_id, value').eq('voter_id', meId).in('draft_id', ids) : Promise.resolve({ data: [] }),
  ]);
  const at = (id: string) => out.get(id);
  for (const r of (scores.data ?? []) as { draft_id: string; ups?: number; downs?: number; counted_ups?: number; counted_downs?: number }[]) {
    const c = at(r.draft_id);
    if (c) Object.assign(c, { ups: Number(r.ups) || 0, downs: Number(r.downs) || 0, countedUps: Number(r.counted_ups) || 0, countedDowns: Number(r.counted_downs) || 0 });
  }
  for (const r of (mine.data ?? []) as { draft_id: string; value: number }[]) { const c = at(r.draft_id); if (c) c.mine = r.value === 1 ? 1 : r.value === -1 ? -1 : 0; }
  return out;
}

/** Saves your vote; 0 takes it back. Returns the database's message, or null. */
export async function castVote(db: Db, draftId: string, meId: string, v: Side): Promise<string | null> {
  const { error } = v === 0
    ? await db.from('draft_votes').delete().eq('draft_id', draftId).eq('voter_id', meId)
    : await db.from('draft_votes').upsert({ draft_id: draftId, voter_id: meId, value: v }, { onConflict: 'draft_id,voter_id' });
  return error?.message ?? null;
}
