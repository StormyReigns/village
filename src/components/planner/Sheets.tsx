'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronRight, Link2, Plus, Table2 } from 'lucide-react';
import { FilterChip, type BlockContext } from '@/components/app/blockParts';
import { BlockIcon } from '@/components/Icon';
import { useInBrowser } from '@/components/Overlay';
import { SignInPrompt } from '@/components/SignInPrompt';
import { useVillager } from '@/components/useVillager';
import { agoWords } from '@/lib/ghost';
import { exampleRows, rowCount, sharedSheetPath, sheetStarts, startWords, type SharedHead, type Sheet, type SheetBlock } from '@/lib/player-sheets';
import { wordColor } from '@/lib/skins';
import { pill, Pop } from './SheetParts';
import { SheetGrid, useLaidOut } from './SheetGrid';
import { SheetView, useOpenRow } from './SheetView';
import { loadSource, startSheet, useSheetList, useSource } from './useSheets';

// Your sheets (docs/blocks/planner.md, "Sheets"), a Block of their own any game can have, once.
// The open one is in the address (?sheet=), so Back leaves it.

/** The sheet that's open, and opening another or none. */
export function useOpenSheet() {
  const open = useSearchParams().get('sheet');
  const set = useCallback((id: string | null, how: 'push' | 'replace' = 'push') => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('sheet', id); else url.searchParams.delete('sheet');
    if (how === 'push') window.history.pushState({ villageSheet: true }, '', url); else window.history.replaceState({}, '', url);
  }, []);
  const close = useCallback(() => { if (window.history.state?.villageSheet) window.history.back(); else set(null, 'replace'); }, [set]);
  return { open, set, close };
}

const nothing = () => {};
const OFFERED = 4;
/**
 * What a sheet looks like, with a few of this game's own entries: seeing one is what explains it (Matt, 2026-12-30). Read from the app
 * like any sheet, nobody's, and nothing in it can be changed. Its place is held while it loads, and it's simply not there if that fails.
 */
function Example({ gameId, block }: { gameId: string; block: SheetBlock }) {
  const src = useSource(gameId, block.block);
  if (src === 'failed') return null;
  if (src === 'loading') return <div role="status" aria-label="Loading an example" className="shimmer h-44 w-full rounded-2xl" />;
  return <Shown gameId={gameId} src={src} />;
}
function Shown({ gameId, src }: { gameId: string; src: Exclude<ReturnType<typeof useSource>, string> }) {
  const sheet = useMemo<Sheet>(() => ({ title: '', own: [], rows: exampleRows(src).map((card) => ({ card, set: {} })) }), [src]);
  const laid = useLaidOut(sheet, src);
  const open = useOpenRow(gameId, src);
  const look = useMemo(() => ({ open, shares: nothing }), [open]);
  if (laid.lines.length < 2) return null;
  return (
    <figure data-example className="w-full min-w-0 rounded-2xl bg-card p-3 text-left ring-1 ring-line">
      <figcaption className="text-[11px] font-bold uppercase tracking-wide text-muted">For example</figcaption>
      <SheetGrid laid={laid} src={src} sort={undefined} look={look} onSort={nothing} />
    </figure>
  );
}

const sharedIn = new Map<string, Promise<SharedHead[]>>();
/** A few sheets players shared in this game: a real one explains a sheet better than any words, and its page has "Make a copy".
 *  Asked once a visit, from an answer the site keeps for everyone. Nothing shows until there are some. */
function SharedByPlayers({ gameId, blocks, mine }: { gameId: string; blocks: SheetBlock[]; /** The player's own: they're listed above already. */ mine: string[] }) {
  const [heads, setHeads] = useState<SharedHead[]>([]);
  useEffect(() => {
    let live = true;
    if (!sharedIn.has(gameId)) sharedIn.set(gameId, fetch(`/api/shared-sheets/${encodeURIComponent(gameId)}`).then((r) => (r.ok ? r.json() : [])).then((l) => (Array.isArray(l) ? l as SharedHead[] : [])).catch(() => { sharedIn.delete(gameId); return []; }));
    sharedIn.get(gameId)!.then((l) => { if (live) setHeads(l); });
    return () => { live = false; };
  }, [gameId]);
  const others = heads.filter((h) => !mine.includes(h.id)).slice(0, 3);
  if (!others.length) return null;
  return (
    <section aria-label="Shared by players" data-shared-list className="mt-4">
      <h3 className="px-1 text-xs font-bold uppercase tracking-wide text-muted">Shared by players</h3>
      <ul className="mt-1.5 grid grid-cols-1 gap-1.5">
        {others.map((h) => {
          const b = blocks.find((x) => x.block === h.block);
          return (
            <li key={h.id}><Link href={sharedSheetPath(gameId, h.id)} className="lift flex min-h-14 w-full items-center gap-3 rounded-2xl bg-card px-3 py-2 text-left ring-1 ring-line">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card-2" style={{ color: b ? wordColor(`var(--${b.tint})`) : undefined }}>{b ? <BlockIcon name={b.icon} size={17} /> : <Table2 size={17} aria-hidden="true" />}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-bold leading-tight">{h.title}</span>
                <span className="block truncate text-xs text-muted">by {h.maker} · {rowCount(h.rows)}</span></span>
              <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
            </Link></li>
          );
        })}
      </ul>
    </section>
  );
}

export function Sheets({ ctx }: { ctx: BlockContext }) {
  // Who's here, and when each sheet was changed, are only known in the browser.
  return useInBrowser() ? <Mine ctx={ctx} /> : <div role="status" aria-label="Loading your sheets" className="shimmer mt-4 h-28 rounded-2xl" />;
}

function Mine({ ctx }: { ctx: BlockContext }) {
  const { gameId } = ctx, blocks = ctx.sheetBlocks ?? [];
  const me = useVillager();
  const { open, set, close } = useOpenSheet();
  const { heads, failed, remove, retry } = useSheetList(gameId, !open);
  const [choosing, setChoosing] = useState(false);
  const make = (b: SheetBlock) => { setChoosing(false); if (!me) return; loadSource(gameId, b.block); set(startSheet(gameId, me.id, b.block, startWords(b))); };
  // What's worth a sheet here, the fullest first: the first is what the Block opens on.
  const starts = sheetStarts(blocks);
  // Up to four are laid out to try, each with its own example; the first is what the Block opens on.
  const [at, setAt] = useState(0), offered = starts.slice(0, OFFERED), top = offered[at] ?? starts[0];
  if (open) {
    return <SheetView gameId={gameId} id={open} blocks={blocks} spoilers={ctx.spoilers} onShowSpoilers={ctx.onShowSpoilers} onBack={close}
      onDelete={async () => { const wrong = await remove(open); if (!wrong) set(null, 'replace'); return wrong; }} />;
  }
  if (!blocks.length) return <p className="mt-3 text-sm text-muted">There’s nothing in this app to make a sheet of yet.</p>;
  const start = () => (starts.length === 1 ? make(top) : setChoosing(true));
  const title = (id: string) => blocks.find((b) => b.block === id);
  const none = me === null || heads?.length === 0;
  const lead = pill + (none ? 'btn-primary' : 'btn-add');
  return (
    <section aria-label="Your sheets" className="mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {!none && <span className="min-w-0 flex-1 text-sm text-muted">Only you can see these.</span>}
        {!none && me && <button type="button" onClick={start} className={lead}><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> New sheet</button>}
      </div>
      {me === undefined || (me && !heads && !failed) ? <div role="status" aria-label="Loading your sheets" className="shimmer mt-2 h-14 rounded-2xl" /> : failed ? (
        <p className="mt-2 text-sm text-muted">Couldn’t load your sheets. <button type="button" onClick={retry} className="font-bold underline underline-offset-2">Try again</button></p>
      ) : none ? (
        <div className="grid justify-items-center gap-3 rounded-2xl bg-card-2 px-3 py-5 text-center sm:px-4">
          <p className="min-w-0 max-w-sm text-sm text-muted">
            <b className="block font-display text-lg leading-tight text-ink">{top.leads === 'numbers' ? `Put ${top.title} side by side` : top.leads === 'values' ? `See which ${top.title} go together` : 'Your own lists, filled in for you'}</b>
            Pick a few and what the app knows about them fills in. Add columns of your own to plan with.
          </p>
          {offered.length > 1 && <div role="group" aria-label="What to look at" className="flex flex-wrap justify-center gap-1.5">
            {offered.map((b, i) => <FilterChip key={b.block} on={i === at} tint={b.tint} onClick={() => setAt(i)}>{b.title}</FilterChip>)}
          </div>}
          <Example key={top.block} gameId={gameId} block={top} />
          <div className="flex flex-wrap items-center justify-center gap-2">
            {me ? <button type="button" onClick={() => make(top)} data-start className={lead}><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> <span className="sr-only">New sheet: </span>{startWords(top)}</button>
              : <SignInPrompt forWhat="make a sheet and keep it in your account" className={lead}><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> <span className="sr-only">New sheet: </span>{startWords(top)}</SignInPrompt>}
            {me && starts.length > offered.length && <button type="button" onClick={() => setChoosing(true)} className={pill + 'bg-card ring-1 ring-line hover:ring-ink'}>Something else</button>}
          </div>
        </div>
      ) : (
        <ul className="mt-2 grid grid-cols-1 gap-1.5" aria-label="Your sheets">
          {heads!.map((h) => {
            const b = title(h.block);
            return (
              <li key={h.id}>
                <button type="button" onPointerDown={() => loadSource(gameId, h.block)} onClick={() => set(h.id)} className="lift flex min-h-14 w-full items-center gap-3 rounded-2xl bg-card px-3 py-2 text-left ring-1 ring-line">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card-2" style={{ color: b ? wordColor(`var(--${b.tint})`) : undefined }}>{b ? <BlockIcon name={b.icon} size={17} /> : <Table2 size={17} aria-hidden="true" />}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-bold leading-tight">{h.title}</span>
                    <span className="block truncate text-xs text-muted">{b?.title ?? 'No longer in the app'} · {h.waiting ? 'not saved yet: open it to save it' : `changed ${agoWords(h.updated)}`}</span></span>
                  {h.shared && <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-muted"><Link2 size={13} aria-hidden="true" /> Shared</span>}
                  <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <SharedByPlayers gameId={gameId} blocks={blocks} mine={heads?.map((h) => h.id) ?? []} />
      {choosing && (
        <Pop title="What do you want to look at?" onClose={() => setChoosing(false)}>
          <ul className="grid gap-1.5">
            {starts.map((b) => (
              <li key={b.block}><button type="button" onClick={() => make(b)} className="lift flex min-h-13 w-full items-center gap-3 rounded-2xl bg-card px-3 py-2 text-left ring-1 ring-line">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `var(--${b.tint}-soft)`, color: wordColor(`var(--${b.tint})`) }}><BlockIcon name={b.icon} size={17} /></span>
                <span className="min-w-0 flex-1 truncate font-bold">{startWords(b)}</span><span className="text-sm text-muted">{b.count}</span>
              </button></li>
            ))}
          </ul>
        </Pop>
      )}
    </section>
  );
}
