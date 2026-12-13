'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Link2, MapPin, PenLine, Plus, Shapes, Trash2, Type, Undo2, X } from 'lucide-react';
import type { BlockMap, MapColor, MapLabel, MapLink, MapSpot, MapZone } from '@/data/pages';
import {
  LABEL_MAX, LABEL_SIZES, LABELS_MAX, MAP_COLOR_NAMES, MAP_COLORS, ZONE_POINTS_MAX, ZONES_MAX, cleanSpot, inZone, mapColor, newMapId, zoneArea,
} from '@/lib/world-map';
import type { MapCanvas } from '@/components/world/MapCanvas';

// Labels and zones in the map editor (docs/blocks/world.md, "Straightening, labels and zones"), shared by the
// Workshop's map editor (MapSetup) and the sample page (/lab/map). The hook keeps what's picked and what's being
// drawn, and gives back three things: what the map needs (`canvas`), the line over it saying what a tap does
// (`prompt`), and the list and fields beside it (`panel`). The labels and zones themselves live in the map,
// which the caller keeps and saves like the picture and its framing.
//
//   Labels: tap the map to add one (it's picked, its words ready to type), tap again to move it; pick one on
//           the map or in the list; words, size, angle, color.
//   Zones:  "Draw a zone", tap its corners, tap the first point (or Finish) to close it; tap a zone to pick it;
//           name, color, and an entry it's about.

export type LayerKind = 'labels' | 'zones';
/** An entry a zone can point at, for the link list: its Page and Block, and the Block's name to group by. */
export interface LinkChoice { page: string; block: string; blockTitle: string; entry: string; name: string }

type CanvasProps = Partial<Parameters<typeof MapCanvas>[0]>;
const btn = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink disabled:opacity-50';
const input = 'w-full rounded-xl bg-card px-2.5 py-1.5 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-signal';

export function useMapLayerEditor({ map, onChange, kind, links = [] }: {
  map: BlockMap; onChange: (m: BlockMap) => void; kind: LayerKind | null; links?: LinkChoice[];
}): { canvas: CanvasProps; prompt: ReactNode; panel: ReactNode } {
  const labels = map.labels ?? [];
  const zones = map.zones ?? [];
  const [label, setLabel] = useState<string | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  // A zone being drawn, and the zone it redraws (null: a new one).
  const [sketch, setSketch] = useState<MapSpot[] | null>(null);
  const [redraw, setRedraw] = useState<string | null>(null);
  // A new label's words are ready to type.
  const [fresh, setFresh] = useState<string | null>(null);

  const pickedLabel = labels.find((l) => l.id === label);
  const pickedZone = zones.find((z) => z.id === zone);
  const setLabels = (ls: MapLabel[]) => onChange(tidy({ ...map, labels: ls }));
  const setZones = (zs: MapZone[]) => onChange(tidy({ ...map, zones: zs }));
  const editLabel = (id: string, c: Partial<MapLabel>) => setLabels(labels.map((l) => (l.id === id ? { ...l, ...c } : l)));
  const editZone = (id: string, c: Partial<MapZone>) => setZones(zones.map((z) => (z.id === id ? { ...z, ...c } : z)));

  // Leaving a tab drops what was being drawn.
  const was = useRef(kind);
  useEffect(() => {
    if (was.current === kind) return;
    was.current = kind;
    setSketch(null); setRedraw(null);
  }, [kind]);

  const placeLabel = (s: MapSpot) => {
    const at = cleanSpot(s);
    if (!at) return;
    if (pickedLabel) { editLabel(pickedLabel.id, at); return; }
    if (labels.length >= LABELS_MAX) return;
    const l: MapLabel = { id: newMapId('l'), text: 'New label', ...at, size: 'm' };
    setLabels([...labels, l]);
    setLabel(l.id);
    setFresh(l.id);
  };
  const tapZones = (s: MapSpot) => {
    const at = cleanSpot(s);
    if (!at) return;
    if (sketch) { if (sketch.length < ZONE_POINTS_MAX) setSketch([...sketch, at]); return; }
    const hit = zones.filter((z) => inZone(at, z)).sort((a, b) => zoneArea(a) - zoneArea(b))[0];
    setZone(hit?.id ?? null);
  };
  const closeSketch = () => {
    if (!sketch || sketch.length < 3) return;
    if (redraw) editZone(redraw, { points: sketch });
    else if (zones.length < ZONES_MAX) {
      const z: MapZone = { id: newMapId('z'), name: 'New zone', points: sketch, color: 'leaf' };
      setZones([...zones, z]);
      setZone(z.id);
      setFresh(z.id);
    }
    setSketch(null); setRedraw(null);
  };

  const canvas: CanvasProps = {
    labels, zones,
    pickedLabel: kind === 'labels' ? label : null,
    pickedZone: kind === 'zones' ? zone : null,
    ...(kind === 'labels' ? { onSpot: placeLabel, onLabel: (id: string) => setLabel(id === label ? null : id) } : {}),
    ...(kind === 'zones' ? { onSpot: tapZones, sketch: sketch ?? undefined, onCloseSketch: closeSketch } : {}),
  };

  const prompt: ReactNode = kind === 'labels' ? (
    <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-bold">
      <Type size={15} className="shrink-0" aria-hidden="true" />
      {pickedLabel ? <span className="min-w-0">Tap the map to move <span className="rounded bg-signal px-1">{pickedLabel.text}</span></span> : 'Tap the map to add a label'}
    </p>
  ) : kind === 'zones' ? (
    <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-bold">
      <Shapes size={15} className="shrink-0" aria-hidden="true" />
      {sketch ? (sketch.length < 3 ? `Tap the zone's corners on the map (${sketch.length} so far)` : 'Tap the first point to close the zone, or Finish')
        : pickedZone ? <span className="min-w-0"><span className="rounded bg-signal px-1">{pickedZone.name}</span> is picked</span> : 'Draw a zone, or tap one to pick it'}
    </p>
  ) : null;

  const panel: ReactNode = kind === 'labels' ? (
    <section className="grid gap-2" aria-label="Labels">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-bold">Labels</h3>
        <span className="text-xs text-muted">{labels.length ? `${labels.length} on the map` : 'Region names, landmarks, notes'}</span>
      </div>
      {pickedLabel ? (
        <LabelFields key={pickedLabel.id} label={pickedLabel} autoFocus={fresh === pickedLabel.id} onChange={(c) => editLabel(pickedLabel.id, c)}
          onDelete={() => { setLabels(labels.filter((l) => l.id !== pickedLabel.id)); setLabel(null); }} onDone={() => { setLabel(null); setFresh(null); }} />
      ) : (
        <p className="rounded-xl bg-card-2 px-3 py-2 text-sm text-muted">Tap the map where the words go. Pick a label to change it or move it.</p>
      )}
      {labels.length > 0 && (
        <ul className="grid rounded-2xl bg-card ring-1 ring-line">
          {labels.map((l) => (
            <li key={l.id} className="flex items-center gap-2 border-t border-line px-2 py-1 first:border-t-0">
              <button type="button" onClick={() => setLabel(l.id === label ? null : l.id)} aria-pressed={l.id === label}
                className={'flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left ' + (l.id === label ? 'bg-signal' : 'hover:bg-card-2')}>
                <span className="size-3 shrink-0 rounded-full ring-1 ring-ink/30" style={{ background: mapColor(l.color) }} />
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{l.text}</span>
                <span className="shrink-0 text-xs text-muted">{LABEL_SIZES.find((s) => s.size === l.size)?.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  ) : kind === 'zones' ? (
    <section className="grid gap-2" aria-label="Zones">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-bold">Zones</h3>
        <span className="text-xs text-muted">{zones.length ? `${zones.length} on the map` : 'Named areas: regions, territories'}</span>
      </div>
      {sketch ? (
        <div className="grid gap-2 rounded-2xl bg-card-2 p-3 ring-1 ring-line">
          <p className="text-sm">{redraw ? 'Redrawing the outline. ' : ''}Tap each corner of the area on the map, then tap the first point to close it.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={closeSketch} disabled={sketch.length < 3} className="btn-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold disabled:opacity-60">
              <Check size={14} aria-hidden="true" /> Finish
            </button>
            <button type="button" onClick={() => setSketch(sketch.slice(0, -1))} disabled={!sketch.length} className={btn}><Undo2 size={14} aria-hidden="true" /> Undo point</button>
            <button type="button" onClick={() => { setSketch(null); setRedraw(null); }} className={btn}><X size={14} aria-hidden="true" /> Cancel</button>
          </div>
        </div>
      ) : pickedZone ? (
        <ZoneFields key={pickedZone.id} zone={pickedZone} links={links} autoFocus={fresh === pickedZone.id} onChange={(c) => editZone(pickedZone.id, c)}
          onRedraw={() => { setRedraw(pickedZone.id); setSketch([]); }}
          onDelete={() => { setZones(zones.filter((z) => z.id !== pickedZone.id)); setZone(null); }} onDone={() => { setZone(null); setFresh(null); }} />
      ) : (
        <button type="button" onClick={() => { setZone(null); setSketch([]); }} disabled={zones.length >= ZONES_MAX} className={btn + ' w-fit'}>
          <PenLine size={14} aria-hidden="true" /> Draw a zone
        </button>
      )}
      {zones.length > 0 && (
        <ul className="grid rounded-2xl bg-card ring-1 ring-line">
          {zones.map((z) => (
            <li key={z.id} className="flex items-center gap-2 border-t border-line px-2 py-1 first:border-t-0">
              <button type="button" onClick={() => { setSketch(null); setZone(z.id === zone ? null : z.id); }} aria-pressed={z.id === zone}
                className={'flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left ' + (z.id === zone ? 'bg-signal' : 'hover:bg-card-2')}>
                <span className="size-3 shrink-0 rounded-sm ring-1 ring-ink/30" style={{ background: mapColor(z.color) }} />
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{z.name}</span>
                {z.link && <Link2 size={13} className="shrink-0 text-muted" aria-label="Linked" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  ) : null;

  return { canvas, prompt, panel };
}

/** Empty layers are no layers, so a map nobody labelled saves exactly as before. */
function tidy(m: BlockMap): BlockMap {
  const out = { ...m };
  if (!out.labels?.length) delete out.labels;
  if (!out.zones?.length) delete out.zones;
  return out;
}

function Colors({ value, onChange, label }: { value?: MapColor; onChange: (c: MapColor) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {MAP_COLORS.map((c) => {
        const on = (value ?? 'ink') === c;
        return (
          <button key={c} type="button" role="radio" aria-checked={on} aria-label={MAP_COLOR_NAMES[c]} onClick={() => onChange(c)}
            className={'grid size-7 place-items-center rounded-full ring-1 ' + (on ? 'ring-2 ring-ink ring-offset-2 ring-offset-card' : 'ring-ink/25 hover:ring-ink')}
            style={{ background: mapColor(c) }}>
            {on && <Check size={13} strokeWidth={3} className={c === 'paper' || c === 'sun' ? 'text-ink' : 'text-white'} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

function LabelFields({ label, autoFocus, onChange, onDelete, onDone }: {
  label: MapLabel; autoFocus: boolean; onChange: (c: Partial<MapLabel>) => void; onDelete: () => void; onDone: () => void;
}) {
  const text = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) { text.current?.focus(); text.current?.select(); } }, [autoFocus]);
  return (
    <div className="grid gap-2.5 rounded-2xl bg-card p-3 ring-1 ring-ink">
      <label className="grid gap-1">
        <span className="text-sm font-bold">Words</span>
        <input ref={text} value={label.text} maxLength={LABEL_MAX} onChange={(e) => onChange({ text: e.target.value })}
          onBlur={(e) => { if (!e.target.value.trim()) onChange({ text: 'Label' }); }} onKeyDown={(e) => { if (e.key === 'Enter') onDone(); }} className={input} />
      </label>
      <div className="grid gap-1">
        <span className="text-sm font-bold">Size</span>
        <div role="radiogroup" aria-label="Size" className="flex gap-1.5">
          {LABEL_SIZES.map((s) => (
            <button key={s.size} type="button" role="radio" aria-checked={label.size === s.size} onClick={() => onChange({ size: s.size })}
              className={'rounded-full px-3 py-1 text-sm font-bold ring-1 ' + (label.size === s.size ? 'bg-ink text-white ring-ink' : 'ring-line hover:ring-ink')}>{s.name}</button>
          ))}
        </div>
      </div>
      <label className="grid gap-1">
        <span className="flex items-center justify-between text-sm font-bold">Angle <span className="font-normal text-muted">{label.angle ? `${label.angle}°` : 'Level'}</span></span>
        <input type="range" min={-90} max={90} step={1} value={label.angle ?? 0} onChange={(e) => onChange({ angle: Number(e.target.value) || undefined })}
          className="w-full accent-[var(--signal)]" />
      </label>
      <div className="grid gap-1">
        <span className="text-sm font-bold">Color</span>
        <Colors value={label.color} onChange={(c) => onChange({ color: c === 'ink' ? undefined : c })} label="Label color" />
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={onDone} className="btn-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold"><Check size={14} aria-hidden="true" /> Done</button>
        <button type="button" onClick={onDelete} className={btn + ' text-berry'}><Trash2 size={14} aria-hidden="true" /> Remove</button>
      </div>
    </div>
  );
}

function ZoneFields({ zone, links, autoFocus, onChange, onRedraw, onDelete, onDone }: {
  zone: MapZone; links: LinkChoice[]; autoFocus: boolean; onChange: (c: Partial<MapZone>) => void; onRedraw: () => void; onDelete: () => void; onDone: () => void;
}) {
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) { name.current?.focus(); name.current?.select(); } }, [autoFocus]);
  const value = zone.link ? `${zone.link.page}|${zone.link.block}|${zone.link.entry}` : '';
  const blocks = [...new Set(links.map((l) => l.blockTitle))];
  const known = !zone.link || links.some((l) => l.page === zone.link!.page && l.block === zone.link!.block && l.entry === zone.link!.entry);
  return (
    <div className="grid gap-2.5 rounded-2xl bg-card p-3 ring-1 ring-ink">
      <label className="grid gap-1">
        <span className="text-sm font-bold">Name</span>
        <input ref={name} value={zone.name} maxLength={LABEL_MAX} onChange={(e) => onChange({ name: e.target.value })}
          onBlur={(e) => { if (!e.target.value.trim()) onChange({ name: 'Zone' }); }} onKeyDown={(e) => { if (e.key === 'Enter') onDone(); }} className={input} />
      </label>
      <div className="grid gap-1">
        <span className="text-sm font-bold">Color</span>
        <Colors value={zone.color} onChange={(c) => onChange({ color: c })} label="Zone color" />
      </div>
      <label className="grid gap-1">
        <span className="text-sm font-bold">About <span className="font-normal text-muted">(optional: an entry it opens, like the region&apos;s page)</span></span>
        <select value={known ? value : ''} onChange={(e) => {
          const [page, block, entry] = e.target.value.split('|');
          onChange({ link: e.target.value ? ({ page, block, entry } satisfies MapLink) : undefined });
        }} className={input}>
          <option value="">Nothing</option>
          {blocks.map((b) => (
            <optgroup key={b} label={b}>
              {links.filter((l) => l.blockTitle === b).map((l) => <option key={`${l.block}.${l.entry}`} value={`${l.page}|${l.block}|${l.entry}`}>{l.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <p className="flex items-center gap-1 text-xs text-muted"><MapPin size={12} aria-hidden="true" /> {zone.points.length} points</p>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={onDone} className="btn-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold"><Check size={14} aria-hidden="true" /> Done</button>
        <button type="button" onClick={onRedraw} className={btn}><Plus size={14} aria-hidden="true" /> Redraw outline</button>
        <button type="button" onClick={onDelete} className={btn + ' text-berry'}><Trash2 size={14} aria-hidden="true" /> Remove</button>
      </div>
    </div>
  );
}
