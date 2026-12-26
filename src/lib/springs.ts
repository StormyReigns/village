// Springs: how the smart Home button moves (docs/home-button.md, "Motion"). A spring can be caught and sent somewhere else
// at any moment and carries its speed along, so a finger can grab, turn back or let go halfway and nothing jumps, which a
// timed animation can't do. The numbers are in home-motion.ts, the drawing in src/components/app/stick.ts.

export interface Spring {
  /** Where it is, how fast it's going (a second), and where it's headed. */
  x: number; v: number; to: number;
  /** How hard it pulls, and how much it slows down. */
  k: number; c: number;
  /** A finger has it: it stays where it's put. */
  held: boolean;
}

export const spring = ([k, c]: readonly [number, number], x = 0): Spring => ({ x, v: 0, to: x, k, c, held: false });

/** Longer than this between two pictures (a phone that was busy) counts as this much, so nothing leaps. */
const LONGEST = 0.034;
const PARTS = 4;

/** Moves it on by `dt` seconds. True while it's still moving. */
export function step(s: Spring, dt: number): boolean {
  if (s.held) return false;
  const h = Math.min(LONGEST, dt) / PARTS;
  for (let i = 0; i < PARTS; i++) {
    s.v += ((s.to - s.x) * s.k - s.v * s.c) * h;
    s.x += s.v * h;
  }
  if (Math.abs(s.to - s.x) > 0.0015 || Math.abs(s.v) > 0.02) return true;
  s.x = s.to;
  s.v = 0;
  return false;
}
