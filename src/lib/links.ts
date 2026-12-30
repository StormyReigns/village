// Web links in chat messages (docs/chat.md): every address becomes a real link, a YouTube
// video gets a picture card, and a link to an entry on Village itself turns into that entry's
// card, the same as picking it with "#".

import { isStepId } from './guides.ts';

export type LinkPart = { text: string } | { url: string };

// An address runs until a space or a bracket-ish character; trailing punctuation is left out,
// so "see https://x.com/a." links "https://x.com/a".
const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const TRAILING = /[.,!?;:)\]}'"]+$/;

/** A piece of text with its web addresses picked out. */
export function findLinks(text: string): LinkPart[] {
  const parts: LinkPart[] = [];
  let at = 0;
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0].replace(TRAILING, '');
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ url });
    at = m.index + url.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

export const linksIn = (text: string) => findLinks(text).flatMap((p) => ('url' in p ? [p.url] : []));

/** The video in a YouTube address, and where it starts (in seconds), or null. */
export function youTube(url: string): { id: string; start?: number } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else {
      const m = /^\/(shorts|embed|live)\/([^/]+)/.exec(u.pathname);
      if (m) id = m[2];
    }
  }
  if (!id || !/^[\w-]{6,20}$/.test(id)) return null;
  const t = u.searchParams.get('t') ?? u.searchParams.get('start');
  const start = t ? seconds(t) : undefined;
  return start ? { id, start } : { id };
}

/** "95", "95s", "1m35s" or "1h2m3s" in seconds. */
function seconds(t: string) {
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : undefined;
}

/** Addresses under a game that aren't Pages of its app (RESERVED_PAGE_KEYS in block-types.ts, and the forum). */
const NOT_PAGES = ['workshop', 'forum', 'forums', 'plans', 'tiers', 'credits', 'my-map', 'sheets', 'opengraph-image'];

/** What a Village address points at: a game's Page and the item on it (an entry, "block.entry", or a Block). */
export interface VillagePath { game: string; page: string; item: string;
  /** From "#...": a Block, or "block-entry" as guides and timelines open, or nothing of ours at all. */
  hash?: boolean;
  /** A step or section of a walkthrough (docs/blocks/guides.md, "Walkthroughs"). */
  step?: string }

/**
 * A link to an entry or Block on Village itself (one of `hosts`), however it was copied: its share address
 * (/g/fortunes-weave/units-and-classes/eshmel, src/data/pages/links.ts), the address an open card has (?e=units.eshmel),
 * or a Block's place on its Page (#units).
 */
export function villagePath(url: string, hosts: string[]): VillagePath | null {
  const u = own(url, hosts);
  const m = u && /^\/g\/([a-z0-9-]+)\/([a-z0-9-]+)(?:\/([^/?#]+))?\/?$/.exec(u.pathname);
  if (!m || NOT_PAGES.includes(m[2])) return null;
  const step = u.searchParams.get('step'), at = { game: m[1], page: m[2], ...(isStepId(step) && { step }) };
  if (m[3]) return { ...at, item: decoded(m[3]) };
  const e = u.searchParams.get('e');
  if (e) return { ...at, item: e };
  return u.hash.length > 1 ? { ...at, item: decoded(u.hash.slice(1)), hash: true } : null;
}

function own(url: string, hosts: string[]): URL | null {
  try { const u = new URL(url); return hosts.includes(u.host) ? u : null; } catch { return null; }
}
const decoded = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/**
 * The address of one chat message in a game: its number alone, so it holds wherever the message's chat lives (a new
 * entry's chat moves to its card once published). The forum finds the chat and opens it at the message.
 */
export const messagePath = (game: string, id: number) => `/g/${game}/forum?msg=${id}`;

/**
 * The message a Village address points at, or null: in a game's forum or its Workshop, the site forum or Village talk
 * (`game` null). A forum post's own address is its first message.
 */
export function messageLink(url: string, hosts: string[]): { game: string | null; id: number } | null {
  const u = own(url, hosts);
  const m = u && (/^\/g\/([a-z0-9-]+)\/(?:workshop|forum)\/?$/.exec(u.pathname) ?? /^\/(?:forum|talk)\/?$/.exec(u.pathname));
  if (!m) return null;
  const id = Number(u.searchParams.get('msg') ?? /^post:(\d+)$/.exec(u.searchParams.get('chat') ?? '')?.[1]);
  return Number.isInteger(id) && id > 0 ? { game: m[1] ?? null, id } : null;
}

/** The chat a Village address points at (an entry's, a Block's or an update's, in its game's forum), or null. */
export function chatLink(url: string, hosts: string[]): { game: string; key: string } | null {
  const u = own(url, hosts);
  const m = u && /^\/g\/([a-z0-9-]+)\/forum\/?$/.exec(u.pathname);
  const key = u?.searchParams.get('chat') ?? '';
  return m && !u.searchParams.get('msg') && /^(card|draft|block|entry):./.test(key) ? { game: m[1], key } : null;
}

/** The shared map a Village address points at (docs/blocks/world.md, "My map"), or null. */
export function mapLink(url: string, hosts: string[]): { game: string; key: string } | null {
  const u = own(url, hosts);
  const m = u && /^\/g\/([a-z0-9-]+)\/my-map\/([0-9a-f-]{36})\/?$/.exec(u.pathname);
  return m ? { game: m[1], key: `map:${m[2]}` } : null;
}

/** The shared sheet a Village address points at (docs/blocks/planner.md, "Sheets"), or null. */
export function sheetLink(url: string, hosts: string[]): { game: string; key: string } | null {
  const u = own(url, hosts);
  const m = u && /^\/g\/([a-z0-9-]+)\/sheets\/([0-9a-f-]{36})\/?$/.exec(u.pathname);
  return m ? { game: m[1], key: `sheet:${m[2]}` } : null;
}

/** Words with Village's own addresses taken out, for a one-line preview (they show as cards in the message itself). */
export const withoutOwnLinks = (text: string, hosts: string[]) =>
  findLinks(text).map((p) => ('text' in p ? p.text : own(p.url, hosts) ? '' : p.url)).join('').trim();

/** Where Village lives: the site itself, wherever this copy runs. */
export const VILLAGE_HOSTS = ['village-tawny-beta.vercel.app'];
export const ownHosts = () => [...VILLAGE_HOSTS, ...(typeof window === 'undefined' ? [] : [window.location.host])];
