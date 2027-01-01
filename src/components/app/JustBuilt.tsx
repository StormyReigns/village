'use client';

import { entryHref } from '@/lib/chat-target';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Hammer } from 'lucide-react';
import type { Block, Entry, Page } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { GLITCH, Piece } from '@/components/Piece';
import { wordColor } from '@/lib/skins';
import { browserClient } from '@/lib/supabase/browser';
import { twice } from '@/lib/twice';
import { ScrollRow } from '@/components/ScrollRow';
import { buildersOf, dropWords, newSince, shelfOf, type BuiltRow, type Drop } from '@/lib/just-built';
import { EntryIcon } from './EntryPanel';
import { EntryLink, usePeekPrefetch } from './Peek';
import { initials } from './entries';
import { symbolFor } from './symbols';
import { Tip } from '@/components/Tip';
import { BuilderName, rankFor, useBuilderRanks } from '@/components/BuilderName';
import { creditText } from '@/lib/builder-credit';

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

const HEAD = <><Hammer size={13} aria-hidden="true" /> Just built</>;
/** The shelf's place, as tall as it comes out: its line of words, then pieces with their names. */
const ShelfPlace = () => (
  <div aria-hidden="true" className="surface rounded-2xl p-3 sm:p-4">
    <p className="flex items-center gap-1.5 px-2 text-xs font-bold uppercase tracking-wide text-muted">{HEAD}</p>
    <div className="mt-1 px-2"><div className="shimmer h-[3.75rem] rounded-xl sm:h-10" /></div>
    <div className="mt-3 h-[8.3125rem] px-2"><div className="shimmer h-full rounded-xl" /></div>
  </div>
);

export function JustBuilt({ gameId, pages, built, loading, spoilers }: { gameId: string; pages: Page[]; /** Something has been, so its place is held till it's read. */ built: boolean; /** The game’s entries are on their way. */ loading: boolean; spoilers: boolean }) {
  const [rows, setRows] = useState<BuiltRow[] | null>(null);
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const ranks = useBuilderRanks();
  const prefetch = usePeekPrefetch();
  const shelf = useRef<HTMLElement>(null);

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
    // Asked once more if it fails; without it the shelf stays away.
    twice(() => db.from('drafts').select('id, action, block_key, decided_at, base_revision_id, card:cards(slug), author:profiles!drafts_author_id_fkey(display_name, username)')
      .eq('game_id', gameId).eq('status', 'stable').order('decided_at', { ascending: false }).limit(60))
      .then(({ data, error }) => { if (live) setRows((error ? [] : data ?? []) as unknown as BuiltRow[]); });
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

  // Each piece's card gets ready as the piece comes into view (on screen, not just scrolled to along the row): its
  // picture is fetched and its Page's links worked out while the page is idle, so a tap opens it at once. Only
  // what's seen, so a long shelf doesn't slow the home down.
  // With its builders' titles, which would push the pieces down if they came after.
  const waiting = loading || !rows || !ranks || (drops.length > 0 && seen === undefined), showing = !waiting && drops.length > 0;
  useEffect(() => {
    const root = shelf.current;
    if (!showing || !root || !prefetch || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((seenNow) => {
      for (const e of seenNow) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const href = e.target.getAttribute('data-peek');
        if (href) prefetch(href);
      }
    });
    root.querySelectorAll('[data-peek]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [showing, prefetch, drops]);

  if (waiting && built) return <ShelfPlace />;
  if (!showing) return null;
  const fresh = newSince(drops, seen ?? null);
  // Snap from the front, where the eye is: the newest first, then along the shelf (some may be off-screen).
  const order = drops.flatMap((d) => d.items).filter((i) => fresh.has(i.key));
  const words = dropWords(drops[0].items, (b) => where.get(b)?.page.title);
  const builders = buildersOf(drops[0].items);

  return (
    <section ref={shelf} aria-labelledby="just-built" className="surface rounded-2xl p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2">
        <h2 id="just-built" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
          {HEAD}
        </h2>
        {fresh.size > 0 && (
          <span className="text-xs font-bold" style={{ color: wordColor(GLITCH.violet) }}>{fresh.size} {fresh.size === 1 ? 'change' : 'changes'} since your last visit</span>
        )}
      </div>
      <p className="mt-1 px-2 text-sm text-muted">
        <span className="font-bold text-ink">{drops[0].day}</span> · {words} · built by{' '}
        {builders.slice(0, 2).map((b, n) => (
          <Fragment key={b.name}>
            {n > 0 && (builders.length === 2 ? ' and ' : ', ')}
            <BuilderName person={b} founding="wide" className="text-ink" />
          </Fragment>
        ))}
        {builders.length > 2 && ` and ${builders.length - 2} more`}
      </p>
      {/* ScrollRow: a mouse wheel moves it sideways, and the arrows and the little "how far along" bar show on
          phones too, like the Items shelves (Matt, 2026-11-29: on a phone it wasn't clear the row scrolls). */}
      <ScrollRow as="ul" label="Just built" className="mt-3 flex items-start gap-3 px-2 pb-1">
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
              const href = entryHref(gameId, { page: w.page.id, block: w.block.id, slug: entry.id, type: w.block.type });
              const body = (
                <>
                  <BuiltPiece entry={entry} block={w.block} color={`var(--${w.page.tint})`} delay={n < 0 ? null : 400 + n * STEP} />
                  <span className="w-[5.5rem] text-center leading-tight">
                    <span className="line-clamp-2 text-xs font-bold">{entry.name}</span>
                    <span className="mt-0.5 block truncate text-[0.6875rem] text-muted">by {i.by.name}</span>
                  </span>
                </>
              );
              const cls = 'flex flex-col items-center gap-1.5 rounded-xl p-1 hover:bg-card-2';
              return (
                <li key={i.key} className="shrink-0" data-peek={page ? undefined : href}>
                  <Tip bare text={`${i.fresh ? 'New' : 'Updated'} in ${w.page.title} by ${creditText(i.by, rankFor(i.by, ranks))} · ${dayOf(i.at)}`}>
                    {page ? <Link href={href} className={cls}>{body}</Link> : <EntryLink href={href} className={cls}>{body}</EntryLink>}
                  </Tip>
                </li>
              );
            })}
          </Fragment>
        ))}
      </ScrollRow>
    </section>
  );
}
