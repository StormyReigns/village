import { Fragment } from 'react';
import Link from 'next/link';
import type { Crumb } from '@/lib/forum';

/**
 * Where a forum or chat lives, on its first line: Village › Ocarina of Time › Help › Best Kokiri Sword route. Each part
 * opens that level; the last is where you are, so a tap leaves you there. It reads as a line of text, so on a narrow
 * screen it wraps; only a very long middle part is cut short, never the last. `onGo` runs as a part is followed, for a
 * chat opened over the page.
 */
export function ChatPath({ parts, dark = false, onGo, label = 'Where this is', here = true }: {
  parts: Crumb[]; /** On a chat's ink bar. */ dark?: boolean; onGo?: () => void; label?: string;
  /** Off on a window into a chat that's elsewhere: every part is a way there. */
  here?: boolean;
}) {
  return (
    <nav aria-label={label} className="min-w-0">
      <ol className={'min-w-0 text-xs leading-5 ' + (dark ? 'text-paper/70' : 'text-muted')}>
        {parts.map((p, i) => {
          const last = here && i === parts.length - 1;
          return (
            <Fragment key={p.href + i}>
              {i > 0 && <li aria-hidden="true" className="inline px-1 opacity-60">›</li>}
              <li className="inline">
                <Link href={p.href} scroll={false} aria-current={last ? 'page' : undefined}
                  onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; if (last) e.preventDefault(); else onGo?.(); }}
                  className={'font-bold ' + (last ? 'break-words ' + (dark ? 'text-paper' : 'text-ink') : '-my-1 inline-block max-w-44 truncate py-1 align-bottom hover:underline')}>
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
