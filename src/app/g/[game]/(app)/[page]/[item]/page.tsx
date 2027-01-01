import { Suspense } from 'react';
import { isSheets } from '@/lib/planner';
import { connection } from 'next/server';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { findGame } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { classKin } from '@/lib/class-fit';
import { sheetBlocks, sheetsHome } from '@/lib/player-sheets';
import { PageView } from '@/components/app/PageView';
import { partyPlaces } from '@/lib/my-play';
import { findItem, itemParam, mapMentions, resolveItem, sharePath } from '@/data/pages/links';
import { blockLinks, withLinkMentions } from '@/lib/entry-links';
import { getShareInfo } from '@/lib/share-card';
import { withVersion } from '@/lib/share-version';
import { cardPath } from '@/lib/share-embed';
import { pageMeta, withCard } from '@/lib/page-meta';
import { pageCard } from '@/lib/page-cards';
import { shareFacts } from '@/lib/share-facts';
import { EntryWords, ListsLater } from '@/components/app/EntryWords';
import { PagePlace } from '@/components/app/PagePlace';
import { FRESH } from '@/lib/fresh';
import AppHomePage, { generateMetadata as homeMeta } from '../../page';
import BuildersPage, { generateMetadata as buildersMeta } from '../../credits/page';
import AppPage, { generateMetadata as appPageMeta } from '../page';

// A shared Block or entry: /g/fortunes-weave/items/paradise-fish. It shows the Page with
// that entry open (or that Block in view), and gives Discord and other apps a proper
// preview: a title, a short summary, the Page's color, and a picture (src/app/og/…/route.tsx).

// Drawn for each visit and never saved (Build 74): with no generateStaticParams, Next keeps only the frame around it. Kept ready-made, a crawl
// of one game's entries wrote about a third of what Vercel allows in a month (docs/database-use.md, "Pages Vercel saves"). What it reads
// is still the shared, kept copy, so a visit asks the database nothing new.

async function find(params: PageProps<'/g/[game]/[page]/[item]'>['params']) {
  const { game: gameId, page: pageId, item } = await params;
  const game = await findGame(gameId);
  const page = (await getApp(gameId)).find((p) => p.id === pageId);
  const hit = page ? resolveItem(page, item) : null;
  return { game, page, hit };
}

export async function generateMetadata({ params, searchParams }: PageProps<'/g/[game]/[page]/[item]'>): Promise<Metadata> {
  const { game: gameId, page: pageId, item } = await params;
  if (item === FRESH) {
    if (pageId === 'credits') return buildersMeta({ params, searchParams });
    return pageId === FRESH ? withCard(await homeMeta({ params, searchParams }), pageCard('g', gameId, 'app').url)
      : withCard(await appPageMeta({ params, searchParams }), pageCard('g', gameId, 'page', pageId).url);
  }
  // Everything the preview says comes from one place (src/lib/share-card.ts), shared with the card
  // picture and Discord's embed: spoiler-safe, dated, and under Discord's length limit.
  const info = await getShareInfo(gameId, pageId, item);
  if (!info) return { title: 'Not found' };
  return pageMeta({
    title: info.title, line: info.description, article: true, game: info.game, color: info.color,
    // One address, without the "?v=" a share adds; a Block's is its Page's.
    at: info.entry ? info.path : `/g/${info.game.id}/${info.page.id}`,
    // The card picture carries the content version, so a share after an edit gets a fresh picture.
    picture: { url: cardPath(info, item) },
    // Discord's component embed (docs/blocks/discord.md); the tags stay as the fallback.
    embed: withVersion(`/og/${gameId}/${pageId}/${encodeURIComponent(item)}/embed`, info.version),
  });
}

/**
 * A link to a step of a walkthrough ("&step=k3f9ab"): the step is put under the top bar as soon as it's drawn, before the page's
 * scripts have arrived. Then the walkthrough takes over (Walkthrough.tsx). The words never change; the step is checked first.
 */
const TO_STEP = `(function(){var s=new URLSearchParams(location.search).get('step'),n=0;if(!/^[a-z0-9]{6}$/.test(s||''))return;(function go(){var e=document.querySelector('[data-spot="'+s+'"]'),b=document.querySelector('.top-bar');if(e&&e.offsetParent)scrollBy({top:e.getBoundingClientRect().top-(b?b.offsetHeight:0)-56,behavior:'instant'});else if(n++<200)requestAnimationFrame(go)})()})()`;

export default function SharedItem({ params, searchParams }: PageProps<'/g/[game]/[page]/[item]'>) {
  return (
    <Suspense fallback={<PagePlace />}>
      <Loaded params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Loaded({ params, searchParams }: Pick<PageProps<'/g/[game]/[page]/[item]'>, 'params' | 'searchParams'>) {
  // For this visit only: without it Next sends the page's data a second time, for the browser to keep.
  await connection();
  // The game's home, its Builders page or a Page, which the site wasn't built with (src/lib/fresh.ts).
  const { page: at, item: part } = await params;
  if (part === FRESH) return at === FRESH ? <AppHomePage params={params} searchParams={searchParams} /> : at === 'credits' ? <BuildersPage params={params} searchParams={searchParams} /> : <AppPage params={params} searchParams={searchParams} />;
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
  // A guide is sent with its words in the page, so it's there to read before the scripts are (Build 59).
  const guide = hit.entry && hit.block.type === 'guide';
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  const pages = await getApp(game.id);
  const linked = blockLinks(pages, page, (p, b, e) => sharePath(game.id, p, b, e));
  // Timelines show every entry in place; the others open it (Characters: on the card; Guides:
  // the one guide, in place of the list).
  const panel = hit.block.type === 'collection' || hit.block.type === 'checklist' || hit.block.type === 'characters' || hit.block.type === 'items' || hit.block.type === 'classes' || hit.block.type === 'guide';
  const view = (
    <PageView game={{ id: game.id, shortTitle: game.shortTitle, title: game.title, routes, routeQuestion: game.paths?.question }} page={page} parties={partyPlaces(game.id, pages)} mentions={withLinkMentions(mapMentions(game.id, pages, page), linked, page)} kin={classKin(game.id, pages, page)} blockLinks={linked}
      sheetBlocks={page.blocks.some(isSheets) ? sheetBlocks(pages) : undefined}
      sheetsHome={sheetsHome(pages)}
      openOnLoad={hit.entry && panel ? `${hit.block.id}.${hit.entry.id}` : undefined}
      scrollTo={!hit.entry ? hit.block.id : panel ? undefined : `${hit.block.id}-${hit.entry.id}`} />
  );
  if (!guide) {
    return (
      <>
        {hit.entry && <EntryWords name={hit.entry.spoiler ? `Spoiler: ${page.title}` : hit.entry.name} facts={shareFacts(hit.block, hit.entry, Object.fromEntries(routes.map((r) => [r.key, r.label])))} />}
        <ListsLater place={<PagePlace page={page} />}>{view}</ListsLater>
      </>
    );
  }
  return (
    <>
    {view}
    <script dangerouslySetInnerHTML={{ __html: TO_STEP }} />
    </>
  );
}
