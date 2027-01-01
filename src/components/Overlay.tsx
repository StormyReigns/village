'use client';

import { useLayoutEffect, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { lockScroll, unlockScroll } from '@/lib/scroll-lock';
import { FocusHold } from './FocusHold';
import { SkinPortal } from './SkinPortal';

const noop = () => () => {};

/** True once running in the browser (false on the server and while hydrating), with no extra render. */
export function useInBrowser() {
  return useSyncExternalStore(noop, () => true, () => false);
}

/** Holds the page still while `on` (src/lib/scroll-lock.ts). Taken as the sheet is drawn, before the browser paints
 *  or takes another touch, so a page still gliding from a flick stops before the sheet shows. */
export function useScrollLock(on = true) {
  useLayoutEffect(() => {
    if (!on) return;
    lockScroll();
    return unlockScroll;
  }, [on]);
}

/** The usual look: a dim, slightly blurred page, the sheet up from the bottom on a phone and centered on a computer. */
export const SHEET = 'flex items-end justify-center bg-ink/30 backdrop-blur-sm sm:items-center sm:p-6';

/**
 * Every sheet and modal sits in one of these (CLAUDE.md, "Layers"): drawn at the end of <body> on the sheet layer
 * (--z-sheet), above everything on the page, in the skin of the screen it was opened from (SkinPortal). The page
 * behind is dimmed (`className`, SHEET by default), holds still (useScrollLock, iPhone too), and a tap on it calls
 * `onClose`. The sheet itself should stop its clicks from reaching here (onClick={(e) => e.stopPropagation()}).
 * `layer` lifts it to another layer, e.g. "toast".
 * It holds the keyboard while it's open (FocusHold): focus moves in, Tab stays inside, Escape closes the one on top, and focus goes
 * back to what opened it. So a sheet needs no Escape of its own.
 */
export function Overlay({ onClose, children, className = SHEET, style, layer = 'sheet', lock = true, hold = true, escape = true, plain, ...rest }: {
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  layer?: 'sheet' | 'toast';
  /** Hold the page still (on by default). */
  lock?: boolean;
  /** Hold the keyboard (on by default). Off for one that's in the page while closed. */
  hold?: boolean;
  /** Escape closes it (on by default). Off for a sheet that listens itself, because the key does more there. */
  escape?: boolean;
  /** A chat, which no skin restyles (SkinPortal). */
  plain?: boolean;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'className' | 'style' | 'onClick' | 'children'>) {
  const here = useInBrowser();
  useScrollLock(lock && here);
  if (!here) return null;
  return (
    <SkinPortal plain={plain}>
      {/* Clicks stop here: the sheet lives elsewhere in the page, but React still passes its clicks up to whatever
          opened it (a card, a link), which mustn't react to them. */}
      <div {...rest} className={'overlay fixed inset-0 overscroll-contain ' + className}
        style={{ zIndex: `var(--z-${layer})`, ...style }}
        onClick={(e) => { e.stopPropagation(); onClose?.(); }}>
        {children}
        {hold && <FocusHold onEscape={escape ? onClose : undefined} />}
      </div>
    </SkinPortal>
  );
}
