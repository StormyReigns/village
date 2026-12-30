// What waits for you in a game's Workshop (Build 61, docs/workshop.md, "The hammer"): the number on the hammer in the header.
// Only the counting is here; src/components/work.ts asks the database.

export interface WorkWaiting {
  /** Updates and batches of others still open that you haven't voted on, in a game you build. */
  votes: number;
  /** Updates of yours, still waiting, that someone replied to or doubted since you last looked. */
  replies: number;
  /** Staff only: this game's reports, concerns and bans you may act on, from the Staff Room. */
  staff: number;
}
export const NOTHING: WorkWaiting = { votes: 0, replies: 0, staff: 0 };
export const waitingTotal = (w: WorkWaiting) => w.votes + w.replies + w.staff;

/** Of these open updates or batches, how many have no vote of yours. `mine`: your own votes on each, as asked for beside it. */
export const unvoted = (rows: { mine: unknown[] | null }[]) => rows.filter((r) => !r.mine?.length).length;

/** This game's rows of a staff list, each thing once: five reports of one message are one thing to do. */
export function queued<R extends { game_id: string | null }>(rows: R[], game: string, may: (r: R) => boolean, key: (r: R) => string): number {
  return new Set(rows.filter((r) => r.game_id === game && may(r)).map(key)).size;
}

const some = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
/** "3 to vote on, 1 reply": what the number is made of. */
export const waitingWords = (w: WorkWaiting) => [
  ...some(w.votes, 'to vote on', 'to vote on'), ...some(w.replies, 'update of yours with news', 'updates of yours with news'), ...some(w.staff, 'for staff', 'for staff'),
].join(', ');
