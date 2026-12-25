// The signals chats and Workshops send each other over the live line: "read again" (refresh), "a vote moved" (votes) and
// "I'm typing". They go on a private line of their own, which only someone signed in may send on
// (20261231300000_safety_gaps.sql). They're still only a hint from another player's browser, so however many come, each
// kind is acted on once in a while.

/** The private line beside a chat's or Workshop's own. */
export const signalLine = (topic: string) => `signals:${topic}`;

export const SIGNALS = {
  /** After the first one, a moment for others sent with it. */
  settleMs: 300,
  /** Everything is read again at most this often. */
  refreshMs: 5_000,
  /** Drafts and their totals, at most this often. */
  votesMs: 3_000,
  /** Typing notes listened to in any two seconds, from everyone together. */
  typing: 40,
  typingMs: 2_000,
} as const;

/** Runs `run` soon after a call, and never twice within `gapMs`. A call that comes too early is kept for later, so the last
 *  thing said is always acted on, and a flood can't hold it off either. */
export function paced(run: () => void, gapMs: number, settleMs: number = SIGNALS.settleMs) {
  let last = -Infinity, timer: ReturnType<typeof setTimeout> | undefined;
  return {
    call() {
      timer ??= setTimeout(() => { timer = undefined; last = Date.now(); run(); }, Math.max(settleMs, last + gapMs - Date.now()));
    },
    stop() { clearTimeout(timer); timer = undefined; },
  };
}

/** True for the first `most` calls in each `perMs`. */
export function allowance(most: number, perMs: number) {
  let from = -Infinity, used = 0;
  return (now = Date.now()) => {
    if (now - from >= perMs) { from = now; used = 0; }
    used += 1;
    return used <= most;
  };
}
