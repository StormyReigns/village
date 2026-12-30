'use client';

import { memo, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowDown, ArrowUp, Minus, Pencil, Plus, X } from 'lucide-react';
import type { Tint } from '@/data/pages';
import { Tip } from '@/components/Tip';
import { allColumns, bestIn, cellValues, cleanNumber, totalsOf, groupLines, linesOf, matchesIn, numberIn, shownColumns, sortLines, valueName, type Column, type Line, type Match, type Sheet, type SheetRow, type SheetSource, type SourceRow } from '@/lib/player-sheets';
import { EntryMark, tinted } from './SheetParts';

// A sheet's rows (docs/blocks/planner.md, "Sheets"): a table on a computer, cards on a phone, the player's own and a shared one alike.
// Regrouping has to feel instant with 100 rows on a phone, so the group names and rows are one flat list: a row that changes group is
// moved, never drawn again, and only a row whose own chips changed is redrawn.

/** What can be done from a row. Missing: only looking. */
export interface RowActs { chip: (card: string, col: string, chip: string) => void; number: (card: string, col: string, value: string | null) => void; remove: (card: string) => void }
export interface LookActs { open: (e: SourceRow) => void; shares: (c: Column, value: string) => void }
type Matches = Map<string, Map<string, Match>>;
/** The highest figure in each stat's column. */
type Best = Map<string, number>;
interface RowProps { row: SheetRow; e: SourceRow; columns: Column[]; matches: Matches; best: Best; tint: Tint; look: LookActs; acts?: RowActs }
/** Whether this row's figure is its column's highest. */
const isTop = (e: SourceRow, c: Column, best: Best) => { const v = e.v[c.at], top = best.get(c.key); return top !== undefined && typeof v === 'string' && numberIn(v) === top; };
/** A phone's card lays its figures out as one strip, the same places on every card, so a stat reads down the screen as a column would. */
const STRIP_FROM = 2, STRIP_ACROSS = 9;

const WIDE = '(min-width: 768px)';
const onWide = (cb: () => void) => { const m = matchMedia(WIDE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };

/** Drawn at once when the sheet opens or is laid out another way, more than any screen holds; the rest follow this many at a time, their
 *  place held until then. Past ON_ITS_OWN, only as the reader gets near: a sheet grouped
 *  by its favorites has each row there four times over, and clearing 400 away is what made the next grouping slow. */
const AT_ONCE = 14, THEN = 30, ON_ITS_OWN = 120;

/** Up to this many values show in a cell, the shared ones first; the rest are a tap away. */
const SHOWN = 5;
/** Up to this many of a column's chips are laid out to tap on a row with none; past it, they're behind one tap. */
const LAID_OUT = 8;
/** Opens a cell of the player's own chips. Kept on the element, not in React: a row being tapped stays as it is under the finger, and
 *  sorting or grouping folds them all again without drawing a row (globals.css, "Your own chips"). */
const openChips = (at: Element) => at.closest('[data-chips]')?.setAttribute('data-open', '');

const chipBox = 'inline-flex min-h-7 max-w-full items-center rounded-full px-2.5 py-0.5 text-left text-xs font-bold leading-tight ';

/** A number of the player's own: tapped up and down, or typed. Nothing typed that isn't a number is kept. */
function Count({ label, value, onSet }: { label: string; value?: string; onSet: (v: string | null) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const step = (d: number) => onSet(cleanNumber(String(Math.round(((value === undefined ? 0 : Number(value)) + d) * 1000) / 1000)) ?? value ?? null);
  const keep = () => { if (typed === null) return; onSet(typed.trim() === '' ? null : cleanNumber(typed) ?? value ?? null); setTyped(null); };
  const round = 'tap grid size-8 shrink-0 place-items-center rounded-full bg-card text-muted ring-1 ring-line hover:text-ink hover:ring-ink disabled:opacity-40';
  return (
    <span role="group" aria-label={label} data-count className="inline-flex items-center gap-1">
      <button type="button" onClick={() => step(-1)} disabled={value === undefined} aria-label="One fewer" className={round}><Minus size={14} aria-hidden="true" /></button>
      <input value={typed ?? value ?? ''} onChange={(x) => setTyped(x.target.value)} onBlur={keep} onKeyDown={(x) => { if (x.key === 'Enter') x.currentTarget.blur(); }} inputMode="decimal" enterKeyHint="done" autoComplete="off" placeholder="–" aria-label={label}
        className="h-8 w-14 min-w-0 rounded-lg bg-card text-center text-sm font-bold tabular-nums outline-none ring-1 ring-line placeholder:text-muted focus:ring-2 focus:ring-signal" />
      <button type="button" onClick={() => step(1)} aria-label="One more" className={round}><Plus size={14} aria-hidden="true" /></button>
    </span>
  );
}

function Cell({ row, e, c, match, look, acts, top }: Pick<RowProps, 'row' | 'e' | 'look' | 'acts'> & { c: Column; match: Map<string, Match>; top?: Tint | false }) {
  const [all, setAll] = useState(false);
  const values = cellValues({ row, e }, c);
  if (c.own?.kind === 'number' && acts) return <Count label={`${c.label}, ${e.n}`} value={values[0]} onSet={(v) => acts.number(row.card, c.own!.key, v)} />;
  if (c.own && c.own.kind !== 'number' && acts) {
    const chips = c.own.chips, few = chips.length <= LAID_OUT;
    return (
      <span className="sheet-chips flex flex-wrap gap-1.5" role="group" aria-label={`${c.label}, ${e.n}`} data-chips={values.length || !few ? 'folds' : 'laid'}>
        {chips.map((h) => {
          const on = values.includes(h.key);
          return (
            <button key={h.key} type="button" aria-pressed={on} onClick={(x) => { openChips(x.currentTarget); acts.chip(row.card, c.own!.key, h.key); }} data-own-chip
              className={chipBox + (on ? '' : 'text-muted [outline:1px_dashed_var(--line)] [outline-offset:-1px] hover:text-ink hover:[outline-color:var(--ink)]')}
              style={on ? tinted(match.get(h.key)?.tint ?? 'slate') : undefined}>{h.name}</button>
          );
        })}
        {chips.length > values.length && <button type="button" data-more onClick={(x) => openChips(x.currentTarget)} aria-label={`${values.length ? 'Change' : 'Pick'} ${c.label} for ${e.n}`} className={chipBox + 'tap justify-center text-muted [outline:1px_dashed_var(--line)] [outline-offset:-1px] hover:text-ink hover:[outline-color:var(--ink)]'}><Plus size={13} aria-hidden="true" /></button>}
        {!chips.length && <span className="text-xs text-muted">No chips yet</span>}
      </span>
    );
  }
  if (!values.length) return <span className="text-xs text-muted" aria-label="Nothing">–</span>;
  if (c.kind !== 'values') return top ? <span data-top className="inline-block rounded-md px-1.5 py-0.5 text-sm font-bold tabular-nums" style={tinted(top)}>{values[0]}<span className="sr-only"> (the highest)</span></span>
    : <span className={'text-sm ' + (c.kind === 'number' ? 'tabular-nums' : 'line-clamp-3')}>{values[0]}</span>;
  const sorted = values.length > SHOWN ? [...values].sort((a, b) => Number(match.has(b)) - Number(match.has(a))) : values;
  const some = all ? sorted : sorted.slice(0, SHOWN);
  return (
    <span className="flex flex-wrap gap-1.5">
      {some.map((v) => {
        const m = match.get(v), name = valueName(c, v);
        return m && m.n > 1 ? (
          <button key={v} type="button" onClick={() => look.shares(c, v)} data-match={v} aria-label={`${name}: ${m.n} rows share it`} className={chipBox + 'hover:underline'} style={tinted(m.tint)}>{name}</button>
        ) : <span key={v} className={chipBox + 'bg-card-2'}>{name}</span>;
      })}
      {some.length < values.length && <button type="button" onClick={() => setAll(true)} aria-label={`${values.length - some.length} more for ${e.n}`} className={chipBox + 'text-muted hover:text-ink'}>+{values.length - some.length}</button>}
    </span>
  );
}
const NONE = new Map<string, Match>();

const Card = memo(function Card({ row, e, columns, matches, best, tint, look, acts }: RowProps) {
  const all = columns.filter((c) => c.kind === 'number' && !c.own), figures = all.length >= STRIP_FROM ? all : [];
  const rest = figures.length ? columns.filter((c) => !figures.includes(c)) : columns;
  return (
    <li data-row={e.n} className="rounded-2xl bg-card px-3 pb-3 pt-1.5 ring-1 ring-line [contain-intrinsic-size:auto_13rem] [content-visibility:auto]">
      <div className="flex items-center gap-2.5">
        <button type="button" onClick={() => look.open(e)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left">
          <EntryMark e={e} tint={tint} size={36} />
          <span className="min-w-0 truncate font-display text-lg leading-tight">{e.n}</span>
        </button>
        {acts && <button type="button" onClick={() => acts.remove(row.card)} aria-label={`Take ${e.n} out of this sheet`} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-berry"><X size={16} aria-hidden="true" /></button>}
      </div>
      {rest.length > 0 && <dl className="mt-1 grid grid-cols-[5.25rem_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1.5">
        {rest.map((c) => (
          <div key={c.key} className="contents">
            <dt className="break-words text-xs font-bold leading-tight text-muted">{c.label}</dt>
            <dd className="min-w-0"><Cell row={row} e={e} c={c} match={matches.get(c.key) ?? NONE} look={look} acts={acts} top={isTop(e, c, best) && tint} /></dd>
          </div>
        ))}
      </dl>}
      {figures.length > 0 && <dl data-figures className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.max(5, Math.min(figures.length, STRIP_ACROSS))}, minmax(0, 1fr))` }}>
        {figures.map((c) => {
          const v = e.v[c.at], top = isTop(e, c, best);
          return (
            <div key={c.key} data-top={top || undefined} className={'min-w-0 rounded-lg py-1 text-center ' + (top ? '' : 'bg-card-2')} style={top ? tinted(tint) : undefined}>
              <dt className="overflow-hidden whitespace-nowrap text-[0.625rem] font-bold leading-tight opacity-75">{c.label}</dt>
              <dd className="text-sm font-bold tabular-nums leading-tight">{typeof v === 'string' ? v : '–'}{top && <span className="sr-only"> (the highest)</span>}</dd>
            </div>
          );
        })}
      </dl>}
    </li>
  );
});

const Row = memo(function Row({ row, e, columns, matches, best, tint, look, acts }: RowProps) {
  return (
    <tr data-row={e.n} className="group/row">
      <th scope="row" className="sticky left-0 z-10 border-b border-line bg-card py-1.5 pl-2 pr-3 text-left align-middle font-normal">
        <span className="flex items-center gap-1">
          <button type="button" onClick={() => look.open(e)} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline">
            <EntryMark e={e} tint={tint} size={32} /><span className="w-24 break-words font-bold leading-tight">{e.n}</span>
          </button>
          {acts && <button type="button" onClick={() => acts.remove(row.card)} aria-label={`Take ${e.n} out of this sheet`}
            className="grid size-7 shrink-0 place-items-center rounded-full text-muted opacity-0 hover:bg-card-2 hover:text-berry focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100"><X size={14} aria-hidden="true" /></button>}
        </span>
      </th>
      {columns.map((c) => <td key={c.key} className={'border-b border-line px-2.5 py-2 align-middle ' + (c.kind === 'values' ? (c.many ? 'min-w-56 max-w-80' : c.own ? 'min-w-40 max-w-60' : 'min-w-28 max-w-60') : c.kind === 'text' ? 'min-w-44 max-w-72' : 'text-right')}><Cell row={row} e={e} c={c} match={matches.get(c.key) ?? NONE} look={look} acts={acts} top={isTop(e, c, best) && tint} /></td>)}
    </tr>
  );
});

function GroupName({ name, n, tint }: { name: string; n: number; tint?: Tint }) {
  return <><span className="size-3 shrink-0 rounded-full" style={{ background: tint ? `var(--${tint})` : 'var(--line)' }} aria-hidden="true" /><span className="min-w-0 truncate">{name}</span><span className="shrink-0 text-sm font-bold text-muted">{n}</span></>;
}

/** The sheet, worked out: its columns, its rows in order and in their groups, and what they share. */
export function useLaidOut(sheet: Sheet, src: SheetSource) {
  const { own, columns: picked, rows, group, sort } = sheet;
  const all = useMemo(() => allColumns({ own }, src), [own, src]);
  const { lines, gone } = useMemo(() => linesOf({ rows }, src), [rows, src]);
  // What rows share depends on which entries are here, not on their chips: a tapped chip leaves every other row as it was.
  const cards = rows.map((r) => r.card).join();
  const matches = useMemo<Matches>(() => {
    const bare = linesOf({ rows: cards ? cards.split(',').map((card) => ({ card, set: {} })) : [] }, src).lines;
    return new Map(all.map((c) => [c.key, matchesIn(bare, c)]));
  }, [cards, all, src]);
  const best = useMemo<Best>(() => {
    const bare = linesOf({ rows: cards ? cards.split(',').map((card) => ({ card, set: {} })) : [] }, src).lines;
    return new Map(all.flatMap((c): [string, number][] => { const top = bestIn(bare, c); return top === null ? [] : [[c.key, top]]; }));
  }, [cards, all, src]);
  const columns = useMemo(() => {
    const bareRows = cards ? cards.split(',').map((card) => ({ card, set: {} })) : [];
    const bare = linesOf({ rows: bareRows }, src).lines;
    // A column whose cells hold several values gets more room.
    return shownColumns({ title: '', rows: bareRows, own, columns: picked }, src).map((c) => (c.kind === 'values' && !c.own && bare.some((l) => cellValues(l, c).length > 2) ? { ...c, many: true } : c));
  }, [own, picked, src, cards]);
  const by = group ? all.find((c) => c.key === group) : undefined;
  const groups = useMemo(() => {
    const sorted = sortLines(lines, sort, all);
    return groupLines(sorted, by, by && matches.get(by.key)) ?? [{ value: null, name: '', lines: sorted }];
  }, [lines, sort, all, by, matches]);
  const totals = useMemo(() => totalsOf(lines, columns), [lines, columns]);
  return { all, columns, lines, gone, matches, best, totals, by, groups };
}
export type LaidOut = ReturnType<typeof useLaidOut>;

export function SheetGrid({ laid, src, sort, look, acts, onSort, onEditColumn }: {
  laid: LaidOut; src: SheetSource; sort: Sheet['sort']; look: LookActs; acts?: RowActs; onSort: (by: string) => void; onEditColumn?: (key: string) => void;
}) {
  const wide = useSyncExternalStore(onWide, () => matchMedia(WIDE).matches, () => false);
  const { columns, groups, matches, best, totals, by } = laid, tint = src.tint;
  // What adds up, under the rows in either view.
  const sums = totals.length > 0 && <p data-totals className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-1 text-sm"><b>Total</b>{totals.map((t) => <span key={t.key}><span className="text-muted">{t.label}</span> <b className="tabular-nums">{t.sum.toLocaleString()}</b></span>)}</p>;
  const box = useRef<HTMLDivElement>(null);
  const laidBy = `${by?.key} ${sort?.by} ${sort?.down}`;
  useLayoutEffect(() => { box.current?.querySelectorAll('[data-open]').forEach((x) => x.removeAttribute('data-open')); }, [laidBy]);
  // A row with two of the group's values is there twice, so the second is "abra#2".
  const items = useMemo(() => {
    const seen = new Map<string, number>();
    return groups.flatMap((g): ({ name: string; key: string; n: number; tint?: Tint } | { key: string; line: Line })[] => [
      ...(by ? [{ key: `group:${g.value ?? ''}`, name: g.name, n: g.lines.length, tint: g.tint }] : []),
      ...g.lines.map((line) => { const n = (seen.get(line.row.card) ?? 0) + 1; seen.set(line.row.card, n); return { key: n > 1 ? `${line.row.card}#${n}` : line.row.card, line }; }),
    ]);
  }, [groups, by]);
  const [drawn, setDrawn] = useState({ laidBy, n: AT_ONCE });
  if (drawn.laidBy !== laidBy) setDrawn({ laidBy, n: AT_ONCE });
  const waiting = Math.max(0, items.length - drawn.n);
  useEffect(() => {
    if (!waiting) return;
    const more = () => startTransition(() => setDrawn((d) => ({ ...d, n: d.n + THEN })));
    if (drawn.n < ON_ITS_OWN) { const f = requestAnimationFrame(more); return () => cancelAnimationFrame(f); }
    const rest = box.current?.querySelector('[data-waiting]');
    if (!rest) return;
    const near = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) more(); }, { root: wide ? box.current : null, rootMargin: '1500px 0px' });
    near.observe(rest);
    return () => near.disconnect();
  }, [waiting, laidBy, drawn.n, wide]);
  const now = waiting ? items.slice(0, drawn.n) : items;
  if (!wide) {
    return (
      <div ref={box}><ul data-sheet="cards" className="mt-3 grid grid-cols-1 gap-2.5">
        {now.map((it) => ('line' in it ? <Card key={it.key} row={it.line.row} e={it.line.e} columns={columns} matches={matches} best={best} tint={tint} look={look} acts={acts} />
          : <li key={it.key} data-group={it.name} className="sticky top-(--header-h) z-10 -mx-1 bg-card"><h3 className="flex items-center gap-2 px-2 pb-1 pt-2.5 font-display text-lg leading-tight"><GroupName name={it.name} n={it.n} tint={it.tint} /></h3></li>))}
        {waiting > 0 && <li data-waiting aria-hidden="true" style={{ height: `${waiting * 13}rem` }} />}
      </ul>{sums}</div>
    );
  }
  const head = 'sticky top-0 border-b-2 border-line bg-card px-2.5 py-2 text-left text-xs font-bold leading-tight text-muted ';
  const sorter = (key: string, label: string) => {
    const on = sort?.by === key;
    return (
      <Tip bare text={on ? (sort.down ? 'Tap for the order you added them' : 'Tap to turn it around') : `Sort by ${label}`}>
        <button type="button" onClick={() => onSort(key)} className={'inline-flex min-h-7 items-center gap-1 text-left hover:text-ink ' + (on ? 'text-ink' : '')}>
          {label}{on && (sort.down ? <ArrowDown size={13} aria-hidden="true" /> : <ArrowUp size={13} aria-hidden="true" />)}
        </button>
      </Tip>
    );
  };
  const order = (key: string) => (sort?.by === key ? (sort.down ? 'descending' : 'ascending') : undefined);
  return (<>
    <div ref={box} className="thin-scroll mt-3 max-h-[78vh] overflow-auto overscroll-x-contain rounded-xl ring-1 ring-line" data-sheet="table" tabIndex={0} role="region" aria-label="Sheet">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" aria-sort={order('name')} className={head + 'left-0 z-30 !pl-3'}>{sorter('name', 'Name')}</th>
            {columns.map((c) => (
              <th key={c.key} scope="col" aria-sort={order(c.key)} data-column={c.label} className={head + 'z-20 ' + (c.kind === 'number' ? '!text-right' : '')}>
                <span className="inline-flex items-center gap-1">
                  {sorter(c.key, c.label)}
                  {c.own && onEditColumn && <button type="button" onClick={() => onEditColumn(c.own!.key)} aria-label={`Change ${c.label}`} className="grid size-7 place-items-center rounded-full hover:bg-card-2 hover:text-ink"><Pencil size={12} aria-hidden="true" /></button>}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {now.map((it) => ('line' in it ? <Row key={it.key} row={it.line.row} e={it.line.e} columns={columns} matches={matches} best={best} tint={tint} look={look} acts={acts} />
            : <tr key={it.key} data-group={it.name}><th scope="colgroup" colSpan={columns.length + 1} className="border-b border-line bg-card-2 p-0 text-left"><span className="sticky left-0 inline-flex max-w-full items-center gap-2 px-3 py-2 font-display text-base leading-tight"><GroupName name={it.name} n={it.n} tint={it.tint} /></span></th></tr>))}
          {waiting > 0 && <tr data-waiting aria-hidden="true"><td colSpan={columns.length + 1} style={{ height: `${waiting * 5}rem` }} /></tr>}
        </tbody>
      </table>
    </div>
    {sums}
  </>);
}
