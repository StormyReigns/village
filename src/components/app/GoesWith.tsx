'use client';

import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type { Block, Entry, EntryContent, FieldDef, Route } from '@/data/pages';
import { useCapturing } from '@/components/capture/capturing';
import { KeptMiss, useRouteKept } from '@/components/Kept';
import { Piece } from '@/components/Piece';
import { PAIRS_SHOWN, pairsFor, sharedText } from '@/lib/pairs';
import { onRoute } from './EntryLinks';
import { initials } from './entries';

/**
 * Who goes well with this entry (docs/blocks/entry-links.md, "Goes well with"): the others here that share the most of a
 * tag, each with what they share, a few and then "See all". Made-up names in the builders' sample.
 */
export function GoesWith({ f, entry, block, route, color, has, sample, onGo, className, style }: {
  f: FieldDef; entry: EntryContent; block: Partial<Pick<Block, 'entries' | 'fields'>>; route: Route | 'all'; color: string;
  /** Whether the player has ticked one: they come first, with a check. */
  has?: (e: Entry) => boolean;
  sample?: boolean; onGo?: (e: Entry) => void; className?: string; style?: React.CSSProperties;
}) {
  const [all, setAll] = useState(false);
  const capturing = useCapturing();
  const keptRoute = useRouteKept();
  const pairs = useMemo(() => (sample
    ? ['Jane Doe', 'Sam Doe'].map((name, i) => ({ entry: { id: name, name, sections: [], categories: {} } as Entry, shared: (entry.categories[f.key] ?? '').split('\n').slice(0, 2 - i) }))
    : pairsFor(entry, block.entries ?? [], f, has)), [sample, entry, block.entries, f, has]);
  const here = pairs.filter((p) => onRoute(p.entry, route)), out = pairs.filter((p) => !onRoute(p.entry, route)).map((p) => p.entry);
  if (!here.length && !(keptRoute && out.length)) return null;
  const same = f.pairs?.same && block.fields?.find((x) => x.key === f.pairs!.same)?.label;
  const shown = all || capturing ? here : here.slice(0, PAIRS_SHOWN);
  return (
    <section data-goes-with className="mt-4">
      <h3 className={className} style={style}>{f.pairs!.label}</h3>
      <p className="text-xs text-muted">{same ? `Same ${same}, and they share ${f.label}` : `They share ${f.label}`}</p>
      <ul className="mt-1.5 grid gap-1">
        {shown.map(({ entry: e, shared }) => {
          const inner = (
            <>
              <span className="relative shrink-0">
                <Piece size={34} color={color} image={e.icon} frame={e.iconFrame}>{e.icon ? null : initials(e.name)}</Piece>
                {has?.(e) && <span role="img" aria-label="You have this one" className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full bg-leaf text-white ring-2 ring-card"><Check size={10} strokeWidth={4} aria-hidden="true" /></span>}
              </span>
              <span className="grid min-w-0 text-left leading-tight"><span className="text-sm font-bold">{e.name}</span><span className="text-xs text-muted">{sharedText(shared)}</span></span>
            </>
          );
          return (
            <li key={e.id}>
              {onGo && !sample ? <button type="button" onClick={() => onGo(e)} className="flex min-h-11 w-full items-center gap-2 rounded-xl hover:bg-card-2">{inner}</button>
                : <span className="flex min-h-11 items-center gap-2">{inner}</span>}
            </li>
          );
        })}
      </ul>
      {here.length > PAIRS_SHOWN && !capturing && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all}
          className="tap mt-1.5 rounded-full px-3 py-1 text-xs font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
          {all ? 'Show fewer' : `See all ${here.length}`}
        </button>
      )}
      {keptRoute && <KeptMiss out={out} filters={[keptRoute]} className="mt-2" />}
    </section>
  );
}
