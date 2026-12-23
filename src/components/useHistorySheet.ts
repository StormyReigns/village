'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Makes something opened over the page a step in the browser's history, like the fix sheet: Back closes it first, and
 * closing it steps back. Call `push` as it opens; `onClose` runs either way. `leave`: closes it for a link that takes over
 * its step (router.replace), so Back from there returns to the page under it.
 */
export function useHistorySheet(open: boolean, onClose: () => void) {
  const pushed = useRef(false);
  useEffect(() => {
    if (!open) return;
    const onPop = () => { if (pushed.current) { pushed.current = false; onClose(); } };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open, onClose]);
  const push = useCallback(() => {
    if (pushed.current) return;
    pushed.current = true;
    // What's open under it stays in the state (never Next's own, see useOpenEntry), so a refresh still knows it.
    const { villageThread, villageTalk } = (window.history.state ?? {}) as Record<string, unknown>;
    window.history.pushState({ villageSheet: true, villageThread, villageTalk }, '', window.location.href);
  }, []);
  const close = useCallback(() => {
    onClose();
    if (pushed.current) { pushed.current = false; window.history.back(); }
  }, [onClose]);
  const leave = useCallback(() => { pushed.current = false; onClose(); }, [onClose]);
  return { push, close, leave };
}
