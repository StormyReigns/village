import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { GameForum } from '@/components/forum/GameForum';
import { ForumLoading } from '@/components/forum/ForumShell';

// A game's forum (docs/forums.md), in the shell every forum shares (layout.tsx).

export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id }));
}

export async function generateMetadata({ params }: PageProps<'/g/[game]/forum'>): Promise<Metadata> {
  const game = await findGame((await params).game);
  if (!game) return { title: 'Forum' };
  const title = `Forum · ${game.shortTitle}`;
  const description = `Ask for help, share builds and talk story with other ${game.shortTitle} players.`;
  return { title, description, openGraph: { title, description, siteName: 'Village' },
    ...(game.status === 'building' ? { robots: { index: false, follow: false } } : {}) };
}

export default function ForumPage({ params }: PageProps<'/g/[game]/forum'>) {
  return <Suspense fallback={<ForumLoading />}><Forum params={params} /></Suspense>;
}

async function Forum({ params }: { params: PageProps<'/g/[game]/forum'>['params'] }) {
  const game = await findGame((await params).game);
  if (!game) notFound();
  // As the Workshop reads them: a Tier list has no entries of its own to talk about.
  const pages = (await getApp(game.id)).map((p) => ({ ...p, blocks: p.blocks.filter((b) => b.type !== 'tierlist') }));
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  return <GameForum game={{ id: game.id, shortTitle: game.shortTitle }} pages={pages} routes={routes} />;
}
