'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { Tint } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { Overlay } from '@/components/Overlay';
import { EntryPiece } from '@/components/EntryPiece';
import { initials } from '@/components/app/entries';
import type { SourceRow } from '@/lib/player-sheets';
import { wordColor } from '@/lib/skins';

// Small parts the sheet's screens share (docs/blocks/planner.md, "Sheets").

/** An entry as its piece, from the little a sheet is sent about it. */
export function EntryMark({ e, tint, size }: { e: SourceRow; tint: Tint; size: number }) {
  return (
    // Its name is always written beside it, so its initials aren't read out as well.
    <span aria-hidden="true" className="inline-flex shrink-0">
      <EntryPiece size={size} color={`var(--${tint})`} image={e.i} frame={e.f}>
        {e.i ? null : e.y ? <BlockIcon name={e.y} size={Math.round(size * 0.24)} strokeWidth={2.4} /> : initials(e.n)}
      </EntryPiece>
    </span>
  );
}

/** A soft tint, the same for the same value. */
export const tinted = (tint: Tint): React.CSSProperties => ({ background: `var(--${tint}-soft)`, color: wordColor(`var(--${tint})`), boxShadow: `inset 0 0 0 1px color-mix(in srgb, var(--${tint}) 32%, transparent)` });

export const pill = 'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold sm:h-9 sm:px-3 ';
export const quiet = pill + 'bg-card ring-1 ring-line hover:ring-ink disabled:opacity-50 ';

/** A sheet over the page, from the bottom on a phone: its name, what's in it, and a bar at the end for its main button. */
export function Pop({ title, onClose, children, foot, tall = false }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; tall?: boolean }) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) close.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={'rise flex max-h-[88dvh] w-full flex-col rounded-t-[2rem] bg-card shadow-soft sm:max-h-[84dvh] sm:rounded-[2rem] ' + (tall ? 'h-[88dvh] sm:max-w-3xl' : 'sm:max-w-md')}>
        <div className="flex shrink-0 items-center gap-3 px-5 pb-1 pt-4">
          <h2 className="min-w-0 flex-1 truncate font-display text-2xl leading-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="tap grid size-9 shrink-0 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className={'thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 ' + (foot ? 'pb-4' : 'pb-[max(1.5rem,env(safe-area-inset-bottom))]')}>{children}</div>
        {foot && <div className="flex shrink-0 items-center gap-3 border-t border-line px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">{foot}</div>}
      </div>
    </Overlay>
  );
}
