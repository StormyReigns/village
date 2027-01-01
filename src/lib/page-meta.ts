import type { Metadata } from 'next';
import type { Game } from '@/data/games';
import { discordEmbedIcons } from './site.ts';

// What a page says about itself to whoever isn't looking at it: the browser's tab, a search engine, and an app a link is pasted in
// (docs/forums.md, "What a pasted link says"; Build 74). Every page's title, line, picture and address are made here and nowhere else
// (src/lib/page-meta.test.ts looks): Next replaces a page's whole `openGraph` with the page's own, so a page that wrote only half of it lost
// the site's picture without anyone noticing.

export interface PageSays {
  /** The tab's title, without "Village". */
  title: string;
  /** The title on a pasted link, where it says more than the tab's. */
  shared?: string;
  /** One line: what it is. */
  line: string;
  /** Its one address, however it was reached. */
  at?: string;
  /** Its picture. Left out where the page has an opengraph-image file beside it. */
  picture?: { url: string; alt?: string };
  /** The game it belongs to: one still being built is kept out of search engines, every page of it (docs/games.md). */
  game?: Pick<Game, 'status'> | null;
  /** Never in a search engine: it's for whoever has the link. */
  unlisted?: boolean;
  /** An article: one thing someone made or wrote. */
  article?: boolean;
  /** The edge of the preview in Discord. */
  color?: string;
  /** Where Discord's own card for it is (docs/blocks/discord.md). */
  embed?: string;
}

export const CARD = { width: 1200, height: 630 } as const;

export function pageMeta({ title, shared = title, line, at, picture, game, unlisted, article, color, embed }: PageSays): Metadata {
  const images = picture && [{ url: picture.url, ...CARD, alt: picture.alt ?? `A Village card for ${shared}`, type: 'image/png' }];
  return {
    title,
    description: line,
    ...(at ? { alternates: { canonical: at } } : {}),
    openGraph: { title: shared, description: line, siteName: 'Village', type: article ? 'article' : 'website', ...(at ? { url: at } : {}), ...(images ? { images } : {}) },
    twitter: { card: 'summary_large_image', title: shared, description: line, ...(images ? { images } : {}) },
    ...(unlisted || game?.status === 'building' ? { robots: { index: false, follow: false } } : {}),
    // In the page's own head, not the viewport, so the page can still be made ahead of time.
    ...(color ? { other: { 'theme-color': color } } : {}),
    ...(embed ? { icons: discordEmbedIcons(embed) } : {}),
  };
}

/** The same words with a picture at its own address, for a page drawn away from the opengraph-image file beside it (src/lib/fresh.ts). */
export const withCard = (meta: Metadata, url: string): Metadata => {
  const images = [{ url, ...CARD, alt: 'A Village card', type: 'image/png' }];
  return meta.openGraph ? { ...meta, openGraph: { ...meta.openGraph, images }, twitter: { ...meta.twitter, images } } : meta;
};

/** A page nobody pastes and no search engine should have: signing in, your own profile, the staff room, the samples. */
export const privateMeta = (title: string): Metadata => ({ title, robots: { index: false, follow: false } });
