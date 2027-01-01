'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Lock, MapPinPlus, X } from 'lucide-react';
import type { Block } from '@/data/pages';
import type { BlockContext } from '@/components/app/blockParts';
import { useGame } from '@/components/GamesProvider';
import { useViewSetting } from '@/components/useViewSetting';
import { ResetChip } from '@/components/ViewSelect';
import { MY_MAP_PINS, newPinId, pinCount, pinsOver, thingsByKey, type MyPin } from '@/lib/my-map';
import type { CanvasPin } from './MapCanvas';
import { useOpenThing } from './MyMap';
import { PinPicker } from './PinPicker';
import { canvasPins, pinBar, PinList, ShareMine, SharedLine, usePinTools, useSharing } from './pins';
import { useShelves } from './map-things';
import { useMyMap } from './useMyMap';

// Your own pins over the community's map (docs/blocks/world.md, "Your pins"), in every game whose world is the same for everyone: a note
// ("Locked door, come back"), an entry or a Block. Until there's one, all it adds is a quiet button under the map. A game with My map on
// has that instead.

const NONE: CanvasPin[] = [];
/** So an own pin is never taken for a place, whatever the place's name. */
const MINE = 'mine:';
const keep = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;

export function useOwnPins({ block, mapId, ctx, on, onPlace }: {
  block: Block; ctx: BlockContext;
  /** Which of the Block's maps is showing (world-map.ts). */
  mapId: string;
  /** False for a sample map. */
  on: boolean;
  /** Opens one of this map's own places as its pin does. False when it isn't one. */
  onPlace: (card: string) => boolean;
}) {
  const { gameId } = ctx;
  const active = !useGame(gameId)?.myMap && on;
  const mine = useMyMap(gameId, active);
  const { map } = mine;
  const tools = usePinTools(map, mine.change);
  const sharing = useSharing(gameId, mine);
  const open = useOpenThing();
  // Waiting for a tap on the map, then for what goes there.
  const [placing, setPlacing] = useState(false);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [listed, setListed] = useState(false);
  const [shown, setShown, shownMeta] = useViewSetting(`${gameId}:${block.id}:my-pins`, true);
  const pins = useMemo(() => pinsOver(map?.pins ?? [], block.id, mapId), [map, block.id, mapId]);
  // The names of the game's things are asked for only once they're needed.
  const shelves = useShelves(gameId, active && (placing || at !== null || pins.some((p) => p.thing)));
  const things = useMemo(() => thingsByKey(gameId, Array.isArray(shelves) ? shelves : []), [gameId, shelves]);
  const drawn = useMemo(() => (shown ? canvasPins(pins.filter((p) => p.note || shelves !== 'loading'), things).map((p) => ({ ...p, id: MINE + p.id })) : NONE), [pins, things, shelves, shown]);
  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setPlacing(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [placing]);
  const closePicker = useCallback(() => setAt(null), []);

  const start = () => {
    if (placing) { setPlacing(false); return; }
    if ((map?.pins.length ?? 0) >= MY_MAP_PINS) { sharing.setNote(`That’s all your pins for this game: ${MY_MAP_PINS} at most.`); return; }
    sharing.setNote(null);
    tools.setPicked(null);
    setShown(true);
    setPlacing(true);
  };
  const put = (what: Pick<MyPin, 'thing' | 'note'>) => {
    if (at) tools.put({ id: newPinId(), ...at, ...what, on: block.id, ...(mapId ? { map: mapId } : {}) });
    setAt(null);
  };
  /** A note opens in the bar; anything else is its card, or its Page. */
  const openPin = (p: MyPin) => {
    if (p.note) { setShown(true); tools.setPicked(p.id); return; }
    const t = things.get(p.thing);
    tools.setPicked(null);
    if (t && !(t.key.startsWith('card:') && onPlace(t.key.slice(5)))) open(t);
  };
  const own = (id: string) => (id.startsWith(MINE) ? pins.find((p) => p.id === id.slice(MINE.length)) : undefined);
  const count = pins.length, picked = pins.find((p) => p.id === tools.picked);
  const saved = mine.save === 'device' ? 'Kept on this device. Sign in to keep them in your account.' : mine.save === 'saving' ? 'Saving…' : mine.save === 'saved' ? 'Saved.' : '';

  return {
    pins: drawn, placing,
    picked: picked && !placing ? MINE + picked.id : null,
    /** Puts the picked one down: something else on the map was tapped. */
    done: () => tools.setPicked(null),
    /** True when it was one of these. */
    tap: (id: string) => { const p = own(id); if (p) openPin(p); return Boolean(p); },
    /** What the canvas needs for them, on top of the community's. */
    canvas: active ? {
      onAdd: start, adding: placing,
      ...(placing ? { onSpot: (s: { x: number; y: number }) => { setAt({ x: keep(s.x), y: keep(s.y) }); setPlacing(false); } } : {
        onMovePin: (id: string, s: { x: number; y: number }) => { const p = own(id); if (p) tools.move(p.id, { x: keep(s.x), y: keep(s.y) }); },
        onHoldPin: (id: string) => { const p = own(id); if (p) tools.remove(p.id); },
      }),
    } : {},
    bar: active && !placing && shown ? pinBar(tools, picked, things) : null,
    banner: placing ? (
      <div role="status" data-placing className="flex items-center gap-1.5 rounded-full bg-signal py-1 pl-3 pr-1 text-xs font-bold text-ink shadow-[0_1px_4px_rgb(0_0_0/.35)] ring-1 ring-ink/30">
        Tap the spot
        <button type="button" onClick={() => setPlacing(false)} aria-label="Stop adding a pin" className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-white"><X size={13} aria-hidden="true" /></button>
      </div>
    ) : null,
    under: active ? (
      <div data-my-pins data-capture-hide className="mt-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <button type="button" onClick={start} aria-pressed={placing}
            className={'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold ring-1 ' + (placing ? 'bg-signal text-ink ring-ink' : 'bg-card text-ink ring-line hover:ring-ink')}>
            <MapPinPlus size={15} aria-hidden="true" /> Add my own pin
          </button>
          {count > 0 && (
            <button type="button" onClick={() => setListed(!listed)} aria-expanded={listed} className="inline-flex h-9 items-center gap-1 text-sm font-bold">
              My pins · {count} <ChevronDown size={15} className={listed ? 'rotate-180' : ''} aria-hidden="true" />
            </button>
          )}
          {!shownMeta.isDefault && count > 0 && <ResetChip label="My pins hidden" onReset={shownMeta.reset} />}
          <span className="inline-flex items-center gap-1 text-xs text-muted" data-save={mine.save}>
            <Lock size={11} className="shrink-0" aria-hidden="true" /> {count ? `${mine.shared ? 'Only you can change them' : 'Only you can see them'}. ${saved}` : 'Only you will see it.'}
          </span>
        </div>
        {(sharing.note || mine.error) && <p role="status" className="mt-1.5 px-1 text-sm text-muted">{sharing.note ?? mine.error}</p>}
        {count > 0 && listed && (
          <div className="mt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => { tools.setPicked(null); setShown(!shown); }} className="inline-flex h-9 items-center rounded-full px-3 text-sm font-bold ring-1 ring-line hover:ring-ink">{shown ? 'Hide them' : 'Show them'}</button>
              <ShareMine sharing={sharing} signedIn={mine.signedIn} shared={mine.shared} any={Boolean(map?.pins.some((p) => p.thing))} />
              {mine.signedIn && !mine.shared && <span className="min-w-0 text-xs text-muted">{map?.pins.some((p) => p.thing) ? 'Notes and labels aren’t shared.' : 'Notes aren’t shared, so there’s nothing to share yet.'}</span>}
            </div>
            {mine.shared && <SharedLine sharing={sharing} yours="Notes and labels" />}
            <PinList pins={pins} things={things} tools={tools} onOpen={openPin} />
            <p className="mt-1.5 px-1 text-xs text-muted">Drag one of your pins to move it, hold it to remove it.</p>
          </div>
        )}
        {at && <PinPicker gameId={gameId} shelves={shelves} spoilers={ctx.spoilers} onPick={(t) => put({ thing: t.key })} onNote={(note) => put({ thing: '', note })} onClose={closePicker} />}
        <span className="sr-only">{count > 0 && `${pinCount(count)} of your own on this map.`}</span>
      </div>
    ) : null,
  };
}
