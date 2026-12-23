import { Suspense } from 'react';
import Link from 'next/link';
import { Hammer } from 'lucide-react';
import { findGame } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { AppNav } from '@/components/app/AppNav';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { GameShade } from '@/components/GameShade';
import { LookMenu } from '@/components/LookMenu';
import { WorkshopButton } from '@/components/PageLinks';
import { withCovers } from '@/lib/pictures';
import { entriesOf } from '@/lib/fields';
import { RememberGame } from '@/components/home/RememberGame';
import { BackSpot } from '@/components/BackSpot';
// The Fantasy skin (docs/skins-fantasy.md): only the game app can wear it, so only the game app loads it.
import '@/app/skins/fantasy.css';

// The game app: Pages made of Blocks, read from the database. The ink bar runs across the
// top; computers get a sidebar, phones a bottom tab bar.
export default function AppLayout({ children, params }: LayoutProps<'/g/[game]'>) {
  return (
    // Everything in the game's app takes its genre shade, and this device's skin (docs/skins.md).
    <GameShade skin className="thin-scroll flex flex-1 flex-col">
      {/* For the front page's "Back to …". */}
      <RememberGame />
      {/* This tab's spot, for "‹ Back to …" on Village-level pages (BackPill). */}
      <Suspense fallback={null}><BackSpot /></Suspense>
      <Suspense fallback={<TopBar compact />}>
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

/** The ink bar: the game's name (back to the app's front page) with the Look menu beside it, the Workshop and your
 *  account. */
async function Bar({ params }: { params: LayoutProps<'/g/[game]'>['params'] }) {
  const { game: id } = await params;
  const game = await findGame(id);
  return (
    <TopBar compact actions={
      <>
        {/* Yellow for builders, quiet for visitors (WorkshopButton). */}
        <WorkshopButton gameId={id}>
          {/* On a phone the word is enough: the game's name needs the room. */}
          <Hammer size={16} aria-hidden="true" className="max-sm:hidden" />Workshop
        </WorkshopButton>
        <AccountButton quiet dark />
      </>
    }>
      {game && (
        <>
          <span className="hidden h-6 w-px bg-white/20 sm:block" aria-hidden="true" />
          {/* Two short lines on a phone rather than "Fortu…" (review, 2026-11-20). The chevron beside it opens
              Look, this device's skin for the game (docs/skins.md). */}
          <LookMenu gameId={id}>
            <Link href={`/g/${id}`} className="game-name min-w-0 sm:truncate">{game.shortTitle}</Link>
          </LookMenu>
        </>
      )}
    </TopBar>
  );
}

async function Nav({ params }: { params: LayoutProps<'/g/[game]'>['params'] }) {
  const { game: id } = await params;
  const found = await findGame(id);
  if (!found) return null;
  const [game] = withCovers([found]);
  const pages = (await getApp(id)).map((p) => ({
    id: p.id, title: p.title, short: p.short, icon: p.icon, tint: p.tint,
    // What the Page shows at first: spoilers start hidden there ("12 hidden as spoilers"), so they
    // aren't counted here either (the 2026-12-10 review: Units said 67 here and 55 on the Page).
    count: p.blocks.reduce((n, b) => n + entriesOf(b).filter((e) => !e.spoiler).length, 0),
    // For the Home button's builder tools: Tier lists and Planners are made from other Blocks, nothing is added to them.
    blocks: p.blocks.map((b) => ({ id: b.id, title: b.title, add: b.type !== 'tierlist' && b.type !== 'planner' })),
  }));
  return <AppNav game={{ id: game.id, shortTitle: game.shortTitle, cover: game.cover }} pages={pages} />;
}
