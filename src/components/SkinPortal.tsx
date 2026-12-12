'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Draws its children over the whole page (a portal into <body>), so nothing scrolling can clip them, and brings
 * along the skin of the screen it was opened from (docs/skins.md), the way tooltips do (Tip.tsx). Outside a skinned
 * screen (the Workshop) it brings nothing. The wrapper takes no space (display: contents); skins leave out their
 * backdrop for it (.skin-portal).
 */
export function SkinPortal({ children }: { children: ReactNode }) {
  const here = useRef<HTMLSpanElement>(null);
  const [skin, setSkin] = useState<string>();
  // Before the first paint, so the clean look never flashes.
  useLayoutEffect(() => { setSkin(here.current?.closest('[data-skin]')?.getAttribute('data-skin') ?? undefined); }, []);
  return (
    <>
      <span ref={here} hidden />
      {createPortal(<div data-skin={skin} className="skin-portal contents">{children}</div>, document.body)}
    </>
  );
}
