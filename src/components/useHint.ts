'use client';

import { useCallback, useEffect, useState } from 'react';
import { HOME_MOTION } from '@/lib/home-motion';
import { hintDone, hintShown, mayShow, readHint } from '@/lib/hints';

/**
 * Shows a hint where a gesture happens (src/lib/hints.ts): true for a beat, as long as the Home button's idle hint, once
 * the player has been still for `afterMs`. `turn` names the moment it belongs to (null: not now); each moment shows it
 * once at most, a touch or key puts it off or ends it, and it never shows more than `max` times, or again once `done`.
 */
export function useHint(name: string, turn: string | null, { afterMs, max }: { afterMs: number; max: number }) {
  const [showing, setShowing] = useState(false);
  useEffect(() => {
    if (turn === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined, over = false, played = false, quiet = 0;
    const events = ['touchstart', 'pointerdown', 'keydown', 'wheel'] as const;
    const wait = () => {
      clearTimeout(timer);
      quiet += 1;
      if (played) { over = true; setShowing(false); return; }
      timer = setTimeout(play, afterMs);
    };
    const play = async () => {
      if (document.visibilityState !== 'visible') { wait(); return; }
      const since = quiet, count = await readHint(name);
      // Touched something while it was being looked up: the wait started over.
      if (over || played || since !== quiet) return;
      played = true;
      if (!mayShow(count, max)) { over = true; return; }
      hintShown(name);
      setShowing(true);
      timer = setTimeout(() => setShowing(false), HOME_MOTION.idleHintMs);
    };
    events.forEach((ev) => window.addEventListener(ev, wait, { passive: true, capture: true }));
    wait();
    return () => {
      over = true;
      clearTimeout(timer);
      setShowing(false);
      events.forEach((ev) => window.removeEventListener(ev, wait, { capture: true }));
    };
  }, [name, turn, afterMs, max]);
  const done = useCallback(() => { setShowing(false); hintDone(name); }, [name]);
  return { showing, done };
}
