// The chat bubble by the logo (Build 29, docs/forums.md, "Always in reach"): how it moves when nobody touches it, and the
// number on it. The component is src/components/chat/ChatBubble.tsx; what it counts is src/components/chat/badge.ts.

/**
 * When the bubble breathes on its own (a small grow or shrink, now and then):
 *   'always'     whatever is waiting (Matt's idea, the default for now);
 *   'when_new'   only while its number shows something new for you.
 * Never under reduced motion.
 */
export type BubbleIdle = 'always' | 'when_new';
export const BUBBLE_IDLE: BubbleIdle = 'always';

export const BUBBLE = {
  /** Between one breath and the next: somewhere from the first to the second (ms), a new pick each time. */
  gapMs: [20_000, 40_000],
  /** How far it grows or shrinks: a few percent. */
  size: [0.03, 0.07],
  /** How long one takes (ms). */
  breathMs: 1400,
  /** The first visit's hint, one pop out of the "e": after this long without a touch (ms), once ever. */
  hint: { name: 'chat-bubble', afterMs: 2000, max: 1 },
} as const;

const between = ([a, b]: readonly [number, number], random: number) => a + (b - a) * random;
export const nextBreath = (random = Math.random()) => Math.round(between(BUBBLE.gapMs, random));
/** The size it goes to and back from: bigger or smaller, at random. */
export const breathScale = (way = Math.random(), far = Math.random()) => 1 + (way < 0.5 ? -1 : 1) * between(BUBBLE.size, far);
export const breathes = (count: number, still: boolean, rule: BubbleIdle = BUBBLE_IDLE) => !still && (rule === 'always' || count > 0);

/** The chat home it opens (Build 36): how many of your chats show before "Show all", and how many busy ones under them,
 *  so it stays one scroll on a phone. */
export const CHAT_HOME = { yours: 5, busy: 5 } as const;

/** The small bubble on an entry with a chat (components/app/Talk.tsx): one small bounce after this long without a touch
 *  (ms), twice ever, and never again after a tap. */
export const TALK_HINT = { name: 'entry-chat', afterMs: 2500, max: 2, polite: true } as const;

/** The number on the bubble: nothing at none, and never wider than "99+". */
export const badgeText = (n: number) => (n <= 0 ? '' : n > 99 ? '99+' : String(Math.floor(n)));
