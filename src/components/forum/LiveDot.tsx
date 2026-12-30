'use client';

import { useEffect, useState } from 'react';
import { dotAt } from '@/lib/forum-live';

/** The dot beside a post's last-active time while its newest message is fresh (Build 35, docs/forums.md, "Alive"): it
 *  pulses for a minute, then stays still until five have passed. Never pulses under reduced motion (globals.css). */
export const LiveDot = ({ at, ms }: { at: string; /** How long it stays, if not as on a post. */ ms?: number }) => <Dot key={at} at={at} ms={ms} />;

function Dot({ at, ms }: { at: string; ms?: number }) {
  const [now, setNow] = useState(() => Date.now());
  const { dot, next } = dotAt(at, now, ms);
  useEffect(() => {
    if (next === null) return;
    const t = setTimeout(() => setNow(Date.now()), next + 20);
    return () => clearTimeout(t);
  }, [next]);
  return dot && <span data-live-dot={dot} className="live-dot"><span className="sr-only">New message</span></span>;
}
