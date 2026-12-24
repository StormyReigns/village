'use client';

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import Link from 'next/link';
import { Sheet } from '@/components/HowItWorks';
import type { BannerCard } from '@/lib/banner';
import { paceVars } from '@/lib/banner-pace';
import { BannerStage } from './BannerStage';
import { HOME_PLAYED } from './HomeEarly';

// The ghost becoming an entry, on the new home (Build 37, docs/home.md): one card, once, for a device's first visit, in a
// short strip under the bar that then folds away; and any time behind "What is Village?" at the bottom.

interface Cards { live: BannerCard[]; fallback: BannerCard[] }

/** When this visit's play began: development runs effects twice, which is still the one time. */
let began = -Infinity;
function firstVisit(): boolean {
  if (performance.now() - began < 1000) return true;
  try {
    if (localStorage.getItem(HOME_PLAYED)) return false;
    localStorage.setItem(HOME_PLAYED, '1');
  } catch { return false; /* storage unavailable: never, rather than every time */ }
  began = performance.now();
  return true;
}

const FOLD_MS = 450;

export function HomeStrip({ live, fallback }: Cards) {
  // null: not known yet (the server, and the first moment): HomeEarly shows it, waiting, on a first visit.
  const [on, setOn] = useState<'play' | 'fold' | 'gone' | null>(null);
  // Also when the page is come back to: by then it has played.
  useLayoutEffect(() => { setOn(firstVisit() ? 'play' : 'gone'); }, []); // eslint-disable-line react-hooks/set-state-in-effect -- reading device storage after hydration
  // It stays, finished, for someone typing in the search: folding would move the box they're in.
  const ended = useCallback(() => { if (!(document.activeElement instanceof HTMLInputElement)) setOn('fold'); }, []);
  useEffect(() => {
    if (on !== 'fold') return;
    const t = setTimeout(() => setOn('gone'), FOLD_MS);
    return () => clearTimeout(t);
  }, [on]);
  if (on === 'gone') return null;
  return (
    <section aria-label="How Village works" data-on={on ?? undefined} className="home-strip" style={{ ...paceVars(), '--fold': `${FOLD_MS}ms` } as React.CSSProperties}>
      <div className="min-h-0 overflow-hidden">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-center gap-4 px-4 py-2.5 sm:gap-8 sm:px-6">
          <p className="w-24 shrink-0 font-display text-[15px] leading-tight sm:w-auto sm:max-w-48 sm:text-lg">Every app here is built by its players</p>
          <div className="home-stage min-w-0 max-w-xs flex-1"><BannerStage live={live} fallback={fallback} pending={!on} inPlace max={1} onEnd={ended} /></div>
        </div>
      </div>
    </section>
  );
}

export function WhatIsVillage({ live, fallback }: Cards) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="py-1.5 hover:underline">What is Village?</button>
      {open && (
        <Sheet label="What is Village?" onClose={close}>
          <h2 className="font-display text-2xl">What is Village?</h2>
          <p className="mt-2 text-muted">Companion apps for games, built by the players. Someone adds or fixes something, other players check it, and it goes into the app with their name on it.</p>
          <div className="home-stage banner-hatch mx-auto mt-4 rounded-2xl p-4" style={paceVars()}><div className="mx-auto max-w-xs"><BannerStage live={live} fallback={fallback} inPlace /></div></div>
          <p className="mt-4 text-sm">Know a game that isn&apos;t here? <Link href="/start" className="font-bold underline underline-offset-2">Start its app</Link>.</p>
        </Sheet>
      )}
    </>
  );
}
