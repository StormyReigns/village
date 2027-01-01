import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import { AccountButton } from '@/components/AccountButton';
import { OpenAppLink, StaffQueue } from '@/components/PageLinks';
import { TopBar } from '@/components/Logo';
import { GameShade } from '@/components/GameShade';
import type { Metadata } from 'next';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { pageMeta } from '@/lib/page-meta';
import { outlineOf } from '@/lib/whole-game-server';
import { WorkshopDoor, WorkshopLoading } from './WorkshopDoor';

export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id }));
}

export async function generateMetadata({ params }: PageProps<'/g/[game]/workshop'>): Promise<Metadata> {
  const game = await findGame((await params).game);
  if (!game) return { title: 'Workshop' };
  return pageMeta({ title: `${game.shortTitle} Workshop`, line: `Help build the ${game.shortTitle} companion app: suggest fixes, add what's missing, and vote.`, at: `/g/${game.id}/workshop`, game });
}

// The URL is read inside <Suspense> so navigation can show the shell instantly.
export default function WorkshopPage({ params }: PageProps<'/g/[game]/workshop'>) {
  return (
    <Suspense fallback={<><TopBar at={{ chats: true }} /><WorkshopLoading /></>}>
      <LoadedWorkshop params={params} />
    </Suspense>
  );
}

async function LoadedWorkshop({ params }: { params: PageProps<'/g/[game]/workshop'>['params'] }) {
  const game = await findGame((await params).game);
  if (!game) notFound();
  // A Tier list Block has no entries of its own to add or fix, so the Workshop leaves it out. A Planner
  // stays, for its Set up (docs/blocks/planner.md), though it has no entries either.
  const { pages: all, version } = outlineOf(await getApp(game.id));
  const pages = all.map((p) => ({ ...p, blocks: p.blocks.filter((b) => b.type !== 'tierlist') })).filter((p) => p.blocks.length);
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  return (
    // Everything in the Workshop takes the game's genre shade. On wide screens it fills the
    // screen exactly, and its columns scroll on their own; so does the chat on phones (globals.css, "An open chat").
    <GameShade className="thin-scroll flex flex-1 flex-col lg:h-dvh lg:flex-none lg:overflow-hidden max-lg:min-h-0">
      <TopBar wide at={{ here: 'Workshop', game: { id: game.id, name: game.shortTitle }, chats: true }} actions={
        <>
          <StaffQueue gameId={game.id} />
          <OpenAppLink gameId={game.id} pageIds={pages.map((p) => p.id)} label="Open the app"
            className="tap inline-flex items-center gap-2 whitespace-nowrap rounded-full p-2.5 text-sm font-bold ring-1 ring-white/30 hover:ring-white lg:px-4 lg:py-2">
            <span className="hidden lg:inline">Open the app</span> <ExternalLink size={16} aria-hidden="true" />
          </OpenAppLink>
          <AccountButton quiet dark />
        </>
      } />
      <WorkshopDoor game={{ id: game.id, shortTitle: game.shortTitle, title: game.title }} whole={{ pages, version }} routes={routes} />
    </GameShade>
  );
}
