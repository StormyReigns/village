'use client';

import { EyeOff } from 'lucide-react';
import { undo, usePicture } from './store';

const WORDS = { blurred: 'Under review', removed: 'Picture taken down', swapped: null } as const;

/** What a picture that isn't showing as usual says: over the middle of a big one (its box is `relative`), or as a line under a piece (`under`). */
export function PictureNote({ src, under = false }: { src: string | null | undefined; under?: boolean }) {
  const p = usePicture(src);
  if (!p) return null;
  const words = p.mine ? 'You reported this' : WORDS[p.state];
  if (!words) return null;
  const { mine } = p;
  const inner = (
    <span data-picture-note={p.state} className={'inline-flex max-w-full items-center gap-1.5 rounded-full bg-card text-sm font-bold text-ink ring-1 ring-line ' + (under ? 'min-h-8 px-3' : 'min-h-9 px-3 shadow-soft')}>
      <EyeOff size={14} className="shrink-0" aria-hidden="true" /> <span className="truncate">{words}</span>
      {mine && mine.id > 0 && <button type="button" onClick={(e) => { e.stopPropagation(); undo(mine.id); }} className="tap pointer-events-auto underline underline-offset-2">Undo</button>}
    </span>
  );
  return under ? <p data-capture-hide className="mt-2 flex">{inner}</p>
    : <span className="pointer-events-none absolute inset-0 z-2 grid place-items-center p-2">{inner}</span>;
}
