'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import type { Villager } from '@/components/useVillager';
import { takeWin, type Win } from '@/lib/wins';

/** In view and still this long before it's cheered, so a chat on its way to its place doesn't set it off. */
const SETTLE_MS = 350;
/** One at a time, for a list with several. */
let turn: Promise<unknown> = Promise.resolve();

/**
 * Something won (Build 42, docs/forums.md, "Wins"): the first time this person has it on screen, a short burst of confetti
 * comes out of it; under reduced motion, a sparkle sits by it instead. `win` null: nothing to cheer, only the words.
 */
export function Cheer({ win, me, children }: { win: Win | null; me: Villager | null | undefined; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const [still, setStill] = useState(false);
  // Seeing the site as someone else is only looking.
  const who = me && !me.practice ? me.id : null;
  useEffect(() => {
    const el = box.current;
    if (!win || !who || !el) return;
    let timer: ReturnType<typeof setTimeout> | undefined, gone = false, inView = false;
    const go = async () => {
      if (document.visibilityState !== 'visible') { timer = setTimeout(go, SETTLE_MS); return; }
      watch.disconnect();
      if (!await takeWin(who, win) || gone) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setStill(true); return; }
      turn = turn.then(async () => { const { burst } = await import('./confetti'); if (el.isConnected) await burst(el); }).catch(() => {});
    };
    const watch = new IntersectionObserver((seen) => {
      const now = seen.at(-1)!.isIntersecting;
      if (now === inView) return;
      inView = now;
      clearTimeout(timer);
      if (now) timer = setTimeout(go, SETTLE_MS);
    }, { threshold: 0.9 });
    watch.observe(el);
    return () => { gone = true; clearTimeout(timer); watch.disconnect(); };
  }, [win, who]);
  return (
    <span ref={box} data-cheer={win ?? undefined} className="relative inline-block">
      {children}
      {still && <Sparkles data-sparkle size={16} aria-hidden="true" className="absolute -right-3.5 -top-2.5 fill-signal text-signal" />}
    </span>
  );
}
