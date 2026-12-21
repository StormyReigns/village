// The game home's "Just built" shelf (docs/app-design.md, slice 1d): the entries that reached the app lately, from
// published Drafts, newest first, in batches by day. Kept apart from the component so it can be tested.

/** A published Draft, as the shelf reads it. */
export interface BuiltRow {
  id: string;
  action: string | null;
  block_key: string;
  decided_at: string | null;
  /** Null when the Draft made the card (a new entry); set when it changed one. */
  base_revision_id: number | null;
  card: { slug: string } | null;
  /** Who built it: the Draft's author (the database may hand a one-row join back as a list). */
  author?: Builder | Builder[] | null;
}
interface Builder { display_name?: string | null; username?: string | null }

/** Who built an entry, for its credit: the name they go by, and their profile address when they have one. */
export interface Credit { name: string; username?: string; /** Their profile id, where known: how their title is found. */ id?: string }

/** One entry on the shelf. `fresh`: the Draft made it (new), rather than changed it (updated). */
export interface BuiltItem { key: string; blockId: string; entryId: string; at: string; fresh: boolean; by: Credit; /** The published Draft. */ draft: string }

const creditOf = (a: BuiltRow['author']): Credit => {
  const p = Array.isArray(a) ? a[0] : a;
  return { name: p?.display_name || p?.username || 'a villager', ...(p?.username ? { username: p.username } : {}) };
};

/** The different people who built a batch, in shelf order. */
export function buildersOf(items: BuiltItem[]): Credit[] {
  const seen = new Map<string, Credit>();
  for (const i of items) if (!seen.has(i.by.name)) seen.set(i.by.name, i.by);
  return [...seen.values()];
}

/** A day's batch. */
export interface Drop { day: string; items: BuiltItem[] }

/**
 * The newest entries first, each once (its latest change), at most `max`, in batches by `dayOf` (the player's own
 * calendar day). Removals and changes that aren't an entry (a Page, a Block, a setup, the game's settings) are left
 * out, and so is anything `exists` doesn't find in the app now.
 */
export function shelfOf(rows: BuiltRow[], exists: (blockId: string, entryId: string) => boolean, dayOf: (iso: string) => string, max = 12): Drop[] {
  const seen = new Set<string>();
  const drops: Drop[] = [];
  const sorted = rows.filter((r) => r.decided_at).sort((a, b) => b.decided_at!.localeCompare(a.decided_at!));
  for (const r of sorted) {
    if ((r.action ?? 'edit') !== 'edit' || !r.card?.slug) continue;
    const key = `${r.block_key}.${r.card.slug}`;
    if (seen.has(key) || !exists(r.block_key, r.card.slug)) continue;
    seen.add(key);
    const item = { key, blockId: r.block_key, entryId: r.card.slug, at: r.decided_at!, fresh: r.base_revision_id == null, by: creditOf(r.author), draft: r.id };
    const day = dayOf(item.at);
    const last = drops[drops.length - 1];
    if (last?.day === day) last.items.push(item); else drops.push({ day, items: [item] });
    if (seen.size >= max) break;
  }
  return drops;
}

/** A batch in words, by Page: "7 updated in World · 2 new in Units". At most two Pages, then "and more". */
export function dropWords(items: BuiltItem[], pageOf: (blockId: string) => string | undefined): string {
  const groups = new Map<string, { fresh: number; updated: number }>();
  for (const i of items) {
    const page = pageOf(i.blockId);
    if (!page) continue;
    const g = groups.get(page) ?? { fresh: 0, updated: 0 };
    if (i.fresh) g.fresh++; else g.updated++;
    groups.set(page, g);
  }
  const parts = [...groups].flatMap(([page, g]) => [
    ...(g.fresh ? [`${g.fresh} new in ${page}`] : []),
    ...(g.updated ? [`${g.updated} updated in ${page}`] : []),
  ]);
  return parts.length > 2 ? `${parts.slice(0, 2).join(' · ')} and more` : parts.join(' · ');
}

/** How many came after the player last looked (`seen`, an ISO time), or 0 on a first visit (nothing to compare). */
export function newSince(drops: Drop[], seen: string | null): Set<string> {
  if (!seen) return new Set();
  return new Set(drops.flatMap((d) => d.items).filter((i) => i.at > seen).map((i) => i.key));
}
