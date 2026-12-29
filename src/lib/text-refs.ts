// "#" links inside a guide's text (Build 59, docs/blocks/guides.md, "Walkthroughs"). A chat message keeps only the code of what it
// points at, since a chat always looks it up. A guide's words are also read where nothing is looked up (search, share pictures,
// what changes), so its mark keeps the name it had beside the code:
//   [[Water Temple, step 3|card:1b2c…~k3f9ab]]
// The app shows the name as it is now. The code is a chat's (src/lib/threads.ts), with "~" and the step's id for a step.

const MARK = /\[\[([^[\]|\n]{1,200})\|((?:card|entry|block):[^\s[\]|]{1,200})\]\]/g;

export interface TextRef { label: string; key: string }
export type TextPart = { text: string } | { ref: TextRef };

export const refMark = (r: TextRef) => `[[${r.label.replace(/[\s[\]|]+/g, ' ').trim().slice(0, 200)}|${r.key}]]`;

/** Text with its links picked out, in order. */
export function splitTextRefs(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const m of text.matchAll(MARK)) {
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ ref: { label: m[1], key: m[2] } });
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}
export const textRefsIn = (text: string): TextRef[] => (text.includes('[[') ? splitTextRefs(text).flatMap((p) => ('ref' in p ? [p.ref] : [])) : []);

/** The same as plain words: each link by its name. */
export const plainTextRefs = (text: string) => (text.includes('[[') ? text.replace(MARK, '$1') : text);

/** A key's thing and, for a step, the step: "card:1b2c…~k3f9ab". */
export function splitStep(key: string): { key: string; step?: string } {
  const at = key.indexOf('~');
  return at < 0 ? { key } : { key: key.slice(0, at), step: key.slice(at + 1) };
}

export interface Picked extends TextRef { /** As it reads in the box, after the "#". */ label: string }
/** Text as it's written in an editor's box: each link as "#Name" (`nameOf`: what it's called now), and what those stand for. */
export function toBox(text: string, nameOf: (key: string) => string | null = () => null): { text: string; picked: Picked[] } {
  const picked: Picked[] = [];
  const shown = splitTextRefs(text).map((p) => {
    if ('text' in p) return p.text;
    const label = nameOf(p.ref.key) ?? p.ref.label, had = picked.find((x) => x.label === label);
    // Two things by one name: the second keeps its mark, so it can't turn into the first.
    if (had && had.key !== p.ref.key) return refMark(p.ref);
    if (!had) picked.push({ label, key: p.ref.key });
    return `#${label}`;
  }).join('');
  return { text: shown, picked };
}
/** And back. A longer name first, so "#Water Temple, step 12" isn't read as step 1. */
export function fromBox(shown: string, picked: Picked[]): string {
  let out = shown;
  for (const p of [...picked].sort((a, b) => b.label.length - a.label.length)) {
    const name = p.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`#${name}(?![\\p{L}\\p{N}])`, 'gu'), () => refMark(p));
  }
  return out;
}
