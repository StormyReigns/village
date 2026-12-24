'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Draws its children over the whole page (a portal into <body>), so nothing scrolling can clip them, and brings
 * along the skin of the screen it was opened from (docs/skins.md), the way tooltips do (Tip.tsx). Outside a skinned
 * screen (the Workshop) it brings nothing. The wrapper takes no space (display: contents); skins leave out their
 * backdrop for it (.skin-portal).
 */
export function SkinPortal({ children, plain = false }: { children: ReactNode; /** Brings only the skin's tint and accent, for a chat over the app (docs/forums.md, "One chat look"). */ plain?: boolean }) {
  const here = useRef<HTMLSpanElement>(null);
  const [skin, setSkin] = useState<string>();
  const [look, setLook] = useState<string>();
  // Before the first paint, so the clean look never flashes.
  useLayoutEffect(() => {
    const from = (mark: string) => here.current?.closest(`[${mark}]`)?.getAttribute(mark) ?? undefined;
    // Opened from a forum or a chat, which only take a skin's tint and accent.
    setSkin(from('data-skin')); setLook(from('data-look'));
  }, []);
  return (
    <>
      <span ref={here} hidden />
      {createPortal(<div data-skin={plain ? undefined : skin} data-look={plain ? skin ?? look ?? 'clean' : look} className="skin-portal contents">{children}</div>, document.body)}
    </>
  );
}
