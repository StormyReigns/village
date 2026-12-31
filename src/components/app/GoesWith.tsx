'use client';

import { useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { Block, Entry, EntryContent, FieldDef, Route } from '@/data/pages';
import { useCapturing } from '@/components/capture/capturing';
import { KeptMiss, useRouteKept } from '@/components/Kept';
import { Piece } from '@/components/Piece';
import { EntryPiece } from '@/components/EntryPiece';
import { PAIRS_SHOWN, allShare, andNames, pairsFor, sharedText, suitsGroup } from '@/lib/pairs';
import { LINKS_SHOWN, LinkChip, LinkRow, onRoute, useBlockLinks } from './EntryLinks';
import { initials } from './entries';

/** Who the player has ticked on each card, until the site is reloaded: looking at one of them and coming back keeps the group. */
const groups = new Map<string, string[]>();

/**
 * Who goes well with this entry (docs/blocks/entry-links.md, "Goes well with"): the others here that share the most of a
 * tag, each with what they share, a few and then "See all". Made-up names in the builders' sample. Where Set up allows a
 * group (`most`), a tick on each puts them together, and what suits them all shows underneath.
 */
export function GoesWith({ f, entry, block, route, color, has, sample, onGo, className, style }: {
  f: FieldDef; entry: EntryContent; block: Partial<Pick<Block, 'id' | 'entries' | 'fields'>>; route: Route | 'all'; color: string;
  /** Whether the player has ticked one: they come first, with a check. */
  has?: (e: Entry) => boolean;
  sample?: boolean; onGo?: (e: Entry) => void; className?: string; style?: React.CSSProperties;
}) {
  const [all, setAll] = useState(false);
  const capturing = useCapturing();
  const slot = `${block.id}.${f.key}.${entry.name}`;
  const [picked, setPicked] = useState<string[]>(() => groups.get(slot) ?? []);
  /** The one ticked last, in the full list: the way to the answer shows right under it. */
  const [last, setLast] = useState<string | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const keptRoute = useRouteKept();
  const pairs = useMemo(() => (sample
    ? ['Jane Doe', 'Sam Doe'].map((name, i) => ({ entry: { id: name, name, sections: [], categories: {} } as Entry, shared: (entry.categories[f.key] ?? '').split('\n').slice(0, 2 - i) }))
    : pairsFor(entry, block.entries ?? [], f, has)), [sample, entry, block.entries, f, has]);
  const here = pairs.filter((p) => onRoute(p.entry, route)), out = pairs.filter((p) => !onRoute(p.entry, route)).map((p) => p.entry);
  if (!here.length && !(keptRoute && out.length)) return null;
  const same = f.pairs?.same && block.fields?.find((x) => x.key === f.pairs!.same)?.label;
  const most = f.pairs?.most ?? 0;
  const chosen = most ? here.filter((p) => picked.includes(p.entry.id)).map((p) => p.entry) : [];
  const full = chosen.length >= most - 1;
  const pick = (id: string) => { const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]; groups.set(slot, next); setPicked(next); setLast(next.includes(id) ? id : null); };
  const shown = all || capturing ? here : here.filter((p, i) => i < PAIRS_SHOWN || chosen.includes(p.entry));
  return (
    <section data-goes-with className="mt-4">
      <h3 className={className} style={style}>{f.pairs!.label}</h3>
      <p className="text-xs text-muted">{same ? `Same ${same}, and they share ${f.label}` : `They share ${f.label}`}</p>
      {most > 1 && !capturing && (
        <p className="mt-0.5 text-xs text-muted" aria-live="polite">
          {full && !sample ? `That's ${most} together, the most there can be.` : `Tick ${most === 2 ? 'one' : `up to ${most - 1}`} to see what suits ${most === 2 ? 'both' : 'them all'}.`}
        </p>
      )}
      <ul className="mt-1.5 grid gap-1">
        {shown.map(({ entry: e, shared }) => {
          const inner = (
            <>
              <span className="relative shrink-0">
                <EntryPiece size={34} color={color} image={e.icon} frame={e.iconFrame}>{e.icon ? null : initials(e.name)}</EntryPiece>
                {has?.(e) && <span role="img" aria-label="You have this one" className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full bg-leaf text-white ring-2 ring-card"><Check size={10} strokeWidth={4} aria-hidden="true" /></span>}
              </span>
              <span className="grid min-w-0 text-left leading-tight"><span className="text-sm font-bold">{e.name}</span><span className="text-xs text-muted">{sharedText(shared)}</span></span>
            </>
          );
          return (
            <li key={e.id} className="flex flex-wrap items-center gap-x-2">
              {onGo && !sample ? <button type="button" onClick={() => onGo(e)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl hover:bg-card-2">{inner}</button>
                : <span className="flex min-h-11 min-w-0 flex-1 items-center gap-2">{inner}</span>}
              {most > 1 && !capturing && (sample ? <span className="grid size-11 shrink-0 place-items-center"><Piece size={28} outline>{null}</Piece></span> : (
                <button type="button" role="checkbox" aria-checked={chosen.includes(e)} aria-label={`Put ${e.name} together with ${entry.name}`} disabled={full && !chosen.includes(e)} onClick={() => pick(e.id)}
                  className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-card-2 disabled:opacity-35">
                  <Piece size={28} color={color} outline={!chosen.includes(e)} snap={chosen.includes(e)}>{chosen.includes(e) ? <Check size={11} strokeWidth={4} aria-hidden="true" /> : null}</Piece>
                </button>
              ))}
              {/* Ticking far down the full list: a way to the answer that doesn't mean scrolling past everyone. */}
              {all && !capturing && last === e.id && (
                <span className="flex w-full justify-end"><button type="button" onClick={() => { setAll(false); requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'start' })); }}
                  className="btn-primary mb-1.5 rounded-full px-4 py-2 text-sm font-bold">See what suits them</button></span>
              )}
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
      {chosen.length > 0 && <div ref={result} className="scroll-mt-24"><Together group={[entry, ...chosen]} f={f} blockId={block.id} route={route} onClear={() => { groups.delete(slot); setPicked([]); }} /></div>}
    </section>
  );
}

/** A group the player put together: what they all share, and what suits them all in the Block their tag shows (its
 *  "Tapping one also shows"), then what suits most of them when little suits everyone. */
function Together({ group, f, blockId, route, onClear }: { group: EntryContent[]; f: FieldDef; blockId?: string; route: Route | 'all'; onClear: () => void }) {
  const { tagged, targets } = useBlockLinks();
  const keptRoute = useRouteKept();
  const t = tagged?.[`${blockId}.${f.key}`], target = t && targets[t.to];
  const share = allShare(group, f.key), n = group.length;
  const found = target ? suitsGroup(group, f.key, t.byValue).flatMap((s) => (target.rows[s.row] ? [{ ...s, r: target.rows[s.row] }] : [])) : [];
  const here = found.filter((s) => onRoute(s.r, route));
  const everyone = here.filter((s) => s.who.length === n);
  // The next best, only while little suits everyone.
  const next = everyone.length < LINKS_SHOWN ? here.find((s) => s.who.length < n)?.who.length : undefined;
  const some = here.filter((s) => s.who.length === next);
  const chips = (list: typeof here, note: (s: (typeof here)[number]) => string) => <LinkRow items={list.map((s) => ({ key: s.r.href, node: <LinkChip name={s.r.name} note={note(s)} row={s.r} color={`var(--${target!.tint})`} /> }))} />;
  const head = 'mt-3 text-xs font-bold uppercase tracking-wide text-muted';
  return (
    <section data-together aria-label="Together" className="mt-2 rounded-2xl bg-card-2 px-3 pb-3 pt-2">
      <div className="flex items-start gap-2">
        <h4 className="min-w-0 flex-1 text-sm font-bold">{andNames(group.map((e) => e.name))}</h4>
        <button type="button" onClick={onClear} className="tap shrink-0 text-xs font-bold text-muted underline hover:text-ink">Clear</button>
      </div>
      <p className="text-xs text-muted">{share.length ? `${n > 2 ? 'All' : 'Both'} share ${andNames(share)}` : `No ${f.label} that ${n > 2 ? `all ${n}` : 'both'} share`}</p>
      {target && <h5 className={head}>{target.title} for {n > 2 ? `all ${n}` : 'both'} · {everyone.length}</h5>}
      {everyone.length > 0 && chips(everyone, (s) => sharedText(s.as))}
      {some.length > 0 && (
        <>
          <h5 className={head}>For {next} of them · {some.length}</h5>
          {chips(some, (s) => andNames(s.who.map((i) => group[i].name)))}
        </>
      )}
      {keptRoute && <KeptMiss out={found.filter((s) => !onRoute(s.r, route)).map((s) => s.r)} filters={[keptRoute]} className="mt-2" />}
    </section>
  );
}
