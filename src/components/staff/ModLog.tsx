'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, ScrollText, ShieldAlert } from 'lucide-react';
import { useViewSetting } from '@/components/useViewSetting';
import { ViewSelect } from '@/components/ViewSelect';
import { browserClient } from '@/lib/supabase/browser';
import { aboutPeople, logActor, logHref, logParts, upFirst, type LogRow } from '@/lib/mod-log';

const PAGE = 50;

/** Everything moderators did, newest first (docs/staff.md, "The mod log"): who, what, to whom, when, and why if they said. */
export function ModLog({ games, ago, tabs }: { games: { id: string; title: string }[]; ago: (iso: string) => string; tabs: React.ReactNode }) {
  const [game, setGame, meta] = useViewSetting<string>('staff:log', 'all');
  const [list, setList] = useState<{ of: string; rows: LogRow[]; more: boolean } | null>(null);
  const [problem, setProblem] = useState(false);
  const [loading, setLoading] = useState(false);

  const read = useCallback(async (before: number | null) => {
    const { data, error } = await browserClient()?.rpc('staff_log', { p_before: before, p_limit: PAGE, p_game: game === 'all' ? null : game }) ?? { data: null, error: true };
    return error ? null : (data ?? []) as LogRow[];
  }, [game]);

  useEffect(() => {
    let live = true;
    const load = () => read(null).then((r) => {
      if (!live) return;
      setProblem(!r);
      if (!r) return;
      // The newest again; older ones already opened stay under them.
      setList((old) => {
        const kept = old?.of === game && r.length ? old.rows.filter((o) => o.id < r[r.length - 1].id) : [];
        return { of: game, rows: [...r, ...kept], more: kept.length ? old!.more : r.length >= PAGE };
      });
    }, () => { if (live) setProblem(true); });
    load();
    const t = setInterval(load, 30_000);
    window.addEventListener('village:mods-changed', load);
    return () => { live = false; clearInterval(t); window.removeEventListener('village:mods-changed', load); };
  }, [read, game]);

  const rows = list?.of === game ? list.rows : null;
  const older = async () => {
    if (!rows?.length || loading) return;
    setLoading(true);
    const r = await read(rows[rows.length - 1].id).catch(() => null);
    setLoading(false);
    if (r) setList((old) => (old?.of === game ? { of: game, rows: [...old.rows, ...r.filter((x) => !old.rows.some((o) => o.id === x.id))], more: r.length >= PAGE } : old));
  };
  const title = (id: string) => games.find((g) => g.id === id)?.title ?? id;

  return (
    <>
      <div className="border-b border-line px-4 py-3">
        {tabs}
        <ViewSelect value={game} onChange={setGame} meta={meta} label="Which game" chip="In" className="mt-2"
          options={[{ value: 'all', label: 'Every game' }, ...games.map((g) => ({ value: g.id, label: g.title }))]} />
      </div>
      <ol className="thin-scroll min-h-0 flex-1 divide-y divide-line overflow-y-auto">
        {!rows && <li className="px-4 py-10 text-center text-sm text-muted">{problem ? 'The log couldn’t be read. It tries again by itself.' : 'Loading…'}</li>}
        {rows?.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">Nothing yet. What moderators do from now on shows here.</li>}
        {rows?.map((r) => {
          const href = logHref(r), actor = logActor(r), people = aboutPeople(r.action), Icon = people ? ShieldAlert : ScrollText;
          const inner = (
            <>
              <Icon size={16} className={'mt-0.5 shrink-0 ' + (people ? 'text-report' : 'text-muted')} aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words text-sm leading-snug">
                {actor && <><b>{actor}</b> </>}{logParts(r).map((p, i) => (p.name ? <b key={i}>{p.text}</b> : <span key={i}>{i || actor ? p.text : upFirst(p.text)}</span>))}
                {r.reason && <span className="block text-muted">“{r.reason}”</span>}
                {r.wants_update && <span className="block text-muted">The reporter asked for an update.</span>}
                <span className="block text-xs text-muted">{r.game_id ? title(r.game_id) : 'The village'} · {ago(r.at)}</span>
              </span>
              {href && <ArrowUpRight size={14} className="mt-1 shrink-0 text-muted" aria-hidden="true" />}
            </>
          );
          return (
            <li key={r.id} data-action={r.action}>
              {href ? <Link href={href} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-card-2">{inner}</Link> : <div className="flex items-start gap-2.5 px-4 py-2.5">{inner}</div>}
            </li>
          );
        })}
        {rows && rows.length > 0 && list?.more && (
          <li className="px-4 py-3 text-center">
            <button onClick={older} disabled={loading} className="rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink disabled:opacity-50">{loading ? 'Loading…' : 'Older'}</button>
          </li>
        )}
      </ol>
    </>
  );
}
