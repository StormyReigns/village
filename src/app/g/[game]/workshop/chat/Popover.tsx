'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { SkinPortal } from '@/components/SkinPortal';

/** Whether the last thing pressed was a key: only then does a menu that opens show where focus is. */
let byKey = false;
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => { byKey = true; }, true);
  for (const press of ['pointerdown', 'touchstart']) document.addEventListener(press, () => { byKey = false; }, { capture: true, passive: true });
}

/** What the keyboard can reach in the box. */
const REACH = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]';
const reachable = (el: HTMLElement | null) => [...(el?.querySelectorAll<HTMLElement>(REACH) ?? [])].filter((x) => x.tabIndex >= 0 && x.getClientRects().length > 0);

/**
 * A small box that floats beside a button (the reaction picker, a message's "…" menu), over
 * the chat rather than inside it. It opens below the button, or above when there's no room,
 * stays on screen, and closes on a click anywhere else, on Escape, or when the chat scrolls. In the game app it keeps
 * the screen's skin (SkinPortal), e.g. the Home button's menus (Build 22).
 * With the keyboard, focus starts on the first link or button in it. It sits at the end of the page, so Tab past its last one (or back
 * past its first) closes it and returns to its button, and the next Tab goes on from there.
 */
export function Popover({ anchor, at: point, open, onClose, align = 'end', label, boxClassName = '', style, children }: {
  anchor: RefObject<HTMLElement | null>;
  /** Opens at this point on the screen instead (a right-click). */
  at?: { x: number; y: number };
  open: boolean;
  onClose: () => void;
  /** Line up with the button's left edge ('start') or right edge ('end'). */
  align?: 'start' | 'end';
  label: string;
  /** Extra classes for the box (the Home button's menu opens with its own motion). */
  boxClassName?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const px = point?.x, py = point?.y;
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);

  // Place it once it's drawn and its size is known.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = px === undefined ? anchor.current?.getBoundingClientRect() : new DOMRect(px, py, 0, 0), b = box.current?.getBoundingClientRect();
      if (!a || !b) return;
      const gap = px === undefined ? 6 : 2, edge = 8;
      // What's in view: a phone's keyboard covers the rest.
      const vv = window.visualViewport, screen = Math.min(window.innerHeight, vv && vv.scale < 1.02 ? vv.offsetTop + vv.height : Infinity);
      const below = a.bottom + gap + b.height <= screen - edge;
      const top = Math.min(screen - b.height - edge, below ? a.bottom + gap : Math.max(edge, a.top - gap - b.height));
      const left = Math.min(Math.max(edge, align === 'end' && px === undefined ? a.right - b.width : a.left), window.innerWidth - b.width - edge);
      setAt({ top, left });
    };
    place();
    // "More" makes the picker taller: place it again when its size changes.
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    if (box.current) ro?.observe(box.current);
    // A phone's keyboard going away makes room: placed again, not closed.
    window.visualViewport?.addEventListener('resize', place);
    return () => { ro?.disconnect(); window.visualViewport?.removeEventListener('resize', place); };
  }, [open, anchor, align, px, py]);

  // Focus moves into the box when it opens, and back to its button when it closes, unless
  // you've already clicked something else.
  useEffect(() => {
    if (!open) return;
    const button = anchor.current, el = box.current;
    if (el && !byKey) el.dataset.noRing = '';
    requestAnimationFrame(() => (reachable(el)[0] ?? el)?.focus({ preventScroll: true }));
    return () => {
      if (document.activeElement === document.body || el?.contains(document.activeElement)) button?.focus({ preventScroll: true });
    };
  }, [open, anchor]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !anchor.current?.contains(t)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      delete box.current?.dataset.noRing;
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key !== 'Tab' || !box.current?.contains(document.activeElement)) return;
      const all = reachable(box.current), end = e.shiftKey ? all[0] : all.at(-1);
      if (!end || document.activeElement === end || (e.shiftKey && document.activeElement === box.current)) { e.preventDefault(); onClose(); }
    };
    // Only what its button is in: the phone's Page bar nudging itself aside isn't the chat scrolling.
    const scroll = (e: Event) => { if (!anchor.current || (e.target as Node).contains(anchor.current)) onClose(); };
    const width = window.innerWidth;
    const resized = () => { if (window.innerWidth !== width) onClose(); };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', resized);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', resized);
    };
  }, [open, onClose, anchor]);

  if (!open || typeof document === 'undefined') return null;
  return (
    <SkinPortal><div ref={box} role="dialog" aria-label={label} tabIndex={-1}
      className={`fixed outline-none z-(--z-pop) rounded-2xl bg-card p-1 text-ink shadow-soft ring-1 ring-line ${boxClassName}`}
      style={at ? { ...style, top: at.top, left: at.left } : { ...style, top: 0, left: 0, visibility: 'hidden' }}>
      {children}
    </div></SkinPortal>
  );
}

/** One line in a floating menu: an icon, the words, and an optional note under them. */
export function MenuItem({ onClick, icon, children, note, tone = 'plain', disabled, on }: {
  onClick: () => void; icon: ReactNode; children: ReactNode; note?: string; tone?: 'plain' | 'bad'; disabled?: boolean; /** One of a few to pick from: whether it's the one. */ on?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={on}
      className={'flex items-start gap-2 rounded-xl px-3 py-1.5 pointer-coarse:min-h-11 pointer-coarse:items-center text-left font-bold hover:bg-card-2 disabled:opacity-50 ' + (tone === 'bad' ? 'text-berry' : '')}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span>{children}{note && <span className="block text-xs font-normal text-muted">{note}</span>}</span>
    </button>
  );
}
