'use client';

import { useEffect, useRef, useState } from 'react';
import { holdFocus } from '@/lib/focus';

/**
 * Put in a sheet, it keeps the keyboard there while it's drawn (src/lib/focus.ts). Every `Overlay` has one; only something that covers
 * the page without one (the Workshop's editor on a phone, a map full screen) puts it in itself. `onEscape`: closes the sheet.
 */
export function FocusHold({ onEscape }: { onEscape?: () => void }) {
  const here = useRef<HTMLSpanElement>(null);
  // What was pressed to open it, read as it's first drawn: a text box in the sheet can take the keyboard before any effect runs.
  const [from] = useState(() => (typeof document === 'undefined' ? null : document.activeElement));
  const escape = useRef(onEscape);
  useEffect(() => { escape.current = onEscape; });
  useEffect(() => {
    const box = here.current?.parentElement;
    return box ? holdFocus(box, from, () => escape.current) : undefined;
  }, [from]);
  return <span ref={here} hidden />;
}
