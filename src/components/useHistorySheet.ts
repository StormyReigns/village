'use client';

import { useCallback, useEffect, useRef } from 'react';

/** A sheet just closed and its step back hasn't happened yet: a step added now would be the one undone. */
let leaving = false;
/** Every step a sheet adds has a name of its own, so landing back on it from something opened over it leaves the sheet open. */
let steps = 0;
const stepName = () => (window.history.state as { villageSheet?: string } | null)?.villageSheet;

/**
 * Makes something opened over the page a step in the browser's history, like the fix sheet: Back closes it first, and
 * closing it steps back. Call `push` as it opens; `onClose` runs either way. `leave`: closes it for a link that takes over
 * its step (router.replace), so Back from there returns to the page under it. `adopt`: the step the browser is on already is
 * this sheet's (Back returned to it, see SearchHost.tsx): it's open again. False when it was open all along. What `push` is
 * given stays in the step's state, for knowing it by.
 */
export function useHistorySheet(open: boolean, onClose: () => void) {
  const pushed = useRef(false), name = useRef<string | undefined>(undefined);
  /** Opened, its step not added yet (another sheet's is still going). */
  const wanted = useRef(false);
  useEffect(() => {
    if (!open) return;
    const onPop = () => { if (pushed.current && stepName() !== name.current) { pushed.current = false; onClose(); } };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open, onClose]);
  const push = useCallback(function add(more?: Record<string, unknown>) {
    if (pushed.current) return;
    if (leaving) {
      wanted.current = true;
      // After the step back has been told to everyone, so this sheet doesn't take it for its own.
      window.addEventListener('popstate', () => setTimeout(() => { if (wanted.current) add(more); }), { once: true });
      return;
    }
    wanted.current = false;
    pushed.current = true;
    name.current = `${Date.now()}-${++steps}`;
    // What's open under it stays in the state (never Next's own, see useOpenEntry), so a refresh still knows it.
    const { villageThread, villageTalk } = (window.history.state ?? {}) as Record<string, unknown>;
    window.history.pushState({ ...more, villageSheet: name.current, villageThread, villageTalk }, '', window.location.href);
  }, []);
  const adopt = useCallback(() => {
    if (pushed.current) return false;
    pushed.current = true;
    name.current = stepName();
    return true;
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
  return { push, close, leave, adopt };
}
