import { paced } from './live-signals.ts';

// A live line brings what's said while it's up, and nothing of what it missed: a phone asleep, a network changed, a tab put
// away. What follows a line also asks this when to read again (docs/forums.md, "After a sleep").

export const CATCH_UP = {
  /** Out of sight this long, the line may have died without a word. */
  awayMs: 30_000,
  /** A line that first joins this long after the page's own read may have missed something already. */
  lateMs: 5_000,
  /** Waking, the network and the line all say so at about the same time: one read for them. */
  settleMs: 250,
  /** And never more often than this. */
  gapMs: 3_000,
} as const;

/**
 * What a signed-out reader only reads has no line (docs/database-use.md, "Signed out"): `read` runs when it's come back to, or the network is, if
 * what's there is `due`. Also now, for a list come back to from a chat. Returns how to stop.
 */
export function onReturn(due: () => boolean, read: () => void): () => void {
  const back = () => { if (document.visibilityState === 'visible' && due()) read(); };
  back();
  document.addEventListener('visibilitychange', back);
  window.addEventListener('online', back);
  return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('online', back); };
}

/** The browser's word on being seen and being connected; stood in by the tests. */
interface Around { doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>; win: Pick<Window, 'addEventListener' | 'removeEventListener'>; now: () => number }
const here = (): Around => ({ doc: document, win: window, now: Date.now });

/**
 * Runs `read` when something may have been missed: the line is back after a drop, the network is, or the page is seen again after a while.
 * Never while the line stays up and the page in sight, and never in a hidden tab: that waits until it's seen.
 * Give `heard` to the line's `subscribe`.
 */
export function catchUp(read: () => void, { doc, win, now }: Around = here()) {
  const began = now(), again = paced(read, CATCH_UP.gapMs, CATCH_UP.settleMs);
  const seen = () => doc.visibilityState === 'visible';
  let joined = false, owed = false, hiddenAt = seen() ? null : began;
  const missed = () => { if (seen()) again.call(); else owed = true; };
  const look = () => {
    if (!seen()) { hiddenAt ??= now(); return; }
    const away = hiddenAt === null ? 0 : now() - hiddenAt;
    hiddenAt = null;
    if (!owed && away < CATCH_UP.awayMs) return;
    owed = false;
    again.call();
  };
  doc.addEventListener('visibilitychange', look);
  win.addEventListener('online', missed);
  return {
    /** The line says "SUBSCRIBED" each time it joins: the first is the page opening, any other is it coming back. */
    heard: (status: string) => {
      if (status !== 'SUBSCRIBED') return;
      if (joined || now() - began > CATCH_UP.lateMs) missed();
      joined = true;
    },
    stop: () => { again.stop(); doc.removeEventListener('visibilitychange', look); win.removeEventListener('online', missed); },
  };
}
