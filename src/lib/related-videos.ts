// Which entries and Blocks a guide links to, for "Videos related to this guide" (docs/blocks/videos.md, "On a guide"). A guide
// links to an entry by naming it, exactly where the app draws the name as a link (RichText), and to a Block with a links field.
import type { Block, EntryContent, Route } from '@/data/pages/types';
import { listItems, shownFields, valueOf } from './fields.ts';
import { parseSteps, parseWriteup } from './guides.ts';
import { plainTextRefs } from './text-refs.ts';
import { namesIn, type TextName } from './text-names.ts';

/** An entry a guide links to, read from where its link goes: /g/<game>/<page>/<block>.<entry>. */
export interface LinkedEntry { name: string; page: string; block?: string; slug: string }
export interface RelatedAsk { game: string; entries: LinkedEntry[]; blocks: { key: string; title: string }[] }

/** What the reader can see of a guide's text: their route's version, and no spoiler they haven't asked for. */
export function readableText(entry: EntryContent, block: Partial<Pick<Block, 'type' | 'fields'>>, route: Route | 'all', spoilers: boolean): string[] {
  return shownFields(block as Block).filter((f) => !f.spoiler || spoilers).flatMap((f) => {
    const v = valueOf(entry, f), mine = route !== 'all' ? v.byRoute.find(([r]) => r === route)?.[1] : undefined;
    return [mine ?? v.text ?? '', ...(route === 'all' ? v.byRoute.map(([, t]) => t) : [])].flatMap((text) => {
      if (!text) return [];
      if (f.kind === 'steps') return parseSteps(text).filter((s) => !s.spoiler || spoilers).map((s) => plainTextRefs(s.text));
      if (f.kind === 'writeup') return parseWriteup(text).filter((s) => !s.spoiler || spoilers).flatMap((s) => plainTextRefs(s.text).split('\n'));
      if (f.kind === 'list' || f.kind === 'links') return listItems(text).map((i) => (i.note ? `${i.name}: ${i.note}` : i.name));
      return text.split('\n');
    });
  });
}

/** An entry's link as the database knows the entry. Undefined for a link somewhere else. */
export function readHref(href: string): Omit<LinkedEntry, 'name'> & { game: string } | undefined {
  const m = /^\/g\/([^/?#]+)\/([^/?#]+)\/([^/?#]+)/.exec(href);
  if (!m) return undefined;
  const [game, page, item] = m.slice(1).map(decodeURIComponent), dot = item.indexOf('.');
  return { game, page, ...(dot > 0 ? { block: item.slice(0, dot) } : {}), slug: item.slice(dot + 1) };
}

/** What to look for videos on. Null when the guide links to nothing. `titles`: the Blocks its links fields point at. */
export function relatedTo(entry: EntryContent, block: Partial<Pick<Block, 'type' | 'fields'>>, see: { names: TextName[]; titles: Record<string, { title: string }>; route: Route | 'all'; spoilers: boolean }): RelatedAsk | null {
  let game = '';
  const entries = new Map<string, LinkedEntry>();
  for (const { name, href } of namesIn(readableText(entry, block, see.route, see.spoilers), see.names, entry.name)) {
    const at = readHref(href);
    if (!at || entries.has(href)) continue;
    game = at.game;
    entries.set(href, { name, page: at.page, block: at.block, slug: at.slug });
  }
  const blocks = shownFields(block as Block).filter((f) => f.kind === 'links' && f.to && (!f.spoiler || see.spoilers) && valueOf(entry, f).text)
    .map((f) => ({ key: f.to!, title: see.titles[f.to!]?.title ?? '' }));
  game ||= readHref(see.names[0]?.href ?? '')?.game ?? '';
  return game && (entries.size || blocks.length) ? { game, entries: [...entries.values()].slice(0, 80), blocks } : null;
}
