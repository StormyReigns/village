import type { Block, Entry, EntryContent, Page } from '../data/pages/types.ts';
import { tagSymbols } from './tag-symbols.ts';

// The database's rows as the app's Pages, Blocks and entries: for the whole app on the server (app-data.ts), and for
// one linked thing in a chat (src/components/forum/linked.ts).

export type Row = Record<string, unknown>;

/** Pages with their Blocks and entries, from app_pages, game_blocks and card_pointers (with card and revision) rows. */
export function pagesFromRows(p: Row[], b: Row[], e: Row[]): Page[] {
  const entries = new Map<string, (Entry & { position: number })[]>();
  for (const r of e) {
    const card = r.card as Row, rev = r.revision as Row;
    const list = entries.get(card.block_key as string) ?? [];
    list.push({
      ...(rev.content as EntryContent),
      id: card.slug as string,
      ref: { card: card.id as string, revision: rev.id as number, at: (r.updated_at as string) ?? undefined },
      position: card.position as number,
    });
    entries.set(card.block_key as string, list);
  }

  const blocks = new Map<string, Block[]>();
  for (const r of b) {
    const list = blocks.get(r.page_key as string) ?? [];
    list.push({
      id: r.block_key as string,
      type: r.type as Block['type'],
      title: r.title as string,
      icon: r.icon as string,
      look: (r.look as Block['look']) ?? undefined,
      intro: (r.intro as string) ?? undefined,
      filters: (r.filters as string[])?.length ? (r.filters as string[]) : undefined,
      byRoute: Boolean(r.by_route),
      statName: (r.stat_name as string) ?? undefined,
      stats: (r.stats as Block['stats']) ?? undefined,
      symbols: tagSymbols({ type: r.type as Block['type'], symbols: (r.symbols as Block['symbols']) ?? undefined, fields: (r.fields as Block['fields']) ?? undefined }),
      fields: (r.fields as Block['fields']) ?? undefined,
      defaultView: (r.default_view as string) ?? undefined,
      tierSetup: (r.tier_setup as Block['tierSetup']) ?? undefined,
      planSetup: (r.plan_setup as Block['planSetup']) ?? undefined,
      map: (r.map as Block['map']) ?? undefined,
      // Only there once 20270129000000_more_maps.sql has run.
      maps: (r.maps as Block['maps']) ?? undefined,
      entries: (entries.get(r.block_key as string) ?? []).sort((x, y) => x.position - y.position).map((x) => { const entry: Entry & { position?: number } = { ...x }; delete entry.position; return entry; }),
    });
    blocks.set(r.page_key as string, list);
  }

  return p.map((r) => ({
    id: r.page_key as string,
    title: r.title as string,
    short: r.short as string,
    icon: r.icon as string,
    tint: r.tint as Page['tint'],
    blurb: r.blurb as string,
    blocks: blocks.get(r.page_key as string) ?? [],
  }));
}
