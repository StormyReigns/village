'use client';

import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import type { Crumb } from '@/lib/forum';
import { pressed } from '@/lib/pressed';
import { useSayPath } from './header-path';

/** A path that holds still under a press: a title arriving just then squeezed the parts, and the press landed on the next one. */
export function useHeldPath(parts: Crumb[]) {
  const [held, setHeld] = useState<Crumb[] | null>(() => (pressed() ? parts : null));
  useEffect(() => {
    if (!held) return;
    // Let go while the page was starting.
    if (pressed() === false) { const t = setTimeout(() => setHeld(null), 0); return () => clearTimeout(t); }
    // After the click that a lift makes.
    const free = () => setTimeout(() => setHeld(null), 0);
    window.addEventListener('pointerup', free);
    window.addEventListener('pointercancel', free);
    return () => { window.removeEventListener('pointerup', free); window.removeEventListener('pointercancel', free); };
  }, [held]);
  const shown = held ?? parts;
  return { shown, hold: () => setHeld(shown) };
}

/**
 * Where a forum or chat lives, on its one line: Forums › Ocarina of Time › Help › Best Kokiri Sword route. Each part opens
 * that level; the last is where you are, so a tap leaves you there. Where there isn't room the middle parts are cut short,
 * never the last: a long title takes a second line. `onGo` runs as a part is followed, for a chat opened over the page.
 * For a chat over the app, a live window and the Workshop's chat; a forum's own path is in the header (PageLine.tsx).
 */
export function ChatPath({ parts, onGo, label = 'Where this is', here = true }: {
  parts: Crumb[]; onGo?: () => void; label?: string;
  /** Off on a window into a chat that's elsewhere: every part is a way there. */
  here?: boolean;
}) {
  const { shown, hold } = useHeldPath(parts);
  // On a phone the path starts at the forum, so its name and the chat's both have room.
  const first = shown.length > 2 ? ' max-sm:hidden' : '';
  return (
    <nav aria-label={label} onPointerDown={hold} className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center text-[13px] leading-4 text-muted">
        {shown.map((p, i) => {
          const end = i === shown.length - 1, last = here && end;
          return (
            <Fragment key={p.href + i}>
              {i > 0 && <li aria-hidden="true" className={'shrink-0 px-0.5 opacity-60' + (i === 1 ? first : '')}>›</li>}
              {/* Middle parts give way first (down to a letter or two), then the last wraps. The forum's name stays whole with only the chat after it;
                  in the Workshop, whose line has four buttons, there's no room for that on a phone. */}
              <li className={i === 0 ? 'shrink-0' + first : i === 1 && shown.length === 3 ? 'shrink-0' : end ? 'min-w-0 shrink' : 'min-w-9 shrink-[1000]'}>
                <Link href={p.href} scroll={false} aria-current={last ? 'page' : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    if (last || p.go) e.preventDefault();
                    if (last) return;
                    p.go?.();
                    onGo?.();
                  }}
                  className={'px-0.5 font-bold ' + (last ? 'line-clamp-2 break-words text-ink' : 'block truncate py-2.5 pointer-coarse:py-3.5 hover:text-ink hover:underline')}>
                  {p.label}
                </Link>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

/** A chat that is the page: its path is on the header's strip, with the arrows. A heading for screen readers is in the chat already. */
export function ChatName({ parts }: { parts: Crumb[] }) {
  useSayPath(parts);
  return null;
}
