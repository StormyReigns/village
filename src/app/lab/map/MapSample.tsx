'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Crop, RotateCcw } from 'lucide-react';
import type { Block, BlockMap, Entry, MapCrop, MapLabel, MapPinStyle, MapZone, Page } from '@/data/pages';
import type { BlockContext } from '@/components/app/blockParts';
import { PictureMap } from '@/components/world/PictureMap';
import { MapCanvas, type CanvasPin } from '@/components/world/MapCanvas';
import { PIXEL_MASKS } from '@/components/Piece';
import { MapFramer, type StraightSetting } from '@/app/g/[game]/workshop/MapFramer';
import { PinLook, useMapLayerEditor } from '@/app/g/[game]/workshop/MapLayerEditor';
import { applyM, cleanCrop, cleanLabels, cleanPinStyle, cleanZones, spotOf, squareToQuad } from '@/lib/world-map';
import { flatten } from '@/lib/straighten';
import { TABLE_CORNERS, TABLE_SIZE } from './table';

const place = (id: string, name: string, region: string, lv: number, spot?: { x: number; y: number }, spoiler?: boolean): Entry => {
  const group = /Hollow|Camp/.test(name) ? 'Town' : /Cave/.test(name) ? 'Cave' : /Fort/.test(name) ? 'Fort' : /Mine/.test(name) ? 'Mine'
    : /Shrine|Tomb/.test(name) ? 'Shrine' : /Lighthouse/.test(name) ? 'Island' : '';
  return { id, name, sections: [], categories: { Region: region, ...(group ? { Group: group } : {}) }, stat: `Lv ${lv}`, spot, spoiler };
};

const PLACES: Entry[] = [
  place('reed-hollow', 'Reed Hollow', 'Greenmere', 3, { x: 22, y: 33 }),
  place('mossy-cave', 'Mossy Cave', 'Greenmere', 5, { x: 30, y: 41 }),
  place('mill-fort', 'Mill Fort', 'Greenmere', 6, { x: 31, y: 42.5 }),
  place('cinder-pass', 'Cinder Pass', 'Ashpeaks', 14, { x: 64, y: 25 }),
  place('ember-mine', 'Ember Mine', 'Ashpeaks', 18, { x: 72, y: 33 }),
  place('old-wood-shrine', 'Old Wood Shrine', 'Old Wood', 10, { x: 46, y: 58 }),
  place('sand-tomb', 'Sand Tomb', 'Dunelands', 22, { x: 80, y: 63 }),
  place('gull-lighthouse', 'Gull Lighthouse', 'Gull Isle', 25, { x: 92.5, y: 80 }),
  place('flat-camp', 'Flat Camp', 'The Flats', 8, { x: 30, y: 72 }),
  place('hidden-vault', 'Hidden Vault', 'Ashpeaks', 30, { x: 70, y: 20 }, true),
  place('far-ruins', 'Far Ruins', 'Dunelands', 28),
];

// The table photo: the same places, where they are in the photo (the drawing's spots, put through the slant).
const slant = squareToQuad(TABLE_CORNERS);
const onTable = (s?: { x: number; y: number }) => {
  if (!s) return undefined;
  const p = applyM(slant, s.x / 100, s.y / 100)!;
  return { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 };
};

const SAMPLES = {
  drawing: { src: '/lab/sample-map.svg', w: 1600, h: 1100, places: PLACES, credit: 'Map: a made-up world, drawn for this sample' },
  table: { src: '/lab/table-map.jpg', w: TABLE_SIZE.w, h: TABLE_SIZE.h, places: PLACES.map((e) => ({ ...e, spot: onTable(e.spot) })), credit: 'Map: the made-up world, photographed on a table' },
} as const;
type SampleKey = keyof typeof SAMPLES;

/** What the sample keeps on this device, like a saved map: straightening, framing, labels and zones. */
interface Kept { straight?: StraightSetting; crop?: MapCrop; labels?: MapLabel[]; zones?: MapZone[]; pinStyle?: MapPinStyle }
const keyOf = (s: SampleKey) => `village:lab:map:${s}`;
const read = (s: SampleKey): Kept => {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(s)) ?? '{}') as Kept;
    return { straight: v.straight, crop: cleanCrop(v.crop), labels: cleanLabels(v.labels), zones: cleanZones(v.zones), pinStyle: cleanPinStyle(v.pinStyle) };
  } catch { return {}; }
};

const PAGE: Page = { id: 'world', title: 'World', short: 'World', icon: 'MapPin', tint: 'teal', blurb: '', blocks: [] };

export function MapSample() {
  const params = useSearchParams();
  const router = useRouter();
  const sample: SampleKey = params.get('sample') === 'table' ? 'table' : 'drawing';
  const skin = params.get('skin') === 'fantasy' ? 'fantasy' : params.get('skin') === 'pixel' ? 'pixel' : 'clean';
  const S = SAMPLES[sample];
  const go = (k: string, v: string) => { const u = new URLSearchParams(params.toString()); u.set(k, v); router.replace(`/lab/map?${u}`, { scroll: false }); };

  const [spoilers, setSpoilers] = useState(false);
  const [opened, setOpened] = useState('');
  const [kept, setKept] = useState<Kept | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read what this device kept, after the page arrives
  useEffect(() => { setKept(read(sample)); }, [sample]);
  const save = (k: Kept) => { setKept(k); try { localStorage.setItem(keyOf(sample), JSON.stringify(k)); } catch { /* storage unavailable */ } };

  // The flat copy, made here from the corners (the Workshop makes it once and uploads it).
  const [flat, setFlat] = useState<{ key: string; url: string; w: number; h: number } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const straightKey = kept?.straight ? JSON.stringify([sample, kept.straight]) : '';
  useEffect(() => {
    if (!kept?.straight) return;
    let live = true;
    const st = kept.straight;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- making the flat copy takes a moment
    setProgress(0);
    flatten(S.src, st.corners, st.ratio, 2400, (d) => { if (live) setProgress(d); }).then((r) => {
      if (!live) return;
      setProgress(null);
      if (typeof r === 'string') return;
      setFlat((was) => { if (was) URL.revokeObjectURL(was.url); return { key: straightKey, url: URL.createObjectURL(r.blob), w: r.w, h: r.h }; });
    });
    return () => { live = false; };
  }, [straightKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = !kept?.straight || flat?.key === straightKey;
  const map: BlockMap | null = kept && ready ? {
    picture: 'lab/sample.svg', w: S.w, h: S.h, credit: S.credit,
    ...(kept.straight && flat ? { straight: { corners: kept.straight.corners, picture: 'lab/flat.webp', w: flat.w, h: flat.h } } : {}),
    ...(kept.crop ? { crop: kept.crop } : {}), ...(kept.labels?.length ? { labels: kept.labels } : {}), ...(kept.zones?.length ? { zones: kept.zones } : {}),
    ...(kept.pinStyle ? { pinStyle: kept.pinStyle } : {}),
  } : null;
  const src = kept?.straight && flat ? flat.url : S.src;
  const block: Block = useMemo(() => ({ id: 'places', type: 'collection', look: 'map', title: 'Places', icon: 'MapPin', filters: ['Region', 'Group'], statName: 'Level', entries: S.places as Entry[] }), [S]);
  const ctx: BlockContext = { gameId: 'lab', page: PAGE, pageTitle: 'World', tint: 'teal', route: 'all', routes: [], spoilers, onShowSpoilers: () => setSpoilers(true) };
  const shown = (spoilers ? S.places : S.places.filter((e) => !e.spoiler)) as Entry[];

  const [framing, setFraming] = useState(false);
  const [tab, setTab] = useState<'pins' | 'labels' | 'zones'>('labels');
  const layerEdit = useMapLayerEditor({
    map: map ?? { picture: '', w: 1, h: 1 }, kind: tab === 'pins' ? null : tab,
    onChange: (m) => kept && save({ ...kept, labels: m.labels, zones: m.zones }),
    links: [{ page: 'world', block: 'places', blockTitle: 'Places', entry: 'old-wood-shrine', name: 'Old Wood Shrine' }, { page: 'world', block: 'places', blockTitle: 'Places', entry: 'sand-tomb', name: 'Sand Tomb' }],
  });
  const pins: CanvasPin[] = shown.flatMap((e) => { const s = spotOf(e); return s ? [{ id: e.id, ...s, name: e.name, mark: e.name[0] }] : []; });

  const chip = (on: boolean) => 'rounded-full px-3 py-1 text-sm font-bold ring-1 ' + (on ? 'bg-ink text-white ring-ink' : 'bg-card text-ink ring-line hover:ring-ink');
  return (
    <div className="mt-4 grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold">Picture:</span>
        <button type="button" onClick={() => go('sample', 'drawing')} aria-pressed={sample === 'drawing'} className={chip(sample === 'drawing')}>Flat drawing</button>
        <button type="button" onClick={() => go('sample', 'table')} aria-pressed={sample === 'table'} className={chip(sample === 'table')}>On a table</button>
        <span className="ml-2 font-bold">Skin:</span>
        {(['clean', 'pixel', 'fantasy'] as const).map((k) => (
          <button key={k} type="button" onClick={() => go('skin', k)} aria-pressed={skin === k} className={chip(skin === k)}>{k[0].toUpperCase() + k.slice(1)}</button>
        ))}
      </div>
      <div data-skin={skin === 'clean' ? undefined : skin} style={PIXEL_MASKS as React.CSSProperties} className="rounded-3xl p-3" >
        <div className="grid gap-3 rounded-3xl p-3" style={{ background: 'var(--teal-soft)' }}>
          <section className="app-block rounded-2xl bg-card p-3 ring-1 ring-line" data-lab-app>
            <h2 className="font-bold">Places <span className="text-sm font-normal text-muted">(as players see it)</span></h2>
            {map ? (
              <PictureMap block={block} ctx={ctx} maps={[{ ...map, id: '', name: 'Places' }]} places={shown} onOpenPlace={(e) => setOpened(e.name)} src={src} />
            ) : <div className="mt-4 grid h-60 place-items-center rounded-2xl bg-card-2 text-sm text-muted" aria-busy="true">{progress != null ? `Straightening… ${Math.round(progress * 100)}%` : 'Loading…'}</div>}
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {opened ? <span>Opened: <b>{opened}</b>.</span> : null}
              <button type="button" onClick={() => setSpoilers(!spoilers)} className="font-bold underline">{spoilers ? 'Hide spoilers' : 'Show spoilers'}</button>
              <button type="button" onClick={() => setFraming(true)} className="inline-flex items-center gap-1 font-bold underline"><Crop size={13} aria-hidden="true" /> Straighten and frame</button>
              <button type="button" onClick={() => { save({}); setFlat(null); }} className="inline-flex items-center gap-1 text-muted underline"><RotateCcw size={12} aria-hidden="true" /> Start over</button>
              <span data-lab-straight={kept?.straight ? (ready ? 'yes' : 'making') : 'no'} className="text-muted">
                {kept?.straight ? (ready ? '· straightened' : '· straightening…') : ''}
              </span>
              {kept?.crop && <span data-lab-crop className="text-muted">· framed {kept.crop.w}% × {kept.crop.h}%{kept.crop.turn ? `, turned ${kept.crop.turn}°` : ''}</span>}
            </p>
          </section>

          {/* The Builder's side: the same label and zone editor as the Workshop's map editor. */}
          {map && (
            <section className="app-block grid gap-3 rounded-2xl bg-card p-3 ring-1 ring-line" data-lab-editor>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-bold">Edit</h2>
                <div role="tablist" aria-label="On the map" className="flex gap-1.5">
                  {(['pins', 'labels', 'zones'] as const).map((k) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={chip(tab === k)}>{k[0].toUpperCase() + k.slice(1)}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-start gap-2">{layerEdit.prompt}</div>
              <div className="grid gap-3 md:grid-cols-[1fr_16rem]">
                <MapCanvas src={src} pic={map} alt="Map: edit labels and zones" pins={pins} frameClass="h-80" {...layerEdit.canvas} />
                <div className="workbench grid content-start gap-2 rounded-2xl p-2">{tab === 'pins' ? <PinLook value={kept?.pinStyle} onChange={(ps) => kept && save({ ...kept, pinStyle: ps })} /> : layerEdit.panel}</div>
              </div>
            </section>
          )}
        </div>
      </div>
      {framing && kept && (
        <MapFramer src={S.src} pic={{ w: S.w, h: S.h }} crop={kept.crop} straight={kept.straight}
          pins={S.places.flatMap((e) => { const s = spotOf(e); return s ? [s] : []; })}
          onDone={(r) => { setFraming(false); save({ ...kept, crop: r.crop, straight: r.straight }); if (!r.straight) setFlat(null); }} onCancel={() => setFraming(false)} />
      )}
      <div className="h-[40vh]" aria-hidden="true" />
    </div>
  );
}
