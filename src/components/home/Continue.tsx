'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { RECENT_GAMES } from './RememberGame';

type Short = { id: string; shortTitle: string };

/** The listed game this device opened last, read after the page loads (null on a first visit). */
export function useLastGame(games: Short[]) {
  const [last, setLast] = useState<Short | null>(null);
  useEffect(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(RECENT_GAMES) ?? '[]') as unknown;
      const id = Array.isArray(ids) ? ids.find((g) => games.some((x) => x.id === g)) : undefined;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage after hydration
      setLast(games.find((g) => g.id === id) ?? null);
    } catch { /* storage unavailable */ }
  }, [games]);
  return last;
}

/** "Back to Fortune's Weave": one tap back into the game this device opened last. Nothing on a first visit. */
export function Continue({ last }: { last: Short | null }) {
  if (!last) return null;
  return (
    <Link href={`/g/${last.id}`} className="btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-bold">
      Back to {last.shortTitle} <ArrowRight size={15} aria-hidden="true" />
    </Link>
  );
}
