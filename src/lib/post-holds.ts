// What a post holds besides its words, for a list that shows the real thing and not its name (Build 90, docs/home.md, "What a post holds"):
// its poll, a picture, a video, or the card of something it points at, and the words that are left once that's drawn.
import { chatLink, findLinks, linksIn, mapLink, sheetLink, villagePath, youTube } from './links.ts';
import { dropMedia, splitMedia, type PostVideo } from './post-media.ts';
import { refsIn, refToken, splitRefs } from './refs.ts';
import { refKey, type ThingRef } from './things.ts';
import type { ThreadKey } from './threads.ts';

export type Hold =
  | { kind: 'poll' }
  /** `at`: which of its pictures. */
  | { kind: 'picture'; at: number }
  /** `url`: a plain link to YouTube in its words; without one, a video placed in the post. */
  | { kind: 'video'; video: PostVideo; url?: string }
  /** `chat`: the thing's chat was shared, not the thing. `said`: how it's written in the post. */
  | { kind: 'card'; ref: ThingRef; chat: boolean; said: string };

/** Everything a post holds, in the order it reads: what's drawn is the first. Its words' own # tags and links make a card each, and a plain
 *  YouTube link only without any, as in the chat (LinkedCard in Chat.tsx). */
export function holdsOf(m: { body: string; pictures: number; poll: boolean }, hosts: string[]): Hold[] {
  const placed = splitMedia(m.body).flatMap((b): Hold[] => ('video' in b ? [{ kind: 'video', video: b.video }] : 'picture' in b && b.picture < m.pictures ? [{ kind: 'picture', at: b.picture }] : []));
  const there = new Set(placed.flatMap((h) => (h.kind === 'picture' ? [h.at] : [])));
  const attached = Array.from({ length: m.pictures }, (_, at): Hold => ({ kind: 'picture', at })).filter((h) => h.kind === 'picture' && !there.has(h.at));
  const words = dropMedia(m.body), urls = splitRefs(words).flatMap((p) => ('text' in p ? linksIn(p.text) : [])), cards = new Map<string, Hold>();
  const card = (ref: ThingRef, chat: boolean, said: string) => { if (!cards.has(refKey(ref))) cards.set(refKey(ref), { kind: 'card', ref, chat, said }); };
  for (const r of refsIn(words)) card({ game: r.game, key: r.key as ThreadKey }, false, refToken(r));
  for (const url of urls) {
    const chat = chatLink(url, hosts), at = chat ?? mapLink(url, hosts) ?? sheetLink(url, hosts) ?? villagePath(url, hosts);
    if (at) card(at as ThingRef, Boolean(chat), url);
  }
  const videos = cards.size ? [] : urls.flatMap((url): Hold[] => { const v = youTube(url); return v ? [{ kind: 'video', video: { id: v.id, start: v.start ?? 0 }, url }] : []; });
  return [...(m.poll ? [{ kind: 'poll' } as const] : []), ...placed, ...attached, ...cards.values(), ...videos];
}

/** The same for a message in an entry's chat, which is on the front page for its poll or its picture: that's the one drawn. */
export const chatHolds = (holds: Hold[]): Hold[] => { const at = holds.findIndex((h) => h.kind === 'poll' || h.kind === 'picture'); return at < 0 ? [] : [holds[at], ...holds.filter((_, i) => i !== at)]; };

/** What the rest of it is called, when one thing is drawn and there's more: null when there isn't. Cards don't count: the words name them. */
export function restOf(holds: Hold[]): string | null {
  const shown = holds.slice(0, 1).concat(holds.slice(1).filter((h) => h.kind !== 'card'));
  if (shown.length < 2) return null;
  return shown.every((h) => h.kind === 'picture') ? `See all ${shown.length} pictures` : shown.every((h) => h.kind === 'video') ? `See all ${shown.length} videos` : 'See the rest';
}

/** A video's address isn't words. */
export const sayVideos = (text: string) => {
  const said = findLinks(text).map((p) => ('url' in p ? (youTube(p.url) ? 'a video' : p.url) : p.text)).join('');
  return said.startsWith('a video') ? `A${said.slice(1)}` : said;
};

/** The words left beside what's drawn: without its address, and without its # tag where that stood by itself ("He keeps missing. #Benditz"). In the
 *  middle of a sentence the name stays. */
export function wordsBeside(text: string, hold: Hold | undefined): string {
  const words = dropMedia(text), said = hold?.kind === 'card' ? hold.said : hold?.kind === 'video' ? hold.url : undefined;
  if (!said) return words.trim();
  if (!said.startsWith('<')) return words.split(said).join('').trim();
  return words.split('\n').map((line) => {
    const whole = line.trimEnd();
    if (!whole.endsWith(said)) return line;
    const before = whole.slice(0, -said.length).trimEnd();
    return !before || /[.!?…:)]$/.test(before) ? before : line;
  }).join('\n').trim();
}
