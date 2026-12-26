import { Suspense } from 'react';
import { Bar, Nav } from '@/components/app/AppFrame';
import { TopBar } from '@/components/Logo';
import { GameShade } from '@/components/GameShade';
import { RememberGame } from '@/components/home/RememberGame';
import { BackSpot } from '@/components/BackSpot';
import { ForumShell } from '@/components/forum/ForumShell';

// A game's forum: the app's own bar and navigation, in its skin, around the forum shell, which every forum shares and no
// skin restyles (docs/forums.md, "One shell"). No sidebar: the path and the topics are the way around.
export default function ForumLayout({ children, params }: LayoutProps<'/g/[game]'>) {
  return (
    <GameShade className="thin-scroll flex min-h-0 flex-1 flex-col">
      <RememberGame />
      <Suspense fallback={null}><BackSpot /></Suspense>
      {/* The skin sits on the bar and the navigation only; without a box of its own it draws no sky behind them. */}
      <GameShade skin className="skin-portal contents">
        <Suspense fallback={<TopBar compact at={null} />}><Bar params={params} forum /></Suspense>
      </GameShade>
      <ForumShell inGame>{children}</ForumShell>
      <GameShade skin className="skin-portal contents">
        <Suspense fallback={null}><Nav params={params} bar /></Suspense>
      </GameShade>
    </GameShade>
  );
}
