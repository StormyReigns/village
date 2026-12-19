'use client';

import { useEffect, useState } from 'react';
import type { Entry, EntryContent } from '@/data/pages';
import { browserClient } from '@/lib/supabase/browser';
import { mergeEntry, type MergePlan } from '@/lib/merge';

/** What publishing a fix will do when its entry changed since it was written: what goes live, the
 *  parts that clash, and how many versions were published since (20261219000000_merge_fixes.sql).
 *  Null while loading, and for a fix on the app's current version, which publishes as written. */
export interface MergeNote extends MergePlan { since: number }

export function useMergePlan(draft: { cardId: string | null; baseRevision: number | null; content: EntryContent; status: string }, stable: Entry | undefined): MergeNote | null {
  const current = stable?.ref?.revision;
  const stale = Boolean(draft.cardId && draft.baseRevision && current && current !== draft.baseRevision
    && (draft.status === 'open' || draft.status === 'checking' || draft.status === 'approved'));
  const [found, setFound] = useState<{ key: string; base: EntryContent; since: number } | null>(null);
  const key = stale ? `${draft.cardId}:${draft.baseRevision}:${current}` : '';

  useEffect(() => {
    if (!key) return;
    const db = browserClient();
    if (!db) return;
    let live = true;
    db.from('card_revisions').select('id, content').eq('card_id', draft.cardId!).gte('id', draft.baseRevision!).lte('id', current!)
      .then(({ data }) => {
        const rows = (data ?? []) as { id: number; content: EntryContent }[];
        const base = rows.find((r) => r.id === draft.baseRevision);
        if (live && base) setFound({ key, base: base.content, since: rows.filter((r) => r.id > draft.baseRevision!).length });
      });
    return () => { live = false; };
  }, [key, draft.cardId, draft.baseRevision, current]);

  if (!stale || !stable || found?.key !== key) return null;
  const { id: _id, ref: _ref, ...cur } = stable;
  return { ...mergeEntry(found.base, draft.content, cur), since: Math.max(1, found.since) };
}
