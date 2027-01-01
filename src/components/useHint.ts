'use client';

import { useCallback, useEffect, useState } from 'react';
import { HOME_MOTION } from '@/lib/home-motion';
import { hintDone, hintShown, mayShow, readHint } from '@/lib/hints';

/** When the hint showing now is over (performance.now()), so a polite one can wait its turn. */
let showingUntil = 0;

/**
 * Shows a hint where a gesture happens (src/lib/hints.ts): true for a beat, as long as the Home button's idle hint, once
 * the player has been still for `afterMs`. `turn` names the moment it belongs to (null: not now); each moment shows it
 * once at most, a touch or key puts it off or ends it, and it never shows more than `max` times, or again once `done`.
 * `polite`: it waits while another hint shows, so two things never move at once. `ms`: how long it shows, for one with words to read.
 * `known`: another hint for the same gesture, shown somewhere else with a count of its own; once that one is done, this is too.
 */
export function useHint(name: string, turn: string | null, { afterMs, max, ms = HOME_MOTION.idleHintMs, polite = false, known }: { afterMs: number; max: number; ms?: number; polite?: boolean; known?: string }) {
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
      const since = quiet, count = await readHint(name), same = known ? (await readHint(known)).done : false;
      // Touched something while it was being looked up: the wait started over.
      if (over || played || since !== quiet) return;
      if (same || !mayShow(count, max)) { played = over = true; return; }
      const busy = showingUntil - performance.now();
      if (polite && busy > 0) { timer = setTimeout(play, busy + afterMs); return; }
      played = true;
      showingUntil = performance.now() + ms;
      hintShown(name);
      setShowing(true);
      timer = setTimeout(() => setShowing(false), ms);
    };
    events.forEach((ev) => window.addEventListener(ev, wait, { passive: true, capture: true }));
    wait();
    return () => {
      over = true;
      clearTimeout(timer);
      setShowing(false);
      events.forEach((ev) => window.removeEventListener(ev, wait, { capture: true }));
    };
  }, [name, turn, afterMs, max, ms, polite, known]);
  const done = useCallback(() => { setShowing(false); hintDone(name); }, [name]);
  return { showing, done };
}
