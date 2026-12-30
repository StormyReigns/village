'use client';

import { useLayoutEffect, useSyncExternalStore } from 'react';
import type { Crumb } from '@/lib/forum';

// The path in the header (PageLine.tsx) on a forum's pages. The header is drawn by the page's layout and doesn't know which
// chat is open, so the open list or chat says so here. Null: the header knows by itself.
let path: Crumb[] | null = null;
const listeners = new Set<() => void>();
const set = (next: Crumb[] | null) => { path = next; listeners.forEach((fn) => fn()); };

export function useSayPath(parts: Crumb[]) {
  const key = JSON.stringify(parts.map((p) => [p.label, p.href]));
  useLayoutEffect(() => {
    const mine = (JSON.parse(key) as [string, string][]).map(([label, href]) => ({ label, href }));
    set(mine);
    // The next page may have said its own already.
    return () => { if (path === mine) set(null); };
  }, [key]);
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useSaidPath = () => useSyncExternalStore(subscribe, () => path, () => null);
