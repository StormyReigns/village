'use client';

import { useSyncExternalStore } from 'react';
import { rankFor, useBuilderRanks } from '@/components/BuilderName';
import { cardGame, nameRole, type LiveTable, type NameRole } from '@/lib/avatar-card';
import type { Place } from '@/lib/chat-data';

// What every builder has live, read once a visit from /api/highlights: what an avatar's card says, and the color of a name.

let table: LiveTable | null = null, asked = false;
const listeners = new Set<() => void>();
const set = (t: LiveTable) => { table = t; listeners.forEach((fn) => fn()); };
function subscribe(fn: () => void) {
  listeners.add(fn);
  if (!asked) {
    asked = true;
    // One that failed is asked again by the next chat.
    fetch('/api/highlights').then(async (r) => { if (!r.ok) throw new Error(String(r.status)); set(await r.json()); }).catch(() => { asked = false; set({}); });
  }
  return () => { listeners.delete(fn); };
}
/** Null until it arrives. */
export const useLiveTable = (): LiveTable | null => useSyncExternalStore(subscribe, () => table, () => null);

/** Whether this name is a moderator's or a builder's here (nameRole), once that's known. */
export function useNameRole(id: string, place: Place): NameRole | null {
  const live = useLiveTable(), ranks = useBuilderRanks();
  return nameRole(live?.[id], rankFor({ id, name: '' }, ranks), cardGame(place));
}
