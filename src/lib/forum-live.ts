// What makes the forums feel alive (Build 35, docs/forums.md, "Alive"): who's here now, the dot on a post someone just
// spoke in, and who's typing. Every number is here, with the rules that use them; nothing in this file draws, waits or
// talks to the live line. That's src/components/chat/typing.ts and src/components/forum/ (here.ts, LiveDot.tsx).

export const LIVE = {
  /** Someone still counts as here for this long after they close the forum, hide its tab, or lose their connection. */
  hereMs: 2 * 60_000,
  /** "3 here now": shown from this many people, nothing at all below it. */
  hereMin: 3,
  /** A post has its dot for this long after its newest message... */
  dotMs: 5 * 60_000,
  /** The forum's bubble in a game's bar has one for this long after the forum's newest message (Build 61). */
  tabMs: 10 * 60_000,
  /** ...and the dot pulses for this long of it. */
  pulseMs: 60_000,
  /** While someone types, the chat hears of it at most this often. */
  typingEveryMs: 2_000,
  /** "is typing…" goes this long after their last key. */
  typingClearMs: 4_000,
} as const;

// Here now -----------------------------------------------------------------------------------------------------------

/** Everyone seen in a forum lately, each by a random name for their browser: present, or gone since a moment. */
export class Around {
  private left = new Map<string, number | null>();

  /** Who's there right now, as the live line says. Anyone it no longer names left just now. */
  sync(present: string[], now: number) {
    const here = new Set(present);
    for (const [id, gone] of this.left) if (gone === null && !here.has(id)) this.left.set(id, now);
    for (const id of here) this.left.set(id, null);
  }
  count(now: number): number {
    for (const [id, gone] of this.left) if (gone !== null && now - gone >= LIVE.hereMs) this.left.delete(id);
    return this.left.size;
  }
  /** How long until the count can next drop by itself (ms), or null. */
  next(now: number): number | null {
    const gone = [...this.left.values()].filter((t): t is number => t !== null);
    return gone.length ? Math.max(0, Math.min(...gone) + LIVE.hereMs - now) : null;
  }
}
/** The words for the forum's line, or nothing: never "1 here now". */
export const hereLine = (n: number) => (n >= LIVE.hereMin ? `${n.toLocaleString('en-US')} here now` : '');

// Live dots ----------------------------------------------------------------------------------------------------------

export type Dot = 'pulse' | 'still' | null;
/** The dot for a post whose newest message was sent at `at`, and how long it stays that way (ms, null for good). */
export function dotAt(at: string, now: number, ms: number = LIVE.dotMs): { dot: Dot; next: number | null } {
  const age = now - new Date(at).getTime();
  if (age < LIVE.pulseMs) return { dot: 'pulse', next: LIVE.pulseMs - age };
  if (age < ms) return { dot: 'still', next: ms - age };
  return { dot: null, next: null };
}

// Typing -------------------------------------------------------------------------------------------------------------

/** What a chat's live line carries: who (their id; the name is looked up, so nobody can send words this way), in which
 *  chat, and whether they've stopped. */
export interface TypingNote { by: string; in: string; stop?: boolean }
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function readNote(v: unknown): TypingNote | null {
  const n = v as Partial<TypingNote> | null | undefined;
  return n && typeof n.by === 'string' && ID.test(n.by) && typeof n.in === 'string' && n.in.length <= 200 ? { by: n.by, in: n.in, ...(n.stop === true ? { stop: true } : {}) } : null;
}

/** When to say you're typing: on the first key, then every so often while you go on. */
export class TypingPace {
  private said = -Infinity;
  key(now: number): boolean {
    if (now - this.said < LIVE.typingEveryMs) return false;
    this.said = now;
    return true;
  }
}

/** More at once than anyone reads; past it, new ones are ignored. */
const MOST = 50;
/** If "stopped" never arrives (a lost connection), someone is let go once it must be past their last key. */
const LOST_MS = LIVE.typingEveryMs + LIVE.typingClearMs;

/** Who's typing, in every chat a live line carries. */
export class Typers {
  private all = new Map<string, { in: string; name: string; until: number }>();
  hear(n: TypingNote, name: string, now: number) {
    if (n.stop) this.stop(n.by);
    else if (this.all.has(n.by) || this.all.size < MOST) this.all.set(n.by, { in: n.in, name, until: now + LOST_MS });
  }
  stop(by: string) { this.all.delete(by); }
  names(chat: string, now: number): string[] {
    return [...this.all.values()].filter((t) => t.in === chat && t.until > now).map((t) => t.name);
  }
  /** Lets go of the lost ones; how long until the next would be (ms), or null. */
  tidy(now: number): number | null {
    for (const [by, t] of this.all) if (t.until <= now) this.all.delete(by);
    return this.all.size ? Math.min(...[...this.all.values()].map((t) => t.until)) - now : null;
  }
}
export const typingLine = (names: string[]) => (names.length === 0 ? '' : names.length === 1 ? `${names[0]} is typing…` : `${names.length} people are typing…`);
