'use client';

import { useParams, usePathname } from 'next/navigation';
import { GameShade } from '@/components/GameShade';
import { useGame } from '@/components/GamesProvider';
import { TopBar } from '@/components/Logo';
import { Trouble } from '@/components/Trouble';

/** Any page that couldn't be shown, with a header of its own. Inside a game's app and forum, the (app) and (forum) ones keep theirs. */
export default function PageError(props: { error: unknown; retry: () => void }) {
  const { game: id } = useParams<{ game?: string }>();
  const at = usePathname(), game = useGame(id);
  const page = (
    <>
      <TopBar at={{ here: "Didn't load", ...(id && game ? { game: { id, name: game.shortTitle } } : {}) }} />
      <main className="flex-1"><Trouble {...props} /></main>
    </>
  );
  // The Workshop has the game's shade but no skin.
  return id ? <GameShade skin={!at.includes('/workshop')} className="thin-scroll flex flex-1 flex-col">{page}</GameShade> : page;
}
