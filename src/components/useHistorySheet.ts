'use client';

import { useCallback, useEffect, useRef } from 'react';

/** A sheet just closed and its step back hasn't happened yet: a step added now would be the one undone. */
let leaving = false;

/**
 * Makes something opened over the page a step in the browser's history, like the fix sheet: Back closes it first, and
 * closing it steps back. Call `push` as it opens; `onClose` runs either way. `leave`: closes it for a link that takes over
 * its step (router.replace), so Back from there returns to the page under it.
 */
export function useHistorySheet(open: boolean, onClose: () => void) {
  const pushed = useRef(false);
  /** Opened, its step not added yet (another sheet's is still going). */
  const wanted = useRef(false);
  useEffect(() => {
    if (!open) return;
    const onPop = () => { if (pushed.current) { pushed.current = false; onClose(); } };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open, onClose]);
  const push = useCallback(function add() {
    if (pushed.current) return;
    if (leaving) {
      wanted.current = true;
      // After the step back has been told to everyone, so this sheet doesn't take it for its own.
      window.addEventListener('popstate', () => setTimeout(() => { if (wanted.current) add(); }), { once: true });
      return;
    }
    wanted.current = false;
    pushed.current = true;
    // What's open under it stays in the state (never Next's own, see useOpenEntry), so a refresh still knows it.
    const { villageThread, villageTalk } = (window.history.state ?? {}) as Record<string, unknown>;
    window.history.pushState({ villageSheet: true, villageThread, villageTalk }, '', window.location.href);
  }, []);
  const close = useCallback(() => {
    onClose();
    wanted.current = false;
    if (!pushed.current) return;
    pushed.current = false;
    leaving = true;
    const gone = () => { leaving = false; clearTimeout(t); window.removeEventListener('popstate', gone, true); };
    const t = setTimeout(gone, 1000);
    window.addEventListener('popstate', gone, true);
    window.history.back();
  }, [onClose]);
  const leave = useCallback(() => { pushed.current = wanted.current = false; onClose(); }, [onClose]);
  return { push, close, leave };
}
