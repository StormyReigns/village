'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ListPlus, Plus, Trash2, X } from 'lucide-react';
import type { Choice } from '@/data/pages';
import { choicesOf } from '@/lib/fields';
import { SYMBOLS } from '@/lib/block-types';
import { BlockIcon } from '@/components/Icon';
import { Overlay } from '@/components/Overlay';

interface Row { id: number; name: string; about: string; was: string; rewards: { at: string; what: string }[]; every: string; makes: string; also: string[]; symbol: string }

/**
 * A tag's list of choices, made in a panel that slides out from Set up (Matt, 2026-11-15): the
 * builder types the choices (Beginner, Specialty, Advanced...), each with optional info, and puts
 * them in order. Then whoever adds or fixes an entry picks one instead of typing it. On a Classes
 * Block the band tag's list is the ladder: its bands in this order, each headed by its info's
 * first line, with the rest a tap away.
 *
 * Quick to fill: Enter adds the next one, and pasting several lines adds each ("Beginner: Level 5"
 * puts what's after the colon in the info). The values entries already use are one tap away.
 */
export function ChoiceList({ label, choices, used, bands, counted = false, filtering = false, symbols = false, onDone, onClose }: {
  label: string; choices?: Choice[];
  /** What entries already have in this tag, and how many use each. */
  used: [string, number][];
  /** This tag is a Classes Block's bands, so the order and info shape the ladder. */
  bands: boolean;
  /** A Checklist's counted tag: each choice can have rewards along the way and come in sets (docs/blocks/checklist.md, the board). */
  counted?: boolean;
  /** A Checklist filter tag: each choice can count as others ("Either age" as Child and Adult). */
  filtering?: boolean;
  /** An Items tag: each choice can have a symbol, shown by every item with it (src/lib/tag-symbols.ts). */
  symbols?: boolean;
  onDone: (choices: Choice[]) => void; onClose: () => void;
}) {
  const next = useRef(0);
  const row = (name: string, about = '', c?: Choice): Row => ({
    id: next.current++, name, about, was: name,
    rewards: (c?.rewards ?? []).map((r) => ({ at: String(r.at), what: r.what })), every: c?.every ? String(c.every) : '', makes: c?.makes ?? '', also: c?.also ?? [], symbol: c?.symbol ?? '',
  });
  const [rows, setRows] = useState<Row[]>(() => choicesOf({ choices }).map((c) => row(c.name, c.about ?? '', c)));
  const [adding, setAdding] = useState('');
  const [focusId, setFocusId] = useState<number | null>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const has = (n: string) => rows.some((r) => r.name.trim().toLowerCase() === n.trim().toLowerCase());
  const count = (n: string) => used.find(([v]) => v.trim().toLowerCase() === n.trim().toLowerCase())?.[1] ?? 0;
  const missing = used.filter(([v]) => !has(v));

  useEffect(() => { addRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => {
    if (focusId === null) return;
    document.getElementById(`choice-about-${focusId}`)?.focus();
    setFocusId(null);
  }, [focusId]);

  // One line or several: "Name: info" puts the info in, and names already there are skipped.
  const addLines = (text: string) => {
    const fresh: Row[] = [];
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const at = line.indexOf(':');
      const name = (at > 0 ? line.slice(0, at) : line).trim();
      if (!name || has(name) || fresh.some((r) => r.name.toLowerCase() === name.toLowerCase())) continue;
      fresh.push(row(name, at > 0 ? line.slice(at + 1).trim() : ''));
    }
    if (fresh.length) setRows([...rows, ...fresh]);
    setAdding('');
  };
  const patch = (id: number, p: Partial<Row>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= rows.length) return;
    const n = [...rows];
    [n[i], n[j]] = [n[j], n[i]];
    setRows(n);
  };
  const done = () => onDone(rows.map((r): Choice => {
    const rewards = r.rewards.map((x) => ({ at: Math.floor(Number(x.at)), what: x.what.trim() })).filter((x) => x.at > 0 && x.what).sort((a, b) => a.at - b.at);
    const every = Math.floor(Number(r.every));
    return {
      name: r.name.trim(), ...(r.about.trim() ? { about: r.about.trim() } : {}),
      ...(rewards.length ? { rewards } : {}), ...(every > 1 && r.makes.trim() ? { every, makes: r.makes.trim() } : {}),
      ...((counted || symbols) && r.symbol ? { symbol: r.symbol } : {}),
      // Counts as: only other choices still on the list, by their names now.
      ...(() => { const also = r.also.filter((a) => a !== r.was && rows.some((x) => x.was === a)).map((a) => rows.find((x) => x.was === a)!.name.trim()).filter(Boolean); return also.length ? { also } : {}; })(),
    };
  }).filter((c) => c.name));
  const setReward = (r: Row, i: number, p: Partial<{ at: string; what: string }>) => patch(r.id, { rewards: r.rewards.map((x, j) => (j === i ? { ...x, ...p } : x)) });

  return (
    <Overlay className="flex justify-end" role="dialog" aria-modal="true" aria-label={`Choices for ${label}`}>
      <button type="button" aria-label="Close without changes" onClick={onClose} className="absolute inset-0 bg-ink/30" />
      <div className="slide-in relative flex h-full w-full max-w-md flex-col bg-card shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">Choices</p>
            <h2 className="truncate font-display text-xl leading-tight">{label}</h2>
          </div>
          <button type="button" onClick={done} className="btn-primary rounded-full px-4 py-2 text-sm font-bold">Done</button>
          <button type="button" onClick={onClose} aria-label="Close without changes" className="grid size-9 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={18} aria-hidden="true" /></button>
        </div>

        <div className="workbench grid grid-cols-1 flex-1 content-start gap-3 overflow-y-auto p-4">
          <p className="text-sm text-muted">
            {bands
              ? 'These are the ladder\'s bands, top to bottom. Builders pick one for each class. The first line of the info shows at the top of the band (what it takes); the rest opens with a tap.'
              : 'Builders pick one of these when they add or fix an entry, so everyone uses the same words. Info is optional.'}
          </p>

          {rows.length > 0 && (
            <ol className="grid grid-cols-1 gap-2">
              {rows.map((r, i) => {
                const n = count(r.was);
                const renamed = r.was && r.name.trim().toLowerCase() !== r.was.trim().toLowerCase();
                return (
                  <li key={r.id} className="grid grid-cols-1 gap-1.5 rounded-2xl bg-card p-2.5 ring-1 ring-ink">
                    <div className="flex items-center gap-1.5">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-paper">{i + 1}</span>
                      <input value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} aria-label={`Choice ${i + 1}`} maxLength={60}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setFocusId(r.id); } }}
                        className="min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-sm font-bold outline-none" />
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${r.name || 'this'} up`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30"><ArrowUp size={15} aria-hidden="true" /></button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move ${r.name || 'this'} down`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30"><ArrowDown size={15} aria-hidden="true" /></button>
                      <button type="button" onClick={() => setRows(rows.filter((x) => x.id !== r.id))} aria-label={`Remove ${r.name || 'this choice'}`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-berry"><Trash2 size={15} aria-hidden="true" /></button>
                    </div>
                    <textarea id={`choice-about-${r.id}`} value={r.about} onChange={(e) => patch(r.id, { about: e.target.value })} rows={r.about.includes('\n') ? 3 : 2} maxLength={600}
                      aria-label={`Info about ${r.name || `choice ${i + 1}`}`}
                      placeholder={bands ? 'Optional: what it takes, e.g. Level 20 · Renown 4\nMore lines open with a tap' : 'Optional info about it'}
                      className="rounded-xl px-2.5 py-1.5 text-sm outline-none" />
                    {filtering && rows.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-muted">Also counts as</span>
                        {rows.filter((x) => x.id !== r.id && x.name.trim()).map((x) => {
                          const on = r.also.includes(x.was);
                          return (
                            <button key={x.id} type="button" aria-pressed={on} onClick={() => patch(r.id, { also: on ? r.also.filter((a) => a !== x.was) : [...r.also, x.was] })}
                              className={'rounded-full px-2.5 py-1 font-bold ring-1 ' + (on ? 'bg-signal ring-ink' : 'bg-card ring-line hover:ring-ink')}>{x.name}</button>
                          );
                        })}
                      </div>
                    )}
                    {symbols && (
                      <details className="text-xs">
                        <summary className="flex w-fit cursor-pointer items-center gap-1.5 rounded-full bg-card-2 px-3 py-1.5 font-bold">
                          {r.symbol ? <><BlockIcon name={r.symbol} size={15} /> Change its symbol</> : 'Pick a symbol'}
                        </summary>
                        <SymbolRow name={r.name} value={r.symbol} onPick={(symbol) => patch(r.id, { symbol })} />
                      </details>
                    )}
                    {counted && (
                      <div className="grid gap-1.5 rounded-xl bg-card-2 p-2 text-xs">
                        <span className="font-bold">Symbol on its counter</span>
                        <SymbolRow name={r.name} value={r.symbol} onPick={(symbol) => patch(r.id, { symbol })} />
                        <span className="font-bold">Rewards along the way</span>
                        {r.rewards.map((x, j) => (
                          <div key={j} className="flex items-center gap-1.5">
                            <span className="text-muted">At</span>
                            <input value={x.at} onChange={(e) => setReward(r, j, { at: e.target.value.replace(/[^0-9]/g, '') })} inputMode="numeric" aria-label={`Reward ${j + 1} for ${r.name}: at how many`} placeholder="10" className="w-14 rounded-lg bg-card px-2 py-1 text-sm outline-none ring-1 ring-line" />
                            <span className="text-muted">you get</span>
                            <input value={x.what} onChange={(e) => setReward(r, j, { what: e.target.value })} maxLength={60} aria-label={`Reward ${j + 1} for ${r.name}: what you get`} placeholder="e.g. a bigger wallet" className="min-w-0 flex-1 rounded-lg bg-card px-2 py-1 text-sm outline-none ring-1 ring-line" />
                            <button type="button" onClick={() => patch(r.id, { rewards: r.rewards.filter((_, k) => k !== j) })} aria-label={`Remove reward ${j + 1}`} className="grid size-7 place-items-center rounded-full text-muted hover:text-berry"><Trash2 size={13} aria-hidden="true" /></button>
                          </div>
                        ))}
                        <button type="button" onClick={() => patch(r.id, { rewards: [...r.rewards, { at: '', what: '' }] })} className="inline-flex items-center gap-1 justify-self-start font-bold"><Plus size={13} aria-hidden="true" /> Add a reward</button>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-muted">Every</span>
                          <input value={r.every} onChange={(e) => patch(r.id, { every: e.target.value.replace(/[^0-9]/g, '') })} inputMode="numeric" aria-label={`${r.name}: how many make a set`} placeholder="4" className="w-12 rounded-lg bg-card px-2 py-1 text-sm outline-none ring-1 ring-line" />
                          <span className="text-muted">make one</span>
                          <input value={r.makes} onChange={(e) => patch(r.id, { makes: e.target.value })} maxLength={30} aria-label={`${r.name}: what a set makes`} placeholder="e.g. Heart (optional)" className="min-w-0 flex-1 rounded-lg bg-card px-2 py-1 text-sm outline-none ring-1 ring-line" />
                        </div>
                      </div>
                    )}
                    {n > 0 && (
                      <p className="text-xs text-muted">
                        {renamed ? <>{n} {n === 1 ? 'entry still says' : 'entries still say'} “{r.was}”. They show it as not on the list until they&apos;re fixed.</> : <>Used by {n} {n === 1 ? 'entry' : 'entries'}.</>}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          <div className="grid grid-cols-1 gap-1.5 rounded-2xl bg-card p-2.5 ring-1 ring-line">
            <label htmlFor="choice-add" className="flex items-center gap-1.5 text-sm font-bold"><Plus size={15} aria-hidden="true" /> {rows.length ? 'Add another' : 'Add the first choice'}</label>
            <div className="flex gap-2">
              <input id="choice-add" ref={addRef} value={adding} onChange={(e) => setAdding(e.target.value)} maxLength={600}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLines(adding); } }}
                onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t.includes('\n')) { e.preventDefault(); addLines(t); } }}
                placeholder={bands ? 'e.g. Beginner' : 'A choice, then Enter'} className="min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-sm outline-none" />
              <button type="button" onClick={() => addLines(adding)} disabled={!adding.trim()} className="rounded-full bg-ink px-4 py-1.5 text-sm font-bold text-paper disabled:opacity-40">Add</button>
            </div>
            <p className="text-xs text-muted">Enter adds it and keeps you here for the next one. Paste several lines to add them all.</p>
          </div>

          {missing.length > 0 && (
            <button type="button" onClick={() => setRows([...rows, ...missing.map(([v]) => row(v))])}
              className="flex items-start gap-2 rounded-2xl bg-card p-2.5 text-left text-sm ring-1 ring-line hover:ring-ink">
              <ListPlus size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span><span className="font-bold">Add what entries already use</span>: {missing.map(([v, n]) => `${v} (${n})`).join(', ')}</span>
            </button>
          )}

          <p className="text-xs text-muted">Done keeps the list in this setup; Save setup puts it in the app.{rows.length === 0 ? ' With no choices, builders can type anything, as before.' : ''}</p>
        </div>
      </div>
    </Overlay>
  );
}

/** Every symbol to pick from, small; the picked one again clears it. */
function SymbolRow({ name, value, onPick }: { name: string; value: string; onPick: (symbol: string) => void }) {
  return (
    <div role="radiogroup" aria-label={`Symbol for ${name}`} className="mt-1 flex flex-wrap gap-0.5">
      {SYMBOLS.map((sym) => (
        <button key={sym} type="button" role="radio" aria-checked={value === sym} aria-label={sym} onClick={() => onPick(value === sym ? '' : sym)}
          className={'grid size-9 place-items-center rounded-full ' + (value === sym ? 'bg-ink text-paper' : 'text-muted hover:bg-card hover:text-ink')}>
          <BlockIcon name={sym} size={14} />
        </button>
      ))}
    </div>
  );
}
