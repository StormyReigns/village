import { Suspense } from 'react';
import Link from 'next/link';
import { isSheets } from '@/lib/planner';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getApp } from '@/lib/app-data';
import { findGame, getGames } from '@/lib/games-data';
import { getSharedSheet, NO_SHEET } from '@/lib/sheet-share';
import { rowCount, sheetsHome } from '@/lib/player-sheets';
import { pageCard } from '@/lib/page-cards';
import { pageMeta, privateMeta } from '@/lib/page-meta';
import { SharedSheet } from '@/components/planner/SharedSheet';

// Someone's own sheet, by its link: /g/pokopia/sheets/<sheet id> (docs/blocks/planner.md, "Sheets"). Look, don't touch.

type Params = Promise<{ game: string; sheet: string }>;

// Sheets are made by players, so none is known at build time: one placeholder per game gives Next a shell to build.
export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id, sheet: NO_SHEET }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { game: gameId, sheet } = await params;
  const game = await findGame(gameId);
  const shared = game ? await getSharedSheet(gameId, sheet) : null;
  if (!game || !shared) return privateMeta('A sheet');
  // For whoever has the link, never a search engine's.
  return pageMeta({ title: `${shared.sheet.title} · ${game.shortTitle}`, line: `${shared.maker}’s sheet of ${shared.src.title}: ${rowCount(shared.sheet.rows.length)}.`, unlisted: true, game,
    at: `/g/${game.id}/sheets/${shared.id}`, picture: pageCard('g', game.id, 'sheet', shared.id) });
}

export default function SharedSheetPage({ params }: { params: Params }) {
  return <Suspense fallback={<div className="shimmer mt-3 h-96 rounded-2xl lg:mt-0" />}><Loaded params={params} /></Suspense>;
}

async function Loaded({ params }: { params: Params }) {
  const { game: gameId, sheet: id } = await params;
  const game = await findGame(gameId);
  if (!game) notFound();
  const [shared, pages] = await Promise.all([getSharedSheet(gameId, id), getApp(gameId)]);
  const planner = pages.find((p) => p.blocks.some(isSheets));
  const own = planner && <Link href={`/g/${gameId}/${planner.id}`} className="btn-primary inline-flex items-center rounded-full px-4 py-2 text-sm font-bold">Make your own sheet</Link>;
  if (!shared) {
    return (
      <div className="app-block mt-3 grid justify-items-center gap-2 rounded-[1.25rem] p-8 text-center lg:mt-0">
        <h1 className="font-display text-2xl">This sheet isn&apos;t shared</h1>
        <p className="max-w-sm text-sm text-muted">Its maker may have made it private again, or the link is missing a piece.</p>
        {own && <div className="mt-2">{own}</div>}
      </div>
    );
  }
  return (
    <div className="mt-3 grid grid-cols-1 gap-4 lg:mt-0">
      <div className="app-block min-w-0 rounded-[1.25rem] p-4 sm:p-5" style={{ '--tint': `var(--${shared.src.tint})` } as React.CSSProperties}>
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{shared.maker}’s sheet · {shared.src.title} · {rowCount(shared.sheet.rows.length)}</p>
        <h1 className="break-words font-display text-2xl leading-tight sm:text-3xl">{shared.sheet.title}</h1>
        <SharedSheet gameId={gameId} id={shared.id} maker={shared.maker} sheet={shared.sheet} src={shared.src} home={sheetsHome(pages) ?? undefined} />
      </div>
      {own && <div>{own}</div>}
    </div>
  );
}
