'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, ChevronRight, Sparkles, Trophy } from 'lucide-react';
import type { Block, Entry } from '@/data/pages';
import { Piece } from '@/components/Piece';
import { groupField } from '@/lib/fields';
import { areasOf, chipsOf, closestArea, countField, filterFields, meter, meterLine, metersOf, missing, needField, passes, type Area, type Meter } from '@/lib/collect';
import { useStored } from '@/components/useStored';
import type { LinkRow } from '@/lib/entry-links';
import { TINT } from './tint';
import { useBlockLinks } from './EntryLinks';
import type { BlockContext } from './blockParts';

/**
 * A long Checklist as a board (docs/blocks/checklist.md, "The board"): meters per kind at the top, Next up,
 * then a tile per group that fills square by square and turns solid when complete. A tile opens its area in
 * place: its pieces, what's left (the Checklist's own rows, so ticking works the same) and what's found.
 * Every tick says what it did in a bar at the bottom.
 */
export function CollectBoard({ block, ctx, shown, ticks, snapped, lastTick, row }: {
  block: Block; ctx: BlockContext; shown: Entry[];
  /** Ticked entries, by `${block.id}.${entry.id}`. */
  ticks: Set<string>;
  /** The key just ticked, while its snap plays. */
  snapped: string | null;
  /** The last box ticked on (its key, and when), for the bar that says what it did. */
  lastTick: { key: string; at: number } | null;
  /** The Checklist's own row for an entry, with its tick box. */
  row: (e: Entry) => ReactNode;
}) {
  const by = groupField(block)!;
  const counted = countField(block);
  const key = (e: Entry) => `${block.id}.${e.id}`;
  const isDone = (e: Entry) => ticks.has(key(e));
  const color = `var(--${ctx.tint})`;
  const t = TINT[ctx.tint];
  const areas = useMemo(() => areasOf(shown, by, (e) => ticks.has(`${block.id}.${e.id}`)), [shown, by, ticks, block.id]);
  const meters = useMemo(() => (counted ? metersOf(shown, counted, (e) => ticks.has(`${block.id}.${e.id}`)) : []), [shown, counted, ticks, block.id]);
  const doneAreas = areas.filter((a) => a.done).length;

  // Show what I can get (docs/blocks/checklist.md): a chip per filter choice, and "With what I have" when a
  // list's names point at an Items Block, counting the items a player marked Got it. Remembered on the device.
  const filters = filterFields(block);
  const [picks, setPicks] = useStored<Record<string, string>>(`village:${ctx.gameId}:${block.id}:picks`, {});
  const [haveOn, setHaveOn] = useStored<boolean>(`village:${ctx.gameId}:${block.id}:have`, false);
  const { targets } = useBlockLinks();
  const need = needField(block, (id) => targets[id]?.type === 'items');
  const rows = need ? targets[need.to!].rows : [];
  const has = (r: LinkRow) => ticks.has(`got:${need?.to}.${r.id}`);
  const gotCount = need ? rows.filter(has).length : 0;
  const picked = filters.filter((f) => picks[f.key] && chipsOf(f).includes(picks[f.key]));
  const active = picked.length > 0 || (Boolean(need) && haveOn);
  /** Why an entry isn't for you right now ("Needs Hookshot", "Child"), or null when it is. */
  const whyNot = (e: Entry): string | null => {
    const reasons: string[] = [];
    for (const f of picked) if (!passes(e, f, picks[f.key])) reasons.push(e.categories[f.key]?.trim() || f.label);
    if (need && haveOn) { const lack = missing(e, need, rows, has); if (lack.length) reasons.push(`Needs ${lack.map((r) => r.name).join(', ')}`); }
    return reasons.length ? reasons.join(' · ') : null;
  };
  const nowOf = (a: Area<Entry>) => (active ? a.left.filter((e) => !whyNot(e)) : a.left);
  // Next up: with chips on, an area you can finish right now (fewest left), else the one with most you can get;
  // with none, the started area closest to finished.
  const next = active
    ? areas.map((a) => ({ a, now: nowOf(a) })).filter((x) => x.now.length)
      .sort((p, q) => Number(p.now.length < p.a.left.length) - Number(q.now.length < q.a.left.length) || (p.now.length === p.a.left.length ? p.a.left.length - q.a.left.length : q.now.length - p.now.length))[0]?.a
    : closestArea(areas);
  const nextNow = next ? nowOf(next) : [];
  const pick = (f: string, c: string) => setPicks({ ...picks, [f]: picks[f] === c ? '' : c });
  const itemsPage = rows[0]?.href.split('?')[0];
  const [open, setOpen] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const go = (name: string | null) => { setOpen(name); requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); };
  const area = open ? areas.find((a) => a.name === open) : undefined;

  // What the last tick did: the kind's count and its next reward or set, or the area finished. It shows
  // for a few seconds, then the timer hides it (a state change from a callback, not from rendering).
  const [hidden, setHidden] = useState<number | null>(null);
  useEffect(() => {
    if (!lastTick) return;
    const id = setTimeout(() => setHidden(lastTick.at), 4500);
    return () => clearTimeout(id);
  }, [lastTick]);
  const news = useMemo(() => {
    if (!lastTick || hidden === lastTick.at || !ticks.has(lastTick.key)) return null;
    const e = shown.find((x) => key(x) === lastTick.key);
    const a = e && areas.find((x) => x.items.includes(e));
    if (!e || !a) return null;
    if (a.done) {
      const closest = closestArea(areas.filter((x) => x !== a));
      return { title: `${a.name} complete!`, line: closest ? `Closest next: ${closest.name}, ${closest.left.length} left.` : 'Every area is complete. Well done!', win: true };
    }
    const kind = counted ? (e.categories[counted.key] ?? '').trim() : '';
    const m = meters.find((x) => x.name.toLowerCase() === kind.toLowerCase());
    return m ? { title: `${m.name} found`, count: `${m.got} / ${m.total}`, part: m.got / m.total, line: meterLine(m) }
      : { title: 'Found', count: `${a.got} / ${a.items.length}`, part: a.got / a.items.length, line: `${a.left.length} left in ${a.name}.` };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key() is a pure function of block.id
  }, [lastTick, hidden, ticks, shown, areas, meters, counted]);

  const plural = (s: string) => (/s$/i.test(s) ? s : `${s}s`);

  return (
    <div ref={top} className="scroll-mt-28">
      {area ? (
        <AreaView area={area} block={block} color={color} tint={ctx.tint} isDone={isDone} snapped={snapped} row={row}
          whyNot={active ? whyNot : undefined}
          onBack={() => go(null)} next={closestArea(areas.filter((a) => a !== area))} onNext={(n) => go(n)} />
      ) : (
        <>
          {meters.length > 0 && (
            <div className="mt-4 grid gap-3.5 rounded-2xl bg-card-2 p-3.5">
              {meters.map((m) => <MeterRow key={m.name} m={m} color={color} soft={t.soft} />)}
            </div>
          )}

          {(filters.length > 0 || need) && (
            <div className="mt-4 grid gap-2">
              <p className="px-1 text-xs font-bold uppercase tracking-wide text-muted">Show what I can get</p>
              <div className="flex flex-wrap gap-1.5">
                {filters.map((f) => chipsOf(f).map((c) => (
                  <button key={`${f.key}.${c}`} onClick={() => pick(f.key, c)} aria-pressed={picks[f.key] === c}
                    className={'min-h-10 rounded-full px-3.5 text-sm font-bold ring-1 ' + (picks[f.key] === c ? 'bg-signal text-ink ring-ink' : 'bg-card ring-line hover:ring-ink')}>
                    {c}
                  </button>
                )))}
                {need && (
                  <button onClick={() => setHaveOn(!haveOn)} aria-pressed={haveOn}
                    className={'inline-flex min-h-10 items-center gap-1 rounded-full px-3.5 text-sm font-bold ring-1 ' + (haveOn ? 'bg-signal text-ink ring-ink' : 'bg-card ring-line hover:ring-ink')}>
                    <Check size={14} strokeWidth={3} aria-hidden="true" /> With what I have
                  </button>
                )}
              </div>
              {need && haveOn && gotCount === 0 && (
                <p className="px-1 text-sm text-muted">
                  Nothing is marked Got it yet. {itemsPage ? <a href={itemsPage} className="font-bold text-ink underline">Mark what you have</a> : 'Mark what you have'} on {targets[need.to!].title}.
                </p>
              )}
            </div>
          )}

          {active && !next && (
            <p className="mt-4 rounded-2xl bg-card-2 p-3.5 text-sm">Nothing left you can get with these. Come back with something new, or change the chips above.</p>
          )}

          {next && (
            <div className="mt-4 grid gap-2 rounded-2xl p-3.5 ring-2 ring-ink">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted"><Sparkles size={14} className="text-ink" aria-hidden="true" /> Next up for you</p>
              <p className="font-display text-lg leading-tight">
                {active
                  ? nextNow.length === next.left.length ? `${next.name}: you can finish it now` : `${next.name}: ${nextNow.length} you can get now`
                  : next.got === 0 ? `Start with ${next.name}: ${next.items.length} to find` : `${next.name}: ${next.left.length === 1 ? '1 left' : `${next.left.length} left`} to finish it`}
              </p>
              <p className="text-sm text-muted">{(active ? nextNow : next.left).slice(0, 2).map((e) => e.name).join(' · ')}</p>
              <button onClick={() => go(next.name)} className="btn-primary inline-flex min-h-11 items-center gap-1 justify-self-start rounded-full px-5 font-bold ring-2 ring-ink">
                Show me <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="mt-5 flex items-baseline gap-2 px-1">
            <h3 className="flex-1 font-display text-lg">{plural(by.label)}</h3>
            <span className="text-sm text-muted"><b className="text-ink">{doneAreas}</b> of {areas.length} complete</span>
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-2">
            {areas.map((a) => (
              <li key={a.name}>
                <button onClick={() => go(a.name)} aria-label={`${a.name}: ${a.done ? 'complete' : `${a.got} of ${a.items.length}`}`}
                  className={'flex h-full min-h-[88px] w-full flex-col gap-2 rounded-2xl p-3 text-left transition-colors ' + (a.done ? `${t.solid} text-white` : 'bg-card-2 ring-1 ring-line hover:ring-ink')}>
                  <span className="font-bold leading-tight">{a.name}</span>
                  <Pips area={a} isDone={isDone} color={a.done ? '#fff' : color} />
                  <span className="mt-auto text-xs">
                    {a.done ? <span className="inline-flex items-center gap-1 font-bold"><Check size={14} strokeWidth={3} aria-hidden="true" /> Complete</span> : (
                      <span className="flex items-center gap-1.5">
                        <span className="flex-1 text-muted">{a.got} of {a.items.length}</span>
                        {active && nowOf(a).length > 0 && <span className="rounded-full bg-card px-2 py-0.5 font-bold" style={{ color, boxShadow: `inset 0 0 0 1px ${color}` }}>{nowOf(a).length} now</span>}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {news && (
        <div role="status" className="rise fixed inset-x-3 bottom-20 z-40 mx-auto grid max-w-md gap-2 rounded-2xl bg-ink p-3.5 text-white shadow-2xl md:bottom-6">
          <div className="flex items-baseline gap-2">
            {news.win && <Trophy size={18} className="self-center text-signal" aria-hidden="true" />}
            <b className="flex-1">{news.title}</b>
            {news.count && <span className="font-display text-lg text-signal">{news.count}</span>}
          </div>
          {news.part != null && <div className="h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-signal" style={{ width: `${Math.round(news.part * 100)}%` }} /></div>}
          <span className="text-sm text-white/80">{news.line}</span>
        </div>
      )}
    </div>
  );
}

/** One meter: the kind, its count, the bar with a notch per reward, and the next reward or set spelled out. */
function MeterRow({ m, color, soft }: { m: Meter; color: string; soft: string }) {
  const extra = m.rewards.length > 0 || m.set;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline gap-2">
        <span className="flex-1 font-bold">{m.name}</span>
        {m.set && !m.done && m.got > 0 && <span className="text-xs text-muted">{m.set.whole} × {m.set.makes} · {m.set.part} of {m.set.every}</span>}
        <span className="font-display text-lg">{m.got}</span><span className="text-sm text-muted">/ {m.total}</span>
      </div>
      <div className="relative h-3 rounded-full bg-card" role="img" aria-label={`${m.got} of ${m.total}`}>
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${m.total ? (m.got / m.total) * 100 : 0}%`, background: color }} />
        {m.rewards.map((r) => (
          <span key={r.at} title={`${r.at}: ${r.what}`} className="absolute -top-1 h-5 w-1 -translate-x-1/2 rounded-sm"
            style={{ left: `${Math.min(r.place * 100, 99)}%`, background: r.reached ? '#fff' : 'var(--ink)' }} />
        ))}
      </div>
      {(extra || m.done) && <p className={`rounded-xl px-2.5 py-1.5 text-sm ${m.done ? 'font-bold' : ''} ${soft}`}>{meterLine(m)}</p>}
    </div>
  );
}

/** A tile's small squares: solid for each found, the split outline for each still to find. */
function Pips({ area, isDone, color }: { area: Area<Entry>; isDone: (e: Entry) => boolean; color: string }) {
  return (
    <span className="flex flex-wrap gap-[3px]" aria-hidden="true">
      {area.items.map((e) => isDone(e)
        ? <svg key={e.id} width="12" height="12" viewBox="0 0 12 12"><rect x="1" y="1" width="10" height="10" rx="3" fill={color} /></svg>
        : <svg key={e.id} width="12" height="12" viewBox="0 0 12 12"><rect x="0.6" y="1.5" width="9" height="9" rx="3" fill="none" stroke="#ff2bd6" strokeWidth="1.2" /><rect x="2.4" y="1.5" width="9" height="9" rx="3" fill="none" stroke="#8b3dff" strokeWidth="1.2" /><rect x="1.5" y="1.5" width="9" height="9" rx="3" fill="none" stroke="var(--ink)" strokeWidth="1.3" /></svg>)}
    </span>
  );
}

/** One area, opened from its tile: its pieces, what's left as the usual rows, then what's found. */
function AreaView({ area, block, color, tint, isDone, snapped, row, whyNot, onBack, next, onNext }: {
  area: Area<Entry>; block: Block; color: string; tint: BlockContext['tint']; isDone: (e: Entry) => boolean; snapped: string | null;
  row: (e: Entry) => ReactNode;
  /** With chips on: why an entry isn't for the player right now, or null when it is. */
  whyNot?: (e: Entry) => string | null;
  onBack: () => void; next?: Area<Entry>; onNext: (name: string) => void;
}) {
  const t = TINT[tint];
  const key = (e: Entry) => `${block.id}.${e.id}`;
  const all = area.items.filter((e) => !isDone(e) || key(e) === snapped);
  // With chips on, what's left splits: what you can get now first, then the rest under why ("Needs Hookshot").
  const left = whyNot ? all.filter((e) => !whyNot(e)) : all;
  const later = new Map<string, Entry[]>();
  if (whyNot) for (const e of all) { const w = whyNot(e); if (w) later.set(w, [...(later.get(w) ?? []), e]); }
  const found = area.items.filter((e) => isDone(e) && key(e) !== snapped);
  return (
    <div className="mt-3">
      <button onClick={onBack} className="inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-sm font-bold text-muted hover:text-ink">
        <ArrowLeft size={18} aria-hidden="true" /> All {/s$/i.test(groupField(block)?.label ?? '') ? groupField(block)?.label.toLowerCase() : `${(groupField(block)?.label ?? 'area').toLowerCase()}s`}
      </button>
      <div className={'mt-1 grid gap-3 rounded-2xl p-4 ' + (area.done ? `${t.solid} text-white` : 'bg-card-2')}>
        {area.done && <p className="rise flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide"><Trophy size={15} aria-hidden="true" /> Complete</p>}
        <div className="flex items-baseline gap-2">
          <h3 className="flex-1 font-display text-2xl leading-tight">{area.done ? `${area.name} complete!` : area.name}</h3>
          <span className="text-sm"><b className="font-display text-xl">{area.got}</b> of {area.items.length}</span>
        </div>
        <div className="flex flex-wrap gap-2" aria-label={`${area.got} of ${area.items.length} found`}>
          {area.items.map((e) => (
            <Piece key={e.id} size={30} color={area.done ? '#fff' : color} ink={area.done ? color : 'var(--ink)'} outline={!isDone(e)} snap={key(e) === snapped}>
              {isDone(e) ? <Check size={11} strokeWidth={3.5} aria-hidden="true" /> : null}
            </Piece>
          ))}
        </div>
        {area.done && next && (
          <button onClick={() => onNext(next.name)} className="btn-primary inline-flex min-h-11 items-center gap-1 justify-self-start rounded-full px-5 font-bold text-ink ring-2 ring-ink">
            Next: {next.name}, {next.left.length} left <ChevronRight size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {left.length > 0 && (
        <section className="mt-4" aria-label={whyNot ? 'You can get now' : 'Left to find'}>
          <h4 className="px-1 text-xs font-bold uppercase tracking-wide text-muted">{whyNot ? 'You can get now' : 'Left to find'} · {left.length}</h4>
          <ul className="mt-2 grid gap-2">{left.map((e) => row(e))}</ul>
        </section>
      )}
      {later.size > 0 && (
        <section className="mt-5" aria-label="Not yet">
          <h4 className="px-1 text-xs font-bold uppercase tracking-wide text-muted">Not yet · {[...later.values()].flat().length}</h4>
          {[...later.entries()].map(([why, es]) => (
            <div key={why} className="mt-2">
              <p className="px-1 text-sm font-bold">{why}</p>
              <ul className="mt-1.5 grid gap-2 opacity-80">{es.map((e) => row(e))}</ul>
            </div>
          ))}
        </section>
      )}
      {found.length > 0 && (
        <section className="mt-5" aria-label="Found">
          <h4 className="px-1 text-xs font-bold uppercase tracking-wide text-muted">Found · {found.length}</h4>
          <ul className="mt-2 grid gap-2">{found.map((e) => row(e))}</ul>
        </section>
      )}
    </div>
  );
}

/** For Set up's preview: the first counted choice's meter with made-up numbers, so a Builder sees rewards and sets. */
export function SampleMeter({ block, color, soft }: { block: Block; color: string; soft: string }) {
  const f = countField(block);
  const c = f?.choices?.find((x) => x.rewards?.length || x.every) ?? f?.choices?.[0];
  if (!f || !c) return null;
  const total = Math.max(12, ...(c.rewards ?? []).map((r) => r.at));
  const got = Math.max(1, Math.round(total * 0.45));
  return <div className="rounded-2xl bg-card-2 p-3.5"><MeterRow m={meter(c.name, got, total, c)} color={color} soft={soft} /></div>;
}
