'use client';

import { useSyncExternalStore } from 'react';

// While "Copy as image" takes its picture (src/components/capture/capture.ts), parts that are
// folded away ("See all 40", "3 more videos", a band's details) open themselves, then fold back.
// Spoilers stay covered: a picture is shared further than the page.

let on = false;
const listeners = new Set<() => void>();

export function setCapturing(value: boolean) {
  if (on === value) return;
  on = value;
  listeners.forEach((f) => f());
}

/** True while a picture is being taken: show everything that's folded away (never spoilers). */
export function useCapturing(): boolean {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => on,
    () => false,
  );
}
