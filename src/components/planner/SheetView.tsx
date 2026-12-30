'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Columns3, Link2, Lock, Plus, Share2, Trash2, Undo2 } from 'lucide-react';
import type { SheetBlock } from '@/lib/player-sheets';
import { addRows, cellValues, cleanTitle, missingIn, setNumber, dropOwn, entryHref, hasRow, MAX_OWN, nextSort, putOwn, rowCount, sharedSheetPath, TITLE_MAX, toggleChip, toggleRow, valueName, type Column, type Line, type Sheet, type SheetSource, type SourceRow } from '@/lib/player-sheets';
import { openCard } from '@/components/app/peek-here';
import { useInBrowser } from '@/components/Overlay';
import { shareLink } from '@/components/ShareButton';
import { ColumnsPop, OwnColumnPop } from './SheetColumns';
import { SheetGrid, useLaidOut, type LaidOut, type RowActs } from './SheetGrid';
import { EntryMark, pill, Pop, quiet } from './SheetParts';
import { SheetPicker } from './SheetPicker';
import { useSheet, useSource } from './useSheets';

/** Opens an entry's card over the sheet, or its place on its Page. */
export function useOpenRow(gameId: string, src: Pick<SheetSource, 'page' | 'block' | 'type'> | null) {
  const router = useRouter();
  const at = src && `${src.page}|${src.block}|${src.type}`;
  return useCallback((e: SourceRow) => {
    if (!at) return;
    const [page, block, type] = at.split('|');
    const href = entryHref(gameId, { page, block, type: type as SheetSource['type'] }, e.s);
    if (href.includes('#') || !openCard(href)) router.push(href);
  }, [gameId, at, router]);
}

const select = 'h-10 w-full min-w-0 rounded-full px-3 text-sm font-bold ring-1 hover:ring-ink sm:h-9 sm:max-w-40 ';
/** Group by and Sort by, for the player's own sheet (kept with it) and a shared one (only while it's looked at). */
export function LayoutBar({ all, group, sort, onGroup, onSort }: { all: Column[]; group?: string; sort: Sheet['sort']; onGroup: (key: string | undefined) => void; onSort: (sort: Sheet['sort']) => void }) {
  const known = (key?: string) => (key && all.some((c) => c.key === key) ? key : '');
  // A shared sheet arrives drawn: a pick made before the page is ready would be lost, so they wait for it.
  const ready = useInBrowser();
  const by = sort && (sort.by === 'name' ? 'name' : known(sort.by));
  return (
    // Side by side on a phone, half the width each.
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <select disabled={!ready} value={known(group)} onChange={(e) => onGroup(e.target.value || undefined)} aria-label="Group by" className={select + (known(group) ? 'bg-signal text-ink ring-ink' : 'bg-card ring-line')}>
        <option value="">No groups</option>
        {/* Only by words rows can share: by a figure or a line of text, every row is a group of its own. One already grouped that way stays. */}
        {all.filter((c) => c.kind === 'values' || c.key === group).map((c) => <option key={c.key} value={c.key}>By {c.label}</option>)}
      </select>
      <span className="inline-flex w-full min-w-0 items-center gap-1 sm:w-auto">
        <select disabled={!ready} value={by || ''} onChange={(e) => onSort(e.target.value ? { by: e.target.value, down: false } : undefined)} aria-label="Sort by" className={select + (by ? 'bg-signal text-ink ring-ink' : 'bg-card ring-line')}>
          <option value="">As added</option>
          <option value="name">Sort: Name</option>
          {all.map((c) => <option key={c.key} value={c.key}>Sort: {c.label}</option>)}
        </select>
        {by && sort && <button type="button" onClick={() => onSort({ by: sort.by, down: !sort.down })} aria-label={sort.down ? 'Sorted down. Sort up' : 'Sorted up. Sort down'} className="grid size-10 shrink-0 place-items-center rounded-full bg-card ring-1 ring-line hover:ring-ink sm:size-9">{sort.down ? <ArrowDown size={15} aria-hidden="true" /> : <ArrowUp size={15} aria-hidden="true" />}</button>}
      </span>
    </div>
  );
}

/** The rows that share a value: who, and what the player said about each. */
export function SharesPop({ laid, src, at, onOpen, onClose }: { laid: LaidOut; src: SheetSource; at: { column: string; value: string }; onOpen: (e: SourceRow) => void; onClose: () => void }) {
  const c = laid.all.find((x) => x.key === at.column);
  if (!c) return null;
  const rows = laid.lines.filter((l) => cellValues(l, c).includes(at.value));
  const own = laid.all.filter((x) => x.own && x.key !== c.key);
  const about = (l: Line) => own.flatMap((x) => cellValues(l, x).map((v) => valueName(x, v))).join(' · ');
  return (
    <Pop title={valueName(c, at.value)} onClose={onClose}>
      <p className="text-sm text-muted">{c.label}: {rows.length} of your {laid.lines.length} rows share it.</p>
      <ul data-shares className="mt-2 divide-y divide-line">
        {rows.map((l) => (
          <li key={l.row.card}>
            <button type="button" onClick={() => onOpen(l.e)} className="flex min-h-12 w-full items-center gap-3 py-1.5 text-left hover:underline">
              <EntryMark e={l.e} tint={src.tint} size={36} />
              <span className="min-w-0 flex-1"><span className="block truncate font-bold leading-tight">{l.e.n}</span>{about(l) && <span className="block truncate text-xs text-muted">{about(l)}</span>}</span>
            </button>
          </li>
        ))}
      </ul>
    </Pop>
  );
}

/** What none of the rows has, column by column. */
export function MissingPop({ laid, src, onClose }: { laid: LaidOut; src: SheetSource; onClose: () => void }) {
  const missing = missingIn(laid.lines, laid.columns, src);
  return (
    <Pop title="None of these has" onClose={onClose}>
      <p className="text-sm text-muted">Out of everything in {src.title}, what your {laid.lines.length} rows leave out.</p>
      <dl data-missing className="mt-2 grid gap-3">
        {missing.map((m) => (
          <div key={m.column.key}>
            <dt className="text-xs font-bold text-muted">{m.column.label}</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">{m.values.map((v) => <span key={v} className="inline-flex min-h-7 items-center rounded-full bg-card-2 px-2.5 py-0.5 text-xs font-bold">{v}</span>)}</dd>
          </div>
        ))}
      </dl>
    </Pop>
  );
}

const Waiting = () => <div role="status" aria-label="Loading your sheet" className="mt-3 grid gap-2.5"><span className="shimmer h-10 w-2/3 rounded-xl" />{[0, 1, 2].map((i) => <span key={i} className="shimmer h-56 rounded-2xl md:h-12" />)}</div>;

/** One of the player's sheets, open in the Planner. */
export function SheetView({ gameId, id, blocks, spoilers, onShowSpoilers, onBack, onDelete }: {
  gameId: string; id: string; blocks: SheetBlock[]; spoilers: boolean; onShowSpoilers: () => void; onBack: () => void; onDelete: () => Promise<string | null>;
}) {
  const { me, held, missing, failed, change, share } = useSheet(gameId, id);
  const src = useSource(gameId, held?.block);
  const back = <button type="button" onClick={onBack} className="-ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-full px-1 text-sm font-bold text-muted hover:text-ink"><ArrowLeft size={16} aria-hidden="true" /> Your sheets</button>;
  const say = (words: string) => <div className="mt-2">{back}<p role="status" className="mt-2 rounded-2xl bg-card-2 p-4 text-sm">{words}</p></div>;
  if (me === null) return say('Sign in to open your sheet.');
  if (missing) return say('This sheet isn’t there any more, or it’s somebody else’s.');
  if (failed) return say('Couldn’t open this sheet. Check your connection, then try again.');
  if (held && src === 'failed') return say(blocks.some((b) => b.block === held.block) ? 'Couldn’t load what this sheet is about. Check your connection, then open it again.' : 'What this sheet is about isn’t in the app any more. The sheet is still kept.');
  if (!held || src === 'loading' || src === 'failed') return <div className="mt-2">{back}<Waiting /></div>;
  return <Open key={id} {...{ gameId, id, held, src, change, share, spoilers, onShowSpoilers, onDelete, back }} />;
}

type OpenProps = Pick<ReturnType<typeof useSheet>, 'change' | 'share'> & {
  gameId: string; id: string; held: NonNullable<ReturnType<typeof useSheet>['held']>; src: SheetSource; spoilers: boolean; onShowSpoilers: () => void; onDelete: () => Promise<string | null>; back: React.ReactNode;
};
/** How long "Removed · Undo" stays. */
const UNDO_MS = 7000;

function Open({ gameId, id, held, src, change, share, spoilers, onShowSpoilers, onDelete, back }: OpenProps) {
  const { sheet } = held;
  const laid = useLaidOut(sheet, src);
  // A new sheet opens on its picker: that's the first thing to do.
  const [pop, setPop] = useState<'pick' | 'columns' | { own?: string } | null>(held.version === null && !sheet.rows.length ? 'pick' : null);
  const [shares, setShares] = useState<{ column: string; value: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [gaps, setGaps] = useState(false);
  const anyGaps = useMemo(() => missingIn(laid.lines, laid.columns, src).length > 0, [laid.lines, laid.columns, src]);
  const [done, setDone] = useState<{ words: string; undo: (s: Sheet) => Sheet } | null>(null);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [done]);
  const open = useOpenRow(gameId, src);
  const look = useMemo(() => ({ open, shares: (c: Column, value: string) => setShares({ column: c.key, value }) }), [open]);
  const { group } = sheet;
  const names = useMemo(() => new Map(src.rows.map((r) => [r.c, r.n])), [src]);
  const acts = useMemo<RowActs>(() => ({
    chip: (card, col, chip) => {
      change((s) => toggleChip(s, card, col, chip));
      // Grouped by this column, the row moves as it's tapped: say where it went.
      if (group === `own:${col}`) change((s) => {
        const on = s.rows.find((r) => r.card === card)?.set[col]?.includes(chip), o = s.own.find((x) => x.key === col);
        setDone({ words: `${names.get(card)} ${on ? 'is in' : 'is out of'} ${o?.chips.find((h) => h.key === chip)?.name}`, undo: (t) => (hasRow(t, card) ? toggleChip(t, card, col, chip) : t) });
        return s;
      });
    },
    number: (card, col, value) => change((s) => setNumber(s, card, col, value)),
    remove: (card) => change((s) => {
      const at = s.rows.findIndex((r) => r.card === card), row = s.rows[at];
      if (row) setDone({ words: `Took out ${names.get(card)}`, undo: (t) => (hasRow(t, card) ? t : { ...t, rows: [...t.rows.slice(0, at), row, ...t.rows.slice(at)] }) });
      return { ...s, rows: s.rows.filter((r) => r.card !== card) };
    }),
  }), [change, group, names]);
  const setSort = (sort: Sheet['sort']) => change((s) => ({ ...s, sort }));
  const editing = typeof pop === 'object' && pop ? pop : null;
  const any = sheet.rows.length > 0;

  const link = async () => { if (await shareLink(sharedSheetPath(gameId, id), sheet.title) === 'copied') setNote('Link copied.'); };
  const setShared = async (on: boolean) => {
    setBusy(true);
    const wrong = await share(on);
    setBusy(false);
    setNote(wrong ?? (on ? null : 'It’s private again: the link no longer opens it.'));
    if (!wrong && on) await link();
  };

  return (
    <div className="mt-2" data-own-sheet={id}>
      {back}
      <Title key={sheet.title} title={sheet.title} onName={(title) => change((s) => ({ ...s, title }))} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setPop('pick')} className={pill + (any ? 'btn-add' : 'btn-primary')}><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> {src.title}</button>
        {any && <>
          <button type="button" onClick={() => setPop({})} disabled={sheet.own.length >= MAX_OWN} className={pill + 'btn-add disabled:opacity-50'}><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> Column</button>
          <button type="button" onClick={() => setPop('columns')} aria-label="Choose columns" className={quiet + 'max-sm:w-10 max-sm:justify-center max-sm:px-0 sm:order-1'}><Columns3 size={16} aria-hidden="true" /> <span className="max-sm:hidden">Columns</span></button>
          {!held.shared && <button type="button" onClick={() => setShared(true)} disabled={busy} aria-label="Share" className={quiet + 'max-sm:w-10 max-sm:justify-center max-sm:px-0 sm:order-1'}><Share2 size={16} aria-hidden="true" /> <span className="max-sm:hidden">{busy ? 'Sharing…' : 'Share'}</span></button>}
          <LayoutBar all={laid.all} group={sheet.group} sort={sheet.sort} onGroup={(g) => change((s) => ({ ...s, group: g }))} onSort={setSort} />
        </>}
      </div>
      {held.shared && (
        <div data-shared className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl bg-card-2 px-3 py-2 text-sm ring-1 ring-line">
          <span className="min-w-0">{held.hidden ? <b>A moderator took this link down. Only you can see the sheet.</b>
            : <><b>Shared.</b> <span className="text-muted">Anyone with the link sees the sheet, your columns too, and it may show under “Shared by players” here for others to copy. Only you can change it. In a chat, type # and its name.</span></>}</span>
          {!held.hidden && <button type="button" onClick={link} className={quiet}><Link2 size={15} aria-hidden="true" /> Copy link</button>}
          <button type="button" onClick={() => setShared(false)} disabled={busy} className="min-h-10 font-bold underline underline-offset-2 disabled:opacity-60 sm:min-h-9">Make it private</button>
        </div>
      )}
      {(note || held.error) && <p role="status" className="mt-2 px-1 text-sm text-muted">{note && <span className="break-words">{note} </span>}{held.error}</p>}

      {any ? <SheetGrid laid={laid} src={src} sort={sheet.sort} look={look} acts={acts} onSort={(by) => setSort(nextSort(sheet.sort, by))} onEditColumn={(own) => setPop({ own })} />
        : <p className="mt-3 rounded-2xl bg-card-2 px-4 py-8 text-center text-sm text-muted">Nothing picked yet. Pick from {src.title}, and the columns fill themselves in.</p>}

      {any && anyGaps && <p className="mt-2 px-1 text-sm"><button type="button" onClick={() => setGaps(true)} data-gaps className="tap font-bold underline underline-offset-2">See what none of these has</button></p>}
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1 font-bold text-ink" data-save={held.save}><Lock size={12} aria-hidden="true" /> {held.shared && !held.hidden ? 'Only you can change it' : 'Only you can see it'}</span>
        <span>{held.save === 'saving' ? 'Saving…' : held.save === 'saved' && held.version !== null ? 'Saved.' : ''}</span>
        {any && <span>{rowCount(sheet.rows.length)}.</span>}
        {laid.gone > 0 && <span>{laid.gone === 1 ? 'One row isn’t' : `${laid.gone} rows aren’t`} in the app any more.</span>}
        <span className="flex-1" />
        {!sure ? <button type="button" onClick={() => setSure(true)} className="tap inline-flex items-center gap-1 font-bold hover:text-berry"><Trash2 size={12} aria-hidden="true" /> Delete sheet</button>
          : <span className="inline-flex flex-wrap items-center gap-3">
            <button type="button" onClick={async () => { const wrong = await onDelete(); if (wrong) { setNote(wrong); setSure(false); } }} className="tap font-bold text-berry underline underline-offset-2">Delete it for good</button>
            <button type="button" onClick={() => setSure(false)} className="tap font-bold underline underline-offset-2">Keep it</button>
          </span>}
      </p>

      {done && (
        <div className="pointer-events-none sticky bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-20 mt-2 flex justify-center lg:bottom-6">
          <div role="status" data-undo className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-ink py-1.5 pl-4 pr-1.5 text-sm font-bold text-white shadow-soft">
            <span className="min-w-0 truncate">{done.words}</span>
            <button type="button" onClick={() => { change(done.undo); setDone(null); }} className="btn-primary inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3"><Undo2 size={14} aria-hidden="true" /> Undo</button>
          </div>
        </div>
      )}

      {pop === 'pick' && <SheetPicker src={src} picked={new Set(sheet.rows.map((r) => r.card))} spoilers={spoilers} onShowSpoilers={onShowSpoilers}
        onToggle={(card) => change((s) => toggleRow(s, card))} onAdd={(cards) => change((s) => addRows(s, cards))} onClose={() => setPop(null)} />}
      {pop === 'columns' && <ColumnsPop sheet={sheet} src={src} onChange={(columns) => change((s) => ({ ...s, columns }))} onEdit={(own) => setPop({ own })} onAdd={() => setPop({})} onClose={() => setPop(null)} />}
      {editing && <OwnColumnPop sheet={sheet} column={sheet.own.find((o) => o.key === editing.own)} onClose={() => setPop(null)}
        onSave={(c) => { change((s) => putOwn(s, c)); setPop(null); }}
        onDelete={() => { change((s) => dropOwn(s, editing.own!)); setPop(null); }} />}
      {shares && <SharesPop laid={laid} src={src} at={shares} onOpen={(e) => { setShares(null); open(e); }} onClose={() => setShares(null)} />}
      {gaps && <MissingPop laid={laid} src={src} onClose={() => setGaps(false)} />}
    </div>
  );
}

/** The sheet's name, changed where it stands. */
function Title({ title, onName }: { title: string; onName: (title: string) => void }) {
  const [words, setWords] = useState(title);
  const keep = () => { const now = cleanTitle(words); if (!now) setWords(title); else if (now !== title) onName(now); };
  return (
    <input value={words} onChange={(e) => setWords(e.target.value)} onBlur={keep} maxLength={TITLE_MAX} aria-label="The sheet's name" autoComplete="off" enterKeyHint="done"
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      className="-mx-2 w-[calc(100%+1rem)] rounded-xl bg-transparent px-2 py-1 font-display text-2xl leading-tight outline-none hover:bg-card-2 focus:bg-card focus:ring-2 focus:ring-signal" />
  );
}
