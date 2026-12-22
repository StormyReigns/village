'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { getHomeSide, getServerHomeSide, setHomeSide, subscribeHomeSide, syncHomeSide, type HomeSide } from '@/lib/home-side';

/** The smart Home button's side of the bar (src/lib/home-side.ts), and a way to change it. */
export function useHomeSide(): [HomeSide, (side: HomeSide) => void] {
  const side = useSyncExternalStore(subscribeHomeSide, getHomeSide, getServerHomeSide);
  useEffect(() => { syncHomeSide(); }, []);
  return [side, setHomeSide];
}
