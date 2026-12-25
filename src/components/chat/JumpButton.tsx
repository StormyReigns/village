'use client';

import { useEffect, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { badgeText } from '@/lib/chat-bubble';
import { NEW_PART } from '@/lib/new-part';

/** "↓ 12 new" over the bottom of a chat's messages (Build 38): how many new ones are further down, and the way to the
 *  newest. With none, a plain arrow once you've scrolled up a screen. It hangs from the list's bottom edge, so it's above
 *  the reply box and the phone's keyboard wherever those are. */
export function JumpButton({ list }: { list: HTMLElement | null }) {
  const [below, setBelow] = useState({ n: 0, far: false });
  useEffect(() => {
    if (!list) return;
    let frame = 0;
    const count = () => {
      frame = 0;
      const edge = list.getBoundingClientRect().bottom - 8, left = list.scrollHeight - list.scrollTop - list.clientHeight;
      const n = left > 2 ? [...list.querySelectorAll(':scope > [data-new=""]')].filter((row) => row.getBoundingClientRect().top >= edge).length : 0;
      const far = list.clientHeight > 0 && left >= list.clientHeight * NEW_PART.jumpScreens;
      setBelow((b) => (b.n === n && b.far === far ? b : { n, far }));
    };
    const soon = () => { frame ||= requestAnimationFrame(count); };
    const sizes = new ResizeObserver(soon), rows = new MutationObserver(soon);
    sizes.observe(list);
    rows.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-new'] });
    list.addEventListener('scroll', soon, { passive: true });
    soon();
    return () => { cancelAnimationFrame(frame); sizes.disconnect(); rows.disconnect(); list.removeEventListener('scroll', soon); };
  }, [list]);

  if (!list || (!below.n && !below.far)) return null;
  const go = () => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Cards that fill in on the way down make the chat longer: it ends at the newest, unless they stop it.
    const over = new AbortController(), stop = () => over.abort();
    for (const ev of ['wheel', 'touchstart', 'keydown'] as const) list.addEventListener(ev, stop, { signal: over.signal, passive: true });
    list.addEventListener('scrollend', () => { list.scrollTop = list.scrollHeight; stop(); }, { signal: over.signal });
    list.scrollTo({ top: list.scrollHeight, behavior: still ? 'auto' : 'smooth' });
  };
  return (
    <div className="relative h-0">
      {/* Pressing it leaves the cursor in the box, so the keyboard stays up. */}
      <button type="button" data-jump onMouseDown={(e) => e.preventDefault()} onClick={go}
        aria-label={below.n ? `${badgeText(below.n)} new ${below.n === 1 ? 'message' : 'messages'} below. Go to the newest` : 'Go to the newest message'}
        className={'jump-in absolute bottom-3 left-1/2 inline-flex h-11 min-w-11 -translate-x-1/2 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-sm font-bold shadow-soft ring-1 '
          + (below.n ? 'bg-(--forum-accent,var(--signal)) px-4 text-[#15171c] ring-ink/15 hover:brightness-105' : 'bg-card text-ink ring-line hover:ring-ink')}>
        <ArrowDown size={18} aria-hidden="true" />{below.n > 0 && <span>{badgeText(below.n)} new</span>}
      </button>
    </div>
  );
}
