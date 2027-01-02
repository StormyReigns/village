'use client';

import { useEffect, useState } from 'react';
import { BellOff } from 'lucide-react';
import { pushLines, type Pushes } from '@/lib/push-check';

/** For the Admin, under Trouble: which phone alerts aren't working, and why (docs/errors.md, "Is it working?"). Nothing at all while both do. */
export function PushCheck() {
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    let gone = false;
    const tell = (l: string[]) => { if (!gone) setLines(l); };
    fetch('/api/pushes').then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      const { pushes } = await r.json() as { pushes: Pushes | null };
      tell(pushes ? pushLines(pushes) : []);
    // Silence would read as "both work".
    }).catch(() => tell(['Couldn’t check whether phone alerts work.']));
    return () => { gone = true; };
  }, []);
  if (!lines.length) return null;
  return (
    <ul aria-label="Phone alerts" className="-mt-2 grid gap-1 px-3 text-sm text-muted">
      {lines.map((l) => <li key={l} className="flex gap-2"><BellOff size={15} className="mt-0.5 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{l}</span></li>)}
    </ul>
  );
}
