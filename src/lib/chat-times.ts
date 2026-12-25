// The small centered time in a chat, where the talk paused (Build 42, docs/forums.md, "Times after gaps").

export const CHAT_TIMES = {
  /** This long between two messages, and the time shows between them (minutes). The one setting for it. */
  gapMinutes: 15,
  /** "Tonight" rather than "Today" from this hour. */
  tonightFrom: 18,
} as const;

/** Whether the talk paused long enough between these two for the time to show. */
export const pausedBetween = (before: string, after: string) =>
  new Date(after).getTime() - new Date(before).getTime() >= CHAT_TIMES.gapMinutes * 60_000;

// Made once: a new one takes half a millisecond.
const TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const DATE = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const DATE_AND_YEAR = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

/** The day, and the time beside it: "Tonight" and "8:42 PM", "Yesterday" and "3:10 PM", "Mon, Nov 10" and "9:05 AM". In
 *  your own time zone, so only ever in the browser. */
export function timeWords(iso: string, now = new Date()): { day: string; time: string } {
  const d = new Date(iso), time = TIME.format(d), yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return { day: d.getHours() >= CHAT_TIMES.tonightFrom ? 'Tonight' : 'Today', time };
  if (d.toDateString() === yesterday.toDateString()) return { day: 'Yesterday', time };
  return { day: (d.getFullYear() === now.getFullYear() ? DATE : DATE_AND_YEAR).format(d), time };
}
