'use client';

import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, Pencil, Plus, X } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { allColumns, CHIP_MAX, cleanChip, cleanColumn, COLUMN_MAX, MAX_CHIPS, MAX_OWN, newKey, shownColumns, type Chip, type Column, type OwnColumn, type Sheet, type SheetSource } from '@/lib/player-sheets';
import { Pop } from './SheetParts';

/** Which columns show, and in what order. Dragged by the grip, or moved with the arrows. */
export function ColumnsPop({ sheet, src, onChange, onEdit, onAdd, onClose }: {
  sheet: Sheet; src: SheetSource; onChange: (columns: string[] | undefined) => void; onEdit: (key: string) => void; onAdd: () => void; onClose: () => void;
}) {
  const shown = shownColumns(sheet, src), hidden = allColumns(sheet, src).filter((c) => !shown.some((s) => s.key === c.key));
  const keys = shown.map((c) => c.key);
  const list = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const put = (key: string, to: number) => {
    const next = keys.filter((k) => k !== key);
    next.splice(Math.max(0, Math.min(to, next.length)), 0, key);
    if (next.join('\n') !== keys.join('\n')) onChange(next);
  };
  const dragTo = (key: string, y: number) => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('li[data-key]') ?? [])].filter((r) => r.dataset.key !== key);
    put(key, rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 < y; }).length);
  };
  const round = 'grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-25';
  const edit = (c: Column) => c.own && <button type="button" onClick={() => onEdit(c.own!.key)} aria-label={`Change ${c.label}`} className={round}><Pencil size={15} aria-hidden="true" /></button>;
  const name = (c: Column) => <span className="min-w-0 flex-1 truncate font-bold">{c.label}{c.spoiler && <span className="ml-1.5 text-xs font-normal text-muted">spoiler</span>}</span>;
  return (
    <Pop title="Columns" onClose={onClose} foot={<>
      <button type="button" onClick={onAdd} disabled={sheet.own.length >= MAX_OWN} className="btn-add inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold disabled:opacity-50"><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> Your own</button>
      <span className="flex-1" />
      <button type="button" onClick={onClose} className="btn-primary h-11 rounded-full px-6 text-sm font-bold">Done</button>
    </>}>
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted">Showing</h3>
      <ul ref={list} aria-label="Columns that show" className="mt-1 divide-y divide-line">
        {shown.map((c, i) => (
          <li key={c.key} data-key={c.key} className={'flex items-center ' + (dragging === c.key ? 'rounded-xl bg-signal/20' : '')}>
            <Tip bare mouseOnly text="Drag to move"><span aria-hidden="true" className="grid h-11 w-7 shrink-0 cursor-grab touch-none place-items-center text-muted active:cursor-grabbing"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(c.key); }} onPointerMove={(e) => { if (dragging === c.key) dragTo(c.key, e.clientY); }}
              onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}><GripVertical size={17} /></span></Tip>
            {name(c)}{edit(c)}
            <button type="button" onClick={() => put(c.key, i - 1)} disabled={!i} aria-label={`Move ${c.label} earlier`} className={round}><ArrowUp size={15} aria-hidden="true" /></button>
            <button type="button" onClick={() => put(c.key, i + 1)} disabled={i === shown.length - 1} aria-label={`Move ${c.label} later`} className={round}><ArrowDown size={15} aria-hidden="true" /></button>
            <button type="button" onClick={() => onChange(keys.filter((k) => k !== c.key))} aria-label={`Hide ${c.label}`} className={round}><Eye size={16} aria-hidden="true" /></button>
          </li>
        ))}
        {!shown.length && <li className="py-2 text-sm text-muted">Only the names show.</li>}
      </ul>
      {hidden.length > 0 && <>
        <h3 className="mt-4 text-xs font-bold uppercase tracking-wide text-muted">Not showing</h3>
        <ul aria-label="Columns that don't show" className="mt-1 divide-y divide-line">
          {hidden.map((c) => <li key={c.key} className="flex items-center pl-2 text-muted">{name(c)}{edit(c)}<button type="button" onClick={() => onChange([...keys, c.key])} aria-label={`Show ${c.label}`} className={round}><EyeOff size={16} aria-hidden="true" /></button></li>)}
        </ul>
      </>}
      {sheet.columns && <button type="button" onClick={() => onChange(undefined)} className="mt-4 text-sm font-bold underline underline-offset-2">Back to the usual columns</button>}
    </Pop>
  );
}

/** One of the player's own columns: its name, and the chips they'll tap. Words are typed here once and never in the sheet. */
export function OwnColumnPop({ sheet, column, onSave, onDelete, onClose }: { sheet: Sheet; column?: OwnColumn; onSave: (c: OwnColumn) => void; onDelete?: () => void; onClose: () => void }) {
  const [name, setName] = useState(column?.name ?? '');
  const [chips, setChips] = useState<Chip[]>(column?.chips ?? []);
  // What goes in each row: chips to tap, or a number to count. Chosen once, when the column is made.
  const [counts, setCounts] = useState(column?.kind === 'number');
  const [typed, setTyped] = useState('');
  const [sure, setSure] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  /** With what's typed put in: several at once with commas between. One that's there already isn't added again. */
  const withTyped = () => {
    const out = [...chips];
    for (const w of typed.split(/[,\n]/).map(cleanChip)) if (w && out.length < MAX_CHIPS && !out.some((c) => c.name.toLowerCase() === w.toLowerCase())) out.push({ key: newKey(out), name: w });
    return out;
  };
  const add = () => { setChips(withTyped()); setTyped(''); box.current?.focus(); };
  const ready = cleanColumn(name) && (counts || chips.length > 0 || cleanChip(typed.replace(/,/g, ' ')));
  const save = () => {
    if (!ready) return;
    if (counts) { onSave({ key: column?.key ?? newKey(sheet.own), name: cleanColumn(name), chips: [], kind: 'number' }); return; }
    // A chip renamed to nothing keeps the name it had.
    const named = withTyped().map((c) => ({ key: c.key, name: cleanChip(c.name) || column?.chips.find((x) => x.key === c.key)?.name || '' })).filter((c) => c.name);
    onSave({ key: column?.key ?? newKey(sheet.own), name: cleanColumn(name), chips: named });
  };
  const used = column ? sheet.rows.filter((r) => r.set[column.key]?.length).length : 0;
  const input = 'min-w-0 bg-card text-base outline-none ring-1 ring-line placeholder:text-muted focus:ring-2 focus:ring-signal ';
  return (
    <Pop title={column ? 'Change your column' : 'A column of your own'} onClose={onClose} foot={<>
      {column && onDelete && !sure && <button type="button" onClick={() => (used ? setSure(true) : onDelete())} className="text-sm font-bold text-muted underline underline-offset-2 hover:text-berry">Delete column</button>}
      {sure && <button type="button" onClick={onDelete} className="text-left text-sm font-bold text-berry underline underline-offset-2">Delete it, and what’s in it on {used} {used === 1 ? 'row' : 'rows'}</button>}
      <span className="flex-1" />
      <button type="button" onClick={save} disabled={!ready} className="btn-primary h-11 shrink-0 rounded-full px-6 text-sm font-bold disabled:opacity-50">{column ? 'Done' : 'Add column'}</button>
    </>}>
      <label className="grid gap-1 text-sm font-bold">Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={COLUMN_MAX} placeholder="Purpose" autoComplete="off" autoFocus={!column} className={input + 'h-11 rounded-xl px-3 font-normal'}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); box.current?.focus(); } }} />
      </label>
      {!column && <div role="group" aria-label="What goes in each row" className="mt-4 grid grid-cols-2 gap-1.5">
        {([[false, 'Chips', 'Words to tap'], [true, 'A number', 'How many, or what it cost']] as const).map(([on, word, more]) => (
          <button key={word} type="button" aria-pressed={counts === on} onClick={() => setCounts(on)} className={'rounded-xl px-3 py-2 text-left ring-1 ' + (counts === on ? 'bg-card-2 ring-2 ring-ink' : 'bg-card ring-line hover:ring-ink')}>
            <span className="block text-sm font-bold">{word}</span><span className="block text-xs text-muted">{more}</span>
          </button>
        ))}
      </div>}
      {counts ? <p className="mt-4 text-sm text-muted">Each row gets a number you tap up and down, or type. They’re added up under the sheet.</p> : <>
      <p className="mt-4 text-sm font-bold">Chips <span className="font-normal text-muted">to tap on each row</span></p>
      {chips.length > 0 && (
        <ul aria-label="Chips" className="mt-1.5 grid gap-1.5">
          {chips.map((c) => (
            <li key={c.key} className="flex items-center gap-1">
              <input value={c.name} onChange={(e) => setChips(chips.map((x) => (x.key === c.key ? { ...x, name: e.target.value } : x)))} maxLength={CHIP_MAX} aria-label={`Chip ${c.name}`} autoComplete="off" className={input + 'h-10 flex-1 rounded-full px-3.5'} />
              <button type="button" onClick={() => setChips(chips.filter((x) => x.key !== c.key))} aria-label={`Remove ${c.name}`} className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:text-berry"><X size={15} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      {chips.length < MAX_CHIPS && (
        <form className="mt-1.5 flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) add(); else save(); }}>
          <input ref={box} value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="New chip" placeholder={chips.length ? 'Another' : 'Grow, Water, Build'} enterKeyHint="done" autoComplete="off" className={input + 'h-10 flex-1 rounded-full px-3.5'} />
          <button type="submit" disabled={!typed.trim()} className="btn-add inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-bold disabled:opacity-50"><Plus size={14} strokeWidth={2.5} aria-hidden="true" /> Add</button>
        </form>
      )}
      <p className="mt-2 text-xs text-muted">Several at once: put commas between them.</p>
      </>}
    </Pop>
  );
}
