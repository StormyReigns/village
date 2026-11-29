'use client';

import Link from 'next/link';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Hammer } from 'lucide-react';
import type { Block, Entry, Page } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { GLITCH, Piece } from '@/components/Piece';
import { browserClient } from '@/lib/supabase/browser';
import { dropWords, newSince, shelfOf, type BuiltRow, type Drop } from '@/lib/just-built';
import { EntryIcon } from './EntryPanel';
import { EntryLink } from './Peek';
import { initials } from './entries';
import { symbolFor } from './symbols';

// "Just built" on the game home (docs/app-design.md, slice 1d; Matt, 2026-11-29: people use the app while it's being
// built). The entries that reached the app lately, as their pieces, newest first. Anything new since this device last
// looked arrives as a split outline ("not built yet") and snaps solid, one after another: the brand's one signature
// motion, used for exactly what it means, something turning built.

const SIZE = 64;
const STEP = 260; // ms between one piece snapping and the next

/** The day as the player's own calendar has it, "Nov 15". */
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** One piece on the shelf: an outline, then the snap (initials or symbol, so the slice shows), then the real piece. */
function BuiltPiece({ entry, block, color, delay }: { entry: Entry; block: Block; color: string; delay: number | null }) {
  const [phase, setPhase] = useState<'outline' | 'snap' | 'done'>(delay == null ? 'done' : 'outline');
  useEffect(() => {
    if (delay == null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPhase('done'); return; } // eslint-disable-line react-hooks/set-state-in-effect -- no motion: straight to built
    const a = setTimeout(() => setPhase('snap'), delay);
    const b = setTimeout(() => setPhase('done'), delay + 520);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [delay]);
  if (phase === 'done') return <EntryIcon entry={entry} block={block} color={color} />;
  if (phase === 'outline') return <Piece size={SIZE} outline />;
  const symbol = symbolFor(entry, block);
  return (
    <Piece size={SIZE} color={color} snap>
      {symbol ? <BlockIcon name={symbol} size={13} strokeWidth={2.4} /> : initials(entry.name) || <BlockIcon name={block.icon} size={13} />}
    </Piece>
  );
}

export function JustBuilt({ gameId, pages, spoilers }: { gameId: string; pages: Page[]; spoilers: boolean }) {
  const [rows, setRows] = useState<BuiltRow[] | null>(null);
  const [seen, setSeen] = useState<string | null | undefined>(undefined);

  // Where each Block's entries live, to find a Draft's entry and its Page.
  const where = useMemo(() => {
    const m = new Map<string, { page: Page; block: Block }>();
    for (const page of pages) for (const block of page.blocks) m.set(block.id, { page, block });
    return m;
  }, [pages]);
  const entryOf = (blockId: string, entryId: string) => where.get(blockId)?.block.entries.find((e) => e.id === entryId);

  useEffect(() => {
    const db = browserClient();
    if (!db) return;
    let live = true;
    db.from('drafts').select('id, action, block_key, decided_at, base_revision_id, card:cards(slug)')
      .eq('game_id', gameId).eq('status', 'stable').order('decided_at', { ascending: false }).limit(60)
      .then(({ data }) => { if (live) setRows((data ?? []) as unknown as BuiltRow[]); });
    return () => { live = false; };
  }, [gameId]);

  const drops: Drop[] = useMemo(() => (rows ? shelfOf(rows, (b, e) => {
    const entry = where.get(b)?.block.entries.find((x) => x.id === e);
    return Boolean(entry && !entry.header && (spoilers || !entry.spoiler));
  }, dayOf) : []), [rows, where, spoilers]);
  const latest = drops[0]?.items[0]?.at;

  // What this device saw last time, read once; then the newest is remembered, so a piece snaps only once.
  const key = `village:${gameId}:seen-built`;
  useEffect(() => {
    if (!latest || seen !== undefined) return;
    let before: string | null = null;
    try { before = localStorage.getItem(key); localStorage.setItem(key, latest); } catch { /* storage unavailable */ }
    setSeen(before); // eslint-disable-line react-hooks/set-state-in-effect -- reading device storage once the list is in
  }, [latest, seen, key]);

  if (!drops.length || seen === undefined) return null;
  const fresh = newSince(drops, seen);
  // Snap from the front, where the eye is: the newest first, then along the shelf (some may be off-screen).
  const order = drops.flatMap((d) => d.items).filter((i) => fresh.has(i.key));
  const words = dropWords(drops[0].items, (b) => where.get(b)?.page.title);

  return (
    <section aria-labelledby="just-built" className="surface rounded-2xl p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2">
        <h2 id="just-built" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
          <Hammer size={13} aria-hidden="true" /> Just built
        </h2>
        {fresh.size > 0 && (
          <span className="text-xs font-bold" style={{ color: GLITCH.violet }}>{fresh.size} {fresh.size === 1 ? 'change' : 'changes'} since your last visit</span>
        )}
      </div>
      <p className="mt-1 px-2 text-sm text-muted"><span className="font-bold text-ink">{drops[0].day}</span> · {words}</p>
      <ul className="chip-strip mt-3 flex items-start gap-3 overflow-x-auto px-2 pb-1">
        {drops.map((d, di) => (
          <Fragment key={d.day}>
            {di > 0 && (
              <li aria-hidden="true" className="flex w-10 shrink-0 flex-col items-center gap-1 self-stretch pt-2 text-center text-xs font-bold leading-tight text-muted">
                <span className="w-px flex-1 bg-line" />{d.day}<span className="w-px flex-1 bg-line" />
              </li>
            )}
            {d.items.map((i) => {
              const w = where.get(i.blockId);
              const entry = entryOf(i.blockId, i.entryId);
              if (!w || !entry) return null;
              const n = order.findIndex((o) => o.key === i.key);
              // Guides and timeline entries open on their Page; everything else opens its card over the home.
              const page = w.block.type === 'guide' || w.block.type === 'timeline';
              const href = w.block.type === 'timeline' ? `/g/${gameId}/${w.page.id}#${w.block.id}-${entry.id}` : `/g/${gameId}/${w.page.id}?e=${w.block.id}.${entry.id}`;
              const body = (
                <>
                  <BuiltPiece entry={entry} block={w.block} color={`var(--${w.page.tint})`} delay={n < 0 ? null : 400 + n * STEP} />
                  <span className="line-clamp-2 w-[4.75rem] text-center text-xs font-bold leading-tight">{entry.name}</span>
                </>
              );
              const cls = 'flex flex-col items-center gap-1.5 rounded-xl p-1 hover:bg-card-2';
              return (
                <li key={i.key} className="shrink-0" title={`${i.fresh ? 'New' : 'Updated'} in ${w.page.title} · ${dayOf(i.at)}`}>
                  {page ? <Link href={href} className={cls}>{body}</Link> : <EntryLink href={href} className={cls}>{body}</EntryLink>}
                </li>
              );
            })}
          </Fragment>
        ))}
      </ul>
    </section>
  );
}
