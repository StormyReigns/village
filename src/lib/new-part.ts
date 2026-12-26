// The new part of a chat (Build 38, docs/forums.md, "Reading"): every number and rule about where a chat opens, what is
// tinted as new, and the button that goes to the newest message. src/components/chat/useReading.ts does it on the page.

export const NEW_PART = {
  /** A new message's tint goes once it's been on screen this long... */
  seenMs: 1000,
  /** ...fading over this long (in one step under reduced motion). */
  fadeMs: 600,
  /** Opening at the first new message shows this many before it... */
  context: 3,
  /** ...but never puts it lower than this share of the list, however long those are. */
  reach: 0.4,
  /** With nothing new below, the button shows after scrolling up this many screens. */
  jumpScreens: 1,
} as const;

/** 'post': a forum post. 'main': a game's one big chat. 'chat': an entry's, a Block's or an update's. */
export type ChatKind = 'post' | 'main' | 'chat';

/** The first of these messages after `mark`. */
export const firstAfter = (ids: number[], mark: number) => ids.reduce<number | null>((a, n) => (n > mark && (a === null || n < a) ? n : a), null);

/**
 * Where a chat opens. `mark`: the last message read, 0 if it was never opened, undefined if that isn't known.
 * `fresh`: other people's messages in it. 'start': its first message (a post's question). A game's main chat has no
 * question to start from, so one never opened starts at its newest.
 */
export function opening(mark: number | undefined, fresh: number[], kind: ChatKind): 'start' | 'newest' | number {
  if (mark === undefined) return kind === 'post' ? 'start' : 'newest';
  if (mark === 0) return kind === 'main' ? 'newest' : 'start';
  return firstAfter(fresh, mark) ?? 'newest';
}

/** Everything after this is tinted as new. `last`: the chat's newest message as it opened. A chat never opened, or one whose mark
 *  can't be read, has nothing tinted: only what comes in from then on. */
export const newSince = (mark: number | null, last: number) => mark || last;

/** The message with "New" above it, or null: nothing is new, or it was never opened, so there's no old part to divide from. */
export const newLine = (mark: number, all: number[], fresh: number[]) => {
  const first = firstAfter(fresh, mark);
  return mark > 0 && first !== null && all.some((n) => n < first) ? first : null;
};
