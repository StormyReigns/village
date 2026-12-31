'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { listed } from '@/data/games';
import { useGames } from '@/components/GamesProvider';
import { wasReturnedTo } from '@/lib/chat-trail';
import { busyElsewhere, whereSaid } from '@/lib/forum';
import { PostCard } from './parts';
import { usePosts } from './usePosts';

/** How far below the screen the end of the list may be when these are asked for. */
const NEAR = '800px';

/** Under a quiet game forum's own posts (docs/forums.md, "Quiet forums"): the busiest threads of the site forum and the other
 *  games, each with its path. Nothing at all while there are none. Read once the end of the list is near (Build 77): most who open a forum
 *  tap something long before it. Come back to, at once, so the one you came from is there. */
export function BusyElsewhere({ here }: { here: string }) {
  const end = useRef<HTMLDivElement>(null), [near, setNear] = useState(false);
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const look = new IntersectionObserver((seen) => { if (seen.at(-1)!.isIntersecting || wasReturnedTo()) setNear(true); }, { rootMargin: NEAR });
    look.observe(el);
    return () => look.disconnect();
  }, []);
  // Out of the list's spacing: nothing to see.
  return near ? <Busiest here={here} /> : <div ref={end} aria-hidden="true" className="-mt-2.5 h-0" />;
}

function Busiest({ here }: { here: string }) {
  const games = useGames();
  const { posts } = usePosts('elsewhere');
  const top = useMemo(() => busyElsewhere(posts, here, listed(games).map((g) => g.id)), [posts, here, games]);
  if (!top.length) return null;
  const name = (id: string) => games.find((g) => g.id === id)?.shortTitle ?? id;
  return (
    <section aria-label="Busy elsewhere" className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2.5">
      <h2 className="font-display text-lg">Busy elsewhere</h2>
      <ul className="grid grid-cols-1 gap-2.5">
        {top.map((p) => <PostCard key={p.id} post={p} path={whereSaid(p.place, p.place.scope === 'game' ? name(p.place.game) : null, p.topic).join(' › ')} />)}
      </ul>
    </section>
  );
}
