'use client';

import { useCallback, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronRight, Link2, Plus, Table2 } from 'lucide-react';
import type { BlockContext } from '@/components/app/blockParts';
import { BlockIcon } from '@/components/Icon';
import { useInBrowser } from '@/components/Overlay';
import { SignInPrompt } from '@/components/SignInPrompt';
import { useVillager } from '@/components/useVillager';
import { agoWords } from '@/lib/ghost';
import type { SheetBlock } from '@/lib/player-sheets';
import { wordColor } from '@/lib/skins';
import { pill, Pop } from './SheetParts';
import { SheetView } from './SheetView';
import { loadSource, startSheet, useSheetList } from './useSheets';

// Your sheets (docs/blocks/planner.md, "Sheets"), in every game's Planner: under a party where there is one, alone where there isn't.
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

export function Sheets({ ctx, alone }: { ctx: BlockContext; /** The Planner has no party. */ alone: boolean }) {
  // Who's here, and when each sheet was changed, are only known in the browser.
  return useInBrowser() ? <Mine ctx={ctx} alone={alone} /> : <div role="status" aria-label="Loading your sheets" className="shimmer mt-4 h-28 rounded-2xl" />;
}

function Mine({ ctx, alone }: { ctx: BlockContext; alone: boolean }) {
  const { gameId } = ctx, blocks = ctx.sheetBlocks ?? [];
  const me = useVillager();
  const { open, set, close } = useOpenSheet();
  const { heads, failed, remove, retry } = useSheetList(gameId, !open);
  const [choosing, setChoosing] = useState(false);
  const make = (b: SheetBlock) => { setChoosing(false); if (!me) return; loadSource(gameId, b.block); set(startSheet(gameId, me.id, b.block, `${b.title} sheet`)); };
  if (open) {
    return <SheetView gameId={gameId} id={open} blocks={blocks} spoilers={ctx.spoilers} onShowSpoilers={ctx.onShowSpoilers} onBack={close}
      onDelete={async () => { const wrong = await remove(open); if (!wrong) set(null, 'replace'); return wrong; }} />;
  }
  if (!blocks.length) return alone ? <p className="mt-3 text-sm text-muted">There’s nothing in this app to make a sheet of yet.</p> : null;
  const start = () => (blocks.length === 1 ? make(blocks[0]) : setChoosing(true));
  const title = (id: string) => blocks.find((b) => b.block === id);
  const none = me === null || heads?.length === 0;
  const lead = pill + (alone && none ? 'btn-primary' : 'btn-add');
  return (
    <section aria-label="Your sheets" className={alone ? 'mt-3' : 'mt-4 rounded-2xl bg-card p-3 ring-1 ring-line'}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {!alone && <h3 className="min-w-0 flex-1 font-display text-lg leading-tight">Your sheets</h3>}
        {alone && !none && <span className="min-w-0 flex-1 text-sm text-muted">Only you can see these.</span>}
        {!none && me && <button type="button" onClick={start} className={lead}><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> New sheet</button>}
      </div>
      {me === undefined || (me && !heads && !failed) ? <div role="status" aria-label="Loading your sheets" className="shimmer mt-2 h-14 rounded-2xl" /> : failed ? (
        <p className="mt-2 text-sm text-muted">Couldn’t load your sheets. <button type="button" onClick={retry} className="font-bold underline underline-offset-2">Try again</button></p>
      ) : none ? (
        <div className={alone ? 'grid justify-items-center gap-3 rounded-2xl bg-card-2 px-4 py-8 text-center' : 'mt-1 flex flex-wrap items-center gap-3'}>
          <p className={'min-w-0 text-sm text-muted ' + (alone ? 'max-w-sm' : 'flex-1 basis-56')}>
            {alone && <b className="block font-display text-lg leading-tight text-ink">Plan it like a spreadsheet, without the typing</b>}
            Pick from the app and the columns fill themselves. Add columns of your own, and see at a glance what goes together.
          </p>
          {me ? <button type="button" onClick={start} className={lead}><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> New sheet</button>
            : <SignInPrompt forWhat="make a sheet and keep it in your account" className={lead}><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> New sheet</SignInPrompt>}
        </div>
      ) : (
        <ul className="mt-2 grid gap-1.5" aria-label="Your sheets">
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
      {choosing && (
        <Pop title="A sheet of what?" onClose={() => setChoosing(false)}>
          <ul className="grid gap-1.5">
            {blocks.map((b) => (
              <li key={b.block}><button type="button" onClick={() => make(b)} className="lift flex min-h-13 w-full items-center gap-3 rounded-2xl bg-card px-3 py-2 text-left ring-1 ring-line">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `var(--${b.tint}-soft)`, color: wordColor(`var(--${b.tint})`) }}><BlockIcon name={b.icon} size={17} /></span>
                <span className="min-w-0 flex-1 truncate font-bold">{b.title}</span><span className="text-sm text-muted">{b.count}</span>
              </button></li>
            ))}
          </ul>
        </Pop>
      )}
    </section>
  );
}
