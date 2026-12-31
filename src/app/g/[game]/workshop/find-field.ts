import type { MouseEvent } from 'react';
import { showRow } from '@/components/app/find-entry';

/**
 * Set up: a tap on a part of the preview brings that field's row into view and rings it for a moment (docs/workshop.md, "Tap the
 * preview to find a field"). It only points: the part's own tap (numbers open the comparing table, a picture opens over the
 * screen) is stopped. A spoiler's cover still lifts. A part without a row here, like the example of a field being added, is left be.
 */
export function findField(part: string, e: MouseEvent<HTMLElement>) {
  const tapped = e.target as Element;
  // Something the card opened over the page sends its taps here too.
  if (!e.currentTarget.contains(tapped)) return;
  const row = e.currentTarget.closest('[data-split]')?.querySelector<HTMLElement>(`[data-field-row="${CSS.escape(part)}"]`);
  if (!row) return;
  if (!tapped.closest('.spoiler-cover, summary')) { e.preventDefault(); e.stopPropagation(); }
  showRow(row);
}
