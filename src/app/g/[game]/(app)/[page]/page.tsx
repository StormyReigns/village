import { Suspense } from 'react';
import { isSheets } from '@/lib/planner';
import { pageMeta } from '@/lib/page-meta';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { classKin } from '@/lib/class-fit';
import { PageView } from '@/components/app/PageView';
import { PageIndex } from '@/components/app/EntryAnchor';
import { ListsLater } from '@/components/app/EntryWords';
import { entryLinks, mapMentions, movedPagePath, sharePath } from '@/data/pages/links';
import { blockLinks, withLinkMentions } from '@/lib/entry-links';
import { shadeHex } from '@/lib/shades';
import { questionsPage } from '@/lib/questions';
import { plannerRosters } from '@/lib/planner';
import { partyPlaces } from '@/lib/my-play';
import { sheetBlocks, sheetsHome } from '@/lib/player-sheets';

export async function generateStaticParams() {
  const all = await Promise.all((await getGames()).map(async (g) => (await getApp(g.id)).map((p) => ({ game: g.id, page: p.id }))));
  return all.flat();
}

export async function generateMetadata({ params }: PageProps<'/g/[game]/[page]'>): Promise<Metadata> {
  const { game, page } = await params;
  const g = await findGame(game);
  const p = (await getApp(game)).find((x) => x.id === page);
  if (!p || !g) return { title: 'Page' };
  return pageMeta({
    title: `${p.title} · ${g.shortTitle}`, line: p.blurb || `${p.title} in the ${g.shortTitle} app, built and checked by players.`, at: `/g/${g.id}/${p.id}`, game: g, color: shadeHex(p.tint, g.shade),
    // Discord's component embed: the Page's Blocks in a few tidy lines (docs/blocks/discord.md).
    embed: `/embed/page/${g.id}/${p.id}`,
  });
}


// One Page of the game app. The URL is read inside <Suspense> so navigation is instant.
export default function AppPage({ params, searchParams }: PageProps<'/g/[game]/[page]'>) {
  return (
    <Suspense fallback={<div className="mt-3 h-96 animate-pulse rounded-2xl bg-card" />}>
      <Loaded params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Loaded({ params, searchParams }: { params: PageProps<'/g/[game]/[page]'>['params']; searchParams: PageProps<'/g/[game]/[page]'>['searchParams'] }) {
  const { game: gameId, page: pageId } = await params;
  const game = await findGame(gameId);
  const pages = await getApp(gameId);
  const page = pages.find((p) => p.id === pageId);
  if (!game) notFound();
  if (!page) {
    // An old address (a Page that moved or was renamed): the query is only read here, so pages
    // that exist still prerender.
    const to = movedPagePath(game.id, pages, game.movedPages, pageId, await searchParams);
    if (to) redirect(to);
    notFound();
  }
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  // A Planner's roster lives on another Page (Party picks from Units): its cards open here too, so
  // they get their links and class matches as if the roster were on this Page.
  const rosters = plannerRosters(pages, page);
  const seen = Object.keys(rosters).length ? { ...page, blocks: [...page.blocks, ...Object.values(rosters).map((r) => r.block)] } : page;
  const linked = blockLinks(pages, seen, (p, b, e) => sharePath(game.id, p, b, e));
  const view = (
    <PageView game={{ id: game.id, shortTitle: game.shortTitle, title: game.title, routes, routeQuestion: game.paths?.question }} page={page} links={entryLinks(game.id, pages)} mentions={withLinkMentions(mapMentions(game.id, pages, page), linked, page)} kin={classKin(game.id, pages, seen)} blockLinks={linked} rosters={rosters} parties={partyPlaces(game.id, pages)}
      sheetBlocks={page.blocks.some(isSheets) ? sheetBlocks(pages) : undefined}
      sheetsHome={sheetsHome(pages)}
      pages={pages.map((p) => ({ id: p.id, title: p.title, short: p.short, tint: p.tint }))} questionsPage={questionsPage(pages)?.id} />
  );
  // A Page that differs by route can't be drawn till the player's route is known, so it's the browser's to draw, as ever: sent half-drawn, its
  // loading boxes gave way to the lists a moment later and half the screen moved (Build 74). Its entries' links are sent beside it.
  if (!routes.length || !page.blocks.some((b) => b.byRoute)) return view;
  return (
    <>
      <PageIndex gameId={game.id} page={page} />
      <Suspense fallback={<div className="mt-3 h-96 animate-pulse rounded-2xl bg-card" />}><ListsLater>{view}</ListsLater></Suspense>
    </>
  );
}
