'use client';

import { X } from 'lucide-react';
import { useShowNotes } from './shows';

/** Said once when an update you kept in your own view was turned down or taken back (shows.ts). */
export function ShowNotes({ gameId }: { gameId: string }) {
  const [notes, clear] = useShowNotes(gameId);
  if (!notes.length) return null;
  return (
    <div role="status" data-show-notes className="mt-3 flex items-start gap-2 rounded-2xl bg-card px-4 py-3 text-sm ring-1 ring-line">
      <div className="min-w-0 flex-1 grid gap-1">{notes.map((n, i) => <p key={i}>{n}</p>)}</div>
      <button type="button" onClick={clear} aria-label="Dismiss" className="tap grid size-7 shrink-0 place-items-center rounded-full hover:bg-card-2"><X size={15} aria-hidden="true" /></button>
    </div>
  );
}
