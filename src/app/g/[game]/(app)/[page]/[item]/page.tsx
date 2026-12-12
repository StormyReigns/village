import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { classKin } from '@/lib/class-fit';
import { PageView } from '@/components/app/PageView';
import { entryLinks, findItem, itemParam, mapMentions, resolveItem, sharePath } from '@/data/pages/links';
import { blockLinks, withLinkMentions } from '@/lib/entry-links';
import { getShareInfo } from '@/lib/share-card';
import { withVersion } from '@/lib/share-version';
import { cardPath } from '@/lib/share-embed';
import { SITE_URL } from '@/lib/site';

// A shared Block or entry: /g/fortunes-weave/items/paradise-fish. It shows the Page with
// that entry open (or that Block in view), and gives Discord and other apps a proper
// preview: a title, a short summary, the Page's color, and a picture (src/app/og/…/route.tsx).

export async function generateStaticParams() {
  const all = await Promise.all((await getGames()).map(async (g) => (await getApp(g.id)).flatMap((p) =>
    p.blocks.flatMap((b) => [b.id, ...b.entries.map((e) => itemParam(p, b, e))]).map((item) => ({ game: g.id, page: p.id, item })),
  )));
  return all.flat();
}

async function find(params: PageProps<'/g/[game]/[page]/[item]'>['params']) {
  const { game: gameId, page: pageId, item } = await params;
  const game = await findGame(gameId);
  const page = (await getApp(gameId)).find((p) => p.id === pageId);
  const hit = page ? resolveItem(page, item) : null;
  return { game, page, hit };
}

export async function generateMetadata({ params }: PageProps<'/g/[game]/[page]/[item]'>): Promise<Metadata> {
  const { game: gameId, page: pageId, item } = await params;
  // Everything the preview says comes from one place (src/lib/share-card.ts), shared with the card
  // picture and Discord's embed: spoiler-safe, dated, and under Discord's length limit.
  const info = await getShareInfo(gameId, pageId, item);
  if (!info) return { title: 'Not found' };
  const { title, description } = info;
  // The card picture carries the content version, so a share after an edit gets a fresh picture.
  const image = { url: cardPath(info, item), width: 1200, height: 630, alt: `A Village card for ${title}`, type: 'image/png' };
  return {
    title,
    description,
    openGraph: { title, description, siteName: 'Village', type: 'article', url: withVersion(info.path, info.version), images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
    // Discord colors the edge of the preview with this. It lives here, not in the viewport,
    // so the page can still be prerendered.
    other: { 'theme-color': info.color },
    // Discord's component embed (a custom card, docs/blocks/discord.md), linked rather than inline
    // because Next.js only writes <meta> and <link> into the head; Discord wants a full address. The
    // tags above stay as the fallback. Setting icons here replaces the site's, so they're named again.
    icons: {
      icon: [{ url: '/icon.png', sizes: '64x64', type: 'image/png' }],
      apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
      other: [{ rel: 'discord:component-embed', type: 'application/json', url: new URL(withVersion(`/og/${gameId}/${pageId}/${encodeURIComponent(item)}/embed`, info.version), SITE_URL).toString() }],
    },
  };
}

export default function SharedItem({ params }: PageProps<'/g/[game]/[page]/[item]'>) {
  return (
    <Suspense fallback={<div className="mt-3 h-96 animate-pulse rounded-2xl bg-card" />}>
      <Loaded params={params} />
    </Suspense>
  );
}

async function Loaded({ params }: { params: PageProps<'/g/[game]/[page]/[item]'>['params'] }) {
  const { game, page, hit } = await find(params);
  if (!game) notFound();
  if (!page || !hit) {
    // A link made before its Page moved (Classes left "Units and classes"): find it where it is now.
    const pages = await getApp(game.id);
    const { item } = await params;
    const now = findItem(pages, item);
    if (now) redirect(`/g/${game.id}/${now.page.id}/${itemParam(now.page, now.block, now.entry)}`);
    notFound();
  }
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  const pages = await getApp(game.id);
  const linked = blockLinks(pages, page, (p, b, e) => sharePath(game.id, p, b, e));
  // Timelines show every entry in place; the others open it (Characters: on the card; Guides:
  // the one guide, in place of the list).
  const panel = hit.block.type === 'collection' || hit.block.type === 'checklist' || hit.block.type === 'characters' || hit.block.type === 'items' || hit.block.type === 'classes' || hit.block.type === 'guide';
  return (
    <PageView game={{ id: game.id, shortTitle: game.shortTitle, title: game.title, routes, routeQuestion: game.paths?.question }} page={page} links={entryLinks(game.id, pages)} mentions={withLinkMentions(mapMentions(game.id, pages, page), linked, page)} kin={classKin(game.id, pages, page)} blockLinks={linked}
      openOnLoad={hit.entry && panel ? `${hit.block.id}.${hit.entry.id}` : undefined}
      scrollTo={!hit.entry ? hit.block.id : panel ? undefined : `${hit.block.id}-${hit.entry.id}`} />
  );
}
