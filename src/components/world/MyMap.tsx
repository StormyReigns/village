'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Lock, Plus } from 'lucide-react';
import type { Block, BlockMap } from '@/data/pages';
import type { BlockContext } from '@/components/app/blockParts';
import { openCard } from '@/components/app/peek-here';
import { useInBrowser } from '@/components/Overlay';
import { freeSpot, GRID, MY_MAP_PINS, newPinId, pinCount, pinsOver, thingsByKey, type MapThing, type MyPin } from '@/lib/my-map';
import { mapOf, offMap, onMap } from '@/lib/world-map';
import { EDIT_LAYERS, MapCanvas } from './MapCanvas';
import { mapSrc } from './PictureMap';
import { PinPicker } from './PinPicker';
import { canvasPins, pinBar, PinList, ShareMine, SharedLine, usePinTools, useSharing } from './pins';
import { useShelves } from './map-things';
import { useMyMap } from './useMyMap';

// My map (docs/blocks/world.md, "My map"): a player's own world, on the Page with the game's map. Tap a spot, tap what's there. A pin
// is dragged to move it and held to remove it; a tap opens the entry's full card, as on the community's map.

/** A map picture the community has, to lay pins out over. */
export interface Under { block: string; title: string; map: BlockMap; /** Which of its Block's maps, when not the first. */ id?: string }
export const underOf = (blocks: Pick<Block, 'id' | 'title' | 'look' | 'map'>[]): Under[] =>
  blocks.flatMap((b) => { const map = b.look === 'map' ? mapOf(b) : null; return map ? [{ block: b.id, title: b.title, map }] : []; });

/** What the canvas shows behind them. */
export const canvasBase = (under: Under | undefined) => (under
  ? { src: mapSrc(under.map), pic: { ...under.map, pinStyle: undefined }, faint: true, credit: under.map.credit }
  : { pic: GRID });

/** Opens what a pin is about: its card over the map, or its Page for a Block or a guide. */
export function useOpenThing() {
  const router = useRouter();
  return useCallback((t: MapThing) => { if (t.inPage || !openCard(t.href)) router.push(t.href); }, [router]);
}

export function MyMap(props: { block: Block; ctx: BlockContext }) {
  // The map is on the device, which the server can't read: its exact shape waits.
  return useInBrowser() ? <Mine {...props} /> : <Waiting />;
}
const Waiting = () => <div role="status" aria-label="Loading your map" className="shimmer mt-4 h-72 rounded-2xl" />;

function Mine({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const { gameId } = ctx;
  const mine = useMyMap(gameId);
  const { map, change, signedIn, save, error, shared } = mine;
  const tools = usePinTools(map, change);
  const sharing = useSharing(gameId, mine);
  const { picked, setPicked, removed, remove } = tools;
  const shelves = useShelves(gameId);
  const things = useMemo(() => thingsByKey(gameId, Array.isArray(shelves) ? shelves : []), [gameId, shelves]);
  const unders = useMemo(() => underOf(ctx.page.blocks), [ctx.page.blocks]);
  const under = unders.find((u) => u.block === map?.base);
  const base = useMemo(() => canvasBase(under), [under]);
  const open = useOpenThing();
  // Where the next pin goes: a tapped spot, or anywhere free.
  const [adding, setAdding] = useState<{ at: { x: number; y: number } | null } | null>(null);
  const [placed, setPlaced] = useState<MyPin | null>(null);
  const [listed, setListed] = useState(false);
  const closePicker = useCallback(() => setAdding(null), []);
  // Until its names are in, a pin has none to show.
  const ready = map !== null && shelves !== 'loading';
  // Pins over the community's maps, from a time My map was off here, are kept but aren't this map's.
  const own = useMemo(() => pinsOver(map?.pins ?? []), [map]);
  const pins = useMemo(() => canvasPins(own, things, under), [own, things, under]);
  if (!map || !ready) return <Waiting />;

  /** A spot on the canvas, as a spot on the map as it shows. */
  const shown = (s: { x: number; y: number }) => {
    const at = under ? onMap(s, under.map) ?? s : s, keep = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
    return { x: keep(at.x), y: keep(at.y) };
  };
  const full = map.pins.length >= MY_MAP_PINS;
  const add = (at: { x: number; y: number } | null) => {
    if (full) { sharing.setNote(`Your map is full: ${MY_MAP_PINS} pins at most.`); return; }
    sharing.setNote(null);
    setAdding({ at });
  };
  const put = (t: MapThing) => {
    const pin: MyPin = { id: newPinId(), ...(adding?.at ?? freeSpot(own)), thing: t.key };
    tools.put(pin);
    setPlaced(pin);
    setAdding(null);
  };
  const openPin = (p: MyPin) => { const t = things.get(p.thing); setPicked(null); if (t) open(t); };
  const bar = pinBar(tools, own.find((p) => p.id === picked), things);

  return (
    <div className="mt-3" data-my-map>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => add(null)} className="btn-add inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold"><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> Add a pin</button>
        <ShareMine sharing={sharing} signedIn={signedIn} shared={shared} any={own.length > 0} />
        {unders.length > 0 && (
          <div role="group" aria-label="Drawn on" className="flex rounded-full bg-card-2 p-0.5 text-sm font-bold ring-1 ring-line">
            {[{ block: undefined, title: 'Plain grid' }, ...unders.map((u) => ({ block: u.block as string | undefined, title: unders.length > 1 ? u.title : 'Faint map' }))].map((u) => {
              const on = under?.block === u.block;
              return (
                <button key={u.block ?? ''} type="button" aria-pressed={on} onClick={() => { if (!on) change(({ pins: all }) => ({ ...(u.block ? { base: u.block } : {}), pins: all })); }}
                  className={'rounded-full px-3 py-1.5 ' + (on ? 'bg-card text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink')}>{u.title}</button>
              );
            })}
          </div>
        )}
      </div>

      {shared && <SharedLine sharing={sharing} yours="Labels" />}
      {(sharing.note || error) && <p role="status" className="mt-2 px-1 text-sm text-muted">{sharing.note ?? error}</p>}

      <div className="relative mt-3">
        <MapCanvas {...base} alt="My map" pins={pins} selected={picked} tint={ctx.tint} layers={EDIT_LAYERS} bar={bar}
          focus={placed ? { ...(under ? offMap(placed, under.map) : placed), key: placed.id } : null}
          onPin={(id) => { const p = own.find((x) => x.id === id); if (p) openPin(p); }}
          onSpot={(s) => { if (picked) setPicked(null); else add(shown(s)); }}
          onMovePin={(id, s) => tools.move(id, shown(s))}
          onHoldPin={remove} />
        {!own.length && !removed && (
          <p className="pointer-events-none absolute inset-x-6 top-1/2 mx-auto w-fit max-w-xs -translate-y-1/2 rounded-2xl bg-card px-4 py-3 text-center text-sm shadow-soft ring-1 ring-line">
            <b className="block font-display text-lg leading-tight">Your world, your map</b>
            <span className="text-muted">Tap anywhere and pick what&apos;s there.</span>
          </p>
        )}
      </div>

      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1 font-bold text-ink" data-save={save}><Lock size={12} aria-hidden="true" /> {shared ? 'Only you can change it' : 'Only you can see it'}</span>
        <span>{save === 'device' ? 'Kept on this device. Sign in to keep it in your account.' : save === 'saving' ? 'Saving…' : save === 'saved' ? 'Saved.' : ''}</span>
        {own.length > 0 && <span>Drag a pin to move it, hold it to remove it, tap it to open it.</span>}
      </p>

      {own.length > 0 && (
        <div className="mt-3">
          <button type="button" onClick={() => setListed(!listed)} aria-expanded={listed} className="inline-flex items-center gap-1.5 px-1 text-sm font-bold">
            {pinCount(own.length)} <ChevronDown size={15} className={listed ? 'rotate-180' : ''} aria-hidden="true" />
          </button>
          {listed && <PinList pins={own} things={things} tools={tools} onOpen={openPin} />}
        </div>
      )}
      {adding && <PinPicker gameId={gameId} shelves={shelves} spoilers={ctx.spoilers} onPick={put} onClose={closePicker} />}
      <span className="sr-only">{block.title}: this is your own map, not the community&apos;s.</span>
    </div>
  );
}
