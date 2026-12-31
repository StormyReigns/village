import type { MetadataRoute } from 'next';
import { cacheLife } from 'next/cache';
import { listed } from '@/data/games';
import { sharePath } from '@/data/pages/links';
import { getApp } from '@/lib/app-data';
import { getGames } from '@/lib/games-data';
import { newest } from '@/lib/share-version';
import { SITE_URL } from '@/lib/site';

// What should be found by searching (Build 74, docs/games.md, "Found by search"): the front page, the forums, and each launched game's
// home, Pages, guides, forum and Builders. Not every entry: each is on its Page as a link, and a page is saved (and counted) the first
// time it's opened, so a list of them all would have crawlers save thousands (docs/database-use.md).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache';
  // getApp and getGames mark it with their own tags, so an edit that's published refreshes it.
  cacheLife('days');
  const games = listed(await getGames());
  const of = await Promise.all(games.map(async (g) => {
    const pages = await getApp(g.id);
    return [
      { url: `/g/${g.id}` },
      ...pages.map((p) => ({ url: `/g/${g.id}/${p.id}`, at: newest(p.blocks.flatMap((b) => b.entries.map((e) => e.ref?.at))) })),
      ...pages.flatMap((p) => p.blocks.filter((b) => b.type === 'guide').flatMap((b) => b.entries.filter((e) => !e.header && !e.spoiler).map((e) => ({ url: sharePath(g.id, p, b, e), at: e.ref?.at ?? null })))),
      { url: `/g/${g.id}/forum` }, { url: `/g/${g.id}/credits` },
    ];
  }));
  const all: { url: string; at?: string | null }[] = [...['/', '/forums', '/forum', '/talk', '/builders', '/start'].map((url) => ({ url })), ...of.flat()];
  return all.map(({ url, at }) => ({ url: SITE_URL + url, ...(at ? { lastModified: at } : {}) }));
}
