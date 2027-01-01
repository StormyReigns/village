// What a moderator reads about an update's votes: the ones that count, and how many don't yet. A vote counts once the voter has a change in
// an app that someone else let in (counting_voters in 20270127000000_votes_that_count.sql; docs/staff.md, "Levels").

export interface Votes { ups: number; downs: number; countedUps: number; countedDowns: number }

export const COUNTS_WHEN = 'A vote counts once its voter has a change in an app that a moderator let in. Chosen moderators’ votes always count.';

/** Enough votes that count, and more for it than against: a moderator sees it first. */
export const readyToPublish = (v: Votes) => v.countedUps + v.countedDowns >= 5 && v.countedUps > v.countedDowns;

export function splitVotes(v: Votes, yes = 'yes', no = 'no'): string {
  const counted = v.countedUps + v.countedDowns, rest = Math.max(v.ups + v.downs - counted, 0);
  if (counted + rest === 0) return 'no votes yet';
  if (counted === 0) return rest === 1 ? '1 vote, which doesn’t count yet' : `${rest} votes, none count yet`;
  const line = `${v.countedUps} ${yes} · ${v.countedDowns} ${no}`;
  return rest === 0 ? line : `${line} · ${rest} more ${rest === 1 ? 'doesn’t' : 'don’t'} count yet`;
}

type Side = 0 | 1 | -1;
/** The totals with your vote changed, shown until the database answers. `counts`: whether yours counts, as far as this screen knows. */
export function withVote(v: Votes, was: Side, now: Side, counts: boolean): Votes {
  const ups = Number(now === 1) - Number(was === 1), downs = Number(now === -1) - Number(was === -1);
  return { ups: v.ups + ups, downs: v.downs + downs, countedUps: v.countedUps + (counts ? ups : 0), countedDowns: v.countedDowns + (counts ? downs : 0) };
}

/** Under a game's launch count: those who said yes and don't count yet. */
export function waitingVotes(votes: number, counted: number): string | null {
  const rest = votes - counted;
  if (rest <= 0) return null;
  return rest === 1 ? '1 more vote counts once whoever cast it has a change in an app.' : `${rest} more votes count once whoever cast them has a change in an app.`;
}
