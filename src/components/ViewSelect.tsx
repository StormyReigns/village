'use client';

import { RotateCcw } from 'lucide-react';
import type { ViewSettingMeta } from './useViewSetting';

// The controls for view settings (src/components/useViewSetting.ts): a dropdown that marks the player's last
// pick, and the chip that says a setting isn't the default ("Sorted by Speed · Reset").

/** "Sorted by Best speed · Reset": shown beside a sort or filter while it isn't the default. Yellow, the player's choice. */
export function ResetChip({ label, onReset, className = '' }: { label: string; onReset: () => void; className?: string }) {
  return (
    <span className={'inline-flex shrink-0 items-center gap-1 rounded-full bg-signal/25 py-0.5 pl-2.5 pr-1 text-xs font-bold text-ink ring-1 ring-signal ' + className}>
      <span className="max-w-48 truncate">{label}</span>
      <span aria-hidden="true" className="opacity-60">·</span>
      <button type="button" onClick={onReset} className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 underline-offset-2 hover:bg-signal/40 hover:underline">
        <RotateCcw size={11} aria-hidden="true" />Reset<span className="sr-only">: {label}</span>
      </button>
    </span>
  );
}

export interface ViewOption { value: string; label: string }

/**
 * A view setting as a dropdown. Its options; the player's last pick (other than the default) reads "· last used"
 * but isn't chosen; and, while the setting isn't the default, a ResetChip beside it. `chip` words the chip
 * ("Sorted by", "Ranked by", "Grouped by").
 */
export function ViewSelect({ value, onChange, meta, options, label, chip, className = '', selectClass = '', noCapture = false }: {
  value: string; onChange: (v: string) => void; meta: ViewSettingMeta<string>; options: ViewOption[];
  label: string; chip: string; className?: string; selectClass?: string;
  /** Left out of "Copy as image" pictures. */
  noCapture?: boolean;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <span data-capture-hide={noCapture || undefined} className={'inline-flex flex-wrap items-center gap-2 ' + className}>
      <label>
        <span className="sr-only">{label}</span>
        <select value={value} onChange={(e) => onChange(e.target.value)}
          className={selectClass || 'rounded-full bg-card-2 px-3 py-2 text-sm font-bold ring-1 ring-line'}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}{o.value === meta.last && o.value !== value ? ' · last used' : ''}</option>
          ))}
        </select>
      </label>
      {!meta.isDefault && current && <ResetChip label={`${chip} ${current.label.replace(/^(By|Group by) /, '')}`} onReset={meta.reset} />}
    </span>
  );
}
