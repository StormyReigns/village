// A Checklist that starts over every day or every week (docs/blocks/checklist.md, "A list that starts over"): when its
// day began, when the next one does, and the mark a tick is kept under. The day is written into the mark
// ("today.get-your-stamp@2026-12-27"), so yesterday's ticks stop counting by themselves. Pure, so it's tested.

import type { Block, FieldDef } from '../data/pages/types.ts';
import { DEADLINE } from './fields.ts';

export type StartsOver = NonNullable<FieldDef['over']>;
/** A day or week of a list: the date it began, the one before it, and when the next begins. */
export interface Period { id: string; before: string; next: Date }

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const whole = (n: unknown, most: number, or: number) => (Number.isInteger(n) && (n as number) >= 0 && (n as number) <= most ? (n as number) : or);

/** How a Checklist starts over, or undefined when it never does. It's kept on the deadline, which such a list has none of. */
export function startsOver(block: Pick<Block, 'type' | 'fields'>): StartsOver | undefined {
  const o = block.type === 'checklist' ? block.fields?.find((f) => f.key === DEADLINE)?.over : undefined;
  if (!o || (o.every !== 'day' && o.every !== 'week')) return undefined;
  return { every: o.every, at: whole(o.at, 23, 0), ...(o.every === 'week' ? { day: whole(o.day, 6, 1) } : {}), ...(o.utc ? { utc: true } : {}) };
}

/** The day or week it is now for a list: by the player's own clock, or one moment for everyone (`utc`). */
export function periodAt(over: StartsOver, now: Date): Period {
  const [y, m, d, h, w] = over.utc
    ? [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCDay()]
    : [now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getDay()];
  // Before the hour it's still the day before. Counted in dates, never in hours, so a clock change can't shift it.
  const early = h < over.at ? 1 : 0;
  const back = over.every === 'week' ? early + ((w - early - (over.day ?? 1) + 14) % 7) : early;
  const step = over.every === 'week' ? 7 : 1;
  const id = (day: number) => new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
  const next = over.utc ? new Date(Date.UTC(y, m, d - back + step, over.at)) : new Date(y, m, d - back + step, over.at);
  return { id: id(d - back), before: id(d - back - step), next };
}

/** The mark an entry's tick is kept under: with the day it was ticked for, in a list that starts over. */
export const tickKey = (blockId: string, entryId: string, period?: string) => `${blockId}.${entryId}${period === undefined ? '' : `@${period}`}`;

/** The day a mark of this list was made for, or undefined for any other mark. */
export function dayOf(mark: string, blockId: string) {
  const at = mark.lastIndexOf('@');
  return at > 0 && mark.startsWith(`${blockId}.`) && /^\d{4}-\d{2}-\d{2}$/.test(mark.slice(at + 1)) ? mark.slice(at + 1) : undefined;
}

/** Whether the player has ever used this list: its line on the home shows only then. */
export const inUse = (ticks: Iterable<string>, blockId: string) => { for (const t of ticks) if (dayOf(t, blockId)) return true; return false; };

/**
 * Marks of days gone by, to throw away so they don't pile up. The day before stays (another device may still be on it),
 * and nothing goes until today has a tick, so a list you haven't opened in a while still counts as in use.
 */
export function oldMarks(ticks: Iterable<string>, blockId: string, p: Pick<Period, 'id' | 'before'>): string[] {
  const all = [...ticks].map((t) => ({ t, day: dayOf(t, blockId) }));
  return all.some((x) => x.day === p.id) ? all.filter((x) => x.day && x.day < p.before).map((x) => x.t) : [];
}

/** "Starts over at 5:00 AM", "Starts over Friday at 5:00 AM": the next time, on the player's own clock. */
export function nextText(over: StartsOver, next: Date, locale?: string) {
  const time = next.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  return `Starts over ${over.every === 'week' ? `${next.toLocaleDateString(locale, { weekday: 'long' })} ` : ''}at ${time}`;
}

/** An hour as a builder picks it: "5:00 am". */
export const hourText = (h: number) => (h === 0 ? 'midnight' : h === 12 ? 'noon' : h < 12 ? `${h}:00 am` : `${h - 12}:00 pm`);

/** The setting in words, for Set up and what a setup changes: "every day at 5:00 am, by the player's clock". */
export const overText = (o: StartsOver) => `every ${o.every === 'week' ? WEEKDAYS[o.day ?? 1] : 'day'} at ${hourText(o.at)}${o.utc ? ' UTC, for everyone at once' : ", by the player's clock"}`;
export { WEEKDAYS };
