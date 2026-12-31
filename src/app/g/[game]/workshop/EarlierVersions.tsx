'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, History, RotateCcw } from 'lucide-react';
import { useGameSymbols } from '@/components/GameSymbol';
import type { RouteOption } from '@/components/app/EntryPanel';
import type { EntryContent } from '@/data/pages';
import { changesBetween } from '@/lib/changes';
import { browserClient } from '@/lib/supabase/browser';
import { ChangeList } from './ChangeList';
import { ago, useAction } from './chat/bits';
import { putBack } from './putBack';

// An entry's earlier versions, for its game's moderators (docs/workshop.md, "Earlier versions"): tap one to see what would change,
// then put it back. In an entry's editor and on a published update's card.

interface Version { id: number; title: string; who: string | null; at: string; content: EntryContent }
interface Found { versions: Version[]; live: number | null }
type Person = { username: string; display_name: string | null } | null;
const nameOf = (p: Person | undefined) => p?.display_name || p?.username || null;
/** The newest this many: an entry changed more often than that is put back in steps. */
const SHOWN = 40;

async function find(card: string): Promise<Found | null> {
  const db = browserClient();
  if (!db) return null;
  const [r, p] = await Promise.all([
    db.from('card_revisions').select('id, summary, content, created_at, draft_id, by:profiles!card_revisions_created_by_fkey(username, display_name)').eq('card_id', card).order('id', { ascending: false }).limit(SHOWN),
    db.from('card_pointers').select('revision_id').eq('card_id', card).eq('channel', 'stable').maybeSingle(),
  ]);
  if (r.error || p.error) return null;
  const rows = r.data as unknown as { id: number; summary: string | null; content: Partial<EntryContent>; created_at: string; draft_id: string | null; by: Person }[];
  const drafts = rows.map((x) => x.draft_id).filter((x): x is string => Boolean(x));
  // Whoever wrote it, not the moderator who published it.
  const wrote = new Map<string, Person>();
  if (drafts.length) {
    const { data } = await db.from('drafts').select('id, author:profiles!drafts_author_id_fkey(username, display_name)').in('id', drafts);
    for (const d of (data ?? []) as unknown as { id: string; author: Person }[]) wrote.set(d.id, d.author);
  }
  return {
    live: (p.data as { revision_id: number } | null)?.revision_id ?? null,
    versions: rows.map((x) => ({
      id: x.id, title: x.summary || 'A version from the start', who: nameOf(x.draft_id ? wrote.get(x.draft_id) : x.by), at: x.created_at,
      content: { ...x.content, name: x.content.name ?? '', sections: x.content.sections ?? [], categories: x.content.categories ?? {} },
    })),
  };
}

export function EarlierVersions({ gameId, card, block, routes, onDone }: {
  gameId: string; card: string; block: Parameters<typeof changesBetween>[2]; routes: RouteOption[];
  /** After one is put back: the entry's editor closes, since what's in it is the version that just went. */
  onDone?: () => void;
}) {
  const router = useRouter();
  const symbols = useGameSymbols();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Found | null | undefined>(undefined);
  const [picked, setPicked] = useState<number | null>(null);
  const [why, setWhy] = useState('');
  const [done, setDone] = useState(false);
  const { run, busy, error } = useAction();
  const load = async () => { setFound(undefined); setFound(await find(card)); };
  const toggle = () => { setOpen(!open); setPicked(null); setDone(false); if (!open) void load(); };

  const live = found?.versions.find((v) => v.id === found.live);
  const same = (v: Version) => Boolean(live) && JSON.stringify(v.content) === JSON.stringify(live!.content);
  const put = (v: Version) => run(() => putBack(gameId, card, v.id, found!.live, why)).then(async (ok) => {
    // Refused because it changed since: show what's there now.
    if (!ok) { setFound(await find(card)); return; }
    setPicked(null); setWhy(''); setDone(true); router.refresh();
    if (onDone) onDone(); else await load();
  });

  return (
    <div className={open ? 'min-w-0 basis-full' : ''} data-earlier-versions>
      <button type="button" onClick={toggle} aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-sm font-bold text-muted hover:text-ink">
        <History size={14} aria-hidden="true" /> Earlier versions
        <ChevronDown size={14} className={'transition ' + (open ? 'rotate-180' : '')} aria-hidden="true" />
      </button>
      {open && (
        <div className="mt-1 grid gap-2 rounded-2xl bg-card p-3 text-sm ring-1 ring-line">
          {done && <p role="status" className="font-bold text-leaf">Put back. It’s in the app now.</p>}
          {found === undefined ? <div className="shimmer h-11 rounded-xl" aria-hidden="true" />
            : found === null ? <p role="status" className="text-berry">Couldn’t load them. Check your connection, then open this again.</p>
            : found.versions.length < 2 ? <p className="text-muted">It has only had this one version.</p>
            : (
              <ul className="grid gap-1.5">
                {found.versions.map((v) => {
                  const now = v.id === found.live, on = picked === v.id;
                  const line = (
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{v.title}</span>
                      <span className="block truncate text-xs text-muted">{v.who ? `${v.who} · ` : ''}{ago(v.at)}{now ? ' · in the app now' : same(v) ? ' · same as now' : ''}</span>
                    </span>
                  );
                  if (now || same(v)) return <li key={v.id} className="flex min-h-11 items-center rounded-xl bg-card-2 px-2.5 py-1.5">{line}</li>;
                  return (
                    <li key={v.id} className="rounded-xl ring-1 ring-line">
                      <button type="button" onClick={() => setPicked(on ? null : v.id)} aria-expanded={on} className="flex min-h-11 w-full items-center gap-2 px-2.5 py-1.5 text-left">
                        {line}<ChevronDown size={14} className={'shrink-0 text-muted transition ' + (on ? 'rotate-180' : '')} aria-hidden="true" />
                      </button>
                      {on && (
                        <div className="grid gap-2 border-t border-line px-2.5 pb-2.5 pt-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-muted">What changes in the app</p>
                          <ChangeList changes={changesBetween(live?.content, v.content, block, routes, symbols)} />
                          {/* Not a form of its own: it can sit inside the entry's, where Enter would send that. */}
                          <input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} aria-label="Why? You can leave this out"
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!busy) void put(v); } }}
                            placeholder="Why? (optional, everyone can read it)"
                            className="w-full rounded-full bg-card px-3 py-2 ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-sky" />
                          <button type="button" onClick={() => put(v)} disabled={busy}
                            className="inline-flex items-center gap-1.5 justify-self-start rounded-full bg-ink px-4 py-2 font-bold text-paper disabled:opacity-50">
                            <RotateCcw size={14} aria-hidden="true" /> {busy ? 'Putting it back…' : 'Put this version back'}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          {error && <p role="status" className="text-berry">{error}</p>}
        </div>
      )}
    </div>
  );
}
