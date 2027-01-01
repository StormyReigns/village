// How things move in the chats and forums (Build 42, docs/forums.md, "Cards, motion and taps"): one ease and four lengths,
// the Home button's own (home-motion.ts takes them from here). globals.css has the same as `--move-*`; motion.test.ts
// checks they agree. Small constant signals (a live dot, typing dots, a shimmer) keep their own beat.

export const MOVE = {
  /** Quick to start, a long gentle settle, no overshoot. */
  ease: 'cubic-bezier(0.22, 0.8, 0.32, 1)',
  /** Something small: a menu, the jump button, the typing line (ms). */
  smallMs: 170,
  /** Something opening: a sheet, a held message lifting, an avatar's card (ms). */
  openMs: 240,
  /** Something held going back to its place (ms). */
  backMs: 190,
  /** A hint, there and back (ms). */
  hintMs: 1600,
} as const;

/**
 * How the page, or a box in it, scrolls by itself: a glide, or straight there for whoever asked their device for less motion.
 * Every scroll in code says `behavior: glide()`, never smooth by hand (motion.test.ts checks). The stylesheet's own motion asks for itself.
 */
export const glide = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
