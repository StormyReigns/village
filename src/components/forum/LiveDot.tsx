'use client';

import { useEffect, useState } from 'react';
import { dotAt } from '@/lib/forum-live';

/** The dot beside a post's last-active time while its newest message is fresh (Build 35, docs/forums.md, "Alive"): it
 *  pulses for a minute, then stays still until five have passed. Never pulses under reduced motion (globals.css). */
export const LiveDot = ({ at }: { at: string }) => <Dot key={at} at={at} />;

function Dot({ at }: { at: string }) {
  const [now, setNow] = useState(() => Date.now());
  const { dot, next } = dotAt(at, now);
  useEffect(() => {
    if (next === null) return;
    const t = setTimeout(() => setNow(Date.now()), next + 20);
    return () => clearTimeout(t);
  }, [next]);
  return dot && <span data-live-dot={dot} className="live-dot"><span className="sr-only">New message</span></span>;
}
