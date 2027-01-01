import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { gameBuilderCredit } from '@/lib/credits-data';
import { buildersOf } from '@/lib/live-credit';
import { pageMeta } from '@/lib/page-meta';
import { comesUp } from '@/lib/first-draw';
import { partyPlaces } from '@/lib/my-play';
import { searchHint } from '@/lib/app-search';
import { filledIn } from '@/lib/completeness';
import { outlineOf } from '@/lib/whole-game-server';
import { AppHome } from '@/components/app/PageView';

export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id }));
}

export async function generateMetadata({ params }: PageProps<'/g/[game]'>): Promise<Metadata> {
  const game = await findGame((await params).game);
  if (!game) return { title: 'Game' };
  return pageMeta({ title: game.shortTitle, shared: game.title, line: `The ${game.shortTitle} companion app, built and checked by players.`, at: `/g/${game.id}`, game });
}

// The game app's front door. The URL is read inside <Suspense> so navigation is instant.
export default function AppHomePage({ params }: PageProps<'/g/[game]'>) {
  return (
    <Suspense fallback={<div className="mt-3 aspect-[3/1] animate-pulse rounded-2xl bg-card" />}>
      <Home params={params} />
    </Suspense>
  );
}

async function Home({ params }: { params: PageProps<'/g/[game]'>['params'] }) {
  const found = await findGame((await params).game);
  if (!found) notFound();
  // How many built it, for "Built by N builders" (docs/rewards.md): the same list as its Builders page. Both reads are cached.
  const [pages, builders] = await Promise.all([getApp(found.id), gameBuilderCredit(found.id)]);
  const game = found;
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  return (
    <AppHome game={{ id: game.id, shortTitle: game.shortTitle, title: game.title, routes, routeQuestion: game.paths?.question, routeWhen: game.paths?.when, building: game.status === 'building', createdBy: game.createdBy, madeBy: game.madeBy }}
      whole={outlineOf(pages)} parties={partyPlaces(game.id, pages)} filled={filledIn(pages)} hint={searchHint(pages.filter((p) => p.blocks.some((b) => b.entries.length)))} next={comesUp(pages)} builders={buildersOf(builders).length} />
  );
}
