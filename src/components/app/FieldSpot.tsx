'use client';

import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';

/**
 * What a tap on a field's part of a card does, in the one place that asks: a Block's Set up, where it finds the field's row
 * (docs/workshop.md, "Tap the preview to find a field"). Unset everywhere else, and then a card has nothing extra in it.
 */
export const FieldSpots = createContext<((part: string, e: MouseEvent<HTMLElement>) => void) | null>(null);

/** One field's part of a card, by its key (`fieldPart`). Its box is never drawn (`contents`), so the card looks the same with it.
 *  A part a waiting update can change has this from its GhostMark already. */
export function FieldSpot({ k, inline = false, children }: { k: string; inline?: boolean; children: ReactNode }) {
  const find = useContext(FieldSpots);
  if (!find) return <>{children}</>;
  const Tag = inline ? 'span' : 'div';
  // On the way down, so it comes before what the part itself does with a tap.
  return <Tag data-field-part={k} className="contents" onClickCapture={(e: MouseEvent<HTMLElement>) => find(k, e)}>{children}</Tag>;
}
