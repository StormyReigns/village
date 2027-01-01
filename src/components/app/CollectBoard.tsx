'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Sparkles, Trophy } from 'lucide-react';
import type { Block, Choice, Entry } from '@/data/pages';
import { Piece } from '@/components/Piece';
import { wordColor } from '@/lib/skins';
import { BlockIcon, hasIcon } from '@/components/Icon';
import { ScrollRow } from '@/components/ScrollRow';
import { useViewSetting } from '@/components/useViewSetting';
import { KeptChips, KeptMiss } from '@/components/Kept';
import { choicesOf, groupField } from '@/lib/fields';
import { areasOf, chipsOf, closestArea, countField, meter, meterLine, metersOf, tickWord, valueIn, type Area, type Meter } from '@/lib/collect';
import { sift } from '@/lib/kept';
import { TINT } from './tint';
import { initials } from './entries';
import type { CollectFilters } from './collectFilters';
import type { BlockContext } from './blockParts';
import { glide } from '@/lib/motion';

/**
 * A long Checklist as a board (docs/blocks/checklist.md, "The board"), redone 2026-12-02 from Matt's
 * clickable prototype: the counters are the way in (one per kind, like the game's own pause screen; tap
 * one to see only that kind, with its rewards or sets on a track), "Playing as" and "With what I have" say
 * what you can get now, and each area is a row that opens as a drawer you tick inside, so the list never
 * jumps. Every tick bumps its counter and says what it did in a bar at the bottom.
 */
export function CollectBoard({ block, ctx, shown, ticks, snapped, lastTick, can, row }: {
  block: Block; ctx: BlockContext; shown: Entry[];
  /** Ticked entries, by `${block.id}.${entry.id}`. */
  ticks: Set<string>;
  /** The key just ticked, while its snap plays. */
  snapped: string | null;
  /** The last box ticked on (its key, and a count that goes up with each tick). */
  lastTick: { key: string; at: number } | null;
  /** Who and when, With what I have: what's on, and what each leaves out (collectFilters.ts). */
  can: CollectFilters;
  /** The Checklist's own row for an entry (tick box, name, fields), with an optional note under it. */
  row: (e: Entry, note?: string) => ReactNode;
}) {
  const by = groupField(block)!;
  const counted = countField(block);
  const key = (e: Entry) => `${block.id}.${e.id}`;
  const isDone = (e: Entry) => ticks.has(key(e));
  const color = `var(--${ctx.tint})`;
  // "found", or the Block's own word for a tick ("built").
  const word = tickWord(block);
  const Word = word.charAt(0).toUpperCase() + word.slice(1);
  const t = TINT[ctx.tint];
  const done = (e: Entry) => ticks.has(`${block.id}.${e.id}`);

  // The counters: one per choice of the counted tag. Tapping one shows only that kind.
  const meters = useMemo(() => (counted ? metersOf(shown, counted, done) : []), [shown, counted, ticks]); // eslint-disable-line react-hooks/exhaustive-deps
  const choices = counted ? choicesOf(counted) : [];
  const choiceOf = (name: string) => choices.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const [kind, setKind] = useViewSetting<string>(`${ctx.gameId}:${block.id}:kind`, '');
  const picked = meters.find((m) => m.name === kind);
  const ofKind = (e: Entry) => !picked || !counted || valueIn(e, counted).toLowerCase() === picked.name.toLowerCase();
  const areas = useMemo(() => areasOf(shown.filter(ofKind), by, done), [shown, by, ticks, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const allAreas = useMemo(() => areasOf(shown, by, done), [shown, by, ticks]); // eslint-disable-line react-hooks/exhaustive-deps

  // Who and when, and With what I have (docs/blocks/checklist.md, "Show what I can get").
  const { fields: filters, picks, setPicks, haveOn, setHaveOn, kept, whyNot, items, left: links } = can;
  const active = kept.length > 0;
  // With only who's left on, it isn't about what you can get.
  const onlyLeft = active && kept.every((f) => f.id === 'left');
  const nowOf = (a: Area<Entry>) => (active ? a.left.filter((e) => !whyNot(e)) : a.left);

  // Next up: with chips on, an area you can finish now (fewest left), else the one with most you can get;
  // with none, the started area closest to done, else the first.
  const next = active
    ? areas.map((a) => ({ a, now: nowOf(a) })).filter((x) => x.now.length)
      .sort((p, q) => Number(p.now.length < p.a.left.length) - Number(q.now.length < q.a.left.length) || (p.now.length === p.a.left.length ? p.a.left.length - q.a.left.length : q.now.length - p.now.length))[0]?.a
    : closestArea(areas);
  const [open, setOpen] = useState<string | null>(null);
  const domId = (name: string) => `collect-${block.id}-${areas.findIndex((a) => a.name === name)}`;
  const openArea = (name: string) => { setOpen(name); requestAnimationFrame(() => document.getElementById(domId(name))?.scrollIntoView({ block: 'start', behavior: glide() })); };

  // What the last tick did: its counter and next reward or set, or the area finished. Shown for a few
  // seconds, then the timer hides it (a state change from a callback, not from rendering).
  const [hidden, setHidden] = useState<number | null>(null);
  useEffect(() => {
    if (!lastTick) return;
    const id = setTimeout(() => setHidden(lastTick.at), 3000);
    return () => clearTimeout(id);
  }, [lastTick]);
  const lastEntry = lastTick && ticks.has(lastTick.key) ? shown.find((x) => key(x) === lastTick.key) : undefined;
  const lastKind = lastEntry && counted ? valueIn(lastEntry, counted) : '';
  const news = (() => {
    if (!lastTick || !lastEntry || hidden === lastTick.at) return null;
    const a = allAreas.find((x) => x.items.includes(lastEntry));
    if (a?.done) return { title: `${a.name} complete!`, line: `Everything here is ${word}.`, win: true as const };
    const m = meters.find((x) => x.name.toLowerCase() === lastKind.toLowerCase());
    if (m) return { title: `${m.name} ${word}`, count: `${m.got}/${m.total}`, line: meterLine(m, word), m };
    return a ? { title: Word, count: `${a.got}/${a.items.length}`, line: `${a.left.length} left in ${a.name}.` } : null;
  })();

  const totalGot = shown.filter(isDone).length;
  const areasDone = allAreas.filter((a) => a.done).length;
  const plural = (s: string) => (/s$/i.test(s) ? s : `${s}s`);
  const counterRow = meters.map((m) => (
    <Counter key={m.name} m={m} c={choiceOf(m.name)} color={color} on={kind === m.name} bump={lastKind.toLowerCase() === m.name.toLowerCase() ? lastTick?.at : undefined}
      onPick={() => { setKind(kind === m.name ? '' : m.name); setOpen(null); }} />
  ));

  const total = (className: string, hint = false) => (
    <p className={'px-1 text-sm text-muted ' + className}>
      <b className="text-ink">{totalGot} of {shown.length}</b> {word} · <b className="text-ink">{areasDone}</b> of {allAreas.length} {plural(by.label).toLowerCase()} done.
      {hint && ' Tap a counter to see where the rest are.'}
    </p>
  );

  // On a phone the top is for the first area (2026-12-30): slim counters, then one row with Next up and the filters; the total is under
  // the list when there are counters. On a computer each has a line of its own.
  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 max-sm:mt-0.5 max-sm:gap-1">
      <KeptChips filters={kept} />
      {meters.length > 0 && (meters.length > 5
        ? <ScrollRow label="What to count" className="gap-1">{counterRow}</ScrollRow>
        : <div role="group" aria-label="What to count" className="flex gap-1 max-sm:gap-0.5">{counterRow}</div>)}

      {picked ? <Track m={picked} c={choiceOf(picked.name)} color={color} soft={t.soft} word={word} />
        : total(meters.length ? 'max-sm:hidden' : '', meters.length > 0)}

      {(filters.length > 0 || items || links || next) && (
        <ScrollRow label="Next up and filters" progress={false} className={'flex items-center gap-1.5 p-px sm:flex-wrap' + (filters.length > 0 || items || links ? '' : ' sm:hidden')}>
          {next && (
            <button onClick={() => openArea(next.name)} aria-label={`Next up: ${next.name}`} className="tap inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-card pl-2.5 pr-3.5 text-left ring-1 ring-ink sm:hidden">
              <Sparkles size={16} className="shrink-0" aria-hidden="true" />
              <span className="grid leading-tight"><span className="text-[11px] text-muted">Next up</span><b className="max-w-40 truncate text-sm leading-tight">{next.name}</b></span>
            </button>
          )}
          {filters.map((f) => (
            <div key={f.key} role="group" aria-label={f.label} className="inline-flex shrink-0 items-center gap-0.5 rounded-full p-0.5 ring-1 ring-line">
              <span className="pl-2 pr-1 text-xs text-muted max-sm:sr-only">{f.label}</span>
              {['', ...chipsOf(f)].map((c) => {
                const on = (picks[f.key] ?? '') === c;
                return (
                  <button key={c || 'any'} onClick={() => setPicks({ ...picks, [f.key]: c })} aria-pressed={on}
                    className={'min-h-9 rounded-full px-3 text-sm max-sm:px-2.5 font-bold ' + (on ? 'bg-signal text-ink ring-1 ring-ink' : 'hover:bg-card-2')}>
                    {c || 'Any'}
                  </button>
                );
              })}
            </div>
          ))}
          {items && (
            <button onClick={() => setHaveOn(!haveOn)} aria-pressed={haveOn}
              className={'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-bold ring-1 ' + (haveOn ? 'bg-signal text-ink ring-ink' : 'bg-card ring-line hover:ring-ink')}>
              <Check size={14} strokeWidth={3} aria-hidden="true" /> With what I have
            </button>
          )}
          {links && (
            <button onClick={() => links.set(!links.on)} aria-pressed={links.on}
              className={'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-bold ring-1 ' + (links.on ? 'bg-signal text-ink ring-ink' : 'bg-card ring-line hover:ring-ink')}>
              <Check size={14} strokeWidth={3} aria-hidden="true" /> {links.chip}
            </button>
          )}
        </ScrollRow>
      )}
      {items && haveOn && items.got === 0 && (
        <p className="px-1 text-sm text-muted">
          You haven’t marked anything “I have it” yet. {items.href ? <a href={items.href} className="font-bold text-ink underline">Mark what you have</a> : 'Mark what you have'} on {items.title}.
        </p>
      )}

      {next ? (
        <button onClick={() => openArea(next.name)} className="flex items-center gap-2.5 rounded-2xl bg-card p-3 text-left ring-2 ring-ink max-sm:hidden">
          <Sparkles size={18} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm leading-snug">
            <b>Next up: {next.name}</b>
            <span className="block text-muted">
              {active
                ? `${onlyLeft ? `${nowOf(next).length} with some ${links!.words}` : nowOf(next).length === next.left.length ? 'You can finish it now' : `${nowOf(next).length} you can get now`} · ${nowOf(next)[0]?.name ?? ''}`
                : `${next.got ? `${next.left.length} left` : 'Start here'} · ${next.left[0]?.name ?? ''}`}
            </span>
          </span>
          <span className="btn-primary shrink-0 rounded-full px-3.5 py-1.5 text-sm font-bold ring-1 ring-ink">Open</span>
        </button>
      ) : active && (areas.some((a) => a.left.length)
        ? <KeptMiss out={sift(areas.flatMap((a) => a.left), kept).out} filters={kept} nothing="" className="" />
        : <p className="rounded-2xl bg-card-2 p-3 text-sm">Everything here is {word}.</p>)}

      <ul className="grid gap-1.5">
        {areas.map((a) => {
          const isOpen = open === a.name;
          const now = nowOf(a).length;
          const left = a.items.filter((e) => !isDone(e) || key(e) === snapped);
          const order = [...left.filter((e) => !active || !whyNot(e)), ...left.filter((e) => active && whyNot(e)), ...a.items.filter((e) => isDone(e) && key(e) !== snapped)];
          return (
            <li key={a.name} id={domId(a.name)} className={'scroll-mt-28 rounded-2xl ' + (isOpen ? (a.done ? t.soft : 'bg-card-2') : '')}>
              <button onClick={() => setOpen(isOpen ? null : a.name)} aria-expanded={isOpen}
                className={'flex w-full items-center gap-2.5 rounded-2xl p-3 text-left transition-colors ' + (a.done ? `${t.solid} text-white` : 'bg-card-2 hover:ring-1 hover:ring-ink') + (active && !a.done && !now ? ' opacity-55' : '')}>
                <span className="grid min-w-0 flex-1 gap-1.5">
                  <span className="font-bold leading-tight">{a.name}</span>
                  <span className="flex flex-wrap gap-1" aria-hidden="true">
                    {a.items.map((e) => (
                      <span key={e.id} className="size-[9px] rounded-full"
                        style={isDone(e) ? { background: a.done ? '#fff' : color } : { boxShadow: `inset 0 0 0 1.5px ${active && whyNot(e) ? 'var(--line)' : 'var(--ink)'}` }} />
                    ))}
                  </span>
                </span>
                {a.done
                  ? <span className="inline-flex items-center gap-1 text-sm font-bold"><Check size={16} strokeWidth={3} aria-hidden="true" /> {picked ? `All ${word}` : 'Complete'}</span>
                  : (
                    <span className="grid justify-items-end gap-1 text-sm">
                      <b>{a.left.length} left</b>
                      {active && now > 0 && <span className="rounded-full bg-card px-2 text-xs font-bold" style={{ color: wordColor(color), boxShadow: `inset 0 0 0 1px ${color}` }}>{now}{onlyLeft ? (now === 1 ? ' matches' : ' match') : ' now'}</span>}
                    </span>
                  )}
                <ChevronDown size={18} className={'shrink-0 transition-transform ' + (isOpen ? 'rotate-180' : '')} aria-hidden="true" />
              </button>
              {isOpen && (
                <ul className="rise grid gap-1.5 p-2 pt-1.5">
                  {order.map((e) => row(e, active && !isDone(e) ? whyNot(e) || undefined : undefined))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {meters.length > 0 && !picked && total('mt-1 sm:hidden')}

      {news && (
        <div role="status" className="rise fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink p-3 text-white shadow-2xl md:bottom-6">
          {news.win ? <Trophy size={26} className="shrink-0 text-signal" aria-hidden="true" />
            : <Piece size={34} color={color}>{symbolOf(news.m ? choiceOf(news.m.name) : undefined, news.m?.name ?? '', 14)}</Piece>}
          <span className="grid min-w-0 flex-1 gap-0.5">
            <b className="text-sm">{news.title}</b>
            <span className="text-sm text-white/80">{news.line}</span>
          </span>
          {news.count && <span className="font-display text-lg text-signal">{news.count}</span>}
        </div>
      )}
    </div>
  );
}

/** A counter's symbol inside its piece: the choice's own, else its initials. */
function symbolOf(c: Choice | undefined, name: string, size: number) {
  return c?.symbol && hasIcon(c.symbol)
    ? <span className="text-white"><BlockIcon name={c.symbol} size={size} strokeWidth={2.4} /></span>
    : <span className="text-[11px] font-bold text-white">{initials(name)}</span>;
}

/** One counter: the kind's piece and symbol, its count, and its name. Tapping it shows only that kind. */
function Counter({ m, c, color, on, bump, onPick }: { m: Meter; c?: Choice; color: string; on: boolean; bump?: number; onPick: () => void }) {
  return (
    <button onClick={onPick} aria-pressed={on} aria-label={`${m.name}: ${m.got} of ${m.total}`}
      className={'flex min-w-[64px] flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 pb-2 pt-1.5 max-sm:min-w-[62px] max-sm:gap-0 max-sm:px-0.5 max-sm:py-1 ' + (on ? 'bg-signal ring-2 ring-ink' : 'hover:bg-card-2')}>
      <span className="max-sm:hidden"><Piece size={40} color={color}>{symbolOf(c, m.name, 17)}</Piece></span>
      {/* A phone: the plain symbol beside the count, on one line. */}
      <span className="contents max-sm:flex max-sm:items-center max-sm:gap-px">
        {c?.symbol && hasIcon(c.symbol) && <span className="sm:hidden" style={{ color: on ? undefined : wordColor(color) }}><BlockIcon name={c.symbol} size={12} strokeWidth={2.6} /></span>}
        <span key={bump} className={'font-display text-xl leading-none max-sm:text-[15px] max-sm:leading-none ' + (bump ? 'bump' : '')}>{m.got}</span>
        <span className="text-[11px] leading-none text-muted">/<span className="max-sm:hidden"> </span>{m.total}</span>
      </span>
      <span className="mt-0.5 line-clamp-2 text-center text-[11px] font-bold leading-tight">{m.name}</span>
    </button>
  );
}

/** The picked kind's track: its rewards as stops, a set as slots filling in quarters, or a small total as pieces. */
function Track({ m, c, color, soft, word }: { m: Meter; c?: Choice; color: string; soft: string; word: string }) {
  const stops = m.rewards;
  const reached = stops.filter((r) => r.reached).length - 1;
  const nextR = stops[reached + 1];
  const part = nextR ? (m.got - (reached >= 0 ? stops[reached].at : 0)) / (nextR.at - (reached >= 0 ? stops[reached].at : 0)) : 0;
  const fill = stops.length > 1 ? Math.max(0, Math.min(1, (reached + part) / (stops.length - 1))) : 0;
  return (
    <div className={`grid gap-3 rounded-2xl p-3 ${soft}`}>
      <p className="grid gap-0.5 leading-tight">
        <b>{m.name} · {m.got} of {m.total}</b>
        <span className={'text-sm ' + (m.done ? 'font-bold' : '')}>{meterLine(m, word)}</span>
      </p>
      {stops.length > 1 ? (
        <div className="relative mx-5 h-[64px]">
          <div className="absolute inset-x-0 top-[12px] h-1 rounded-full bg-card" />
          <div className="absolute left-0 top-[12px] h-1 rounded-full" style={{ width: `${fill * 100}%`, background: color }} />
          {stops.map((r, i) => (
            <span key={r.at} className="absolute top-0 flex w-[52px] -translate-x-1/2 flex-col items-center gap-0.5" style={{ left: `${(i / (stops.length - 1)) * 100}%` }}>
              <Piece size={28} color={color} outline={!r.reached} />
              <span className="text-[11px] font-bold leading-none">{r.at}</span>
              <span className="line-clamp-2 text-center text-[10px] leading-tight text-muted">{r.what}</span>
            </span>
          ))}
        </div>
      ) : m.set ? (
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: Math.ceil(m.total / m.set.every) }, (_, i) => {
            const whole = i < m.set!.whole, partial = i === m.set!.whole && m.set!.part > 0;
            return (
              <span key={i} className="flex flex-col items-center gap-0.5">
                <span style={{ color: wordColor(color) }}><BlockIcon name={c?.symbol && hasIcon(c.symbol) ? c.symbol : 'Heart'} size={26} strokeWidth={1.8}
                  fill={whole ? color : partial ? `color-mix(in srgb, ${color} 35%, var(--card))` : 'var(--card)'} /></span>
                <span className="h-3 text-[10px] leading-none text-muted">{partial ? `${m.set!.part}/${m.set!.every}` : ''}</span>
              </span>
            );
          })}
        </div>
      ) : m.total <= 12 ? (
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: m.total }, (_, i) => <Piece key={i} size={26} color={color} outline={i >= m.got} />)}
        </div>
      ) : (
        <div className="h-2 overflow-hidden rounded-full bg-card"><div className="h-full rounded-full" style={{ width: `${(m.got / m.total) * 100}%`, background: color }} /></div>
      )}
    </div>
  );
}

/** For Set up's preview: the first counted choice with rewards or a set, as a counter and its track, with made-up numbers. */
export function SampleMeter({ block, color, soft }: { block: Block; color: string; soft: string }) {
  const f = countField(block);
  const c = f?.choices?.find((x) => x.rewards?.length || x.every) ?? f?.choices?.[0];
  if (!f || !c) return null;
  const total = Math.max(12, ...(c.rewards ?? []).map((r) => r.at));
  const m = meter(c.name, Math.max(1, Math.round(total * 0.45)), total, c);
  return (
    <div className="grid gap-2">
      <div className="flex"><Counter m={m} c={c} color={color} on onPick={() => {}} /></div>
      <Track m={m} c={c} color={color} soft={soft} word={tickWord(block)} />
    </div>
  );
}
