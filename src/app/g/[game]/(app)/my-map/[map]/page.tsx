import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getApp } from '@/lib/app-data';
import { findGame, getGames } from '@/lib/games-data';
import { mapTitle, pinCount } from '@/lib/my-map';
import { getSharedMap, NO_MAP } from '@/lib/my-map-share';
import { mapOf } from '@/lib/world-map';
import { SharedMapView } from '@/components/world/SharedMap';

// Someone's own map, by its link: /g/pokopia/my-map/<map id> (docs/blocks/world.md, "My map"). Look, don't touch.

type Params = Promise<{ game: string; map: string }>;

// Maps are made by players, so none is known at build time: one placeholder per game gives Next a shell to build.
export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id, map: NO_MAP }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { game: gameId, map } = await params;
  const game = await findGame(gameId);
  const shared = game ? await getSharedMap(gameId, map) : null;
  // For whoever has the link, never a search engine's.
  const robots = { index: false };
  if (!game || !shared) return { title: 'A map', robots };
  const title = `${mapTitle(shared.maker)} · ${game.shortTitle}`, description = `${pinCount(shared.pins.length)} on their own map of ${game.shortTitle}.`;
  return { title, description, robots, openGraph: { title, description, siteName: 'Village' }, twitter: { card: 'summary_large_image', title, description } };
}

export default function SharedMapPage({ params }: { params: Params }) {
  return <Suspense fallback={<div className="shimmer mt-3 h-96 rounded-2xl lg:mt-0" />}><Loaded params={params} /></Suspense>;
}

async function Loaded({ params }: { params: Params }) {
  const { game: gameId, map } = await params;
  const game = await findGame(gameId);
  if (!game) notFound();
  const [shared, pages] = await Promise.all([getSharedMap(gameId, map), getApp(gameId)]);
  const world = game.myMap ? pages.find((p) => p.blocks.some((b) => b.look === 'map')) : undefined;
  const own = world && <Link href={`/g/${gameId}/${world.id}`} className="btn-primary inline-flex items-center rounded-full px-4 py-2 text-sm font-bold">Make your own map</Link>;
  if (!shared) {
    return (
      <div className="app-block mt-3 grid justify-items-center gap-2 rounded-[1.25rem] p-8 text-center lg:mt-0">
        <h1 className="font-display text-2xl">This map isn&apos;t shared</h1>
        <p className="max-w-sm text-sm text-muted">Its maker may have made it private again, or the link is missing a piece.</p>
        {own && <div className="mt-2">{own}</div>}
      </div>
    );
  }
  const block = pages.flatMap((p) => p.blocks).find((b) => b.id === shared.base && b.look === 'map'), under = block ? mapOf(block) : null;
  const tint = world?.tint ?? 'slate';
  return (
    <div className="mt-3 grid gap-4 lg:mt-0">
      <div className="app-block rounded-[1.25rem] p-4 sm:p-5" style={{ '--tint': `var(--${tint})` } as React.CSSProperties}>
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{game.shortTitle} · {pinCount(shared.pins.length)}</p>
        <h1 className="font-display text-2xl leading-tight sm:text-3xl">{mapTitle(shared.maker)}</h1>
        <SharedMapView gameId={gameId} maker={shared.maker} tint={tint} pins={shared.pins} things={shared.things} under={block && under ? { block: block.id, title: block.title, map: under } : undefined} />
      </div>
      {own && <div>{own}</div>}
    </div>
  );
}
