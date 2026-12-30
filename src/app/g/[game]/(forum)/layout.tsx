import { Suspense } from 'react';
import { Bar, Nav } from '@/components/app/AppFrame';
import { TopBar } from '@/components/Logo';
import { GameShade } from '@/components/GameShade';
import { RememberGame } from '@/components/home/RememberGame';
import { BackSpot } from '@/components/BackSpot';
import { ForumShell } from '@/components/forum/ForumShell';

// Which game it is comes from the address, and everything here waits for it (GameShade), so there's no page to show before
// it's known. Saying so matters after a game's settings are saved: the site then draws its pages again while running, and
// without this Next refused, and every game's pages answered with an error (Build 49, 2026-12-26).
export const instant = false;

// A game's forum: the app's own bar and navigation, in its skin, around the forum shell, which every forum shares and no
// skin restyles (docs/forums.md, "One shell"). No sidebar: the path and the topics are the way around.
export default function ForumLayout({ children, params }: LayoutProps<'/g/[game]'>) {
  return (
    <GameShade className="thin-scroll flex min-h-0 flex-1 flex-col">
      <RememberGame />
      <Suspense fallback={null}><BackSpot /></Suspense>
      {/* The skin sits on the bar and the navigation only; without a box of its own it draws no sky behind them. */}
      <GameShade skin className="skin-portal contents">
        <Suspense fallback={<TopBar tabs at={{ chats: true }} />}><Bar params={params} forum /></Suspense>
      </GameShade>
      <ForumShell inGame>{children}</ForumShell>
      <GameShade skin className="skin-portal contents">
        <Suspense fallback={null}><Nav params={params} bar /></Suspense>
      </GameShade>
    </GameShade>
  );
}
