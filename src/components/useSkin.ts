'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { isSkin, skinKey, type Skin } from '@/lib/skins';

// This device's skin for a game (docs/skins.md). Every screen asking for it hears a change at once (the switch
// and the game's screens), and so do other tabs.

const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener('storage', fn);
  return () => { listeners.delete(fn); window.removeEventListener('storage', fn); };
}

function read(gameId: string): Skin {
  try {
    const v = JSON.parse(localStorage.getItem(skinKey(gameId)) ?? 'null');
    return isSkin(v) ? v : 'clean';
  } catch { return 'clean'; }
}

export function useSkin(gameId: string) {
  // The server (and the first draw in the browser) says clean; the page's own script has already put the real
  // pick on the screen by then (GameShade), so nothing flashes.
  const skin = useSyncExternalStore(subscribe, () => read(gameId), () => 'clean' as Skin);
  const setSkin = useCallback((next: Skin) => {
    try { localStorage.setItem(skinKey(gameId), JSON.stringify(next)); } catch { /* storage unavailable: the look stays as it is */ }
    listeners.forEach((fn) => fn());
  }, [gameId]);
  return [skin, setSkin] as const;
}
