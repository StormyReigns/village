'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Check, ChevronDown } from 'lucide-react';
import { useSkin } from '@/components/useSkin';
import { SKINS } from '@/lib/skins';
import { Tip } from '@/components/Tip';
import { useHomeSide } from '@/components/app/useHomeSide';

/**
 * The game's name in the top bar, with a chevron beside it that opens "Look" (docs/skins.md): this device's skin
 * for the game. The whole app changes at once, so the menu stays open while you try the looks, and a tap anywhere
 * else (or Escape) puts it away. `children` is the name itself; the menu lines up under it.
 * On phones it also holds which side of the bottom bar the Home button sits on (Build 23, src/lib/home-side.ts).
 */
export function LookMenu({ gameId, children }: { gameId: string; children: ReactNode }) {
  const [skin, setSkin] = useSkin(gameId);
  const [side, setSide] = useHomeSide();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const path = usePathname();
  const current = SKINS.find((s) => s.id === skin) ?? SKINS[0];

  // A new screen closes it (the name is a link to the app's front page).
  const [seenPath, setSeenPath] = useState(path);
  if (path !== seenPath) { setSeenPath(path); setOpen(false); }

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div ref={box} className="relative min-w-0">
      {/* On a phone the name takes two short lines and the chevron follows its last word, so it costs the name no
          width; wider screens put the name on one line with the chevron beside it. The chevron's tap area reaches
          past its line without making the line taller. */}
      <div className="text-sm font-bold leading-tight max-sm:line-clamp-2 sm:flex sm:min-w-0 sm:items-center sm:text-base">
        {children}
        <Tip bare text="Change the look"><button type="button" aria-expanded={open} aria-haspopup="true" aria-label={`Look: ${current.label}`}
          onClick={() => setOpen(!open)}
          className="-my-2 ml-0.5 inline-block shrink-0 rounded-full px-1 py-2 align-middle text-white/75 hover:bg-white/10 hover:text-white sm:my-0 sm:grid sm:size-7 sm:place-items-center sm:p-0">
          <ChevronDown size={16} aria-hidden="true" className={'transition-transform ' + (open ? 'rotate-180' : '')} />
        </button></Tip>
      </div>
      {open && (
        <div role="group" aria-label="Look"
          className="pop absolute left-0 top-full z-40 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-card p-1.5 text-ink">
          <p className="px-2.5 pb-1 pt-1.5 text-xs font-bold text-muted">Look</p>
          {SKINS.map((s) => (
            <button key={s.id} type="button" aria-pressed={skin === s.id} onClick={() => setSkin(s.id)}
              className={'flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left ' + (skin === s.id ? 'bg-card-2' : 'hover:bg-card-2')}>
              <span className="grid size-5 shrink-0 place-items-center">{skin === s.id && <Check size={16} strokeWidth={2.6} aria-hidden="true" />}</span>
              <span className="min-w-0">
                <span className="block text-sm font-bold">{s.label}</span>
                <span className="block text-xs text-muted">{s.hint}</span>
              </span>
            </button>
          ))}
          <div role="group" aria-label="Home button side" className="mt-1 border-t border-line pt-1 lg:hidden">
            <p className="px-2.5 pb-1 pt-1.5 text-xs font-bold text-muted">Home button</p>
            <div className="grid grid-cols-2 gap-1 px-1 pb-1">
              {(['left', 'right'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} data-home-side-pick={s}
                  className={'flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-bold ' + (side === s ? 'bg-card-2' : 'hover:bg-card-2')}>
                  {side === s && <Check size={15} strokeWidth={2.6} aria-hidden="true" />}{s === 'left' ? 'Left' : 'Right'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
