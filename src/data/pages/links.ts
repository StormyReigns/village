import type { Block, Entry, Page } from './types';
import type { TextName } from '../../lib/text-names';

// Clean, shareable addresses for a Block or an entry:
//   /g/fortunes-weave/items/items           the Items Block
//   /g/fortunes-weave/items/paradise-fish   an entry
// An entry uses its own name, unless another Block on the Page has the same one (or a
// Block is called that), then it's "block.entry" so the address stays unambiguous.

export function itemParam(page: Page, block: Block, entry?: Entry): string {
  if (!entry) return block.id;
  const clash = page.blocks.some((b) => b.id === entry.id || (b.id !== block.id && b.entries.some((e) => e.id === entry.id)));
  return clash ? `${block.id}.${entry.id}` : entry.id;
}

export function sharePath(gameId: string, page: Page, block: Block, entry?: Entry) {
  return `/g/${gameId}/${page.id}/${itemParam(page, block, entry)}`;
}

/** Every entry's sharePath on a Page, by "block.entry". One pass over the ids: asking sharePath for each compares every entry with every other. */
export function sharePaths(gameId: string, page: Page): Map<string, string> {
  const uses = new Map<string, number>();
  for (const b of page.blocks) uses.set(b.id, 1);
  for (const b of page.blocks) for (const id of new Set(b.entries.map((e) => e.id))) uses.set(id, (uses.get(id) ?? 0) + 1);
  return new Map(page.blocks.flatMap((b) => b.entries.map((e) => [`${b.id}.${e.id}`, `/g/${gameId}/${page.id}/${uses.get(e.id)! > 1 ? `${b.id}.` : ''}${e.id}`] as const)));
}

/** What a share address points at: a Block, or an entry inside one. */
export function resolveItem(page: Page, item: string): { block: Block; entry?: Entry } | null {
  const decoded = decodeURIComponent(item);
  const [b, e] = decoded.includes('.') ? decoded.split('.') : [null, decoded];
  if (b) {
    const block = page.blocks.find((x) => x.id === b);
    const entry = block?.entries.find((x) => x.id === e);
    return block && entry ? { block, entry } : null;
  }
  const block = page.blocks.find((x) => x.id === decoded);
  if (block) return { block };
  for (const x of page.blocks) {
    const entry = x.entries.find((y) => y.id === decoded);
    if (entry) return { block: x, entry };
  }
  return null;
}

/** A shared Block or entry on whichever Page it is on now, for links made before it moved. */
export function findItem(pages: Page[], item: string): { page: Page; block: Block; entry?: Entry } | null {
  for (const page of pages) {
    const hit = resolveItem(page, item);
    if (hit) return { page, ...hit };
  }
  return null;
}

/**
 * Where an old Page address leads now: the Page holding the Block an "?e=block.entry" link
 * opens, else the Page it was renamed to (a game's movedPages). Null when it leads nowhere.
 */
export function movedPagePath(gameId: string, pages: Page[], moved: Record<string, string> | undefined, pageId: string, query: Record<string, string | string[] | undefined>): string | null {
  const e = typeof query.e === "string" ? query.e : undefined;
  const byEntry = e?.includes(".") ? pages.find((p) => p.blocks.some((b) => b.id === e.split(".")[0])) : undefined;
  const to = byEntry ?? pages.find((p) => p.id === moved?.[pageId]);
  if (!to || to.id === pageId) return null;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, x);
  return `/g/${gameId}/${to.id}${qs.size ? `?${qs}` : ""}`;
}

export const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

// An entry's share answer (what a link shows without a visit) lives in src/lib/share-facts.ts.

/** Every entry a player can see, as a name and a link, for linking names inside entry text. */
export function entryLinks(gameId: string, pages: Page[]) {
  const all = pages.flatMap((p) => p.blocks.flatMap((b) => b.entries.filter((e) => !e.spoiler).map((e) => ({ p, b, e }))));
  const count = new Map<string, number>();
  for (const { e } of all) count.set(e.name.toLowerCase(), (count.get(e.name.toLowerCase()) ?? 0) + 1);
  // A name two cards share also says where each is, so "Red tall grass habitat" finds the right one (src/lib/text-names.ts).
  const at = new Map(pages.map((p) => [p, sharePaths(gameId, p)]));
  return all.map(({ p, b, e }): TextName => ({
    name: e.name, href: at.get(p)!.get(`${b.id}.${e.id}`)!,
    ...((count.get(e.name.toLowerCase()) ?? 0) > 1 ? { in: [...new Set([b.title, p.title])] } : {}),
  }));
}

export interface Mention { name: string; where: string; href: string }

/**
 * For map Blocks on this Page: the other entries that mention a region or place by name
 * (an item "in Saveilon", a unit recruited "at Dagsion"), keyed by the lowercase name.
 * This is "What's here" when a player opens a region or a place. Spoilers stay out.
 */
export function mapMentions(gameId: string, pages: Page[], page: Page): Record<string, Mention[]> {
  const names = new Set<string>();
  for (const b of page.blocks) {
    if (b.look !== 'map') continue;
    const by = b.filters?.[0];
    for (const e of b.entries) { names.add(e.name); if (by && e.categories[by]) names.add(e.categories[by]); }
  }
  if (!names.size) return {};
  const all = pages.flatMap((p) => p.blocks.flatMap((b) => b.entries.filter((e) => !e.spoiler).map((e) => ({ p, b, e }))));
  const text = (e: Entry) => [e.description, ...e.sections.map((s) => s.text), ...Object.values(e.perRoute ?? {}).flat().map((s) => s.text)].join(' ');
  const out: Record<string, Mention[]> = {};
  for (const n of names) {
    if (n.length < 4) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu');
    const hits = all.filter(({ e }) => e.name !== n && re.test(text(e)));
    if (hits.length) {
      out[n.toLowerCase()] = hits.slice(0, 12).map(({ p, b, e }) => ({
        name: e.name, where: p.title === b.title ? p.title : `${p.title} · ${b.title}`, href: sharePath(gameId, p, b, e),
      }));
    }
  }
  return out;
}
