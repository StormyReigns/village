import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findGame, getGames } from '@/lib/games-data';
import { siteMeta } from '@/lib/page-cards';
import { forumTimes } from '@/lib/forum-times';
import { ForumsHome, ForumsLoading } from '@/components/forum/ForumsHome';

// The forum home, come to from a game (docs/forums.md, "The forum home"): the same page as /forums, with this game's bar and look
// around it (layout.tsx) and its forum first.

export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id }));
}

// One page to search engines, whichever game it's opened from.
export const metadata: Metadata = siteMeta('forums');

export default function Page({ params }: PageProps<'/g/[game]/forums'>) {
  return <Suspense fallback={<ForumsLoading />}><Home params={params} /></Suspense>;
}

async function Home({ params }: { params: PageProps<'/g/[game]/forums'>['params'] }) {
  const game = await findGame((await params).game);
  if (!game) notFound();
  return <ForumsHome from={game.id} times={await forumTimes()} />;
}
