// The card that slides out of someone's avatar in a chat (Build 33, docs/forums.md, "Idle avatar card"): its settings,
// and what it says. When it shows is src/components/chat/idle-card.ts; the card itself, AvatarCard.tsx beside it.

import { roleTitle, type BuilderRank } from './builder-credit.ts';
import type { Place } from './chat-data.ts';
import { MOVE } from './motion.ts';
import { addUp, builtParts, fromOthersParts, type LiveCount } from './live-credit.ts';

/**
 * Whose work it counts:
 *   'here'      in a game's forum or Workshop, what they built for that game; elsewhere, everything (Matt's pick);
 *   'overall'   everything they built, everywhere.
 */
export type CardCredit = 'here' | 'overall';
export const CARD_CREDIT: CardCredit = 'here';

export const AVATAR_CARD = {
  /** No scroll, typing or touch for this long (ms), and the message you've stopped on shows its author's card. */
  idleMs: 4000,
  /** How long it stays out (ms). */
  showMs: 4000,
  /** Sliding out, and back (ms). */
  slideMs: MOVE.openMs,
  /** Highlights at most. */
  max: 3,
} as const;

/** What someone has live, per game: [entries, fixes, confirmed by others, answers that became entries], then a 1 if they
 *  moderate that game (else 0 or nothing), then their helpful answers in its Help posts, if any. */
export type LiveTable = Record<string, Record<string, [number, number, number, number, (0 | 1)?, number?]>>;

/** Whose name has a color in a chat (Build 35): a moderator's, or a builder's with at least one entry live. Of the same
 *  games as the card's work: this one in a game's chats, any elsewhere. The Founder moderates everywhere. */
export type NameRole = 'moderator' | 'builder';
export function nameRole(live: LiveTable[string] | undefined, rank: BuilderRank | undefined, game: string | null): NameRole | null {
  const rows = Object.entries(live ?? {}).filter(([g]) => game === null || g === game).map(([, r]) => r);
  if (rank?.founder || rows.some((r) => r[4])) return 'moderator';
  return rows.some((r) => r[0] > 0) ? 'builder' : null;
}

/** One highlight: something they built, a badge, or their title. */
export interface Highlight { kind: 'built' | 'badge' | 'title'; text: string }

/** The game whose work counts in this chat, or null for all of it. */
export const cardGame = (place: Place, rule: CardCredit = CARD_CREDIT) => (rule === 'here' && place.scope === 'game' ? place.game : null);

/**
 * Up to three things to know someone by: what they have live, their top badge and their title; then more of what they
 * built if there's room. Only what others can see in an app, never posts or votes. The title is the one for building
 * (a profile's also counts weeks with a chat message), without its Keeper stars, which are a tally.
 */
export function highlights(live: LiveTable[string] | undefined, rank: BuilderRank | undefined, game: string | null, nameOf: (game: string) => string): Highlight[] {
  const rows = Object.entries(live ?? {}).filter(([g]) => game === null || g === game)
    .map(([g, [entries, fixes, confirmed, answers, , helpful = 0]]) => ({ g, count: { entries, fixes, confirmed, answers, helpful, week: 0 } satisfies LiveCount }));
  const all = addUp(rows.map((r) => r.count));
  const where = (key: 'entries' | 'fixes') => {
    const on = rows.filter((r) => r.count[key]);
    return on.length === 1 ? ` in ${nameOf(on[0].g)}` : ` across ${on.length} games`;
  };
  const built = [
    ...builtParts({ entries: all.entries, fixes: 0 }).map((t) => t + where('entries')),
    ...builtParts({ entries: 0, fixes: all.fixes }).map((t) => t + where('fixes')),
    ...fromOthersParts(all),
  ].map((text): Highlight => ({ kind: 'built', text }));
  const badge = rank?.founding ? `Founding Builder #${rank.founding}` : rank?.founder ? 'Founder' : null;
  const title = roleTitle(rank)?.name;
  const marks: Highlight[] = [...(badge ? [{ kind: 'badge', text: badge } as const] : []), ...(title ? [{ kind: 'title', text: title } as const] : [])];
  return [...built.slice(0, AVATAR_CARD.max - marks.length), ...marks];
}

/** The avatar's name for a screen reader: whose it is, and the same highlights. */
export const avatarLabel = (name: string, list: Highlight[]) => [name, ...list.map((h) => h.text)].join(', ');
