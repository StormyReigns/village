'use client';

import { useMemo } from 'react';
import { listed } from '@/data/games';
import { useGames } from '@/components/GamesProvider';
import { SITE } from '@/lib/chat-data';
import { busyElsewhere, crumbs } from '@/lib/forum';
import { PostCard } from './parts';
import { usePosts } from './usePosts';

/** Under a quiet game forum's own posts (docs/forums.md, "Quiet forums"): the busiest threads of the site forum and the other
 *  games, each with its path. Nothing at all while there are none. */
export function BusyElsewhere({ here }: { here: string }) {
  const games = useGames();
  const others = usePosts('games', 'elsewhere').posts, site = usePosts(SITE, 'elsewhere').posts;
  const top = useMemo(() => busyElsewhere([...others, ...site], here, listed(games).map((g) => g.id)), [others, site, here, games]);
  if (!top.length) return null;
  const name = (id: string) => games.find((g) => g.id === id)?.shortTitle ?? id;
  return (
    <section aria-label="Busy elsewhere" className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2.5">
      <h2 className="font-display text-lg">Busy elsewhere</h2>
      <ul className="grid grid-cols-1 gap-2.5">
        {top.map((p) => <PostCard key={p.id} post={p} path={crumbs(p.place, p.place.scope === 'game' ? name(p.place.game) : null, p.topic).map((c) => c.label).join(' › ')} />)}
      </ul>
    </section>
  );
}
