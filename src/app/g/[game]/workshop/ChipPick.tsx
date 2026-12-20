'use client';

import { useState } from 'react';

/** How many chips show before typing narrows them down. */
const SHOWN = 8;

/**
 * Picking over typing (Build 4, 2026-12-19): a field's likely values as chips, most used first, and a small box
 * at the end to type one. Typing filters the chips; Enter (or leaving the box) keeps what was typed, so a new value
 * is never more than a few letters away. Tapping the picked chip again clears it. Used for tags without a list of
 * choices, and for a place or time, whose chips are the entries of the Block it points at.
 */
export function ChipPick({ value, options, onChange, label, more = 'Type to find or add' }: {
  value: string;
  /** Most likely first. */
  options: string[];
  onChange: (v: string) => void;
  label: string;
  /** What the typing box says before anything is typed. */
  more?: string;
}) {
  const [typed, setTyped] = useState('');
  const v = value.trim(), t = typed.trim().toLowerCase();
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const matches = options.filter((o) => !t || o.toLowerCase().includes(t));
  // The picked value always shows, first, even when it's new or past the first few.
  const chips = [...(v && !matches.slice(0, SHOWN).some((o) => same(o, v)) && (!t || v.toLowerCase().includes(t)) ? [v] : []), ...matches.slice(0, SHOWN)];
  const keep = () => {
    if (!typed.trim()) return;
    // A typed name that matches a chip takes the chip's spelling.
    onChange(options.find((o) => same(o, typed.trim())) ?? typed.trim());
    setTyped('');
  };
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {chips.map((o) => {
        const on = Boolean(v) && same(o, v);
        return (
          <button key={o} type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? '' : o)}
            className={'rounded-full px-2.5 py-0.5 text-[13px] font-bold ring-1 ' + (on ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-ink')}>{o}</button>
        );
      })}
      {t && matches.length > SHOWN && <span className="text-xs text-muted">and {matches.length - SHOWN} more</span>}
      <input value={typed} onChange={(e) => setTyped(e.target.value)}
        placeholder={!t && options.length > SHOWN ? `${options.length - SHOWN} more: type to find or add` : chips.length ? more : `${more.replace(/ or add$/, '')}…`}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); keep(); } if (e.key === 'Escape') setTyped(''); }}
        onBlur={keep} aria-label={`${label}: type to find or add`}
        className="min-w-36 flex-1 rounded-full bg-card-2 px-3 py-0.5 text-[13px] ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-sky" />
    </div>
  );
}

/** Values by how often they're used, most first (ties keep their first order). */
export function byUse(values: (string | undefined)[]): string[] {
  const counts = new Map<string, { n: number; at: number; v: string }>();
  values.forEach((raw, i) => {
    const v = raw?.trim();
    if (!v) return;
    const k = v.toLowerCase();
    const c = counts.get(k);
    if (c) c.n++; else counts.set(k, { n: 1, at: i, v });
  });
  return [...counts.values()].sort((a, b) => b.n - a.n || a.at - b.at).map((c) => c.v);
}
