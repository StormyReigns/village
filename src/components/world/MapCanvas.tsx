'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Layers, MapPinPlus, Maximize2, Minus, Plus, Scan, Shapes, X, ZoomIn } from 'lucide-react';
import { pieceHeight } from '@/components/Piece';
import { SkinPortal } from '@/components/SkinPortal';
import { PIECE_PATH, PIECE_SPOT, PIECE_VIEWBOX } from '@/lib/piece';
import {
  PIN_SIZES, centerOn, clampView, fitScale, fitView, frameToSpot, groupPins, inZone, isLightColor, mapColor, offMap, onMap, onMapLoose, shownSize,
  labelStyle, spotToFrame, zoneArea, zoomAt, type Size, type View,
} from '@/lib/world-map';
import type { MapCrop, MapLabel, MapPinStyle, MapSpot, MapStraight, MapZone } from '@/data/pages';
import { mover, type Mover } from '@/components/app/mover';
import { GESTURE } from '@/lib/home-gesture';
import { haptic } from '@/lib/haptic';
import { Tip } from '@/components/Tip';
import { FocusHold } from '@/components/FocusHold';
import { useScrollLock } from '@/components/Overlay';
import { PictureNote } from '@/components/concern/PictureNote';
import { usePicture } from '@/components/concern/store';

// A map picture in a frame that fits the Block it's in (docs/blocks/world.md, "Usable inside the
// Block"): it opens showing the whole picture, never traps the page (on a phone one finger
// scrolls the page and two fingers move the map; on a computer drag moves it and Ctrl + wheel
// zooms), and has zoom buttons, Fit, and full screen, where one finger moves it freely.
// Pins are pieces in signal yellow with an ink edge and an ink symbol, which read on any map,
// light or dark (Matt, 2026-11-09: the white split outline looked choppy on a picture). A cleared
// place turns ink with a white edge and a yellow tick. Pins that would touch become a count that
// zooms in on them.

export interface CanvasPin {
  id: string;
  /** Percent across and down the picture. */
  x: number;
  y: number;
  name: string;
  /** Inside the piece: initials or a symbol. */
  mark?: ReactNode;
  /** Cleared: ink with a yellow tick; else yellow with its symbol. */
  done?: boolean;
  /** Ringed in yellow: your choice (picked, or an unsent move). */
  ring?: boolean;
  /** A color of its own, as CSS, with white inside: a player's own pins wear their Page's. */
  fill?: string;
  /** The player's own: its name shows wherever there's room, it can be dragged and held, and hiding the map's pins leaves it. */
  own?: boolean;
}

/** Which layers show over the picture. `zones`: every zone all the time; otherwise a zone shows only under the
 *  mouse, or once tapped (Matt, 2026-12-13: "I don't want them to show until I mouseover them"). */
export interface MapLayers { pins: boolean; labels: boolean; zones: boolean }
/** What players start with. */
export const PLAYER_LAYERS: MapLayers = { pins: true, labels: true, zones: false };
/** The editor shows everything. */
export const EDIT_LAYERS: MapLayers = { pins: true, labels: true, zones: true };

/** Pins never take the skin's colors: a map picture doesn't change with the skin, so they're fixed (Matt,
 *  2026-12-13: a yellow pin turned white on yellow in a skin). */
const INK = '#15171c';
/** How far past its edges the map can be dragged, so a pin under the tools can come out. */
const PAD = 52;
/** A mouse has to travel this far (px) before a press on a pin is a drag; a finger, the Home button's slop. */
const MOUSE_SLOP = 4;
/** What a pin's bar covers, from the map's edge, with the pin's own half. */
const BAR_ROOM = 96;
/** A pin's name shows without pointing at it while nothing else is this close, in px: beside it, above it, below it. */
const NAME_ROOM = { side: 92, above: 18, below: 56 };

export function MapCanvas({ src, faint = false, onAdd, adding, onMovePin, onHoldPin, pic: picture, alt, pins, selected, onPin, onSpot, tint, credit, focus, bar, overlay, tray, fullRequest, frameClass, cards = false,
  labels = [], zones = [], layers = EDIT_LAYERS, onLayers, pickedZone, pickedLabel, onLabel, onZone, sketch, onCloseSketch }: {
  /** The picture it shows: the flat copy when the map is straightened. None: a plain grid in the skin's colors, `pic` big. */
  src?: string;
  /** The picture drawn faintly, as something to lay pins out over (My map). */
  faint?: boolean;
  /** Full screen has a tool for putting down a pin of your own; `adding`: waiting for the spot. */
  onAdd?: () => void;
  adding?: boolean;
  /** The player's own pins can be dragged (one finger, or the mouse), or moved with the arrow keys: where one was let go. */
  onMovePin?: (id: string, spot: { x: number; y: number }) => void;
  /** One of them was pressed and held (or Delete pressed on it). */
  onHoldPin?: (id: string) => void;
  /** The upload's size, its straightening and its framing (src/lib/world-map.ts). Pins, labels and zones are
   *  in percent of the upload. */
  pic: Size & { crop?: MapCrop; straight?: MapStraight; pinStyle?: MapPinStyle; cell?: number };
  alt: string;
  pins: CanvasPin[];
  selected?: string | null;
  onPin?: (id: string) => void;
  /** A tap on the picture itself (placing a pin), with the spot under it. */
  onSpot?: (spot: { x: number; y: number }) => void;
  /** The Page's color name (pins are yellow and ink on every Page, so the map itself doesn't use it). */
  tint?: string;
  credit?: string;
  /** Bring this spot into view when it changes: a gentle pan only if it's near an edge (a pin
   *  being placed), or centered and zoomed in when `zoom` (a place opened from a link). */
  focus?: { x: number; y: number; key: string; zoom?: boolean } | null;
  /** Over the bottom of the frame: a tapped zone's card. */
  bar?: ReactNode;
  /** Over the top left of the frame: what's filtered. */
  overlay?: ReactNode;
  /** Full screen only, under the map: a Builder's list of places to pin. */
  tray?: ReactNode;
  /** Opens full screen each time it changes (a "Full screen" button outside the map). */
  fullRequest?: number;
  /** The frame's height when it isn't full screen. Without it, the picture's own shape (from the
   *  Block's width), at least 15rem, at most two thirds of the
   *  screen, so a wide map has few empty bands on a phone. */
  frameClass?: string;
  /** A row of cards stands under it: on a low screen the map is lower too, so both show at once. */
  cards?: boolean;
  /** Words on the map, and named areas under the pins. */
  labels?: MapLabel[];
  zones?: MapZone[];
  /** Which layers show, and a layer switch in the tools when `onLayers` is given (and there's more than pins). */
  layers?: MapLayers;
  onLayers?: (l: MapLayers) => void;
  pickedZone?: string | null;
  pickedLabel?: string | null;
  /** Labels can be tapped (the Workshop, to pick one); otherwise they're just words. */
  onLabel?: (id: string) => void;
  /** A tap on the map that isn't a pin: the smallest zone under it, or null. Not while placing (`onSpot`). */
  onZone?: (id: string | null) => void;
  /** A zone being drawn: its points so far. Tapping the first point (once there are three) closes it. */
  sketch?: MapSpot[];
  onCloseSketch?: () => void;
}) {
  // Everything here works on the map as it shows: its framed part, turned. Pins come in and taps go
  // out in percent of the whole picture.
  const crop = picture.crop;
  const straight = picture.straight;
  // The pins' look: the map's own color and size.
  const pinPx = PIN_SIZES.find((s) => s.size === picture.pinStyle?.size)?.px ?? 32;
  const GAP = pinPx + 6;
  const pinColor = picture.pinStyle?.color ?? 'yellow';
  // The zone under the mouse, shown while it's there.
  const [hoverZone, setHoverZone] = useState<string | null>(null);
  // The picture drawn: the flat copy when straightened.
  const base = straight ?? picture;
  const cropKey = (crop ? [crop.x, crop.y, crop.w, crop.h, crop.turn ?? 0].join() : '') + (straight ? `|${straight.w}x${straight.h}|${straight.corners.map((p) => `${p.x},${p.y}`).join(';')}` : '');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the same size, straightening and framing is the same map
  const pic = useMemo(() => shownSize(picture), [picture.w, picture.h, cropKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  const geo = useMemo(() => ({ crop, straight }), [cropKey]);
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [full, setFull] = useState(false);
  useScrollLock(full);
  const [hint, setHint] = useState<string | null>(null);
  const [tools, setTools] = useState(false);
  // The picture failed to load: say so (with Try again) instead of an empty box. `tries` reloads it.
  const [broken, setBroken] = useState(false);
  // Under review, or taken down (docs/staff.md, "Concerns").
  const review = usePicture(src ?? '');
  const [tries, setTries] = useState(0);
  // The latest view, size and full screen, for touch and wheel handlers and glides.
  const viewRef = useRef<View | null>(null);
  const sizeRef = useRef<Size | null>(null);
  const fullRef = useRef(false);
  useLayoutEffect(() => { viewRef.current = view; sizeRef.current = size; fullRef.current = full; });
  // A drag that moved isn't a tap.
  const moved = useRef(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((text: string) => {
    setHint(text);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), 1400);
  }, []);

  // Measure the frame; on a new size (full screen, a turned phone) keep the same middle in view.
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      const next = { w: el.clientWidth, h: el.clientHeight };
      if (!next.w || !next.h) return;
      const was = sizeRef.current, v = viewRef.current;
      setSize(next);
      // First time, or showing the whole map: show the whole map at the new size too.
      if (!v || !was || Math.abs(v.scale - fitView(was, pic).scale) < 1e-6) { setView(fitView(next, pic)); return; }
      const mid = { x: ((was.w / 2 - v.x) / (pic.w * v.scale)) * 100, y: ((was.h / 2 - v.y) / (pic.h * v.scale)) * 100 };
      setView(centerOn(mid, v.scale, next, pic, PAD));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pic, full]);

  // Moves glide (zoom buttons, Fit, a count, bringing a pin into view): a quick ease-out, so the
  // map never jumps. A finger or the mouse on the map stops a glide at once.
  const glide = useRef<number | null>(null);
  const stopGlide = () => { if (glide.current != null) { cancelAnimationFrame(glide.current); glide.current = null; } };
  const glideTo = useCallback((to: View) => {
    if (glide.current != null) cancelAnimationFrame(glide.current);
    const from = viewRef.current;
    if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setView(to); return; }
    const start = performance.now(), ms = 320;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - t, 3);
      // Scale eases on a log curve, so zooming feels even; position follows.
      const scale = Math.exp(Math.log(from.scale) + (Math.log(to.scale) - Math.log(from.scale)) * e);
      setView({ scale, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      glide.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    glide.current = requestAnimationFrame(step);
  }, []);
  const update = useCallback((f: (v: View, s: Size) => View) => {
    const v = viewRef.current, s = sizeRef.current;
    if (v && s) glideTo(f(v, s));
  }, [glideTo]);

  // Bring a spot into view when asked. A pin being placed moves only if it's near an edge, and never zooms; a place
  // opened from a link is centered and zoomed in a little.
  const focusKey = focus?.key;
  useEffect(() => {
    const shown = focus ? onMap(focus, geo) : null;
    if (!focus || !shown) return;
    const v = viewRef.current, s = sizeRef.current;
    if (!v || !s) return;
    if (focus.zoom) { glideTo(centerOn(shown, Math.max(v.scale, fitView(s, pic).scale * 2), s, pic, PAD)); return; }
    const at = spotToFrame(shown, v, pic);
    if (at.x > 48 && at.x < s.w - 48 && at.y > 56 && at.y < s.h - 40) return;
    glideTo(centerOn(shown, v.scale, s, pic, PAD));
    // Only when the spot asked for changes.
  }, [focusKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Touch: one finger scrolls the page (in the Block) or moves the map (full screen); two
  // fingers move and zoom. Listeners that can stop the page, so not passive.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let start: { v: View; mid: { x: number; y: number }; dist: number } | null = null;
    let warned = false;
    const local = (t: Touch) => { const r = el.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; };
    const read = (ts: TouchList) => {
      const a = local(ts[0]), b = ts.length > 1 ? local(ts[1]) : a;
      return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    };
    const onPin = (e: TouchEvent) => e.touches.length === 1 && Boolean((e.target as Element).closest?.('[data-pin-moves]'));
    const begin = (e: TouchEvent) => {
      const v = viewRef.current;
      if (!v) return;
      // A pin that can be dragged keeps its finger; a second finger still moves the map.
      if (onPin(e)) { start = null; return; }
      if (e.touches.length >= 2 || fullRef.current) stopGlide();
      if (e.touches.length >= 2 || fullRef.current) { const r = read(e.touches); start = { v, ...r }; } else start = null;
      if (e.touches.length === 1) { moved.current = false; warned = false; }
    };
    const move = (e: TouchEvent) => {
      if (onPin(e)) return;
      if (e.touches.length === 1 && !fullRef.current) {
        // One finger in the Block: the page scrolls. Say how to move the map, once per touch.
        if (!warned) { warned = true; say('Use two fingers to move the map'); }
        return;
      }
      if (!start) begin(e);
      if (!start) return;
      e.preventDefault();
      moved.current = true;
      const s = sizeRef.current;
      if (!s) return;
      const now = read(e.touches);
      const factor = e.touches.length >= 2 && start.dist > 1 ? now.dist / start.dist : 1;
      const shifted = { ...start.v, x: start.v.x + now.mid.x - start.mid.x, y: start.v.y + now.mid.y - start.mid.y };
      setView(zoomAt(shifted, factor, now.mid, s, pic, PAD));
    };
    const end = (e: TouchEvent) => { if (e.touches.length) begin(e); else start = null; };
    el.addEventListener('touchstart', begin, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    // The wheel scrolls the page unless Ctrl (or a trackpad pinch, which sends Ctrl) is held,
    // or the map is full screen.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !fullRef.current) { say('Hold Ctrl and scroll to zoom'); return; }
      e.preventDefault();
      stopGlide();
      const r = el.getBoundingClientRect();
      const s = sizeRef.current, v = viewRef.current;
      if (s && v) setView(zoomAt(v, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), { x: e.clientX - r.left, y: e.clientY - r.top }, s, pic, PAD));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', begin);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('wheel', wheel);
    };
  }, [pic, say, full]);

  // Mouse (and pen): drag to move.
  const drag = useRef<{ x: number; y: number; v: View } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || e.button !== 0 || !view) return;
    if ((e.target as HTMLElement).closest('button, a, input, [data-map-ui]')) return;
    setTools(false);
    stopGlide();
    drag.current = { x: e.clientX, y: e.clientY, v: viewRef.current ?? view };
    moved.current = false;
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks */ }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    // No button down: which zone is under the mouse (when zones show only that way).
    if (!d && e.pointerType === 'mouse' && zones.length && !layers.zones && view && !sketch) {
      const r = frame.current!.getBoundingClientRect();
      const spot = frameToSpot({ x: e.clientX - r.left, y: e.clientY - r.top }, view, pic);
      const at = spot ? offMap(spot, geo) : null;
      const hit = at ? zones.filter((z) => inZone(at, z)).sort((a, b) => zoneArea(a) - zoneArea(b))[0] : undefined;
      if ((hit?.id ?? null) !== hoverZone) setHoverZone(hit?.id ?? null);
    }
    if (!d || !size) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 4) moved.current = true;
    if (moved.current) setView(clampView({ ...d.v, x: d.v.x + dx, y: d.v.y + dy }, size, pic, PAD));
  };
  const onPointerUp = () => { drag.current = null; };

  // A tap on the picture (not a drag): a spot for placing, or the zone under it.
  const onClick = (e: React.MouseEvent) => {
    if (moved.current) { moved.current = false; return; }
    if (!view || (e.target as HTMLElement).closest('button, a, input, [data-map-ui]')) return;
    const r = frame.current!.getBoundingClientRect();
    const spot = frameToSpot({ x: e.clientX - r.left, y: e.clientY - r.top }, view, pic);
    if (onSpot) { if (spot) onSpot(offMap(spot, geo)); return; }
    if (!onZone) return;
    if (!spot) { onZone(null); return; }
    const at = offMap(spot, geo);
    const hit = zones.filter((z) => inZone(at, z)).sort((a, b) => zoneArea(a) - zoneArea(b))[0];
    onZone(hit?.id ?? null);
  };

  // Full screen: the page under it stays still, Escape or Back closes it.
  const pushed = useRef(false);
  const close = useCallback(() => {
    setFull(false);
    if (pushed.current) { pushed.current = false; window.history.back(); }
  }, []);
  const open = () => {
    setFull(true);
    // A fresh state object, never Next's own (see useOpenEntry), so Back closes the map.
    window.history.pushState({ villageMap: true }, '', window.location.href);
    pushed.current = true;
  };
  // "Full screen" from outside the map.
  const asked = useRef(fullRequest);
  useEffect(() => {
    if (fullRequest === asked.current) return;
    asked.current = fullRequest;
    if (!fullRef.current) open();
  }, [fullRequest]);
  useEffect(() => {
    if (!full) return;
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // A place's card opens over the full screen map: Escape is the card's while it's there, and a step back that
    // closes a card (or one opened from it) leaves the map as it was.
    const covered = () => [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
      .some((d) => frame.current && frame.current.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !covered()) close(); };
    const onPop = () => {
      const at = window.history.state;
      if (!pushed.current || at?.villageMap || at?.villageEntry || at?.villagePeek) return;
      pushed.current = false;
      setFull(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => { document.body.style.overflow = was; window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop); };
  }, [full, close]);

  const zoomBy = (factor: number) => update((v, s) => zoomAt(v, factor, { x: s.w / 2, y: s.h / 2 }, s, pic, PAD));
  // White with an ink edge and a shadow, so a tool shows on any picture, light or dark.
  const tool = 'grid size-10 shrink-0 place-items-center rounded-full bg-card text-ink shadow-[0_1px_4px_rgb(0_0_0/.35)] ring-1 ring-ink/20 hover:ring-ink disabled:opacity-40';
  const fitted = view && size ? Math.abs(view.scale - fitView(size, pic).scale) < 1e-6 : true;

  // Pins on screen, grouped where they'd touch. The picked one never hides in a group.
  // A pin outside the framing doesn't show.
  const onScreen = view ? pins.filter((p) => p.own || layers.pins).flatMap((p) => {
    const s = onMap(p, geo);
    return s ? [{ ...p, ...spotToFrame(s, view, pic), sx: s.x, sy: s.y }] : [];
  }) : [];
  const picked = onScreen.find((p) => p.id === selected);
  const groups = groupPins(onScreen.filter((p) => p.id !== selected), GAP);
  const byId = new Map(onScreen.map((p) => [p.id, p]));
  // The picked pin's bar goes over the top when the pin is where it would be, at the bottom.
  const barAbove = Boolean(bar && picked?.own && size && picked.y > size.h - BAR_ROOM && picked.y > BAR_ROOM);
  const zoomToGroup = (ids: string[]) => update((v, s) => {
    const ps = ids.map((id) => byId.get(id)!).filter(Boolean);
    const xs = ps.map((p) => p.sx), ys = ps.map((p) => p.sy);
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    // Close enough that the nearest two pull apart (at least half as close again), in one tap.
    let nearest = Infinity;
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      nearest = Math.min(nearest, Math.hypot(((ps[i].sx - ps[j].sx) / 100) * pic.w, ((ps[i].sy - ps[j].sy) / 100) * pic.h));
    }
    const apart = nearest > 0 && Number.isFinite(nearest) ? (GAP * 1.25) / nearest : v.scale * 4;
    return centerOn(mid, Math.max(v.scale * 1.5, apart), s, pic, PAD);
  });

  // Pins that move (a player's own). Drawn while dragged with a mover, not through React, so a finger never waits for it.
  const grab = useRef<{ id: string; pointer: number; x: number; y: number; slop: number; dragging: boolean; move: Mover; hold: ReturnType<typeof setTimeout> } | null>(null);
  // The click that follows a drag or a hold isn't a tap on the pin.
  const spent = useRef(false);
  const letGo = () => {
    const g = grab.current;
    if (!g) return;
    clearTimeout(g.hold);
    g.move(null);
    grab.current = null;
  };
  // Gone from the page in the middle of a hold: nothing is left to happen.
  useEffect(() => () => { if (grab.current) clearTimeout(grab.current.hold); }, []);
  const movePin = (p: (typeof onScreen)[number], dx: number, dy: number) => {
    if (!view) return;
    const at = spotToFrame({ x: p.sx, y: p.sy }, view, pic);
    const keep = (n: number, from: number, len: number) => Math.min(from + len, Math.max(from, n));
    const spot = frameToSpot({ x: keep(at.x + dx, view.x, pic.w * view.scale), y: keep(at.y + dy, view.y, pic.h * view.scale) }, view, pic);
    if (spot) onMovePin?.(p.id, offMap(spot, geo));
  };
  const pinMoves = (p: CanvasPin) => Boolean(p.own && (onMovePin || onHoldPin));
  const pinHandlers = (p: (typeof onScreen)[number]) => (pinMoves(p) ? {
    'data-pin-moves': '',
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      spent.current = false;
      // A second finger is a pinch: the pin stays where it was.
      if (grab.current) { letGo(); spent.current = true; return; }
      if (e.button !== 0) return;
      stopGlide();
      const el = e.currentTarget;
      try { el.setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks */ }
      grab.current = {
        id: p.id, pointer: e.pointerId, x: e.clientX, y: e.clientY, slop: e.pointerType === 'mouse' ? MOUSE_SLOP : GESTURE.slopPx, dragging: false, move: mover(el),
        hold: setTimeout(() => {
          if (!grab.current || grab.current.dragging || !onHoldPin) return;
          letGo();
          spent.current = true;
          // Whatever click the browser still sends lands on the map, where the pin was.
          moved.current = true;
          haptic();
          onHoldPin(p.id);
        }, GESTURE.holdMs),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const g = grab.current;
      if (!g || g.pointer !== e.pointerId) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.dragging) {
        if (Math.hypot(dx, dy) <= g.slop) return;
        clearTimeout(g.hold);
        if (!onMovePin) { letGo(); return; }
        g.dragging = true;
      }
      g.move({ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))` });
    },
    onPointerUp: (e: React.PointerEvent) => {
      const g = grab.current;
      if (!g || g.pointer !== e.pointerId) return;
      const { dragging } = g;
      letGo();
      if (!dragging) return;
      spent.current = true;
      movePin(p, e.clientX - g.x, e.clientY - g.y);
    },
    onPointerCancel: () => { letGo(); },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); onHoldPin?.(p.id); return; }
      const by = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
      if (by && onMovePin) { e.preventDefault(); movePin(p, by[0], by[1]); }
    },
  } : {});
  // Names that fit: nothing else on the map beside the pin or where its name goes.
  const roomy = new Set(groups.filter((g) => g.ids.length === 1 && byId.get(g.ids[0])!.own && [...groups, ...(picked ? [picked] : [])].every((o) => o === g
    || Math.abs(o.x - g.x) > NAME_ROOM.side || o.y - g.y < -NAME_ROOM.above || o.y - g.y > NAME_ROOM.below)).map((g) => g.ids[0]));

  const pinButton = (p: (typeof onScreen)[number]) => (
    <button key={p.id} type="button" data-map-ui onClick={() => { if (spent.current) { spent.current = false; return; } onPin?.(p.id); }} aria-label={p.name} aria-pressed={p.id === selected} tabIndex={onPin ? undefined : -1}
      {...pinHandlers(p)}
      className={(onPin ? '' : 'pointer-events-none ') + (pinMoves(p) ? 'touch-none cursor-grab select-none [-webkit-touch-callout:none] active:z-20 active:cursor-grabbing ' : '') + "group absolute grid place-items-center outline-none hover:z-10 focus-visible:z-10 focus-visible:[filter:drop-shadow(0_0_2px_var(--signal))_drop-shadow(0_0_2px_var(--signal))]"}
      style={{ left: p.x, top: p.y, width: pinPx + 12, height: pieceHeight(pinPx) + 12, transform: 'translate(-50%, -50%)' }}>
      <MapPinShape px={pinPx} color={pinColor} own={p.fill} done={p.done} big={p.id === selected} halo={p.ring || p.id === selected}>{p.done ? <Check size={13} strokeWidth={3.5} aria-hidden="true" /> : p.mark}</MapPinShape>
      {/* The name under the pin: always for the picked one, and on mouseover (or keyboard focus)
          for the rest. Hover only counts with a mouse, so a tap on a phone doesn't leave it stuck. */}
      <span className={'pointer-events-none absolute top-full mt-0.5 max-w-40 truncate whitespace-nowrap rounded-full bg-card px-2 py-0.5 text-xs font-bold text-ink shadow-soft ring-1 ring-line '
        + (p.id === selected || roomy.has(p.id) ? '' : 'hidden group-hover:block group-focus-visible:block')}>{p.name}</span>
    </button>
  );

  const content = (
    // Full screen goes straight under <body>, so nothing on the page (a Block's animation, the
    // phone's tab bar) can sit over it or trap it.
    <div className={full ? 'overlay fixed inset-0 z-(--z-sheet) flex flex-col bg-ink' : 'relative @container'}>
      {full && <FocusHold />}
      <div ref={frame} role="application" aria-label={alt} aria-roledescription="map"
        style={full || frameClass ? undefined : { height: `clamp(15rem, calc(100cqw * ${pic.h / pic.w}), min(66dvh, 40rem${cards ? ', max(20rem, 100dvh - 23rem)' : ''}))` }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onClick={onClick}
        onPointerLeave={() => setHoverZone(null)}
        className={'relative isolate select-none overflow-hidden ' + (full ? 'min-h-0 flex-1 bg-ink [touch-action:none]' : `${frameClass ?? 'w-full'} rounded-2xl bg-card-2 ring-1 ring-line [touch-action:pan-x_pan-y]`)
          + (onSpot ? ' cursor-crosshair' : hoverZone && onZone ? ' cursor-pointer' : ' cursor-grab active:cursor-grabbing')}>
        {view && !src && (
          // My map's plain base: squares in the skin's own colors, a stronger line every fifth.
          <div data-map-grid className="pointer-events-none absolute rounded-sm bg-card ring-1 ring-line" aria-hidden="true"
            style={{ left: view.x, top: view.y, width: pic.w * view.scale, height: pic.h * view.scale, ...gridLines((picture.cell ?? pic.w / 20) * view.scale, tint) }} />
        )}
        {view && src && (() => {
          // Drawn at its size on screen, placed with left and top, not moved and scaled with a CSS
          // transform: on iPhones a big transformed picture inside a rounded box sometimes isn't
          // drawn at all (Matt, 2026-11-14: the map went blank on his phone and stayed blank).
          const img = (style: React.CSSProperties) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={tries} src={tries ? `${src}${src.includes('?') ? '&' : '?'}try=${tries}` : src} alt="" draggable={false} width={base.w} height={base.h}
              decoding="async" onError={() => setBroken(true)} onLoad={() => setBroken(false)}
              className={'pointer-events-none absolute max-w-none select-none' + (faint ? ' opacity-40' : '')} style={style} />
          );
          if (!crop) return img({ left: view.x, top: view.y, width: pic.w * view.scale, height: pic.h * view.scale });
          // Framed: the whole picture in a box the size of its framed part, the part's middle in the
          // box's middle, turned about it. Only a turned map uses a transform.
          const s = view.scale, W = base.w * s, H = base.h * s;
          const cx = ((crop.x + crop.w / 2) / 100) * W, cy = ((crop.y + crop.h / 2) / 100) * H;
          return (
            <div className="pointer-events-none absolute overflow-hidden" style={{ left: view.x, top: view.y, width: pic.w * s, height: pic.h * s }}>
              {img({ left: (pic.w * s) / 2 - cx, top: (pic.h * s) / 2 - cy, width: W, height: H,
                ...(crop.turn ? { transform: `rotate(${crop.turn}deg)`, transformOrigin: `${cx}px ${cy}px` } : {}) })}
            </div>
          );
        })()}
        {src && <div data-map-ui className="contents"><PictureNote src={src} /></div>}
        {broken && (!review || review.state === 'blurred') && (
          <div data-map-ui className="absolute inset-0 grid place-items-center p-4">
            <p className="grid justify-items-center gap-2 rounded-2xl bg-card px-4 py-3 text-center text-sm shadow-soft ring-1 ring-line">
              The map picture didn&apos;t load.
              <button type="button" onClick={() => { setBroken(false); setTries((n) => n + 1); }} className="btn-primary rounded-full px-4 py-1.5 text-sm font-bold">Try again</button>
            </p>
          </div>
        )}
        {view && size && (zones.length > 0 || sketch) && (
          <ZoneLayer zones={layers.zones ? zones : zones.filter((z) => z.id === hoverZone || z.id === pickedZone)} picked={pickedZone}
            named={layers.zones ? null : hoverZone} sketch={sketch} onClose={onCloseSketch}
            at={(p) => { const s = onMapLoose(p, geo); return s ? spotToFrame(s, view, pic) : null; }} />
        )}
        {view && size && layers.labels && labels.map((l) => {
          const s = onMap(l, geo);
          if (!s) return null;
          const at = spotToFrame(s, view, pic);
          // Words grow a little as the map is zoomed in, up to about twice their size.
          const k = Math.min(2.2, Math.max(1, Math.sqrt(view.scale / fitScale(size, pic))));
          return <MapWords key={l.id} label={l} x={at.x} y={at.y} k={k} picked={pickedLabel === l.id} onPick={onLabel} />;
        })}
        {groups.map((g) => g.ids.length === 1 ? pinButton(byId.get(g.ids[0])!) : (
          <button key={g.ids.join()} type="button" data-map-ui onClick={() => zoomToGroup(g.ids)} aria-label={`${g.ids.length} places here: zoom in`}
            className="absolute grid size-9 place-items-center rounded-full text-sm font-black text-white shadow-soft ring-2 ring-white"
            style={{ left: g.x, top: g.y, transform: 'translate(-50%, -50%)', background: INK }}>{g.ids.length}</button>
        ))}
        {picked && pinButton(picked)}

        {overlay && !barAbove && <div data-map-ui className="absolute left-2 top-2 max-w-[calc(100%-4.5rem)]">{overlay}</div>}

        {/* The tools, over the top right: a magnifier that opens zoom, Fit and full screen, so the
            map stays clear. Full screen keeps its own close button in view. */}
        <div data-map-ui className="absolute right-2 top-2 flex flex-col items-end gap-1.5">
          <div className="flex gap-1.5">
            {full && <Tip bare text="Close full screen"><button type="button" onClick={close} aria-label="Close full screen" className={tool}><X size={18} aria-hidden="true" /></button></Tip>}
            <Tip bare text="Zoom and full screen"><button type="button" onClick={() => setTools(!tools)} aria-expanded={tools} aria-label="Zoom and full screen"
              className={tool + (tools ? ' !bg-signal' : '')}><ZoomIn size={18} aria-hidden="true" /></button></Tip>
          </div>
          {onLayers && zones.length > 0 && (
            <Tip bare text={layers.zones ? 'Show zones only under the mouse' : 'Show all zones'}>
              <button type="button" data-capture-hide onClick={() => onLayers({ ...layers, zones: !layers.zones })} aria-pressed={layers.zones} aria-label="Show all zones"
                className={tool + (layers.zones ? ' !bg-signal' : '')}><Shapes size={17} aria-hidden="true" /></button>
            </Tip>
          )}
          {full && onAdd && (
            <Tip bare text="Add my own pin"><button type="button" onClick={onAdd} aria-pressed={adding} aria-label="Add my own pin" className={tool + (adding ? ' !bg-signal' : '')}><MapPinPlus size={18} aria-hidden="true" /></button></Tip>
          )}
          {onLayers && labels.length > 0 && <LayerSwitch layers={layers} onLayers={onLayers} tool={tool} />}
          {tools && (
            <div className="flex flex-col gap-1.5">
              <Tip bare text="Zoom in"><button type="button" onClick={() => zoomBy(1.6)} aria-label="Zoom in" className={tool}><Plus size={18} aria-hidden="true" /></button></Tip>
              <Tip bare text="Zoom out"><button type="button" onClick={() => zoomBy(1 / 1.6)} disabled={fitted} aria-label="Zoom out" className={tool}><Minus size={18} aria-hidden="true" /></button></Tip>
              <Tip bare text="Show the whole map"><button type="button" onClick={() => update((_, sz) => fitView(sz, pic))} disabled={fitted} aria-label="Show the whole map" className={tool}><Scan size={17} aria-hidden="true" /></button></Tip>
              {!full && <Tip bare text="Full screen"><button type="button" onClick={() => { setTools(false); open(); }} aria-label="Full screen" className={tool}><Maximize2 size={17} aria-hidden="true" /></button></Tip>}
            </div>
          )}
        </div>

        {hint && (
          <p role="status" className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-fit -translate-y-1/2 rounded-full bg-ink/85 px-4 py-2 text-sm font-bold text-white">{hint}</p>
        )}
        {bar && <div data-map-ui className={'absolute ' + (barAbove ? 'left-2 right-14 top-2' : full && !tray ? 'inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))]' : 'inset-x-2 bottom-2')}>{bar}</div>}
      </div>
      {full && tray}
      {credit && <p className={'px-1 pt-1.5 text-xs ' + (full ? 'px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-white/70' : 'text-muted')}>{credit}</p>}
    </div>
  );
  return full ? <SkinPortal>{content}</SkinPortal> : content;
}

/** The grid's lines, `cell` px apart: a hint of the Page's color in the skin's own line color. */
function gridLines(cell: number, tint?: string): React.CSSProperties {
  const line = (share: number) => `color-mix(in srgb, ${tint ? `var(--${tint})` : 'var(--muted)'} ${share}%, var(--line))`;
  const both = (c: string) => `linear-gradient(to right, ${c} 1px, transparent 1px), linear-gradient(to bottom, ${c} 1px, transparent 1px)`;
  return { backgroundImage: `${both(line(45))}, ${both(line(8))}`, backgroundSize: `${cell * 5}px ${cell * 5}px, ${cell * 5}px ${cell * 5}px, ${cell}px ${cell}px, ${cell}px ${cell}px` };
}

/** A pin: the piece in yellow with an ink edge (cleared: ink with a white edge), its symbol in the
 *  middle. The picked one is bigger with a white glow. Drawn here rather than with Piece, whose
 *  outline is the split "not built yet" look, which doesn't read on a busy picture. */
function MapPinShape({ px, color, own, done, big, halo, children }: { px: number; color: Parameters<typeof mapColor>[0]; own?: string; done?: boolean; big?: boolean; halo?: boolean; children?: ReactNode }) {
  const w = big ? Math.round(px * 1.25) : px;
  // Light pins get an ink edge and symbol, dark ones white. Cleared: ink, with a white edge and a tick in the pin's color.
  const fill = done ? INK : own ?? mapColor(color, 'yellow');
  const light = !own && isLightColor(color);
  const stroke = done ? '#fff' : light ? INK : '#fff';
  const mark = done ? (color === 'black' ? '#fff' : mapColor(color, 'yellow')) : light ? INK : '#fff';
  const h = pieceHeight(w);
  // An edge about 2px wide at any size, outside the shape (the fill is drawn over its inner half).
  const edge = (2.4 * PIECE_VIEWBOX.width) / w * 2;
  return (
    <span className="relative block transition-[width,height] duration-150" style={{ width: w, height: h,
      filter: halo ? 'drop-shadow(0 0 2px #fff) drop-shadow(0 0 2px #fff) drop-shadow(0 1px 3px rgb(0 0 0 / .5))' : 'drop-shadow(0 1px 2px rgb(0 0 0 / .45))' }}>
      <svg viewBox={`${-edge} ${-edge} ${PIECE_VIEWBOX.width + edge * 2} ${PIECE_VIEWBOX.height + edge * 2}`} className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <path d={PIECE_PATH} fill={fill} stroke={stroke} strokeWidth={edge} strokeLinejoin="round" style={{ paintOrder: 'stroke' }} />
      </svg>
      <span className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center font-black leading-none"
        style={{ left: `${PIECE_SPOT.x * 100}%`, top: `${PIECE_SPOT.y * 100}%`, color: mark, fontSize: Math.round(w * 0.31), fontFamily: 'var(--font-rubik), system-ui, sans-serif' }}>{children}</span>
    </span>
  );
}

/** Zones: each a tinted area with an edge in its color over a faint white one, so it reads on any picture.
 *  Under the pins and labels. A zone being drawn shows as a dashed line with its points. */
function ZoneLayer({ zones, picked, named, sketch, onClose, at }: {
  zones: MapZone[]; picked?: string | null; sketch?: MapSpot[]; onClose?: () => void;
  /** A zone under the mouse: its name shows in its middle. */
  named?: string | null;
  at: (p: MapSpot) => { x: number; y: number } | null;
}) {
  const poly = (pts: MapSpot[]) => pts.map(at).filter((p): p is { x: number; y: number } => Boolean(p)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const sk = (sketch ?? []).map(at).filter((p): p is { x: number; y: number } => Boolean(p));
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true" data-map-zones>
        {zones.map((z) => {
          const c = mapColor(z.color), on = picked === z.id;
          const pts = poly(z.points);
          return (
            <g key={z.id} data-zone={z.id}>
              <polygon points={pts} fill={c} fillOpacity={on ? 0.34 : 0.18} stroke="#fff" strokeOpacity={0.7} strokeWidth={on ? 5 : 4} strokeLinejoin="round" />
              <polygon points={pts} fill="none" stroke={c} strokeWidth={on ? 3 : 2} strokeLinejoin="round" strokeDasharray={on ? undefined : '7 4'} />
            </g>
          );
        })}
        {sk.length > 0 && (
          <g>
            <polyline points={sk.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#fff" strokeWidth={4} strokeOpacity={0.8} strokeLinejoin="round" />
            <polyline points={sk.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="6 4" strokeLinejoin="round" />
            {sk.slice(1).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4.5} fill="#ffc53d" stroke={INK} strokeWidth={2} />)}
          </g>
        )}
      </svg>
      {(() => {
        const z = named ? zones.find((x) => x.id === named) : undefined;
        const pts = z ? z.points.map(at).filter((p): p is { x: number; y: number } => Boolean(p)) : [];
        if (!z || !pts.length) return null;
        const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
        return (
          <span data-zone-name className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold text-white shadow-[0_1px_4px_rgb(0_0_0/.4)]"
            style={{ left: (Math.min(...xs) + Math.max(...xs)) / 2, top: Math.min(...ys), background: INK, fontFamily: 'var(--font-rubik), system-ui, sans-serif' }}>{z.name}</span>
        );
      })()}
      {/* (The name sits on the zone's top edge, clear of the pins inside it.) The first point of a zone being drawn: bigger,
          and once there are three points, a button that closes the zone. */}
      {sk.length > 0 && (
        <button type="button" data-map-ui data-sketch-start onClick={() => onClose?.()} disabled={sk.length < 3 || !onClose}
          aria-label={sk.length < 3 ? 'The zone starts here' : 'Close the zone here'}
          className="absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center disabled:cursor-default" style={{ left: sk[0].x, top: sk[0].y }}>
          <span className={'block rounded-full bg-signal ring-2 ring-ink ' + (sk.length >= 3 ? 'size-5 animate-pulse shadow-[0_0_0_4px_rgb(255_255_255/.8)]' : 'size-3.5')} />
        </button>
      )}
    </>
  );
}

/** A label: its words in its own font, size, color and effect (never the skin's), turned to its angle, centered on
 *  its spot. A button only where labels can be picked. */
function MapWords({ label, x, y, k, picked, onPick }: { label: MapLabel; x: number; y: number; k: number; picked?: boolean; onPick?: (id: string) => void }) {
  const style: React.CSSProperties = { left: x, top: y, transform: `translate(-50%, -50%) rotate(${label.angle ?? 0}deg)`, ...labelStyle(label, k) };
  const cls = 'map-label absolute whitespace-nowrap ';
  if (!onPick) return <span data-map-label={label.id} className={'pointer-events-none select-none ' + cls} style={style}>{label.text}</span>;
  return (
    <button type="button" data-map-ui data-map-label={label.id} onClick={() => onPick(label.id)} aria-pressed={picked}
      className={cls + 'rounded-md px-1 outline-none ' + (picked ? 'ring-2 ring-signal ring-offset-1 ring-offset-ink/40' : 'hover:ring-2 hover:ring-white/70')} style={style}>
      {label.text}
    </button>
  );
}

/** The layer switch: pins and labels, each shown or hidden (zones have their own button). */
function LayerSwitch({ layers, onLayers, tool }: { layers: MapLayers; onLayers: (l: MapLayers) => void; tool: string }) {
  const [open, setOpen] = useState(false);
  const hidden = !layers.pins || !layers.labels;
  const rows: [keyof MapLayers, string][] = [['pins', 'Pins'], ['labels', 'Labels']];
  return (
    <div className="relative" data-capture-hide>
      <Tip bare text="Show or hide pins and labels">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Layers" className={tool + (open || hidden ? ' !bg-signal' : '')}>
          <Layers size={17} aria-hidden="true" />
        </button>
      </Tip>
      {open && (
        <div role="group" aria-label="Layers" className="absolute right-0 top-11 z-10 grid w-36 gap-0.5 rounded-2xl bg-card p-1.5 text-sm shadow-[0_2px_10px_rgb(0_0_0/.35)] ring-1 ring-ink/20">
          {rows.map(([k, name]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 font-bold hover:bg-card-2">
              <input type="checkbox" checked={layers[k]} onChange={(e) => onLayers({ ...layers, [k]: e.target.checked })} className="size-4 accent-[var(--ink)]" />
              {name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
