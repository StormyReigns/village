'use client';

import { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';

/** One kind of error, as staff_trouble() gives it (20270201000000_trouble.sql). Nothing in it is about a person. */
export interface TroubleRow { id: number; browser: boolean; name: string; line: string; stack: string; path: string; build: string; first_at: string; last_at: string; times: number }

/** Read as the Staff room opens, and again when it's come back to: the page in sight again, or its Tools tab. Never by a timer: Discord tells of
 *  new ones as they happen. Null until it's known; for someone who may not read it, nothing is asked. */
export function useTrouble(may: boolean, toolsOpen: boolean): TroubleRow[] | null {
  const [rows, setRows] = useState<TroubleRow[] | null>(null);
  useEffect(() => {
    if (!may) return;
    // One that couldn't be read keeps what it had.
    const read = () => { browserClient()?.rpc('staff_trouble').then(({ data, error }) => setRows((had) => (error ? had ?? [] : (data ?? []) as TroubleRow[])), () => setRows((had) => had ?? [])); };
    const back = () => { if (document.visibilityState === 'visible') read(); };
    read();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [may, toolsOpen]);
  return may ? rows : [];
}

/** What broke on the live site in the last 14 days, for whoever runs it (docs/errors.md). One line until it's opened, and none at all on a good fortnight. */
export function TroubleList({ rows, ago }: { rows: TroubleRow[]; ago: (iso: string) => string }) {
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;
  return (
    <section aria-label="Trouble" className="rounded-2xl bg-card ring-1 ring-line">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
        <TriangleAlert size={17} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0"><b className="block">Trouble</b><span className="block text-sm text-muted">{rows.length === 1 ? '1 error' : `${rows.length} errors`} in 14 days · latest: {ago(rows[0].last_at)}</span></span>
      </button>
      {open && (
        <ul className="divide-y divide-line border-t border-line">
          {rows.map((r) => (
            <li key={r.id} className="grid gap-1 px-3 py-2.5 text-sm">
              <b className="break-words">{r.line}</b>
              <span className="break-words text-muted">{r.browser ? 'In a browser' : 'On the server'}, on <span className="break-all text-ink">{r.path}</span></span>
              <span className="text-muted">{r.times === 1 ? 'Once' : `${r.times.toLocaleString('en-US')} times`} · last: {ago(r.last_at)} · deploy {r.build || 'unknown'}</span>
              {r.stack && <details><summary className="tap w-fit cursor-pointer font-bold text-muted hover:text-ink">For a fix</summary><pre className="mt-1 whitespace-pre-wrap break-all rounded-xl bg-card-2 p-2 text-xs">{`${r.name}\n${r.stack}`}</pre></details>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
