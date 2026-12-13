'use client';

import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { cardBuilders, type CreditRow } from '@/lib/credits';
import type { Credit } from '@/lib/just-built';
import { BuiltByLine } from '@/components/BuilderName';

/** Everyone whose change to this entry reached the app, the latest first (docs/rewards.md). */
export function useBuilders(cardId?: string) {
  const [who, setWho] = useState<Credit[]>([]);
  useEffect(() => {
    const db = browserClient();
    if (!db || !cardId) return;
    let live = true;
    db.from('drafts').select('author_id, action, decided_at, author:profiles!drafts_author_id_fkey(display_name, username)')
      .eq('card_id', cardId).eq('status', 'stable').limit(200)
      .then(({ data }) => { if (live) setWho(cardBuilders((data ?? []) as unknown as CreditRow[])); });
    return () => { live = false; };
  }, [cardId]);
  return cardId ? who : [];
}

/** An entry's "Built by" line, each name with its title (BuilderName), for views that show an entry outside its
 *  panel: a Characters profile, an open guide. */
export function EntryBuiltBy({ cardId, className = 'mt-2' }: { cardId?: string; className?: string }) {
  return <BuiltByLine people={useBuilders(cardId)} className={className} />;
}
