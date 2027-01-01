'use client';

import { useWholeGame } from '@/components/useWholeGame';
import type { RouteOption } from '@/components/app/EntryPanel';
import type { GameOutline } from '@/lib/whole-game';
import { Workshop } from './Workshop';

export const WorkshopLoading = () => <main className="mx-auto w-full max-w-screen-2xl flex-1 px-4 pt-5 sm:px-6"><div className="h-12 w-64 animate-pulse rounded-full bg-card" /></main>;

/**
 * The Workshop opens once the game's entries are here (src/lib/whole-game.ts): a fix, a link and unsent work all find their entry as it
 * opens, and a list short of them would look like an app with nothing in it. Once open it stays open while newer ones come.
 */
export function WorkshopDoor({ game, whole: sent, routes }: { game: { id: string; shortTitle: string; title: string }; whole: GameOutline; routes: RouteOption[] }) {
  const { pages, state, again } = useWholeGame(game.id, sent);
  if (state === 'loading') return <WorkshopLoading />;
  if (state === 'failed') {
    return (
      <main className="mx-auto w-full max-w-screen-2xl flex-1 px-4 pt-5 sm:px-6">
        <p role="status" className="rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">Couldn&apos;t reach the village just now. <button type="button" onClick={again} className="tap font-bold underline underline-offset-2">Try again</button></p>
      </main>
    );
  }
  return <Workshop game={game} pages={pages} routes={routes} />;
}
