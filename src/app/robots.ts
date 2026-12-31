import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// What a crawler is asked to leave alone (Build 74, docs/games.md, "Found by search"): what isn't for reading. A game not launched yet
// isn't listed here: its pages say "noindex" themselves, and a crawler has to open one to read that.
const NOT_PAGES = ['/api/', '/og/', '/embed/', '/g/*/workshop', '/staff', '/lab/', '/signin', '/auth/', '/me$', '/inbox$', '/offline$', '/home/'];

/** The apps that open a link someone pasted, to draw its card. The picture is under /og, and some of them (X's) do as this file says. */
const PREVIEWS = ['Twitterbot', 'facebookexternalhit', 'Discordbot', 'Slackbot', 'LinkedInBot', 'WhatsApp', 'TelegramBot', 'redditbot'];

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: NOT_PAGES }, { userAgent: PREVIEWS, allow: '/' }], sitemap: `${SITE_URL}/sitemap.xml` };
}
