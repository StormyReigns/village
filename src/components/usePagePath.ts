'use client';

import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';

const noChange = () => () => {};
/** The address this page was first loaded at: what the server drew its HTML for. */
const loadedAt = () => {
  const entry = performance.getEntriesByType('navigation')[0];
  return entry ? new URL(entry.name).pathname : null;
};

/**
 * The current address, for something the server draws that shows where you are (the game app's menu). It can reach the
 * browser after you've already gone to another page; it has to start from the address the server drew it for, then move
 * to the real one, or the page you left stays marked as the current one.
 */
export function usePagePath(): string {
  const path = usePathname() || '';
  // True only while the server's HTML is being taken over.
  const starting = useSyncExternalStore(noChange, () => false, () => true);
  return starting && typeof window !== 'undefined' ? loadedAt() ?? path : path;
}
