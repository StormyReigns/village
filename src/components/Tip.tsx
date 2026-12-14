'use client';

import { cloneElement, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * The one tooltip (Matt, 2026-12-12: one style and one behavior everywhere; never a `title` attribute).
 * - Style: `.tip` in globals.css, and each skin's version of it: one background, text size, padding, corner,
 *   pointer and width, whatever it's on.
 * - Behavior: with a mouse it shows after a short pause on hover, and on keyboard focus; on a touch screen a tap
 *   shows it. It closes when the pointer leaves, on a tap or click anywhere else, on Escape, or when anything scrolls.
 * - Placement: under what it describes, or above it near the bottom of the screen, with a gap, so it never covers it.
 * It's drawn above the page, so scrolling rows and panels can't clip it.
 *
 * `bare` adds no box of its own around the trigger (display: contents), for a trigger whose layout must not
 * change: a link in a grid, a list row.
 */
export function Tip({ text, className = '', bare = false, children }: {
  text: React.ReactNode; className?: string; bare?: boolean; children: React.ReactNode;
  /** No longer used: every tooltip has the one style. Kept so older calls still compile. */
  tint?: string;
}) {
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ x: number; y: number; below: boolean; nose: number; skin?: string } | null>(null);

  const show = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(true), DELAY); };
  const hide = () => { clearTimeout(timer.current); setOpen(false); setPlace(null); };
  useEffect(() => () => clearTimeout(timer.current), []);

  // Closes on Escape, a tap or click anywhere else, scrolling, or the window changing size.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) hide(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', hide, { capture: true, passive: true });
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', hide, { capture: true });
      window.removeEventListener('resize', hide);
    };
  }, [open]);

  // A touch screen has no hover: a tap shows it at once, and it stays until a tap somewhere else.
  const touched = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    clearTimeout(timer.current);
    setOpen(true);
  };
  const entered = (e: React.PointerEvent) => { if (e.pointerType === 'mouse') show(); };
  const left = (e: React.PointerEvent) => { if (e.pointerType === 'mouse') hide(); };

  // Place it under the trigger (or above, near the bottom of the screen), kept on screen.
  useLayoutEffect(() => {
    if (!open || !wrap.current || !bubble.current) return;
    const t = bare ? around(wrap.current) : wrap.current.getBoundingClientRect();
    const b = bubble.current.getBoundingClientRect();
    const below = t.bottom + b.height + GAP + 8 < window.innerHeight;
    const center = t.left + t.width / 2;
    const x = Math.min(Math.max(8, center - b.width / 2), window.innerWidth - b.width - 8);
    // Drawn outside the game's screens, so it takes their skin along (docs/skins.md).
    const skin = wrap.current.closest('[data-skin]')?.getAttribute('data-skin') ?? undefined;
    setPlace({ x, y: below ? t.bottom + GAP : t.top - b.height - GAP, below, nose: center - x, skin });
  }, [open, bare]);

  // Nothing to say (a hint that only shows some of the time): just the trigger.
  if (text == null || text === '' || text === false) return <>{children}</>;

  const trigger = isValidElement<{ 'aria-describedby'?: string }>(children)
    ? cloneElement(children, { 'aria-describedby': open ? id : undefined })
    : children;

  return (
    <span ref={wrap} className={(bare ? 'contents ' : 'inline-flex ') + className}
      onPointerEnter={entered} onPointerLeave={left} onPointerDown={touched} onFocus={show} onBlur={hide}>
      {trigger}
      {open && createPortal(
        <div ref={bubble} id={id} role="tooltip" data-skin={place?.skin}
          style={{ left: place?.x ?? -9999, top: place?.y ?? -9999 }}
          className={'tip pointer-events-none fixed z-(--z-pop) ' + (place ? 'tip-in' : 'opacity-0')}>
          <span aria-hidden="true" className={'tip-roof ' + (place?.below === false ? 'tip-roof-down' : '')} style={{ left: place?.nose ?? 0 }} />
          {text}
        </div>,
        document.body,
      )}
    </span>
  );
}

/** The box around everything inside a `bare` tip (it has no box of its own). */
function around(el: HTMLElement) {
  const rects = [...el.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width || r.height);
  if (!rects.length) return el.getBoundingClientRect();
  const left = Math.min(...rects.map((r) => r.left)), top = Math.min(...rects.map((r) => r.top));
  const right = Math.max(...rects.map((r) => r.right)), bottom = Math.max(...rects.map((r) => r.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/** The pause before a tooltip shows on hover. */
const DELAY = 350;
/** The space between a tooltip and what it describes. */
const GAP = 12;
