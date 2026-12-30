'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, MessagesSquare } from 'lucide-react';
import { ForumMark } from '@/components/forum/ForumMark';
import { useYourGames } from '@/components/forum/useYourGames';
import { useGame } from '@/components/GamesProvider';
import type { Place } from '@/lib/chat-data';
import { placeCode } from '@/lib/chat-search';
import { forumName, forumPath, forumsHref } from '@/lib/forum';

/** Your games' forums offered, besides the one you're in: a short list. */
const YOURS = 5;

/**
 * What opens under a forum's name in the header (Build 62, docs/forums.md, "On every page"): this forum's own list first, which is
 * the way up from a chat, then your games' forums, Village talk and the site forum, to jump across without going up. Under them, all
 * the forums, and the app of the game you're in.
 */
export default function ForumMenu({ place, left, onClose }: { place: Place; left: number; onClose: () => void }) {
  const { yours } = useYourGames(), here = placeCode(place), game = useGame(place.scope === 'game' ? place.game : undefined);
  const box = useRef<HTMLDivElement>(null);
  // The keyboard's place moves into it.
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  const rows: Place[] = [
    place,
    ...yours.filter((g) => g.id !== here).slice(0, YOURS).map((g): Place => ({ scope: 'game', game: g.id })),
    ...([{ scope: 'talk' }, { scope: 'site' }] as Place[]).filter((p) => p.scope !== place.scope),
  ];
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-label="Switch forums" className="bar-pop pop w-72" style={{ '--from': `${left}px`, '--w': '18rem' } as CSSProperties}>
      <ul aria-label="Forums">{rows.map((p) => <ForumRow key={placeCode(p)} place={p} here={p === place} onGo={onClose} />)}</ul>
      <div className="mt-1 grid border-t border-line pt-1">
        <Way href={forumsHref(place.scope === 'game' ? place.game : null)} onGo={onClose}><MessagesSquare size={16} aria-hidden="true" /> All forums</Way>
        {game && <Way href={`/g/${game.id}`} onGo={onClose}><ArrowRight size={16} aria-hidden="true" /> Open the {game.shortTitle} app</Way>}
      </div>
    </div>
  );
}

function ForumRow({ place, here, onGo }: { place: Place; here: boolean; onGo: () => void }) {
  const game = useGame(place.scope === 'game' ? place.game : undefined);
  return (
    <li>
      <Link href={forumPath(place)} onClick={onGo} className={'flex min-h-12 items-center gap-3 rounded-xl px-2 py-1 hover:bg-card-2 ' + (here ? 'bg-card-2' : '')}>
        <ForumMark place={place} size={34} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold">{forumName(place, game?.shortTitle)}</span>
          {here && <span className="block text-xs text-muted">All its chats</span>}
        </span>
      </Link>
    </li>
  );
}

const Way = ({ href, onGo, children }: { href: string; onGo: () => void; children: ReactNode }) => (
  <Link href={href} onClick={onGo} className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-bold hover:bg-card-2">{children}</Link>
);
