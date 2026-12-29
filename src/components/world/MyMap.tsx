'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, Link2, Lock, Plus, Share2, Trash2, Undo2, X } from 'lucide-react';
import type { Block, BlockMap } from '@/data/pages';
import type { BlockContext } from '@/components/app/blockParts';
import { openCard } from '@/components/app/peek-here';
import { useInBrowser } from '@/components/Overlay';
import { shareLink } from '@/components/ShareButton';
import { SignInPrompt } from '@/components/SignInPrompt';
import { cleanLabel, freeSpot, GRID, LABEL_MAX, MY_MAP_PINS, newPinId, pinCount, sharedMapPath, thingsByKey, type MapThing, type MyMap as Layout, type MyPin } from '@/lib/my-map';
import { mapOf, offMap, onMap } from '@/lib/world-map';
import { wordColor } from '@/lib/skins';
import { EDIT_LAYERS, MapCanvas, type CanvasPin } from './MapCanvas';
import { mapSrc } from './PictureMap';
import { PinPicker, ThingMark } from './PinPicker';
import { useShelves } from './map-things';
import { useMyMap } from './useMyMap';

// My map (docs/blocks/world.md, "My map"): a player's own world, on the Page with the game's map. Tap a spot, tap what's there. A pin
// is dragged to move it and held to remove it; a tap opens the entry's full card, as on the community's map.

/** A map picture the community has, to lay pins out over. */
export interface Under { block: string; title: string; map: BlockMap }
export const underOf = (blocks: Pick<Block, 'id' | 'title' | 'look' | 'map'>[]): Under[] =>
  blocks.flatMap((b) => { const map = b.look === 'map' ? mapOf(b) : null; return map ? [{ block: b.id, title: b.title, map }] : []; });

/** Pins as the canvas draws them. They're kept in percent of the map as it shows; a picture's are in percent of its upload. */
export function canvasPins(pins: MyPin[], things: Map<string, MapThing>, under: Under | undefined, spoiler: (t: MapThing) => boolean = () => false): CanvasPin[] {
  return pins.map((p) => {
    const t = things.get(p.thing), secret = Boolean(t && spoiler(t));
    return { id: p.id, ...(under ? offMap(p, under.map) : { x: p.x, y: p.y }), fill: t ? `var(--${t.tint})` : 'var(--muted)',
      name: secret ? 'Spoiler: tap to open' : p.label || t?.name || 'No longer in the app', mark: secret || !t ? '?' : <ThingMark thing={t} size={13} /> };
  });
}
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

/** How long "Removed · Undo" stays. */
const UNDO_MS = 8000;

function Mine({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const { gameId } = ctx;
  const { map, change, share, signedIn, save, error, shared } = useMyMap(gameId);
  const shelves = useShelves(gameId);
  const things = useMemo(() => thingsByKey(gameId, Array.isArray(shelves) ? shelves : []), [gameId, shelves]);
  const unders = useMemo(() => underOf(ctx.page.blocks), [ctx.page.blocks]);
  const under = unders.find((u) => u.block === map?.base);
  const base = useMemo(() => canvasBase(under), [under]);
  const open = useOpenThing();
  // The pin just put down, moved or being labeled: ringed, with its bar.
  const [picked, setPicked] = useState<string | null>(null);
  // Where the next pin goes: a tapped spot, or anywhere free.
  const [adding, setAdding] = useState<{ at: { x: number; y: number } | null } | null>(null);
  const [placed, setPlaced] = useState<MyPin | null>(null);
  const [removed, setRemoved] = useState<{ pin: MyPin; at: number } | null>(null);
  const [listed, setListed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [removed]);
  const closePicker = useCallback(() => setAdding(null), []);
  // Until its names are in, a pin has none to show.
  const ready = map !== null && shelves !== 'loading';
  const pins = useMemo(() => (map ? canvasPins(map.pins, things, under) : []), [map, things, under]);
  if (!map || !ready) return <Waiting />;

  const edit = (f: (pins: MyPin[]) => MyPin[]) => change((m: Layout) => ({ ...m, pins: f(m.pins) }));
  const nameOf = (p: MyPin) => things.get(p.thing)?.name ?? 'No longer in the app';
  /** A spot on the canvas, as a spot on the map as it shows. */
  const shown = (s: { x: number; y: number }) => {
    const at = under ? onMap(s, under.map) ?? s : s, keep = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
    return { x: keep(at.x), y: keep(at.y) };
  };
  const full = map.pins.length >= MY_MAP_PINS;
  const add = (at: { x: number; y: number } | null) => {
    if (full) { setNote(`Your map is full: ${MY_MAP_PINS} pins at most.`); return; }
    setNote(null);
    setAdding({ at });
  };
  const put = (t: MapThing) => {
    const pin: MyPin = { id: newPinId(), ...(adding?.at ?? freeSpot(map.pins)), thing: t.key };
    edit((all) => [...all, pin]);
    setPicked(pin.id);
    setPlaced(pin);
    setRemoved(null);
    setAdding(null);
  };
  const remove = (id: string) => {
    const at = map.pins.findIndex((p) => p.id === id);
    if (at < 0) return;
    setRemoved({ pin: map.pins[at], at });
    edit((all) => all.filter((p) => p.id !== id));
    if (picked === id) setPicked(null);
  };
  const undo = () => {
    if (!removed) return;
    edit((all) => [...all.slice(0, removed.at), removed.pin, ...all.slice(removed.at)]);
    setPicked(removed.pin.id);
    setRemoved(null);
  };
  const label = (id: string, words: string) => edit((all) => all.map((p) => {
    if (p.id !== id) return p;
    const rest: MyPin = { id: p.id, x: p.x, y: p.y, thing: p.thing };
    return words ? { ...rest, label: words } : rest;
  }));
  const openPin = (p: MyPin) => { const t = things.get(p.thing); setPicked(null); if (t) open(t); };
  const link = async (on: boolean) => {
    setSharing(true);
    const r = await share(on);
    setSharing(false);
    setNote(r.error ?? (on ? null : 'It’s private again: the link no longer opens it.'));
  };
  const copy = async () => { if (shared && await shareLink(sharedMapPath(gameId, shared), 'My map') === 'copied') setNote('Link copied.'); };

  const at = map.pins.find((p) => p.id === picked);
  const pill = 'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold ring-1 ring-line hover:ring-ink disabled:opacity-60';
  const barClass = 'mx-auto flex w-fit max-w-full items-center gap-1.5 rounded-2xl bg-card py-1.5 pl-3 pr-1.5 text-sm text-ink shadow-[0_2px_10px_rgb(0_0_0/.35)] ring-1 ring-ink/20';
  const bar = removed ? (
    <div role="status" className={barClass}>
      <span className="min-w-0 truncate">Removed <b>{removed.pin.label || nameOf(removed.pin)}</b></span>
      <button type="button" onClick={undo} className="btn-primary inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-bold"><Undo2 size={13} aria-hidden="true" /> Undo</button>
    </div>
  ) : at ? (
    <div data-pin-bar className={barClass}>
      <b className="min-w-0 max-w-32 truncate sm:max-w-52">{nameOf(at)}</b>
      <LabelBox key={at.id} pin={at} name={nameOf(at)} onLabel={(w) => label(at.id, w)} className="w-38 shrink-0 sm:w-44" />
      <button type="button" onClick={() => remove(at.id)} aria-label={`Remove ${nameOf(at)}`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><Trash2 size={15} aria-hidden="true" /></button>
      <button type="button" onClick={() => setPicked(null)} aria-label="Done with this pin" className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><Check size={16} aria-hidden="true" /></button>
    </div>
  ) : null;

  return (
    <div className="mt-3" data-my-map>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => add(null)} className="btn-add inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold"><Plus size={15} strokeWidth={2.5} aria-hidden="true" /> Add a pin</button>
        {signedIn ? !shared && <button type="button" onClick={() => link(true)} disabled={sharing || !map.pins.length} className={pill}><Share2 size={15} aria-hidden="true" /> {sharing ? 'Sharing…' : 'Share'}</button>
          : <SignInPrompt forWhat="keep your map in your account and share it" className={pill}><Share2 size={15} aria-hidden="true" /> Share</SignInPrompt>}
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

      {shared && (
        <div data-shared className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl bg-card-2 px-3 py-2 text-sm ring-1 ring-line">
          <span className="min-w-0"><b>Shared.</b> <span className="text-muted">Anyone with the link can look, not change it. Labels stay yours. In a chat, type #my map.</span></span>
          <button type="button" onClick={copy} className={pill + ' bg-card'}><Link2 size={15} aria-hidden="true" /> Copy link</button>
          <button type="button" onClick={() => link(false)} disabled={sharing} className="font-bold underline underline-offset-2 disabled:opacity-60">Make it private</button>
        </div>
      )}
      {(note || error) && <p role="status" className="mt-2 px-1 text-sm text-muted">{note ?? error}</p>}

      <div className="relative mt-3">
        <MapCanvas {...base} alt="My map" pins={pins} names selected={picked} tint={ctx.tint} layers={EDIT_LAYERS} bar={bar}
          focus={placed ? { ...(under ? offMap(placed, under.map) : placed), key: placed.id } : null}
          onPin={(id) => { const p = map.pins.find((x) => x.id === id); if (p) openPin(p); }}
          onSpot={(s) => { if (picked) setPicked(null); else add(shown(s)); }}
          onMovePin={(id, s) => { const to = shown(s); edit((all) => all.map((p) => (p.id === id ? { ...p, ...to } : p))); setPicked(id); setRemoved(null); }}
          onHoldPin={remove} />
        {!map.pins.length && !removed && (
          <p className="pointer-events-none absolute inset-x-6 top-1/2 mx-auto w-fit max-w-xs -translate-y-1/2 rounded-2xl bg-card px-4 py-3 text-center text-sm shadow-soft ring-1 ring-line">
            <b className="block font-display text-lg leading-tight">Your world, your map</b>
            <span className="text-muted">Tap anywhere and pick what&apos;s there.</span>
          </p>
        )}
      </div>

      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1 font-bold text-ink" data-save={save}><Lock size={12} aria-hidden="true" /> {shared ? 'Only you can change it' : 'Only you can see it'}</span>
        <span>{save === 'device' ? 'Kept on this device. Sign in to keep it in your account.' : save === 'saving' ? 'Saving…' : save === 'saved' ? 'Saved.' : ''}</span>
        {map.pins.length > 0 && <span>Drag a pin to move it, hold it to remove it, tap it to open it.</span>}
      </p>

      {map.pins.length > 0 && (
        <div className="mt-3">
          <button type="button" onClick={() => setListed(!listed)} aria-expanded={listed} className="inline-flex items-center gap-1.5 px-1 text-sm font-bold">
            {pinCount(map.pins.length)} <ChevronDown size={15} className={listed ? 'rotate-180' : ''} aria-hidden="true" />
          </button>
          {listed && (
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2" aria-label="Your pins">
              {map.pins.map((p) => {
                const t = things.get(p.thing);
                return (
                  <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-card-2 py-1.5 pl-2 pr-1.5 ring-1 ring-line">
                    <span className="grid size-7 shrink-0 place-items-center text-xs font-black" style={{ color: wordColor(t ? `var(--${t.tint})` : 'var(--muted)') }} aria-hidden="true">{t ? <ThingMark thing={t} size={16} /> : '?'}</span>
                    <button type="button" onClick={() => openPin(p)} disabled={!t} className="min-w-0 flex-1 truncate text-left text-sm font-bold hover:underline disabled:no-underline">{nameOf(p)}</button>
                    <LabelBox pin={p} name={nameOf(p)} onLabel={(w) => label(p.id, w)} className="w-28 sm:w-32" />
                    <button type="button" onClick={() => remove(p.id)} aria-label={`Remove ${nameOf(p)}`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card hover:text-ink"><X size={15} aria-hidden="true" /></button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {adding && <PinPicker gameId={gameId} shelves={shelves} spoilers={ctx.spoilers} onPick={put} onClose={closePicker} />}
      <span className="sr-only">{block.title}: this is your own map, not the community&apos;s.</span>
    </div>
  );
}

/** A pin's own word or two, never needed. Kept when the box is left or Enter is pressed. */
function LabelBox({ pin, name, onLabel, className }: { pin: MyPin; name: string; onLabel: (words: string) => void; className: string }) {
  const [words, setWords] = useState(pin.label ?? '');
  // Changed in the other place it can be (the bar and the list), or on another device.
  const [was, setWas] = useState(pin.label);
  if (was !== pin.label) { setWas(pin.label); setWords(pin.label ?? ''); }
  const latest = useRef({ words, pin, onLabel });
  useEffect(() => { latest.current = { words, pin, onLabel }; });
  const keep = useCallback(() => {
    const { words: now, pin: p, onLabel: tell } = latest.current, clean = cleanLabel(now);
    if (clean !== (p.label ?? '')) tell(clean);
  }, []);
  // An iPhone never leaves a box as a button is tapped, so "Done" takes the box away with words still in it.
  useEffect(() => keep, [keep]);
  return (
    <input value={words} onChange={(e) => setWords(e.target.value)} onBlur={keep} maxLength={LABEL_MAX} placeholder="Label (optional)" aria-label={`Label for ${name}`} autoComplete="off"
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      className={'h-8 min-w-0 rounded-full bg-card px-3 text-base ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-signal sm:text-xs ' + className} />
  );
}
