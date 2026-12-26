'use client';

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

// View settings (Matt, 2026-12-12): a sort, a filter, a view mode or a tab. Every visit starts from the site's
// default; the player's choice holds only while they stay on the page. Their last pick other than the default is
// remembered on this device, but only as a hint ("last used" in the menu), never applied by itself.
// Real saved work (plans, ticks, notes, lists) is not a view setting: it keeps its own storage.

const lastKey = (id: string) => `village:last-used:${id}`;
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export interface ViewSettingMeta<T> {
  /** True while the setting is the site's default. */
  isDefault: boolean;
  /** Back to the default. */
  reset: () => void;
  /** The player's last pick other than the default, on this device (null if none). */
  last: T | null;
  /** Changes it from what it is now, without counting as a pick (clearing one filter of several). */
  change: (from: (now: T) => T) => void;
}

/**
 * `id` names the setting for its "last used" hint (e.g. `fortunes-weave:units:sort`). Until the player picks, it
 * follows the default (even one that arrives later, like a rank sort once the items are in). Leaving the page
 * resets it: Next keeps a page you left alive but hidden (React's Activity), so the reset runs as the page is
 * hidden, and a full visit starts from the default anyway.
 */
export function useViewSetting<T>(id: string, initial: T) {
  // undefined: no choice made, so the default.
  const [chosen, setChosen] = useState<{ v: T } | undefined>(undefined);
  const [last, setLast] = useState<T | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(lastKey(id));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage after hydration
      setLast(saved ? (JSON.parse(saved) as T) : null);
    } catch { /* storage unavailable: no hint */ }
  }, [id]);

  // Hidden (the player left) or gone: back to the default for the next visit.
  useLayoutEffect(() => () => setChosen(undefined), []);

  const set = useCallback((next: T) => {
    // Picking the default is the same as no choice: it keeps following the default.
    if (same(next, initial)) { setChosen(undefined); return; }
    setChosen({ v: next });
    setLast(next);
    try { localStorage.setItem(lastKey(id), JSON.stringify(next)); } catch { /* storage unavailable */ }
  }, [id, initial]);
  const reset = useCallback(() => setChosen(undefined), []);

  const change = useCallback((from: (now: T) => T) => setChosen((c) => {
    const v = from(c ? c.v : initial);
    return same(v, initial) ? undefined : { v };
  }), [initial]);

  const value = chosen ? chosen.v : initial;
  const meta: ViewSettingMeta<T> = { isDefault: same(value, initial), reset, last, change };
  return [value, set, meta] as const;
}
