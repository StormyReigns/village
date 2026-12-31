'use client';

import { useEffect, useRef } from 'react';
import { Check, X } from 'lucide-react';
import type { Entry } from '@/data/pages';
import { Overlay } from '@/components/Overlay';
import { Piece } from '@/components/Piece';
import { TieChips } from './TieChips';
import { Empty, Gem } from './things';
import type { Party } from './useParty';

// A member's class steps (docs/blocks/planner.md, "Cards"), opened from the class on their card, which shows only the one they're heading
// for: every tier in the ladder's order, with a tick for reached, and a way to pick or change each.

export function ClassSteps({ party, unit, onPick, onShowSpoilers, onClose }: { party: Party; unit: Entry; onPick: (band: string) => void; onShowSpoilers: () => void; onClose: () => void }) {
  const { ladder, bands, roster, ticks, toggle, toggleStep, classTiesOf, thingOf } = party, box = useRef<HTMLDivElement>(null);
  const { build } = party.withOf(unit), shown = ladder!.bands.filter((b) => bands.includes(b) || build.classes?.[b]), hidden = ladder!.bands.length - shown.length;
  const color = `var(--${roster.classes!.page.tint})`;
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      // A class's card opened on top closes first.
      const top = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].at(-1);
      if (e.key === 'Escape' && top === box.current) onClose();
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); if (was?.isConnected) was.focus({ preventScroll: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);
  return (
    <Overlay onClose={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${unit.name}’s classes`} onClick={(e) => e.stopPropagation()}
        className="rise thin-scroll max-h-[85dvh] w-full overflow-y-auto overscroll-contain rounded-t-[2rem] bg-card px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 shadow-soft outline-none sm:max-w-md sm:rounded-[2rem]">
        <div className="flex items-center gap-3 px-1 pb-2">
          <h2 className="min-w-0 flex-1 truncate font-display text-xl leading-tight">{unit.name}’s classes</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="tap relative grid size-9 shrink-0 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>
        <ol className="divide-y divide-line">
          {shown.map((band) => {
            const step = build.classes?.[band], cls = step ? ladder!.byId.get(step.id) : undefined, ties = cls && !step!.done ? classTiesOf(cls) : [];
            return (
              <li key={band} className="py-2">
                <div className="flex items-center gap-2">
                  {cls ? <Gem thing={thingOf(`${roster.classes!.block.id}.${cls.id}`, cls.name)} outline={!step!.done} size={38} flat label={`Open ${cls.name}`} />
                    : <Empty name={band} size={38} label={`Pick a ${band} class for ${unit.name}`} onPress={() => onPick(band)} />}
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block text-xs text-muted">{band}</span>
                    <span className={'block font-bold ' + (cls ? '' : 'text-muted')}>{cls?.name ?? 'None picked'}</span>
                    {cls && ladder!.exam(cls) && <span className="block text-xs text-muted">{ladder!.exam(cls)}</span>}
                  </span>
                  {cls && <button type="button" onClick={() => onPick(band)} aria-label={`Change ${cls.name}`} className="tap relative rounded-full px-2 py-1 text-sm font-bold underline underline-offset-2">Change</button>}
                  {cls && (
                    <button type="button" role="checkbox" aria-checked={Boolean(step!.done)} aria-label={`Reached: ${cls.name}`} onClick={() => toggleStep(unit, band)}
                      className="tap relative grid w-14 shrink-0 justify-items-center gap-0.5">
                      <Piece size={24} color={color} outline={!step!.done}>{step!.done ? <Check size={11} strokeWidth={3} aria-hidden="true" /> : ''}</Piece>
                      <span className="text-[11px] font-bold leading-none">Reached</span>
                    </button>
                  )}
                </div>
                {ties.length > 0 && <TieChips ties={ties} ticks={ticks} toggle={toggle} color={color} label={`${cls!.name} needs`} />}
              </li>
            );
          })}
        </ol>
        {hidden > 0 && <p className="mt-2 px-1 text-sm text-muted">{hidden} more {hidden === 1 ? 'tier' : 'tiers'} hidden as spoilers. <button type="button" onClick={onShowSpoilers} className="font-bold underline underline-offset-2">Show them</button></p>}
      </div>
    </Overlay>
  );
}
