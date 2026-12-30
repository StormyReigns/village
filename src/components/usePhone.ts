'use client';

import { useSyncExternalStore } from 'react';

const PHONE = '(max-width: 639px)';

/** A phone's width (the same line the layout draws, 640px). Null until the browser has said. */
export function usePhone(): boolean | null {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(PHONE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(PHONE).matches, () => null,
  );
}
