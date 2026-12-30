// Pictures and videos anywhere in a post (Build 65, docs/forums.md, "Media anywhere in a post"). A message's words stay
// plain text; where a picture or a video sits among them is a small code on a line of its own, like "#" and "@" (refs.ts):
//   <pic:2>              the message's second picture (its `attachments`, counted from 1)
//   <yt:dQw4w9WgXcQ>     a YouTube video the village has saved (docs/blocks/videos.md), <yt:…:90> from 1:30
// So nothing changed in the database, and a message without these codes is drawn exactly as before: its pictures under
// its words. A message whose pictures all come after its last word is sent that old way too, without codes.
import { watchUrl } from './videos.ts';

export interface PostVideo { id: string; start: number }
/** A message in the order it reads: words, a picture (which of its attachments, from 0) or a video. */
export type MediaBlock = { text: string } | { picture: number } | { video: PostVideo };

const TOKEN = /<pic:([1-9]\d?)>|<yt:([A-Za-z0-9_-]{11})(?::(\d{1,6}))?>/;
const all = () => new RegExp(TOKEN.source, 'g');

export const pictureToken = (at: number) => `<pic:${at + 1}>`;
export const videoToken = (v: PostVideo) => `<yt:${v.id}${v.start > 0 ? `:${v.start}` : ''}>`;

/** Whether anything is placed among the words. */
export const hasMedia = (body: string) => TOKEN.test(body);

/** The message in the order it reads. The line break a code stands between isn't words. */
export function splitMedia(body: string): MediaBlock[] {
  const blocks: MediaBlock[] = [];
  let at = 0, after = false;
  const words = (to: number, before: boolean) => {
    let text = body.slice(at, to);
    if (after) text = text.replace(/^[ \t]*\n/, '');
    if (before) text = text.replace(/\n[ \t]*$/, '');
    if (text.trim()) blocks.push({ text });
  };
  for (const m of body.matchAll(all())) {
    words(m.index, true);
    blocks.push(m[1] ? { picture: Number(m[1]) - 1 } : { video: { id: m[2], start: Number(m[3] ?? 0) } });
    at = m.index + m[0].length;
    after = true;
  }
  words(body.length, false);
  return blocks;
}

/** The words alone: no pictures, and no videos either (what a card under the message is worked out from). */
export const dropMedia = (body: string) => (hasMedia(body) ? body.replace(new RegExp(`(?:${TOKEN.source})[ \\t]*\\n?`, 'g'), '') : body);

/** The message as plain text: a picture leaves nothing, a video its address on YouTube. */
export function plainMedia(body: string): string {
  if (!hasMedia(body)) return body;
  return body.replace(/<pic:[1-9]\d?>[ \t]*\n?/g, '').replace(all(), (_, _p, id: string, start?: string) => watchUrl(id, Number(start ?? 0)));
}

/** What's being written: words, a picture by its place among the pictures, or a video. */
export type Draft = { text: string } | { picture: number } | { video: PostVideo };

/**
 * The words to send for a message written as `parts`, and its pictures in the order they'll be attached (each by the
 * number its part gave). Pictures that all come after the last word, and after any video, go the old way: attached, with
 * no code, so a quick "look at this" reads as it always has. One picture with something under it, and every picture is
 * placed.
 * `fixed`: a sent message being changed, whose pictures keep the numbers they have (they're already attached, in that
 * order), so one moved out of that order is placed too.
 */
export function buildBody(parts: Draft[], fixed = false): { body: string; pictures: number[] } {
  const kept = parts.filter((p) => !('text' in p) || p.text.trim());
  const pictures = kept.flatMap((p) => ('picture' in p ? [p.picture] : []));
  let last = kept.length;
  while (last > 0 && 'picture' in kept[last - 1]) last--;
  const placed = kept.slice(0, last).some((p) => 'picture' in p) || (fixed && pictures.some((n, i) => i > 0 && n < pictures[i - 1]));
  const lines = kept.flatMap((p) => {
    if ('text' in p) return [p.text.replace(/^\s*\n|\n\s*$/g, '')];
    if ('video' in p) return [videoToken(p.video)];
    return placed ? [pictureToken(fixed ? p.picture : pictures.indexOf(p.picture))] : [];
  });
  return { body: lines.join('\n').trim(), pictures };
}

// In the box ------------------------------------------------------------------------------------------------------------

/** A message being written: runs of words with something placed between each two (`texts` is always one longer than
 *  `media`, and a run may be empty). */
export interface Placed<M> { texts: string[]; media: M[] }

const linesOf = (text: string) => text.split('\n');

/** Puts `item` in run `seg`, above its line `line` (0: above the run; its number of lines: under it). */
export function placeMedia<M>(d: Placed<M>, seg: number, line: number, item: M): Placed<M> {
  const lines = linesOf(d.texts[seg] ?? '');
  return {
    texts: [...d.texts.slice(0, seg), lines.slice(0, line).join('\n'), lines.slice(line).join('\n'), ...d.texts.slice(seg + 1)],
    media: [...d.media.slice(0, seg), item, ...d.media.slice(seg)],
  };
}

/** Takes one out: the words above and under it become one run. */
export function takeMedia<M>(d: Placed<M>, at: number): Placed<M> {
  const joined = [d.texts[at], d.texts[at + 1]].filter((t) => t !== '').join('\n');
  return { texts: [...d.texts.slice(0, at), joined, ...d.texts.slice(at + 2)], media: d.media.filter((_, i) => i !== at) };
}

/** Every place something can be put: above each line of each run, and under its last. An empty run is one place. */
export function slotsOf(texts: string[]): [seg: number, line: number][] {
  return texts.flatMap((t, i) => (t === '' ? [[i, 0] as [number, number]] : Array.from({ length: linesOf(t).length + 1 }, (_, b) => [i, b] as [number, number])));
}

/** Whether a place is where `from` already is: right above it or right under it. */
export function sameSpot(texts: string[], from: number, seg: number, line: number): boolean {
  return (seg === from && (texts[from] === '' || line === linesOf(texts[from]).length)) || (seg === from + 1 && (texts[seg] === '' || line === 0));
}

/** Moves one to another place. */
export function moveMedia<M>(d: Placed<M>, from: number, seg: number, line: number): Placed<M> {
  if (sameSpot(d.texts, from, seg, line)) return d;
  return takeMedia(placeMedia(d, seg, line, d.media[from]), seg <= from ? from + 1 : from);
}

/** One place up or down (the keyboard's way to move it). */
export function stepMedia<M>(d: Placed<M>, from: number, dir: -1 | 1): Placed<M> {
  const slots = slotsOf(d.texts), here = slots.flatMap(([s, b], i) => (sameSpot(d.texts, from, s, b) ? [i] : []));
  const to = dir < 0 ? slots[Math.min(...here) - 1] : slots[Math.max(...here) + 1];
  return to ? moveMedia(d, from, to[0], to[1]) : d;
}
