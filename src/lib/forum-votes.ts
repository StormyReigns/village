// "This helped", best answers and Agree/Disagree (Build 39, docs/forums.md "Votes"): the words and small sums the screens
// share. What counts, who may and when the split shows are the database's (20261231200000_answers_and_votes.sql): which
// topics are for what is chat_topics.kind, and how many votes show the bar is forum_vote_rules().

/** What a topic's posts are for: 'help' (replies can help, one is the best answer), 'opinion' (agree or disagree), or neither. */
export type TopicKind = 'help' | 'opinion' | null;
export const topicKind = (v: unknown): TopicKind => (v === 'help' || v === 'opinion' ? v : null);

/** Whether a post asks for words, not a verdict: its title ends in a question mark ("Who's the one unit you'd never bench?"). Nobody can agree
 *  with a question, so it gets no Agree or Disagree, whatever its topic is for (Matt, 2026-12-30). */
export const asksForWords = (title: string) => /[?？][^\p{L}\p{N}]*$/u.test(title);

/** A message's votes. agree and disagree are null while the split is still hidden from you. */
export interface VoteCount { helped: number; agree: number | null; disagree: number | null; votes: number; mine: 1 | -1 | null }
export const NO_VOTES: VoteCount = { helped: 0, agree: null, disagree: null, votes: 0, mine: null };

/** From how many votes everyone sees the split: forum_vote_rules() in the database. */
export const SPLIT_FROM = 5;
/** The same votes as somebody signed out sees them: none is theirs, and a split shown only because you voted is hidden. */
export const asVisitorSees = (c: VoteCount): VoteCount => ({ ...c, mine: null, ...(c.votes < SPLIT_FROM ? { agree: null, disagree: null } : {}) });

/** A chat_vote_counts row, or nothing for a message without votes. */
export function toCount(r: Record<string, unknown> | null | undefined): VoteCount {
  if (!r) return NO_VOTES;
  const some = (v: unknown) => (v == null ? null : Number(v));
  return { helped: Number(r.helped ?? 0), agree: some(r.agree), disagree: some(r.disagree), votes: Number(r.votes ?? 0), mine: r.mine == null ? null : Number(r.mine) < 0 ? -1 : 1 };
}

/** What a tap will make of it, shown until the database has answered. The split stays as hidden as it was. */
export function guess(c: VoteCount, kind: TopicKind, to: 1 | -1 | null): VoteCount {
  const move = (side: 1 | -1) => (to === side ? 1 : 0) - (c.mine === side ? 1 : 0);
  return {
    helped: kind === 'help' ? Math.max(0, c.helped + move(1)) : 0,
    agree: c.agree === null ? null : c.agree + move(1), disagree: c.disagree === null ? null : c.disagree + move(-1),
    votes: Math.max(0, c.votes + (to ? 1 : 0) - (c.mine ? 1 : 0)), mine: to,
  };
}

/** The agree side's share of the bar, 0 to 100; null while there's no bar to show. */
export function agreeShare(c: VoteCount | null | undefined): number | null {
  if (!c || c.agree === null || c.disagree === null || c.agree + c.disagree === 0) return null;
  return (100 * c.agree) / (c.agree + c.disagree);
}

const n = (x: number) => x.toLocaleString('en-US');
/** "12 agree · 5 disagree" */
export const splitWords = (c: VoteCount) => `${n(c.agree ?? 0)} agree · ${n(c.disagree ?? 0)} disagree`;
/** On your own reply, which you can't tap: "Helped 3 people". */
export const helpedWords = (helped: number) => `Helped ${n(helped)} ${helped === 1 ? 'person' : 'people'}`;
