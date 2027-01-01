'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fadeMask } from './ScrollBox';
import { useTakenOver } from './useAddress';
import { glide } from '@/lib/motion';

/**
 * The one way anything scrolls sideways on the site (chips, tabs, shelves, cards), modeled on
 * "Just built" (Matt, 2026-11-29: the standard everywhere). Touchscreens swipe it; a mouse
 * wheel scrolls it sideways. Whenever there's more, on phones and computers alike:
 *  - the edge with more beyond it fades,
 *  - an arrow button sits at that end,
 *  - a thin bar under the row shows how much there is and how far along you are.
 * Nothing shows when everything fits. Only `progress={false}` turns the bar off, for a row
 * that must sit flush on an edge (the Workshop's folder tabs).
 */
export function ScrollRow({ as: Tag = 'div', className = '', label, role, progress = true, chips = 0, children }: {
  as?: 'div' | 'ul' | 'ol' | 'nav'; className?: string; label?: string; role?: string;
  progress?: boolean; children: React.ReactNode;
  /** How many chips a filter row has: six or more never fit a phone, so its bar has a place from the start. */
  chips?: number;
}) {
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  // How much of the row is in view (0 to 1), and how far along it is scrolled (0 to 1).
  const [along, setAlong] = useState({ seen: 1, at: 0 });
  // Sent ready-drawn, a row doesn't know its width yet. One that's sure to run over on a phone holds the bar's
  // place, or everything under it moves down as the bar arrives (Build 74). Any other keeps none: a row that fits has no bar.
  const here = useTakenOver();
  const [hold] = useState(!here && chips >= 6);

  // Before the first paint, not after it: on a busy page "after" was a third of a second later. It only starts watching; nothing's measured here.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      frame = 0;
      const left = el.scrollLeft > 2, right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      // Only a real change redraws the row.
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
      const room = el.scrollWidth - el.clientWidth;
      const seen = Math.min(1, el.clientWidth / Math.max(1, el.scrollWidth)), at = room > 0 ? el.scrollLeft / room : 0;
      setAlong((a) => (Math.abs(a.seen - seen) < 0.001 && Math.abs(a.at - at) < 0.001 ? a : { seen, at }));
    };
    // Measured at most once a frame, never in the middle of the page changing: measuring right after
    // every change made the browser lay out the whole page again for each row (a long Items Page
    // froze for half a second on arrival).
    let frame = 0;
    const later = () => { if (!frame) frame = requestAnimationFrame(update); };
    // A vertical wheel moves the row sideways. Only once the row is at its end in that
    // direction does the wheel go back to scrolling the page.
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const step = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1);
      const room = step > 0 ? el.scrollWidth - el.clientWidth - el.scrollLeft : el.scrollLeft;
      if (room < 1) return;
      e.preventDefault();
      el.scrollLeft += step;
    };
    el.addEventListener('scroll', later, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    // The first measure comes from here too, once the browser has laid the row out anyway.
    // It's drawn at once, in the same frame: the bar arriving a frame later moved everything under the row by 9px (Build 74).
    let first = true;
    const seen = new ResizeObserver(() => { if (first) { first = false; flushSync(update); } else update(); });
    seen.observe(el);
    // What's in the row changes too (a search or a filter): measure again then.
    const changed = new MutationObserver(later);
    changed.observe(el, { childList: true, subtree: true });
    return () => { cancelAnimationFrame(frame); el.removeEventListener('scroll', later); el.removeEventListener('wheel', onWheel); seen.disconnect(); changed.disconnect(); };
  }, []);

  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: glide() });
  };
  // Placed by a box of its own: `tap`, which gives the arrow its 44px on touch, holds the button where it stands.
  const arrow = 'tap grid size-9 place-items-center rounded-full bg-card text-ink shadow-soft ring-1 ring-line hover:ring-ink', at = 'absolute top-1/2 z-10 -translate-y-1/2';

  return (
    // min-w-0: inside a grid or flex column the row scrolls, rather than widening the column.
    <div className="relative min-w-0">
      <Tag ref={ref as never} aria-label={label} role={role} className={'chip-strip overflow-x-auto ' + className} style={fadeMask('horizontal', more.left, more.right)}>{children}</Tag>
      {more.left && <span data-capture-hide className={at + ' -left-2'}><button type="button" onClick={() => go(-1)} aria-label="Scroll left" className={arrow}><ChevronLeft size={18} aria-hidden="true" /></button></span>}
      {more.right && <span data-capture-hide className={at + ' -right-2'}><button type="button" onClick={() => go(1)} aria-label="Scroll right" className={arrow}><ChevronRight size={18} aria-hidden="true" /></button></span>}
      {progress && hold && along.seen === 1 && <div aria-hidden="true" className="mt-1.5 h-0.75 sm:hidden" />}
      {progress && along.seen < 1 && (
        <div data-capture-hide aria-hidden="true" className="mx-auto mt-1.5 h-0.75 w-20 overflow-hidden rounded-full bg-ink/10">
          <div className="h-full rounded-full bg-ink/45" style={{ width: `${along.seen * 100}%`, marginLeft: `${along.at * (1 - along.seen) * 100}%` }} />
        </div>
      )}
    </div>
  );
}
