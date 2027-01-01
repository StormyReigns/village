import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getApp } from '@/lib/app-data';
import { findGame, getGames } from '@/lib/games-data';
import { keepsPins, mapTitle, pinCount, pinsOver } from '@/lib/my-map';
import { getSharedMap, NO_MAP } from '@/lib/my-map-share';
import { mapOf, mapsOf } from '@/lib/world-map';
import { pageCard } from '@/lib/page-cards';
import { pageMeta, privateMeta } from '@/lib/page-meta';
import { SharedMapView, type PinnedMap } from '@/components/world/SharedMap';

// Someone's own map, by its link: /g/pokopia/my-map/<map id> (docs/blocks/world.md, "My map" and "Your pins"). Look, don't touch.

type Params = Promise<{ game: string; map: string }>;

// Maps are made by players, so none is known at build time: one placeholder per game gives Next a shell to build.
export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id, map: NO_MAP }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { game: gameId, map } = await params;
  const game = await findGame(gameId);
  const shared = game ? await getSharedMap(gameId, map) : null;
  if (!game || !shared) return privateMeta('A map');
  // For whoever has the link, never a search engine's.
  return pageMeta({ title: `${mapTitle(shared.maker)} · ${game.shortTitle}`, line: `${pinCount(shared.pins.length)} on their own map of ${game.shortTitle}.`, unlisted: true, game,
    at: `/g/${game.id}/my-map/${map}`, picture: pageCard('g', game.id, 'map', map) });
}

export default function SharedMapPage({ params }: { params: Params }) {
  return <Suspense fallback={<div className="shimmer mt-3 h-96 rounded-2xl lg:mt-0" />}><Loaded params={params} /></Suspense>;
}

async function Loaded({ params }: { params: Params }) {
  const { game: gameId, map } = await params;
  const game = await findGame(gameId);
  if (!game) notFound();
  const [shared, pages] = await Promise.all([getSharedMap(gameId, map), getApp(gameId)]);
  const maps = pages.flatMap((p) => p.blocks).flatMap((b) => (b.look === 'map' ? mapsOf(b).map((map) => ({ block: b.id, id: map.id, title: map.name, map })) : []));
  const world = keepsPins(game, pages) ? pages.find((p) => p.blocks.some((b) => b.look === 'map' && (game.myMap || mapOf(b)))) : undefined;
  const own = world && <Link href={`/g/${gameId}/${world.id}`} className="btn-primary inline-flex items-center rounded-full px-4 py-2 text-sm font-bold">{game.myMap ? 'Make your own map' : 'Add your own pins'}</Link>;
  if (!shared) {
    return (
      <div className="app-block mt-3 grid justify-items-center gap-2 rounded-[1.25rem] p-8 text-center lg:mt-0">
        <h1 className="font-display text-2xl">This map isn&apos;t shared</h1>
        <p className="max-w-sm text-sm text-muted">Its maker may have made it private again, or the link is missing a piece.</p>
        {own && <div className="mt-2">{own}</div>}
      </div>
    );
  }
  // Their own grid, then each of the community's maps they have pins over.
  const grid = pinsOver(shared.pins), over = maps.flatMap((m): PinnedMap[] => { const pins = pinsOver(shared.pins, m.block, m.id); return pins.length ? [{ pins, under: m, over: true }] : []; });
  const drawn: PinnedMap[] = [...(grid.length || !over.length ? [{ pins: grid, under: maps.find((m) => m.block === shared.base) }] : []), ...over];
  const tint = world?.tint ?? 'slate';
  return (
    <div className="mt-3 grid gap-4 lg:mt-0">
      <div className="app-block rounded-[1.25rem] p-4 sm:p-5" style={{ '--tint': `var(--${tint})` } as React.CSSProperties}>
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{game.shortTitle} · {pinCount(drawn.reduce((n, m) => n + m.pins.length, 0))}</p>
        <h1 className="font-display text-2xl leading-tight sm:text-3xl">{mapTitle(shared.maker)}</h1>
        <SharedMapView gameId={gameId} maker={shared.maker} tint={tint} maps={drawn} things={shared.things} />
      </div>
      {own && <div>{own}</div>}
    </div>
  );
}
