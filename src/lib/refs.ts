// "#" references and "@" mentions in chat messages (docs/chat.md). Typing #esh and picking
// Eshmel puts a small code in the message that names his thread by its key, never his name,
// so a rename doesn't break it; the game is part of the code, so it works from Town Hall too:
//   <#fortunes-weave:card:1b2c…>
// A player's own map (docs/blocks/world.md, "My map") or sheet (docs/blocks/planner.md, "Sheets"), once shared, goes the
// same way: <#pokopia:map:5f3a…> <#pokopia:sheet:5f3a…>
// Typing @an and picking Ana does the same for a person, by their account id:
//   <@5f3a…>
// Tagging the mods is a code of its own (src/lib/mod-tags.ts), a game's or the whole village's:
//   <@mods:ocarina-of-time>  <@archmods>
// The message shows them as #Eshmel (opens his thread), @Ana and @oot-mods.

import { plainMedia } from './post-media.ts';

export interface Ref { game: string; key: string }
export type Part = { text: string } | { ref: Ref } | { mention: string } | { mods: string | null };

const TOKEN = /<#([a-z0-9-]+):((?:card|draft|block|entry|map|sheet):[^>\s]+)>|<@([0-9a-f-]{36})>|<@(archmods|mods:[a-z0-9-]{1,64})>/g;

export const refToken = (r: Ref) => `<#${r.game}:${r.key}>`;
export const mentionToken = (id: string) => `<@${id}>`;
/** A game's mods, or the ArchMods (null). */
export const modToken = (game: string | null) => (game ? `<@mods:${game}>` : '<@archmods>');

/** A message's text with its references and mentions picked out, in order. Where a picture or a video is placed isn't words
 *  (post-media.ts): whoever draws those takes them out first, and here a video reads as its address. */
export function splitRefs(whole: string): Part[] {
  const body = plainMedia(whole);
  const parts: Part[] = [];
  let at = 0;
  for (const m of body.matchAll(TOKEN)) {
    if (m.index > at) parts.push({ text: body.slice(at, m.index) });
    parts.push(m[4] ? { mods: m[4] === 'archmods' ? null : m[4].slice(5) } : m[3] ? { mention: m[3] } : { ref: { game: m[1], key: m[2] } });
    at = m.index + m[0].length;
  }
  if (at < body.length) parts.push({ text: body.slice(at) });
  return parts;
}

export const refsIn = (body: string): Ref[] => splitRefs(body).flatMap((p) => ('ref' in p ? [p.ref] : []));
export const mentionsIn = (body: string): string[] => splitRefs(body).flatMap((p) => ('mention' in p ? [p.mention] : []));
/** The groups of mods it tags: games, and null for the ArchMods. */
export const modsIn = (body: string): (string | null)[] => splitRefs(body).flatMap((p) => ('mods' in p ? [p.mods] : []));

/** The message as plain words, each reference written as #Name and each mention as @Name. */
export const plainRefs = (body: string, label: (r: Ref) => string, person: (id: string) => string = () => 'someone') =>
  splitRefs(body).map((p) => ('ref' in p ? `#${label(p.ref)}` : 'mention' in p ? `@${person(p.mention)}` : 'mods' in p ? (p.mods ? '@mods' : '@ArchMods') : p.text)).join('');

/**
 * The "#esh" or "@an" being typed just before the cursor, if any: which mark, where it starts, what follows. A "#" name
 * can have spaces ("#song of ti"); whoever shows the list closes it once nothing fits. `done`: names already picked,
 * which the words after them aren't part of.
 */
export function typedMark(text: string, caret: number, done: string[] = []): { mark: '#' | '@'; start: number; query: string } | null {
  const before = text.slice(0, caret);
  const m = /(^|\s)(@)([^\s#@<>]*)$/.exec(before) ?? /(^|\s)(#)((?:[^\s#@<>?!,;][^\n#@<>?!,;]{0,40})?)$/.exec(before);
  if (!m || (m[2] === '#' && done.some((name) => m[3].startsWith(name) && /^[^\p{L}\p{N}]/u.test(m[3].slice(name.length))))) return null;
  return { mark: m[2] as '#' | '@', start: m.index + m[1].length, query: m[3] };
}

/** The picked names still in the words being written, in the order they were picked. */
export function stillIn<P extends { label: string; mark: '#' | '@' }>(text: string, picked: P[]): P[] {
  let left = text;
  const there = new Set<P>();
  // The longer names first, as encodeRefs does: "#Beth (Ocarina)" isn't also a "#Beth".
  for (const p of [...picked].sort((a, b) => b.label.length - a.label.length)) {
    const without = left.split(p.mark + p.label).join('\n');
    if (without !== left) there.add(p);
    left = without;
  }
  return picked.filter((p) => there.has(p));
}

/** The words without one picked name (its chip was closed). */
export const dropPick = (text: string, p: { label: string; mark: '#' | '@' }) => text.split(`${p.mark}${p.label} `).join('').split(p.mark + p.label).join('');

/** Swaps the "#esh" being typed for "#Eshmel " (or "@an" for "@Ana ") and says where the cursor goes. */
export function insertPick(text: string, start: number, caret: number, label: string, mark: '#' | '@' = '#') {
  const put = `${mark}${label} `;
  return { text: text.slice(0, start) + put + text.slice(caret), caret: start + put.length };
}

/** A sent message's words back in the box, to edit: each code as its name again, and what those names stand for, so
 *  encodeRefs puts the codes back. One without a name here (null), or whose name another already has, stays a code. */
export function decodeRefs(body: string, label: (r: Ref) => string | null, person: (id: string) => string | null, mods: (game: string | null) => string | null = () => null) {
  const picked: { label: string; mark: '#' | '@'; token: string }[] = [];
  const text = splitRefs(body).map((p) => {
    if ('text' in p) return p.text;
    const mark = 'ref' in p ? '#' as const : '@' as const;
    const token = 'ref' in p ? refToken(p.ref) : 'mods' in p ? modToken(p.mods) : mentionToken(p.mention);
    const name = 'ref' in p ? label(p.ref) : 'mods' in p ? mods(p.mods) : person(p.mention);
    const had = picked.find((x) => x.mark === mark && x.label === name);
    if (!name || (had && had.token !== token)) return token;
    if (!had) picked.push({ label: name, mark, token });
    return mark + name;
  }).join('');
  return { text, picked };
}

/** On sending: each picked "#Eshmel" or "@Ana" still in the text becomes its code. */
export function encodeRefs(text: string, picked: { label: string; mark: '#' | '@'; token: string }[]) {
  let out = text;
  for (const p of [...picked].sort((a, b) => b.label.length - a.label.length)) {
    out = out.split(`${p.mark}${p.label}`).join(p.token);
  }
  return out;
}
