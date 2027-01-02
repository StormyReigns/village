// The rules behind the one tooltip (src/components/Tip.tsx; CLAUDE.md, "Tooltips"), kept apart so they can be tested.

/** Anything a tap acts on. A tooltip on one of these never opens on a tap on a touch screen. */
export const CONTROL = 'button, a[href], input, select, textarea, label, summary, [role="button"], [role="link"], [role="radio"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"], [role="option"]';
/** Of those, the ones a phone already gives a long-press of its own to (its link menu). */
export const LINK = 'a[href], [role="link"]';

/**
 * What a touch on a tooltip's trigger does (Matt, 2026-12-14: tooltips covered the numbers on Items):
 * - `hold`: it's a control, so a tap does its action only, and holding it shows the tip.
 * - `tap`: it only explains (a badge, a time, a heat cell, an (i) icon), so a tap shows the tip.
 * - `none`: no tip on touch at all (a link, whose long-press is the phone's menu, or a drag handle).
 */
export function touchKind(o: { explain?: boolean; mouseOnly?: boolean; control: 'link' | 'other' | null }): 'hold' | 'tap' | 'none' {
  if (o.mouseOnly) return 'none';
  if (o.explain) return 'tap';
  if (o.control === 'link') return 'none';
  return o.control ? 'hold' : 'tap';
}

interface Box { left: number; top: number; width: number; height: number }

/**
 * Where a tip goes, beside what it describes and never over it, kept on screen. With a mouse it prefers below (the
 * pointer sits on the thing); on touch above (Matt, 2026-12-15: a tip at the screen's edge was "nowhere near the thing
 * I'm tapping"; the finger and hand cover what's below it). Either flips when there's no room.
 */
export function placeTip(t: Box, b: { width: number; height: number }, screen: { width: number; height: number }, touch: boolean) {
  const fitsBelow = t.top + t.height + b.height + GAP + 8 < screen.height;
  const fitsAbove = t.top - b.height - GAP - 8 > 0;
  const below = touch ? !fitsAbove && fitsBelow : fitsBelow || !fitsAbove;
  const center = t.left + t.width / 2;
  const x = Math.min(Math.max(8, center - b.width / 2), screen.width - b.width - 8);
  return { x, y: below ? t.top + t.height + GAP : t.top - b.height - GAP, below, nose: center - x };
}

/** The space between a tooltip and what it describes. */
export const GAP = 12;
/** How long holding a control takes to show its tip. */
export const HOLD_MS = 500;
/** A finger that moves this far is scrolling, not holding. */
export const HOLD_SLOP = 10;
/** Sent to the window when a touch turns out to be a swipe (a chat's header) or a hold on what's around it (chat/useHold.ts): the tip its
 *  landing opened closes, and one still waiting for its own hold never shows. */
export const SWIPED = 'village:swiped';
/** A touch tip closes by itself after this long. */
export const TOUCH_TIP_MS = 4000;
