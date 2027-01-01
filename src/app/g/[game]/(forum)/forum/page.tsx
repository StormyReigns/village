import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { GAME_CARDS, pageCard } from '@/lib/page-cards';
import { pageMeta } from '@/lib/page-meta';
import { outlineOf } from '@/lib/whole-game-server';
import { GameForum } from '@/components/forum/GameForum';
import { ForumLoading } from '@/components/forum/ForumShell';

// A game's forum (docs/forums.md), in the shell every forum shares (layout.tsx).

export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id }));
}

export async function generateMetadata({ params }: { params: PageProps<'/g/[game]/forum'>['params'] }): Promise<Metadata> {
  const game = await findGame((await params).game);
  if (!game) return { title: 'Forum' };
  const { title, line } = GAME_CARDS.forum(game);
  return pageMeta({ title: `${title} · ${game.shortTitle}`, line, at: `/g/${game.id}/forum`, game, picture: pageCard('g', game.id, 'forum') });
}

export default function ForumPage({ params }: { params: PageProps<'/g/[game]/forum'>['params'] }) {
  return <Suspense fallback={<ForumLoading />}><Forum params={params} /></Suspense>;
}

async function Forum({ params }: { params: PageProps<'/g/[game]/forum'>['params'] }) {
  const game = await findGame((await params).game);
  if (!game) notFound();
  // As the Workshop reads them: a Tier list has no entries of its own to talk about.
  const { pages: all, version } = outlineOf(await getApp(game.id)), pages = all.map((p) => ({ ...p, blocks: p.blocks.filter((b) => b.type !== 'tierlist') }));
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  return <GameForum game={{ id: game.id, shortTitle: game.shortTitle }} whole={{ pages, version }} routes={routes} />;
}
