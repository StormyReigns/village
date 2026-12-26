import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import { AccountButton } from '@/components/AccountButton';
import { OpenAppLink } from '@/components/PageLinks';
import { TopBar } from '@/components/Logo';
import { GameShade } from '@/components/GameShade';
import type { Metadata } from 'next';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { Workshop } from './Workshop';

export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id }));
}

export async function generateMetadata({ params }: PageProps<'/g/[game]/workshop'>): Promise<Metadata> {
  const game = await findGame((await params).game);
  if (!game) return { title: 'Workshop' };
  const title = `${game.shortTitle} Workshop`;
  const description = `Help build the ${game.shortTitle} companion app: suggest fixes, add what's missing, and vote.`;
  return { title, description, openGraph: { title, description, siteName: 'Village' },
    // Not launched yet (docs/games.md): reachable by its link, kept out of search engines.
    ...(game.status === 'building' ? { robots: { index: false, follow: false } } : {}) };
}

// The URL is read inside <Suspense> so navigation can show the shell instantly.
export default function WorkshopPage({ params }: PageProps<'/g/[game]/workshop'>) {
  return (
    <Suspense fallback={<><TopBar at={{ chats: true }} /><main className="mx-auto w-full max-w-screen-2xl flex-1 px-4 pt-5 sm:px-6"><div className="h-12 w-64 animate-pulse rounded-full bg-card" /></main></>}>
      <LoadedWorkshop params={params} />
    </Suspense>
  );
}

async function LoadedWorkshop({ params }: { params: PageProps<'/g/[game]/workshop'>['params'] }) {
  const game = await findGame((await params).game);
  if (!game) notFound();
  // A Tier list Block has no entries of its own to add or fix, so the Workshop leaves it out. A Planner
  // stays, for its Set up (docs/blocks/planner.md), though it has no entries either.
  const pages = (await getApp(game.id)).map((p) => ({ ...p, blocks: p.blocks.filter((b) => b.type !== 'tierlist') })).filter((p) => p.blocks.length);
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  return (
    // Everything in the Workshop takes the game's genre shade. On wide screens it fills the
    // screen exactly, and its columns scroll on their own; so does the chat on phones (globals.css, "An open chat").
    <GameShade className="thin-scroll flex flex-1 flex-col lg:h-dvh lg:flex-none lg:overflow-hidden max-lg:min-h-0">
      <TopBar compact wide at={{ here: 'Workshop', game: { id: game.id, name: game.shortTitle }, chats: true }} actions={
        <>
          <OpenAppLink gameId={game.id} pageIds={pages.map((p) => p.id)} label="Open the app"
            className="inline-flex items-center gap-2 rounded-full p-2.5 text-sm font-bold ring-1 ring-white/30 hover:ring-white sm:px-4 sm:py-2">
            <span className="hidden sm:inline">Open the app</span> <ExternalLink size={16} aria-hidden="true" />
          </OpenAppLink>
          <AccountButton quiet dark />
        </>
      }>
        <span className="hidden h-6 w-px bg-white/20 sm:block" aria-hidden="true" />
        <span className="min-w-0 truncate font-bold">Workshop</span>
      </TopBar>
      <Workshop game={{ id: game.id, shortTitle: game.shortTitle, title: game.title }} pages={pages} routes={routes} />
    </GameShade>
  );
}
