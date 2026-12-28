'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { Block } from '@/data/pages';
import { oldMarks, periodAt, startsOver, type Period } from '@/lib/starts-over';
import { dropTicks, useTicks } from './entries';

/**
 * The day or week it is now for each list that starts over. It moves on by itself: at the hour while the page is open, and
 * when the player comes back to the tab (a phone asleep runs no timers). Empty on the server: only a device knows its time.
 */
export function usePeriods(blocks: Pick<Block, 'type' | 'fields'>[]): (Period | undefined)[] {
  const overs = JSON.stringify(blocks.map((b) => startsOver(b) ?? null));
  const list = () => (JSON.parse(overs) as (ReturnType<typeof startsOver> | null)[]);
  const subscribe = useCallback((changed: () => void) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
      const next = (JSON.parse(overs) as (ReturnType<typeof startsOver> | null)[]).flatMap((o) => (o ? [+periodAt(o, new Date()).next] : []));
      clearTimeout(timer);
      if (next.length) timer = setTimeout(look, Math.max(1000, Math.min(...next) - Date.now() + 50));
    };
    const look = () => { changed(); wait(); };
    wait();
    document.addEventListener('visibilitychange', look);
    window.addEventListener('focus', look);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look); };
  }, [overs]);
  // The dates as text: the same until one changes, so nothing redraws in between.
  const days = useSyncExternalStore(subscribe, () => JSON.stringify(list().map((o) => (o ? periodAt(o, new Date()) : null))), () => '');
  return days ? (JSON.parse(days) as (Omit<Period, 'next'> & { next: string } | null)[]).map((p) => (p ? { ...p, next: new Date(p.next) } : undefined)) : blocks.map(() => undefined);
}

/** One list's day, and its old marks thrown away. */
export function usePeriod(gameId: string, block: Block): Period | undefined {
  const [period] = usePeriods([block]);
  const [ticks] = useTicks(gameId);
  const id = period?.id, before = period?.before;
  useEffect(() => {
    if (!id || !before) return;
    const old = oldMarks(ticks, block.id, { id, before });
    if (old.length) dropTicks(gameId, old);
  }, [gameId, block.id, ticks, id, before]);
  return period;
}
