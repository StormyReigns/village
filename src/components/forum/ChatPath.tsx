import { Fragment } from 'react';
import Link from 'next/link';
import type { Crumb } from '@/lib/forum';

/**
 * Where a forum or chat lives, on its one line: Village › Ocarina of Time › Help › Best Kokiri Sword route. Each part opens
 * that level; the last is where you are, so a tap leaves you there. Where there isn't room the middle parts are cut short,
 * never the last: a long title takes a second line. `onGo` runs as a part is followed, for a chat opened over the page.
 */
export function ChatPath({ parts, onGo, label = 'Where this is', here = true }: {
  parts: Crumb[]; onGo?: () => void; label?: string;
  /** Off on a window into a chat that's elsewhere: every part is a way there. */
  here?: boolean;
}) {
  return (
    <nav aria-label={label} className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center text-[13px] leading-4 text-muted">
        {parts.map((p, i) => {
          const end = i === parts.length - 1, last = here && end;
          return (
            <Fragment key={p.href + i}>
              {i > 0 && <li aria-hidden="true" className="shrink-0 px-0.5 opacity-60">›</li>}
              {/* Middle parts give way first (down to a letter or two), then the last wraps. */}
              <li className={i === 0 ? 'shrink-0' : end ? 'min-w-0 shrink' : 'min-w-9 shrink-[1000]'}>
                <Link href={p.href} scroll={false} aria-current={last ? 'page' : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    if (last || p.go) e.preventDefault();
                    if (last) return;
                    p.go?.();
                    onGo?.();
                  }}
                  className={'px-0.5 font-bold ' + (last ? 'line-clamp-2 break-words text-ink' : 'block truncate py-2.5 hover:text-ink hover:underline')}>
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
