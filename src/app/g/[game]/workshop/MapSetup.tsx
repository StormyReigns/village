'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Check, Crop, ImagePlus, Info, MapPin, MapPinOff, Maximize2, Plus, Search, Undo2, X } from 'lucide-react';
import type { Block, BlockMap, Entry, MapStraight, Page, PinSpot } from '@/data/pages';
import type { Villager } from '@/components/useVillager';
import { Piece } from '@/components/Piece';
import { Tip } from '@/components/Tip';
import { MapCanvas, type CanvasPin } from '@/components/world/MapCanvas';
import { MapNames } from '@/components/world/MapNames';
import { mapPictureUrl, mapSrc, pinMark } from '@/components/world/PictureMap';
import { browserClient } from '@/lib/supabase/browser';
import { deviceDraft } from '@/lib/device-draft';
import { CREDIT_MAX, FIRST_MAP, GROUP, MAPS_MAX, MAP_MAX_SIDE, MAP_NAME_MAX, cleanMapName, cleanPin, cleanSpot, clampRatio, mapIdOf, mapOf, mapsOf, newMapId, spotOf } from '@/lib/world-map';
import { glide } from '@/lib/motion';
import { flatten } from '@/lib/straighten';
import { EditorShell } from './EditorShell';
import { MapFramer, type StraightSetting } from './MapFramer';
import { PinLook, useMapLayerEditor, type LinkChoice } from './MapLayerEditor';
import { contentOf } from './EntryForm';
import { uploadPicture, type LiveDraft, type NewDraft } from './useWorkshop';
import type { NewBatch } from './useBatches';
import { setupContent } from '@/lib/setup-draft';
import { ScrollRow } from '@/components/ScrollRow';
import { showRow } from '@/components/app/find-entry';

const input = 'w-full rounded-xl bg-card px-2.5 py-1.5 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-sky';

type Spot = { x: number; y: number };
/** A change not sent yet: a new spot, or null to take the place off the map. */
type Move = PinSpot | null;
const same = (a: PinSpot | null | undefined, b: PinSpot | null | undefined) => (a ?? null) === (b ?? null) || Boolean(a && b && a.x === b.x && a.y === b.y && a.map === b.map);
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * A Places Block's map (docs/blocks/world.md): moderators set the picture and its credit (anyone else
 * signed in sends a picture as a Draft for votes, 20261127000000_setup_drafts.sql), and anyone signed in
 * places pins. Each pin is a Draft for its place (Matt), sent together with
 * "Submit": two or more go as one batch (a folder of Drafts voted on once). Pins not sent yet
 * stay on this device.
 */
export function MapSetup(props: Props) {
  // Which of the Block's maps (docs/blocks/world.md, "Several maps"), or a new one under the id it will keep.
  const [mapId, setMapId] = useState(FIRST_MAP);
  return <OneMap key={mapId} {...props} mapId={mapId} onMap={setMapId} />;
}

interface Props {
  gameId: string; block: Block & { page: Page }; me: Villager | null | undefined; mod: boolean;
  /** Entries a zone can be about. */
  links?: LinkChoice[];
  drafts: LiveDraft[];
  postDraft: (d: NewDraft) => Promise<{ error?: string; id?: string }>;
  sendBatch: (b: NewBatch) => Promise<{ id?: string; error?: string }>;
  /** Everything went as one batch: show it in Drafts. */
  onBatch: (id: string) => void;
  /** A map picture went as a Draft: show it in Drafts. */
  onSubmitted?: (draftId: string) => void;
  onClose: () => void;
}

function OneMap({ gameId, block, me, mod, drafts, postDraft, sendBatch, onBatch, onSubmitted, onClose, links, mapId, onMap }: Props & { mapId: string; onMap: (id: string) => void }) {
  const maps = mapsOf(block);
  // The first as it's saved: its name there is only its own, never its Block's.
  const saved: BlockMap | null = mapId === FIRST_MAP ? mapOf(block) : maps.find((m) => m.id === mapId) ?? null;
  /** One that isn't in the app yet, beside those that are: it's sent first, and places go on it once it's in. */
  const added = mapId !== FIRST_MAP && !saved;
  const many = maps.length > 1 || mapId !== FIRST_MAP;
  const [name, setName] = useState(saved?.name ?? '');
  const [removing, setRemoving] = useState(false);
  const [picture, setPicture] = useState<BlockMap | null>(saved);
  const [credit, setCredit] = useState(saved?.credit ?? '');
  const [busy, setBusy] = useState<'upload' | 'save' | 'send' | 'straighten' | null>(null);
  // What the map editor works on: the places' pins, the labels, or the zones.
  const [tab, setTab] = useState<'pins' | 'labels' | 'zones'>('pins');
  // Placing pins is the everyday job: the picture, labels, zones and pin look wait under "More map tools"
  // (CLAUDE.md, "Workshop simplicity"). With no picture yet, the picture comes first.
  const [tools, setTools] = useState(added);
  const [note, setNote] = useState('');
  const file = useRef<HTMLInputElement>(null);
  // Framing the picture (straighten, trim and turn): opens after an upload, and from "Straighten and frame".
  const [framing, setFraming] = useState(false);

  // Pins placed here and not sent yet, by place. Kept on the device.
  const movesKept = useMemo(() => deviceDraft<Record<string, unknown>>({ game: gameId, kind: 'pins', block: block.id }), [gameId, block.id]);
  const [moves, setMoves] = useState<Record<string, Move>>(() => readMoves(movesKept.read()));
  useEffect(() => { movesKept.save(Object.keys(moves).length ? moves : null); }, [movesKept, moves]);
  // Places added here (Matt: "add Places directly within the Map editor under Pins"), not sent yet. Kept on the
  // device like pins, and sent with them, each as a new entry.
  const freshKept = useMemo(() => deviceDraft<unknown>({ game: gameId, kind: 'places', block: block.id }), [gameId, block.id]);
  const [fresh, setFresh] = useState<Entry[]>(() => readFresh(freshKept.read()));
  useEffect(() => { freshKept.save(fresh.length ? fresh : null); }, [freshKept, fresh]);
  const isFresh = (e: Entry) => fresh.some((f) => f.id === e.id);
  const live = (e: Entry) => (mapIdOf(maps, e) === null && maps.length ? null : spotOf(e));
  /** Where a place's pin is: its change not sent yet, else the app's. On any of the maps, and on this one. */
  const spotAny = (e: Entry): PinSpot | null => (e.id in moves ? moves[e.id] : live(e));
  const spotHere = (e: Entry): PinSpot | null => { const s = spotAny(e); return s && (s.map ?? FIRST_MAP) === mapId ? s : null; };
  /** The name of the other map a place is on. */
  const elsewhere = (e: Entry) => { const s = spotAny(e); return s && !spotHere(e) ? maps.find((m) => m.id === (s.map ?? FIRST_MAP))?.name ?? 'another map' : null; };
  // A to Z, and it stays put while you place pins, so a place is always where you last saw it.
  const places = useMemo(() => [...block.entries, ...fresh].sort((a, b) => byName.compare(a.name, b.name)), [block.entries, fresh]);
  // Starts on the first place not on the map yet, so placing begins with one tap on the map.
  const [picked, setPicked] = useState<string | null>(() => places.find((e) => !spotAny(e))?.id ?? null);
  const [find, setFind] = useState('');
  // What was there before each change made here, newest last, for Undo (and Ctrl+Z).
  const [history, setHistory] = useState<{ id: string; before: Move | undefined }[]>([]);

  // The picture, its straightening and framing, the credit, and the labels and zones, all saved together.
  const pictureDirty = Boolean(picture) && JSON.stringify(mapValue(picture!, credit, name)) !== JSON.stringify(saved ? mapValue(saved, saved.credit ?? '', saved.name ?? '') : null);
  const layerEdit = useMapLayerEditor({ map: picture ?? { picture: '', w: 1, h: 1 }, onChange: setPicture, kind: tab === 'pins' ? null : tab, links });
  const pending = [...block.entries.filter((e) => e.id in moves && !same(moves[e.id], live(e))), ...fresh];
  const openPins = useMemo(() => new Set(drafts.filter((d) => d.cardId && (d.status === 'open' || d.status === 'checking') && d.blockKey === block.id).map((d) => d.cardId!)), [drafts, block.id]);

  const q = find.trim().toLowerCase();
  const region = block.filters?.[0];
  const shown = q ? places.filter((e) => e.name.toLowerCase().includes(q) || (region && e.categories[region]?.toLowerCase().includes(q))) : places;
  const unplaced = places.filter((e) => !spotAny(e)).length;
  const onIt = block.entries.filter((e) => mapIdOf([{ id: mapId }], e) === mapId).length;
  const pick = picked ? places.find((e) => e.id === picked) : undefined;

  const pins: CanvasPin[] = places.flatMap((e) => {
    const s = spotHere(e);
    // Every pin in its usual yellow here; one placed or moved and not sent yet glows.
    return s ? [{ id: e.id, x: s.x, y: s.y, name: e.name, mark: pinMark(e, block), ring: e.id in moves }] : [];
  });
  const pickSpot = pick ? spotHere(pick) : null;
  const last = history.at(-1);
  const lastName = last ? places.find((e) => e.id === last.id)?.name : undefined;

  /** Makes one change, remembering what it replaced so it can be undone. */
  const change = (id: string, to: Move | undefined) => {
    setHistory((h) => [...h, { id, before: moves[id] }].slice(-50));
    const next = { ...moves };
    if (to === undefined) delete next[id]; else next[id] = to;
    setMoves(next);
    return next;
  };
  const undoLast = () => {
    if (!last) return;
    const next = { ...moves };
    if (last.before === undefined) delete next[last.id]; else next[last.id] = last.before;
    setMoves(next);
    setHistory((h) => h.slice(0, -1));
    setPicked(last.id);
    setNote('');
  };
  // Ctrl+Z (Cmd+Z) undoes the last pin, unless you're typing.
  const undoRef = useRef(undoLast);
  useEffect(() => { undoRef.current = undoLast; });
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.key.toLowerCase() !== 'z') return;
      const t = ev.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      ev.preventDefault();
      undoRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const upload = async (f: File) => {
    if (!me) { setNote('Sign in first.'); return; }
    setBusy('upload');
    const res = await uploadPicture('map-pictures', gameId, me.id, f, MAP_MAX_SIDE);
    setBusy(null);
    if (typeof res === 'string') { setNote(!mod && /security|policy|permission/i.test(res) ? 'Suggesting a map is almost ready: the database needs one more update.' : res); return; }
    if (!res.w || !res.h) { setNote("That picture couldn't be read. Try a PNG, JPEG or WebP."); return; }
    // A new picture of the same area keeps the labels and zones, like the pins; its straightening and framing start over.
    setPicture({ picture: res.path, w: res.w, h: res.h, ...(picture?.labels ? { labels: picture.labels } : {}), ...(picture?.zones ? { zones: picture.zones } : {}) });
    setFraming(true);
    const use = 'Send the map for votes.';
    setNote(saved ? `New picture ready. Pins keep their place as a share of the picture, so use one of the same area. ${use}` : `Picture ready. ${use}`);
  };

  // The map (picture, framing, labels, zones, pin look) goes to the Workshop as a Draft, with the map it started
  // from, for everyone, moderators too: it shows in Drafts, and publishing it puts it in the app (Matt, 2026-12-13).
  const submitMap = async () => {
    if (!picture) return;
    if (mapId !== FIRST_MAP && !cleanMapName(name)) { setNote('Give this map a name first, so players can tell it from the others.'); return; }
    await sendSetup({ map: mapValue(picture, credit, name), ...(mapId !== FIRST_MAP ? { mapId } : {}) });
  };
  const sendSetup = async (setup: Parameters<typeof setupContent>[1]) => {
    setBusy('save');
    const content = setupContent(block, setup);
    const res = await postDraft({ blockKey: block.id, kind: 'opinion', title: content.name, content: content as never, source: '', theory: false, action: 'setup' });
    setBusy(null);
    if (res.error || !res.id) { setNote(/action_check/.test(res.error ?? '') ? 'Suggesting a map is almost ready: the database needs one more update.' : res.error ?? "Couldn't send it. Try again in a moment."); return; }
    onSubmitted?.(res.id);
  };

  // Placing a pin moves on to the next place that isn't on the map yet, so a whole map is just
  // tap, tap, tap. Picking a place that's already on the map (to move it) doesn't move on.
  const place = (spot: Spot) => {
    if (!pick) { setNote('Pick a place in the list first, then tap where it is.'); return; }
    const at = cleanSpot(spot);
    if (!at) return;
    const s: PinSpot = { ...at, ...(mapId !== FIRST_MAP ? { map: mapId } : {}) };
    const wasOff = !spotAny(pick);
    const next = change(pick.id, same(s, live(pick)) ? undefined : s);
    setNote('');
    if (wasOff) {
      // The next place down the list that isn't on the map, coming round to the top.
      const from = places.findIndex((e) => e.id === pick.id);
      const off = (e: Entry) => !(e.id in next ? next[e.id] : live(e));
      const after = [...places.slice(from + 1), ...places.slice(0, from)].find(off);
      if (after) setPicked(after.id);
    }
  };
  /** Takes a place off the map (or just drops a pin that was never sent). */
  const takeOff = (e: Entry) => change(e.id, live(e) ? null : undefined);
  /** Puts a place back as it is in the app. */
  const undo = (id: string) => change(id, undefined);
  const [fullAsk, setFullAsk] = useState(0);
  // A pin tapped on the map: its row in the list comes into view (docs/workshop.md). It's yellow already, being the picked one.
  const [tapped, setTapped] = useState<{ id: string } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = tapped && list.current?.querySelector<HTMLElement>(`[data-place-row="${CSS.escape(tapped.id)}"]`);
    if (row) showRow(row, false);
  }, [tapped]);
  const tapPin = (id: string) => {
    setPicked(id);
    // A search that leaves it out would leave nothing to show.
    if (!shown.some((e) => e.id === id)) setFind('');
    setTapped({ id });
  };
  // Keep the picked place in view in the full screen list.
  useEffect(() => {
    if (picked) document.querySelector(`[data-place="${CSS.escape(picked)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: glide() });
  }, [picked]);
  /** The place as it would be with its pin change: the spot set, or gone. */
  const withPin = (e: Entry) => {
    const c = contentOf(e), m = moves[e.id];
    if (m) c.spot = m; else delete c.spot;
    return c;
  };

  // Adding a place: its name, and optionally its region and group. It's picked at once, so the next tap places it.
  const [adding, setAdding] = useState<{ name: string; region: string; group: string } | null>(null);
  const regions = useMemo(() => region ? [...new Set(block.entries.map((e) => e.categories[region]?.trim()).filter(Boolean))].sort(byName.compare) : [], [block.entries, region]);
  const groups = useMemo(() => [...new Set(block.entries.map((e) => e.categories[GROUP]?.trim()).filter(Boolean))].sort(byName.compare), [block.entries]);
  const addPlace = () => {
    if (!adding) return;
    const name = adding.name.replace(/\s+/g, ' ').trim();
    if (name.length < 3) { setNote('A place needs a name of 3 letters or more.'); return; }
    if (places.some((e) => e.name.toLowerCase() === name.toLowerCase())) { setNote(`${name} is already in the list.`); return; }
    const categories: Record<string, string> = {};
    if (region && adding.region.trim()) categories[region] = adding.region.trim();
    if (block.filters?.includes(GROUP) && adding.group.trim()) categories[GROUP] = adding.group.trim();
    const e: Entry = { id: `new-${Math.random().toString(36).slice(2, 10)}`, name: name.slice(0, 120), sections: [], categories };
    setFresh([...fresh, e]);
    setPicked(e.id);
    setAdding(null);
    setNote('');
  };
  const dropFresh = (id: string) => { setFresh(fresh.filter((e) => e.id !== id)); const next = { ...moves }; delete next[id]; setMoves(next); if (picked === id) setPicked(null); };
  const send = async () => {
    if (!me) { setNote('Sign in to send pins.'); return; }
    setBusy('send');
    let sent = 0, problem = '', batchId = '';
    const left = { ...moves };
    const ready = pending.filter((e) => e.ref || isFresh(e));
    const missing = pending.find((e) => !e.ref && !isFresh(e));
    if (missing) problem = `${missing.name} isn't in the database yet.`;
    const sentFresh: string[] = [];
    // Two or more: one batch, voted on once and published together. If batches aren't open to you
    // right now (3 a day), they go one by one instead.
    if (ready.length >= 2) {
      const res = await sendBatch({
        blockKey: block.id,
        title: `Map pins: ${ready.length} places`,
        source: (credit.trim() ? `Placed on the map (${credit.trim()})` : 'Placed on the map').slice(0, 300),
        rows: ready.map((e) => (e.ref ? { content: withPin(e), card: e.ref.card, revision: e.ref.revision } : { content: withPin(e) })),
      });
      if (res.id) { batchId = res.id; sent = ready.length; for (const e of ready) { delete left[e.id]; if (isFresh(e)) sentFresh.push(e.id); } }
      else if (!/batches a day|almost ready/i.test(res.error ?? '')) problem = res.error ?? "Couldn't send.";
    }
    if (!batchId && !problem) {
      for (const e of ready) {
        const res = await postDraft({
          blockKey: block.id, kind: 'fact', title: e.name, content: withPin(e), source: '', theory: false,
          ...(e.ref ? { cardId: e.ref.card, baseRevision: e.ref.revision } : {}),
        });
        if (res.error) { problem = res.error; break; }
        delete left[e.id];
        if (isFresh(e)) sentFresh.push(e.id);
        sent++;
      }
    }
    // Changes that match the app already need nothing.
    for (const e of block.entries) if (e.id in left && same(left[e.id], live(e))) delete left[e.id];
    setMoves(left);
    if (sentFresh.length) setFresh(fresh.filter((e) => !sentFresh.includes(e.id)));
    setHistory([]);
    setBusy(null);
    const waiting = Object.keys(left).length + fresh.length - sentFresh.length;
    if (batchId && !waiting) { onBatch(batchId); return; }
    setNote([sent ? (batchId ? `${sent} pins sent together as one batch for votes.` : `${sent} pin${sent === 1 ? '' : 's'} sent as Drafts for votes.`) : '', problem, waiting ? `${waiting} wait on this device: send them later.` : ''].filter(Boolean).join(' '));
  };

  /** Another of the maps. This one's own changes are sent or dropped first: they'd be lost. Pins come along. */
  const go = (id: string) => {
    if (id === mapId) return;
    if (pictureDirty) { setNote('Send this map first, or close it and discard what you changed.'); return; }
    onMap(id);
  };

  /** What to do next, over the map and in the full screen tray: the picked place, then Undo. */
  const prompt = (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <MapPin size={15} className="shrink-0" aria-hidden="true" />
      <p className="min-w-0 font-bold">
        {!pick ? 'Pick a place, then tap the map'
          : pickSpot ? <><span className="rounded bg-signal px-1">{pick.name}</span> is on the map. Tap to move it</>
          : elsewhere(pick) ? <><span className="rounded bg-signal px-1">{pick.name}</span> is on {elsewhere(pick)}. Tap to move it here</>
          : <>Tap the map to put <span className="rounded bg-signal px-1">{pick.name}</span> there</>}
      </p>
      {pick && pickSpot && (
        <button type="button" onClick={() => takeOff(pick)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ring-1 ring-line hover:ring-ink">
          <MapPinOff size={12} aria-hidden="true" /> Take it off
        </button>
      )}
      {last && (
        <Tip bare text="Undo (Ctrl+Z)"><button type="button" onClick={undoLast}
          className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ring-1 ring-line hover:ring-ink">
          <Undo2 size={12} className="shrink-0" aria-hidden="true" /> <span className="truncate">Undo{lastName ? ` ${lastName}` : ''}</span>
        </button></Tip>
      )}
    </div>
  );
  const findBox = (cls: string) => (
    <label className={'relative block ' + cls}>
      <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input type="search" value={find} onChange={(ev) => setFind(ev.target.value)} placeholder="Find a place" aria-label="Find a place"
        className="w-full rounded-full bg-card py-1.5 pl-8 pr-3 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-signal" />
    </label>
  );

  // The map as it shows (the flat copy when straightened), and the original upload, which framing works from.
  const src = picture ? mapSrc(picture) : '';
  const original = picture ? mapPictureUrl(picture.picture) : '';

  // Straightening: the flat copy is made here, full size, and uploaded beside the original, only when the
  // corners or shape changed.
  const applyFraming = async (r: { crop: BlockMap['crop']; straight: StraightSetting | undefined }) => {
    if (!picture) return;
    setFraming(false);
    const was = picture.straight;
    const same = r.straight && was && r.straight.corners.every((p, i) => p.x === was.corners[i].x && p.y === was.corners[i].y)
      && Math.abs(r.straight.ratio - clampRatio(was.w / was.h)) < 0.003;
    let straight: MapStraight | undefined = r.straight ? (same ? was : undefined) : undefined;
    if (r.straight && !same) {
      if (!me) { setNote('Sign in first.'); return; }
      setBusy('straighten');
      setNote('Straightening the map…');
      const flat = await flatten(original, r.straight.corners, r.straight.ratio, MAP_MAX_SIDE, (d) => setNote(`Straightening the map… ${Math.round(d * 100)}%`));
      if (typeof flat === 'string') { setBusy(null); setNote(flat); return; }
      const db = browserClient();
      const path = `${gameId}/${me.id}/${crypto.randomUUID()}.${flat.ext}`;
      const up = db ? await db.storage.from('map-pictures').upload(path, flat.blob, { contentType: flat.type, upsert: false }) : { error: { message: "Couldn't reach the village." } };
      setBusy(null);
      if (up.error) { setNote(`Couldn't save the straightened map: ${up.error.message}`); return; }
      straight = { corners: r.straight.corners, picture: path, w: flat.w, h: flat.h };
    }
    const next: BlockMap = { ...picture };
    delete next.crop; delete next.straight;
    setPicture({ ...next, ...(straight ? { straight } : {}), ...(r.crop ? { crop: r.crop } : {}) });
    const changed = JSON.stringify([straight ?? null, r.crop ?? null]) !== JSON.stringify([saved?.straight ?? null, saved?.crop ?? null]) || picture.picture !== saved?.picture;
    setNote(changed ? 'Framing ready. Send the map for votes.' : '');
  };

  return (
    <>
    {framing && picture && (
      <MapFramer src={original} pic={picture} crop={picture.crop}
        straight={picture.straight ? { corners: picture.straight.corners, ratio: clampRatio(picture.straight.w / picture.straight.h) } : undefined}
        pins={block.entries.flatMap((e) => { const s = spotHere(e); return s ? [s] : []; })}
        onDone={(r) => void applyFraming(r)}
        onCancel={() => setFraming(false)} />
    )}
    <EditorShell
      label={`Map of ${block.title}`}
      title={`Map: ${block.title}`}
      block={block}
      titleExtra={
        <Tip explain text="Pick a place (or add a new one), then tap where it is on the map. Undo (or Ctrl+Z) takes back a slip. Send sends your pins and new places together as one batch, voted on like any fix. Anything you haven't sent stays on this device.">
          <button type="button" aria-label="How placing pins works" className="grid size-7 place-items-center rounded-full text-muted hover:bg-card hover:text-ink">
            <Info size={17} aria-hidden="true" />
          </button>
        </Tip>
      }
      actions={tab === 'pins' && !added ? (
        <button type="button" onClick={send} disabled={!pending.length || busy !== null} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">
          {busy === 'send' ? 'Sending…' : pending.length ? `Send ${pending.length} ${fresh.length ? (pending.length === 1 ? 'place' : 'places') : pending.length === 1 ? 'pin' : 'pins'}` : 'Send pins'}
        </button>
      ) : (
        <button type="button" onClick={submitMap} disabled={!pictureDirty || busy !== null || !me} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">{busy === 'save' ? 'Sending…' : 'Send map'}</button>
      )}
      note={note && <p role="status" className={/^(Saved|Picture ready|New picture|Framing ready|Straightening|\d+ pins? sent)/.test(note) && !/wait|isn't|Slow|Couldn't/.test(note) ? 'text-leaf' : 'text-berry'}>{note}</p>}
      onClose={onClose}
      dirty={pictureDirty}
      onSaveDraft={onClose}
      onDiscard={() => { setPicture(saved); setCredit(saved?.credit ?? ''); setName(saved?.name ?? ''); onClose(); }}
      draftHint="Your pins stay on this device either way. Keep for later closes; Discard throws away the new picture, framing, labels and zones."
      tint={block.page.tint}
      editor={
        <div className="grid gap-4">
          {many && <MapNames maps={added ? [...maps, { id: mapId, name: cleanMapName(name) || 'New map' }] : maps} at={mapId} onPick={go} />}
          {picture && !added && (
            <button type="button" onClick={() => { setTools(!tools); setTab('pins'); }} aria-expanded={tools}
              className="inline-flex items-center gap-1.5 justify-self-start rounded-full px-3 py-1.5 text-sm font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
              {tools ? 'Fewer map tools' : 'More map tools: picture, labels, zones, pin look'}
              <ChevronDown size={14} className={tools ? 'rotate-180' : ''} aria-hidden="true" />
            </button>
          )}
          {/* The picture: moderators set it, like a Block's setup; anyone else signed in suggests one. */}
          {(!picture || tools) && <section className="grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-line">
            <h3 className="font-bold">{added ? 'A new map' : 'Map picture'}</h3>
            {mod || me ? (
              <>
                {many && (
                  <label className="grid gap-1">
                    <span className="text-sm font-bold">Name {mapId === FIRST_MAP && <span className="font-normal text-muted">(optional)</span>}</span>
                    <input value={name} maxLength={MAP_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={mapId === FIRST_MAP ? block.title : 'The cave, Upper floor…'} className={input} />
                  </label>
                )}
                <p className="text-sm text-muted">Any picture of the world: the game&apos;s map, or one drawn by the community. Big is good: players zoom in. The map, its framing, labels, zones and pin look go in as one Draft: {mod ? 'publish it from Drafts' : 'a moderator publishes it'}.</p>
                <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => file.current?.click()} disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink disabled:opacity-60">
                    <ImagePlus size={15} aria-hidden="true" /> {busy === 'upload' ? 'Uploading…' : picture ? 'Replace picture' : 'Upload a picture'}
                  </button>
                  {picture && busy !== 'upload' && (
                    <button type="button" onClick={() => setFraming(true)} disabled={busy !== null}
                      className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink disabled:opacity-60">
                      <Crop size={15} aria-hidden="true" /> {busy === 'straighten' ? 'Straightening…' : 'Straighten and frame'}
                    </button>
                  )}
                  {picture && <span className="text-xs text-muted">{picture.w} × {picture.h}{picture.straight ? ' · straightened' : ''}{picture.crop ? ' · framed' : ''}</span>}
                </div>
                <label className="grid gap-1">
                  <span className="text-sm font-bold">Credit</span>
                  <input value={credit} maxLength={CREDIT_MAX} onChange={(e) => setCredit(e.target.value)} placeholder="Map: Game8, or Drawn by stormyreigns" className={input} />
                  <span className="text-xs text-muted">Shown small under the map. Say where the picture comes from.</span>
                </label>
                {pictureDirty && <button type="button" onClick={submitMap} disabled={busy !== null || !me} className="btn-primary w-fit rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">{busy === 'save' ? 'Sending…' : 'Send map'}</button>}
                {added && <p className="text-xs text-muted">Places go on it once it&apos;s in the app.</p>}
                {/* More maps, and taking one out: only from one that's in the app. */}
                {saved && maps.length > 0 && !pictureDirty && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-2">
                    {maps.length < MAPS_MAX && (
                      <button type="button" onClick={() => onMap(newMapId('m'))} className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
                        <Plus size={15} aria-hidden="true" /> Add another map
                      </button>
                    )}
                    {mapId !== FIRST_MAP && (onIt ? <span className="text-xs text-muted">{onIt} {onIt === 1 ? 'place is' : 'places are'} on this map. Move {onIt === 1 ? 'it' : 'them'} before taking it out.</span>
                      : removing ? (
                        <span className="flex flex-wrap items-center gap-2 text-sm">Ask for it to go?
                          <button type="button" onClick={() => void sendSetup({ map: null, mapId })} disabled={busy !== null || !me} className="btn-primary rounded-full px-3 py-1.5 text-sm font-bold disabled:opacity-60">{busy === 'save' ? 'Sending…' : 'Send'}</button>
                          <button type="button" onClick={() => setRemoving(false)} className="px-1 font-bold text-muted hover:text-ink">Cancel</button>
                        </span>
                      ) : <button type="button" onClick={() => setRemoving(true)} className="text-sm font-bold text-muted underline underline-offset-2 hover:text-ink">Take this map out</button>)}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-muted">{saved ? `Set by the moderators${saved.credit ? ` · ${saved.credit}` : ''}.` : 'No map picture yet. Sign in to suggest one.'}</p>
            )}
          </section>}

          {/* What a tap on the map does: place pins, write labels, or draw zones. */}
          {picture && tools && !added && (
            <div role="tablist" aria-label="On the map" className="flex gap-1.5">
              {([['pins', 'Pins'], ['labels', `Labels${picture.labels?.length ? ` · ${picture.labels.length}` : ''}`], ['zones', `Zones${picture.zones?.length ? ` · ${picture.zones.length}` : ''}`]] as const).map(([k, name]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={'rounded-full px-3.5 py-1.5 text-sm font-bold ring-1 ' + (tab === k ? 'bg-ink text-white ring-ink' : 'bg-card text-ink ring-line hover:ring-ink')}>{name}</button>
              ))}
            </div>
          )}
          {picture && tab !== 'pins' && (
            <>
              {layerEdit.panel}
              {pictureDirty && <p className="text-xs text-muted">Send map (at the top) sends these with the map for votes{mod ? ': publish it from Drafts' : ', and a moderator publishes it'}.</p>}
            </>
          )}
          {/* The pins: one per place. */}
          {picture && tools && !added && tab === 'pins' && <PinLook value={picture.pinStyle} onChange={(ps) => { const next = { ...picture }; if (ps) next.pinStyle = ps; else delete next.pinStyle; setPicture(next); }} />}
          {picture && tools && tab === 'pins' && JSON.stringify(picture.pinStyle ?? null) !== JSON.stringify(saved?.pinStyle ?? null) && (
            <p className="-mt-2 text-xs text-muted">The pin look goes in with the map: <b>Send map</b>, in Map picture above.</p>
          )}
          {picture && !added && tab === 'pins' && (
            <section className="grid gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-bold">Places</h3>
                <span className="text-xs text-muted">{unplaced ? `${unplaced} not on the map yet` : 'Every place is on the map'}</span>
              </div>
              {!me && <p className="rounded-xl bg-card-2 px-3 py-2 text-sm text-muted">Sign in to send pins. You can try placing them first.</p>}
              {adding ? (
                <form onSubmit={(ev) => { ev.preventDefault(); addPlace(); }} className="grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-ink" aria-label="New place">
                  <label className="grid gap-1">
                    <span className="text-sm font-bold">Name</span>
                    <input autoFocus value={adding.name} maxLength={120} onChange={(ev) => setAdding({ ...adding, name: ev.target.value })} placeholder="Lon Lon Ranch" className={input} />
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {region && (
                      <label className="grid gap-1">
                        <span className="text-sm font-bold">{region} <span className="font-normal text-muted">(optional)</span></span>
                        <input list="map-new-regions" value={adding.region} maxLength={60} onChange={(ev) => setAdding({ ...adding, region: ev.target.value })} className={input} />
                        <datalist id="map-new-regions">{regions.map((r) => <option key={r} value={r} />)}</datalist>
                      </label>
                    )}
                    {block.filters?.includes(GROUP) && (
                      <label className="grid gap-1">
                        <span className="text-sm font-bold">Group <span className="font-normal text-muted">(optional)</span></span>
                        <input list="map-new-groups" value={adding.group} maxLength={60} onChange={(ev) => setAdding({ ...adding, group: ev.target.value })} placeholder="Town, Cave, Shop…" className={input} />
                        <datalist id="map-new-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
                      </label>
                    )}
                  </div>
                  <p className="text-xs text-muted">Then tap the map where it is. It goes in with your pins, as a new place for votes; its card can be filled in later.</p>
                  <div className="flex gap-2">
                    <button type="submit" className="btn-primary rounded-full px-4 py-1.5 text-sm font-bold">Add, then place it</button>
                    <button type="button" onClick={() => setAdding(null)} className="rounded-full px-3 py-1.5 text-sm font-bold text-muted hover:text-ink">Cancel</button>
                  </div>
                </form>
              ) : (
                <button type="button" onClick={() => setAdding({ name: find.trim(), region: '', group: '' })}
                  className="inline-flex w-fit items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
                  <Plus size={15} aria-hidden="true" /> New place
                </button>
              )}
              {places.length > 8 && findBox('')}
              {!shown.length && <p className="px-1 text-sm text-muted">No place matches &ldquo;{find.trim()}&rdquo;.</p>}
              <ul ref={list} className="grid rounded-2xl bg-card ring-1 ring-line empty:hidden">
                {shown.map((e) => {
                  const moved = pending.some((p) => p.id === e.id);
                  const on = Boolean(spotHere(e));
                  const where = region ? e.categories[region] : '';
                  const status = isFresh(e) ? (on ? 'New place · placed · not sent' : elsewhere(e) ? `New place · on ${elsewhere(e)} · not sent` : 'New place · tap the map to place it') : moved ? (!on ? (elsewhere(e) ? `On ${elsewhere(e)} · not sent` : 'Coming off · not sent') : live(e) ? 'Moved · not sent' : 'Placed · not sent') : openPins.has(e.ref?.card ?? '') ? 'A Draft is open' : on ? 'On the map' : elsewhere(e) ? `On ${elsewhere(e)}` : 'Not on the map';
                  return (
                    <li key={e.id} data-place-row={e.id} className="flex scroll-mt-12 items-center gap-2 border-t border-line px-2 py-1.5 first:border-t-0">
                      <button type="button" onClick={() => setPicked(e.id === picked ? null : e.id)} aria-pressed={e.id === picked}
                        className={'flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left ' + (e.id === picked ? 'bg-signal' : 'hover:bg-card-2')}>
                        <Piece size={30} color={`var(--${block.page.tint})`} outline={!on && !moved}>
                          <span className={'text-[9px] font-black ' + (on || moved ? 'text-white' : 'text-ink')}>{pinMark(e, block)}</span>
                        </Piece>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">{e.name}{e.spoiler ? ' · spoiler' : ''}</span>
                          <span className={'block truncate text-xs ' + (moved ? 'font-bold text-ink' : 'text-muted')}>{where ? `${where} · ` : ''}{status}</span>
                        </span>
                        {e.id === picked && <span className="hidden shrink-0 text-xs font-bold sm:inline">Tap the map</span>}
                      </button>
                      {isFresh(e) ? (
                        <Tip bare text="Remove this new place"><button type="button" onClick={() => dropFresh(e.id)} aria-label={`Remove the new place ${e.name}`}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={15} aria-hidden="true" /></button></Tip>
                      ) : moved ? (
                        <button type="button" onClick={() => undo(e.id)} aria-label={`Undo the change to ${e.name}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-line hover:ring-ink"><Undo2 size={13} aria-hidden="true" /> Undo</button>
                      ) : on && (
                        <Tip bare text="Take it off the map"><button type="button" onClick={() => takeOff(e)} aria-label={`Take ${e.name} off the map`}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><MapPinOff size={15} aria-hidden="true" /></button></Tip>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      }
      preview={picture ? (
        <div className="grid gap-2">
          <div className="flex items-start gap-2">
            {added ? <p className="min-w-0 flex-1 text-sm font-bold">The new map, as players will see it</p> : tab === 'pins' ? prompt : layerEdit.prompt}
            <button type="button" onClick={() => setFullAsk(fullAsk + 1)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-bold ring-1 ring-line hover:ring-ink">
              <Maximize2 size={13} aria-hidden="true" /> Full screen
            </button>
          </div>
          <MapCanvas src={src} pic={picture} alt={`Map of ${block.title}`} pins={pins} selected={tab === 'pins' ? picked : null} tint={block.page.tint}
            credit={credit.trim() || undefined} fullRequest={fullAsk} frameClass="h-[min(70dvh,40rem)]"
            {...(tab === 'pins' && !added ? { onPin: tapPin, onSpot: place, focus: pick && pickSpot ? { x: pickSpot.x, y: pickSpot.y, key: pick.id } : null } : {})}
            {...layerEdit.canvas}
            tray={tab !== 'pins' ? (
              <div className="bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
                <div className="flex items-start gap-2">{layerEdit.prompt}</div>
                <p className="mt-1 text-xs text-muted">Close the map (X) to name, color and save what you&apos;ve added.</p>
              </div>
            ) : (
              // Full screen: the places in a strip under the map, the picked one in yellow. Placing
              // a pin moves on to the next place not on the map yet.
              <div className="bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
                <div className="flex items-start gap-2">
                  {prompt}
                  <span className="shrink-0 pt-0.5 text-xs text-muted">{unplaced ? `${unplaced} left` : 'All placed'}{pending.length ? ` · ${pending.length} to submit` : ''}</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  {places.length > 8 && findBox('w-36 shrink-0 sm:w-52')}
                  <div className="min-w-0 flex-1">
                  <ScrollRow as="ul" label="Places" className="-mx-1 flex gap-1.5 px-1 pb-1">
                  {!shown.length && <li className="py-1 text-sm text-muted">No match</li>}
                  {shown.map((e) => {
                    const on = Boolean(spotHere(e));
                    return (
                      <li key={e.id} className="shrink-0">
                        <button type="button" data-place={e.id} onClick={() => setPicked(e.id === picked ? null : e.id)} aria-pressed={e.id === picked}
                          className={'flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-sm font-bold ring-1 ' + (e.id === picked ? 'bg-signal text-ink ring-ink' : on ? 'bg-card-2 text-muted ring-line' : 'bg-card text-ink ring-ink/40')}>
                          <Piece size={24} color={`var(--${block.page.tint})`} outline={!on}>
                            {on ? <Check size={10} strokeWidth={3} className="text-white" aria-hidden="true" /> : <span className="text-[8px] font-black text-ink">{pinMark(e, block)}</span>}
                          </Piece>
                          <span className="max-w-40 truncate">{e.name}</span>
                        </button>
                      </li>
                    );
                  })}
                  </ScrollRow>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted">Close the map (X) when you&apos;re done, then Send sends your pins for votes.</p>
              </div>
            )} />
        </div>
      ) : (
        <p className="rounded-2xl bg-card p-4 text-sm text-muted ring-1 ring-line">The map shows here once it has a picture.{added ? '' : ' Until then players see the region tiles.'}</p>
      )}
    />
    </>
  );
}

/** Places added in the map editor and not sent yet. */
function readFresh(v: unknown): Entry[] {
  try {
    return Array.isArray(v) ? v.filter((e): e is Entry => Boolean(e && typeof e.id === 'string' && e.id.startsWith('new-') && typeof e.name === 'string'))
      .map((e) => ({ id: e.id, name: e.name, sections: [], categories: e.categories && typeof e.categories === 'object' ? e.categories : {} })) : [];
  } catch { return []; }
}

/** The map as it's saved: the picture, its size, straightening and framing, the credit, the labels and zones
 *  (each tidied the way the app reads them), and the pin look. */
function mapValue(picture: BlockMap, credit: string, name: string): BlockMap {
  const labels = (picture.labels ?? []).map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() || 'Label' }));
  const zones = (picture.zones ?? []).map((z) => ({ ...z, name: z.name.replace(/\s+/g, ' ').trim() || 'Zone' }));
  return {
    picture: picture.picture, w: picture.w, h: picture.h,
    ...(cleanMapName(name) ? { name: cleanMapName(name) } : {}),
    ...(credit.trim() ? { credit: credit.trim().slice(0, CREDIT_MAX) } : {}),
    ...(picture.straight ? { straight: picture.straight } : {}),
    ...(picture.crop ? { crop: picture.crop } : {}),
    ...(labels.length ? { labels } : {}),
    ...(zones.length ? { zones } : {}),
    ...(picture.pinStyle ? { pinStyle: picture.pinStyle } : {}),
  };
}

function readMoves(v: Record<string, unknown> | null): Record<string, Move> {
  try {
    return Object.fromEntries(Object.entries(v ?? {}).flatMap(([k, s]): [string, Move][] => { if (s === null) return [[k, null]]; const c = cleanPin(s); return c ? [[k, c]] : []; }));
  } catch { return {}; }
}
