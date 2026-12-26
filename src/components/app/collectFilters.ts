'use client';

import { useViewSetting } from '@/components/useViewSetting';
import type { Block, Entry } from '@/data/pages';
import { chipsOf, countField, filterFields, missing, needField, passes } from '@/lib/collect';
import type { LinkRow } from '@/lib/entry-links';
import type { KeptFilter } from '@/lib/kept';
import { useBlockLinks } from './EntryLinks';

// A Checklist's "what can I get as I am?" (docs/blocks/checklist.md, "Show what I can get"): the tags players can
// filter by, and With what I have. Kept by the Checklist, not its board, so a search follows them too.

const NO_PICKS: Record<string, string> = {};

export function useCollectFilters(block: Block, gameId: string, ticks: Set<string>) {
  // The counted tag is picked by its counters, so it gets no chips of its own. View settings: the default on every visit.
  const counted = countField(block);
  const fields = filterFields(block).filter((f) => f.key !== counted?.key);
  const [picks, setPicks, picksMeta] = useViewSetting<Record<string, string>>(`${gameId}:${block.id}:picks`, NO_PICKS);
  const [haveOn, setHaveOn] = useViewSetting<boolean>(`${gameId}:${block.id}:have`, false);
  const { targets } = useBlockLinks();
  const need = needField(block, (id) => targets[id]?.type === 'items');
  const rows = need ? targets[need.to!].rows : [];
  const has = (r: LinkRow) => ticks.has(`got:${need?.to}.${r.id}`);
  const lacks = (e: Entry) => (need ? missing(e, need, rows, has) : []);
  const picked = fields.filter((f) => picks[f.key] && chipsOf(f).includes(picks[f.key]));
  // What's already found always passes: there's nothing left to get.
  const found = (e: Entry) => ticks.has(`${block.id}.${e.id}`);

  const kept: KeptFilter<Entry>[] = picked.map((f) => ({
    id: f.key,
    label: `${f.label}: ${picks[f.key]}`,
    passes: (e) => found(e) || passes(e, f, picks[f.key]),
    where: (out) => {
      const others = chipsOf(f).filter((c) => c !== picks[f.key] && out.some((e) => passes(e, f, c)));
      return others.length ? `${out.length} as ${others.join(' or ')}` : `${out.length} not as ${picks[f.key]}`;
    },
    clear: () => picksMeta.change((now) => Object.fromEntries(Object.entries(now).filter(([k]) => k !== f.key))),
  }));
  if (need && haveOn) kept.push({
    id: 'have',
    label: 'With what I have',
    passes: (e) => found(e) || !lacks(e).length,
    where: (out) => `${out.length} that ${out.length === 1 ? 'needs' : 'need'} something you don’t have`,
    clear: () => setHaveOn(false),
  });

  /** Why an entry isn't for you right now ("Not as Adult", "Needs Hookshot"), or '' when it is. */
  const whyNot = (e: Entry) => {
    const reasons = picked.filter((f) => !passes(e, f, picks[f.key])).map((f) => `Not as ${picks[f.key]}`);
    const lack = need && haveOn ? lacks(e) : [];
    if (lack.length) reasons.push(`Needs ${lack.map((r) => r.name).join(', ')}`);
    return reasons.join(' · ');
  };

  return {
    fields, picks, setPicks, haveOn, setHaveOn, kept, whyNot,
    /** The Items Block "With what I have" reads, and how many there are marked Got it. */
    items: need ? { title: targets[need.to!].title, href: rows[0]?.href.split('?')[0], got: rows.filter(has).length } : null,
  };
}
export type CollectFilters = ReturnType<typeof useCollectFilters>;
