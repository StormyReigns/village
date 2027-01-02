'use client';

import { useEffect, useRef } from 'react';
import { useKeyboard } from '@/components/forum/useKeyboard';

/** Keeps the foot of the front page's stage on a phone's screen (Build 79, docs/home.md, "The row that stays"). The stage itself is
 *  what sticks, all but its foot above the header, so the search in it is the one search there is. This stands right after the stage and
 *  tells the stylesheet two things: how tall the stage is, and when it's stuck. Written on the stage directly: nothing is drawn
 *  again, and only as the row shows or goes. */
export function FindPin() {
  const mark = useRef<HTMLSpanElement>(null);
  // What a search finds ends above the keyboard, which an iPhone lays over the page.
  useKeyboard('fit');
  useEffect(() => {
    const end = mark.current, stage = end?.previousElementSibling as HTMLElement | null;
    if (!end || !stage) return;
    const root = getComputedStyle(document.documentElement);
    // Where the row ends: the header's one line here, then the row (both set in globals.css).
    const line = parseFloat(root.getPropertyValue('--row-h')) + parseFloat(root.getPropertyValue('--gems-h'));
    const size = new ResizeObserver(() => {
      stage.style.setProperty('--find-h', `${stage.offsetHeight}px`);
      stage.dataset.pins = '';
    });
    size.observe(stage);
    // The mark keeps the place the stage's end would have. Above the line, the stage is stuck; anything lower counts as seen, even
    // off a short screen, so one long jump can't be missed.
    const watch = new IntersectionObserver((seen) => { stage.toggleAttribute('data-pinned', !seen.at(-1)!.isIntersecting); }, { rootMargin: `-${line}px 0px 99999px` });
    watch.observe(end);
    return () => { size.disconnect(); watch.disconnect(); delete stage.dataset.pins; delete stage.dataset.pinned; };
  }, []);
  return <span ref={mark} aria-hidden="true" className="-mb-px block h-px" />;
}
