'use client';

import { useViewSetting } from '@/components/useViewSetting';
import type { Block, Entry, Route } from '@/data/pages';
import { chipsOf, countField, filterFields, leftFor, leftLink, leftStarted, leftText, missing, needField, passes } from '@/lib/collect';
import type { LinkRow } from '@/lib/entry-links';
import type { KeptFilter } from '@/lib/kept';
import { tickKey } from '@/lib/starts-over';
import { useBlockLinks } from './EntryLinks';

// A Checklist's "what can I get as I am?" (docs/blocks/checklist.md, "Show what I can get"): the tags players can
// filter by, With what I have, and who's left of what links here ("Brings someone new"). Kept by the Checklist, not its board, so a search follows them too.

const NO_PICKS: Record<string, string> = {};

export function useCollectFilters(block: Block, gameId: string, ticks: Set<string>, route: Route | 'all', period?: string) {
  // The counted tag is picked by its counters, so it gets no chips of its own. View settings: the default on every visit.
  const counted = countField(block);
  const fields = filterFields(block).filter((f) => f.key !== counted?.key);
  const [picks, setPicks, picksMeta] = useViewSetting<Record<string, string>>(`${gameId}:${block.id}:picks`, NO_PICKS);
  const [haveOn, setHaveOn] = useViewSetting<boolean>(`${gameId}:${block.id}:have`, false);
  const [leftOn, setLeftOn] = useViewSetting<boolean>(`${gameId}:${block.id}:left`, false);
  const { targets, incoming } = useBlockLinks();
  const need = needField(block, (id) => targets[id]?.type === 'items');
  const rows = need ? targets[need.to!].rows : [];
  const has = (r: LinkRow) => ticks.has(`got:${need?.to}.${r.id}`);
  const lacks = (e: Entry) => (need ? missing(e, need, rows, has) : []);
  const link = leftLink(block, incoming[block.id]);
  const started = Boolean(link && leftStarted(link, ticks));
  const noneLeft = (e: Entry) => Boolean(link) && !leftFor(e.name, link!, ticks, route).left;
  const picked = fields.filter((f) => picks[f.key] && chipsOf(f).includes(picks[f.key]));
  // What's already found always passes: there's nothing left to get.
  const found = (e: Entry) => ticks.has(tickKey(block.id, e.id, period));

  const kept: KeptFilter<Entry>[] = picked.map((f) => ({
    id: f.key,
    label: `${f.label}: ${picks[f.key]}`,
    short: picks[f.key],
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

  if (link && leftOn) kept.push({
    id: 'left',
    label: link.chip,
    passes: (e) => found(e) || !noneLeft(e),
    where: (out) => `${out.length} with none left ${link.words}`,
    clear: () => setLeftOn(false),
  });

  /** Why an entry isn't for you right now ("Not as Adult", "Needs Hookshot"), or '' when it is. */
  const whyNot = (e: Entry) => {
    const reasons = picked.filter((f) => !passes(e, f, picks[f.key])).map((f) => `Not as ${picks[f.key]}`);
    const lack = need && haveOn ? lacks(e) : [];
    if (lack.length) reasons.push(`Needs ${lack.map((r) => r.name).join(', ')}`);
    if (leftOn && noneLeft(e)) reasons.push(`None left ${link!.words}`);
    return reasons.join(' · ');
  };

  return {
    fields, picks, setPicks, haveOn, setHaveOn, kept, whyNot,
    /** Who's left of what links here: its filter, and the count on an entry's row ("1 of 2 to meet"). */
    left: link ? { chip: link.chip, words: link.words, on: leftOn, set: setLeftOn } : null,
    leftNote: (e: Entry) => (link ? leftText(link, leftFor(e.name, link, ticks, route), started) : ''),
    /** The Items Block "With what I have" reads, and how many there are marked Got it. */
    items: need ? { title: targets[need.to!].title, href: rows[0]?.href.split('?')[0], got: rows.filter(has).length } : null,
  };
}
export type CollectFilters = ReturnType<typeof useCollectFilters>;
