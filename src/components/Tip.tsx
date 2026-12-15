'use client';

import { cloneElement, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CONTROL, HOLD_MS, HOLD_SLOP, LINK, TOUCH_TIP_MS, edgeFor, touchKind } from '@/lib/tip';

/**
 * The one tooltip (Matt, 2026-12-12: one style and one behavior everywhere; never a `title` attribute). The rules
 * are in CLAUDE.md ("Tooltips") and src/lib/tip.ts.
 * - Style: `.tip` in globals.css, and each skin's version of it.
 * - With a mouse: shows after a short pause on hover (and on keyboard focus), beside what it describes, under it
 *   or above it near the bottom of the screen, with a gap, so it never covers it.
 * - On touch (Matt, 2026-12-14: on Items a tap on "MT" sorted and then a tip covered the numbers): a tap on a
 *   control (button, sort header, filter, toggle) only does its action; holding it shows the tip, and the tap that
 *   would follow is cancelled. A tip on something that only explains (a badge, a time, a heat cell, or a trigger
 *   marked `explain`, like an (i) icon) shows on a tap. Links and `mouseOnly` triggers (drag handles) show none,
 *   since the phone owns their long-press. A touch tip sits at the screen edge farther from the finger, never over
 *   the data it's about, and what it describes gets a ring meanwhile.
 * - It closes on the next tap or click anywhere (the trigger too), on Escape, when anything scrolls, when the
 *   window changes size, when the pointer leaves, and after a few seconds on touch.
 * It's drawn above the page, so scrolling rows and panels can't clip it.
 *
 * `bare` adds no box of its own around the trigger (display: contents), for a trigger whose layout must not
 * change: a link in a grid, a list row.
 */
export function Tip({ text, className = '', bare = false, explain = false, mouseOnly = false, children }: {
  text: React.ReactNode; className?: string; bare?: boolean;
  /** The trigger exists only to explain (an (i) icon): a tap shows the tip on touch, though it's a button. */
  explain?: boolean;
  /** No tip on touch at all: a drag handle, whose hold starts a drag. */
  mouseOnly?: boolean;
  children: React.ReactNode;
  /** No longer used: every tooltip has the one style. Kept so older calls still compile. */
  tint?: string;
}) {
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hold = useRef<{ x: number; y: number; t: ReturnType<typeof setTimeout> } | null>(null);
  // The touch that closed an open tip: its own pointerdown on the trigger mustn't open it again.
  const closedBy = useRef(-1);
  const ringed = useRef<Element | null>(null);
  const [open, setOpen] = useState<false | 'beside' | { edge: 'top' | 'bottom' }>(false);
  const [place, setPlace] = useState<{ x: number; y: number; below: boolean; nose: number; skin?: string } | { edge: 'top' | 'bottom'; off: number; skin?: string } | null>(null);

  const unring = () => { ringed.current?.removeAttribute('data-tip-ring'); ringed.current = null; };
  const show = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen('beside'), DELAY); };
  const hide = () => { clearTimeout(timer.current); stopHold(); unring(); setOpen(false); setPlace(null); };
  const stopHold = () => { if (hold.current) clearTimeout(hold.current.t); hold.current = null; };
  useEffect(() => () => { clearTimeout(timer.current); stopHold(); unring(); }, []);

  // Closes on Escape, a tap or click anywhere (the trigger too), scrolling, the window changing size, and on touch
  // after a few seconds.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    const onDown = (e: PointerEvent) => {
      // A mouse press on the trigger is the click it was hovering for: close, and stay closed until it's left.
      if (wrap.current?.contains(e.target as Node)) closedBy.current = e.timeStamp;
      hide();
    };
    // A scroll of the page, or of a box the trigger is in. Another box gliding on its own (the chip row keeping the
    // current chip in view) isn't the player scrolling.
    const onScroll = (e: Event) => {
      const t = e.target;
      if (t === document || t === window || (t instanceof Node && wrap.current && t.contains(wrap.current))) hide();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', hide);
    const auto = typeof open === 'object' ? setTimeout(hide, TOUCH_TIP_MS) : undefined;
    return () => {
      clearTimeout(auto);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hide only touches refs and setters
  }, [open]);

  // A touch: on a control, holding it shows the tip (and cancels the tap that follows); elsewhere a tap shows it.
  const touched = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || closedBy.current === e.timeStamp) return;
    const target = e.target as Element;
    const ctl = target.closest(CONTROL);
    const inside = ctl && wrap.current?.contains(ctl) ? ctl : null;
    const kind = touchKind({ explain, mouseOnly, control: inside ? (inside.matches(LINK) ? 'link' : 'other') : null });
    if (kind === 'none') return;
    const atEdge = () => {
      clearTimeout(timer.current);
      ringed.current = inside ?? ringTarget(wrap.current, target);
      ringed.current?.setAttribute('data-tip-ring', '');
      setOpen({ edge: edgeFor(e.clientY, window.innerHeight) });
    };
    if (kind === 'tap') { atEdge(); return; }
    stopHold();
    hold.current = { x: e.clientX, y: e.clientY, t: setTimeout(() => { hold.current = null; atEdge(); swallowClick(); }, HOLD_MS) };
  };
  const moved = (e: React.PointerEvent) => {
    if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > HOLD_SLOP) stopHold();
  };
  const entered = (e: React.PointerEvent) => { if (e.pointerType === 'mouse' && closedBy.current < 0) show(); };
  const left = (e: React.PointerEvent) => { if (e.pointerType === 'mouse') { closedBy.current = -1; hide(); } };
  // Keyboard focus only: a tap focuses a button on some phones, and that mustn't show the tip.
  const focused = (e: React.FocusEvent) => { if ((e.target as Element).matches(':focus-visible')) show(); };

  // Place it beside the trigger (under it, or above near the bottom of the screen), kept on screen; on touch, at
  // the chosen edge.
  useLayoutEffect(() => {
    if (!open || !wrap.current || !bubble.current) return;
    // Drawn outside the game's screens, so it takes their skin along (docs/skins.md).
    const skin = wrap.current.closest('[data-skin]')?.getAttribute('data-skin') ?? undefined;
    if (typeof open === 'object') { setPlace({ edge: open.edge, skin, off: edgeOffset(open.edge) }); return; }
    const t = bare ? around(wrap.current) : wrap.current.getBoundingClientRect();
    const b = bubble.current.getBoundingClientRect();
    const below = t.bottom + b.height + GAP + 8 < window.innerHeight;
    const center = t.left + t.width / 2;
    const x = Math.min(Math.max(8, center - b.width / 2), window.innerWidth - b.width - 8);
    setPlace({ x, y: below ? t.bottom + GAP : t.top - b.height - GAP, below, nose: center - x, skin });
  }, [open, bare]);

  // Nothing to say (a hint that only shows some of the time): just the trigger.
  if (text == null || text === '' || text === false) return <>{children}</>;

  const trigger = isValidElement<{ 'aria-describedby'?: string }>(children)
    ? cloneElement(children, { 'aria-describedby': open ? id : undefined })
    : children;
  const edge = place && 'edge' in place ? place : null;
  const beside = place && !('edge' in place) ? place : null;

  return (
    <span ref={wrap} data-tip="" className={(bare ? 'contents ' : 'inline-flex ') + className}
      onPointerEnter={entered} onPointerLeave={left} onPointerDown={touched} onPointerMove={moved} onPointerUp={stopHold} onPointerCancel={stopHold}
      onFocus={focused} onBlur={hide}>
      {trigger}
      {open && createPortal(
        <div ref={bubble} id={id} role="tooltip" data-skin={place?.skin}
          style={edge ? { [edge.edge]: edge.off } : { left: beside?.x ?? -9999, top: beside?.y ?? -9999 }}
          className={'tip pointer-events-none fixed z-(--z-pop) ' + (edge ? `tip-edge tip-edge-${edge.edge} ` : '') + (place ? 'tip-in' : 'opacity-0')}>
          {beside && <span aria-hidden="true" className={'tip-roof ' + (beside.below ? '' : 'tip-roof-down')} style={{ left: beside.nose }} />}
          {text}
        </div>,
        document.body,
      )}
    </span>
  );
}

/** How far in from the screen's edge a touch tip sits: past the top bar, or above the phone's bottom bar of Pages. */
function edgeOffset(edge: 'top' | 'bottom') {
  if (edge === 'top') {
    const bar = document.querySelector<HTMLElement>('.top-bar');
    const pos = bar ? getComputedStyle(bar).position : '';
    return bar && (pos === 'sticky' || pos === 'fixed') ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
  }
  const nav = [...document.querySelectorAll<HTMLElement>('nav[aria-label="Pages"]')].find((n) => getComputedStyle(n).position === 'fixed' && getComputedStyle(n).display !== 'none');
  return nav ? Math.max(0, window.innerHeight - nav.getBoundingClientRect().top) : 0;
}

/** What a touch tip rings:the trigger's own box, or in a `bare` tip the child that was touched. */
function ringTarget(wrapEl: HTMLElement | null, target: Element): Element | null {
  if (!wrapEl) return null;
  if (!wrapEl.classList.contains('contents')) return wrapEl;
  let el: Element | null = target;
  while (el && el.parentElement !== wrapEl) el = el.parentElement;
  return el;
}

/** After a hold has shown a control's tip, the tap the finger lifting would make is cancelled. */
function swallowClick() {
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); done(); };
  // Android opens a menu on a long hold; a control has nothing for it.
  const menu = (e: Event) => e.preventDefault();
  // The click comes just after the finger lifts; a lift with no click (a cancelled touch) mustn't leave the guard up
  // to eat a later tap.
  const lifted = () => { clearTimeout(t); t = setTimeout(done, 400); };
  const done = () => {
    clearTimeout(t);
    window.removeEventListener('click', stop, true);
    window.removeEventListener('contextmenu', menu, true);
    window.removeEventListener('pointerup', lifted, true);
    window.removeEventListener('pointercancel', lifted, true);
  };
  window.addEventListener('click', stop, true);
  window.addEventListener('contextmenu', menu, true);
  window.addEventListener('pointerup', lifted, true);
  window.addEventListener('pointercancel', lifted, true);
  let t = setTimeout(done, 15000);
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
