'use client';

import { useRef } from 'react';

/**
 * A Block's stats as one compact row (Build 4, 2026-12-19): a small box per stat under its short name. Type a number;
 * Enter (or Tab) moves to the next. Pasting a row of numbers ("20 6 3 8 7", or cells copied from a sheet) fills them in
 * order from the box pasted into. A box left empty means "not known yet".
 */
export function StatRow({ defs, values, onChange }: {
  defs: { key: string; label: string }[];
  values: Record<string, number> | undefined;
  /** New values by stat key, as typed ('' clears one). */
  onChange: (vals: Record<string, string>) => void;
}) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const next = (i: number) => boxes.current[i + 1]?.focus();
  return (
    <div className="flex flex-wrap gap-x-1.5 gap-y-2">
      {defs.map((d, i) => (
        <label key={d.key} className="grid w-14 justify-items-center gap-0.5">
          <span className="max-w-full truncate text-[11px] font-bold uppercase text-muted">{d.label}</span>
          <input ref={(el) => { boxes.current[i] = el; }} type="number" inputMode="decimal" value={values?.[d.key] ?? ''}
            aria-label={d.label}
            onChange={(e) => onChange({ [d.key]: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); next(i); } }}
            onPaste={(e) => {
              const nums = e.clipboardData.getData('text').trim().split(/[\s,;|]+/).map((n) => n.replace(/%$/, '')).filter(Boolean);
              if (nums.length < 2 || nums.some((n) => !Number.isFinite(Number(n)))) return;
              e.preventDefault();
              onChange(Object.fromEntries(nums.slice(0, defs.length - i).map((n, j) => [defs[i + j].key, n])));
              boxes.current[Math.min(i + nums.length, defs.length - 1)]?.focus();
            }}
            className="w-full rounded-xl bg-card-2 px-1 py-1.5 text-center tabular-nums ring-1 ring-line outline-none [appearance:textfield] focus:ring-2 focus:ring-sky [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
        </label>
      ))}
    </div>
  );
}
