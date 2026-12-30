import { Suspense } from 'react';
import { Bar, Nav } from '@/components/app/AppFrame';
import { TopBar } from '@/components/Logo';
import { GameShade } from '@/components/GameShade';
import { RememberGame } from '@/components/home/RememberGame';
import { BackSpot } from '@/components/BackSpot';

// Which game it is comes from the address, and everything here waits for it (GameShade), so there's no page to show before
// it's known. Saying so matters after a game's settings are saved: the site then draws its pages again while running, and
// without this Next refused, and every game's pages answered with an error (Build 49, 2026-12-26).
export const instant = false;

// The game app: Pages made of Blocks, read from the database. The ink bar runs across the
// top; computers get a sidebar, phones a bottom tab bar. The game's forum has its own layout ((forum)/layout.tsx).
export default function AppLayout({ children, params }: LayoutProps<'/g/[game]'>) {
  return (
    // Everything in the game's app takes its genre shade, and this device's skin (docs/skins.md).
    <GameShade skin className="thin-scroll flex flex-1 flex-col">
      {/* For the front page's "Back to …". */}
      <RememberGame />
      {/* This tab's spot, so the header's back lands on it from a page outside the game. */}
      <Suspense fallback={null}><BackSpot /></Suspense>
      <Suspense fallback={<TopBar tabs />}>
        <Bar params={params} />
      </Suspense>
      <div className="mx-auto w-full max-w-6xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-x-8 lg:pb-16 lg:pt-6">
        <Suspense fallback={null}>
          <Nav params={params} />
        </Suspense>
        <main className="min-w-0 lg:col-start-2">{children}</main>
      </div>
    </GameShade>
  );
}
