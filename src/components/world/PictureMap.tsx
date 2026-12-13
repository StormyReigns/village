'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, ExternalLink, Filter, MapPin, X } from 'lucide-react';
import type { Block, BlockMap, Entry } from '@/data/pages';
import { BlockIcon, hasIcon } from '@/components/Icon';
import { initials, useOpenEntry, useTicks } from '@/components/app/entries';
import { symbolFor } from '@/components/app/symbols';
import type { BlockContext } from '@/components/app/blockParts';
import { browserClient } from '@/lib/supabase/browser';
import { GROUP, MAP_PICTURES, basePicture, groupSymbol, groupsOf, inGroups, inZone, mapColor, spotOf } from '@/lib/world-map';
import { useViewSetting } from '@/components/useViewSetting';
import { ResetChip } from '@/components/ViewSelect';
import { EntryLink } from '@/components/app/Peek';
import { MapCanvas, PLAYER_LAYERS, type CanvasPin } from './MapCanvas';
import { PlaceSheet } from './PlaceSheet';
import { ScrollRow } from '@/components/ScrollRow';

// A Places Block's real map (docs/blocks/world.md): the Builders' picture with a pin for every
// place on it. Tap a pin for a small card (Cleared, Open); "Open" brings up the full place.

/** The picture's address. Only ever built from a checked path (mapOf), never a stored address. */
export const mapPictureUrl = (path: string) => browserClient()?.storage.from(MAP_PICTURES).getPublicUrl(path).data.publicUrl ?? '';

/** The picture a map shows: its flat copy when it's straightened, else the upload. */
export const mapSrc = (map: Pick<BlockMap, 'picture' | 'w' | 'h' | 'straight'>) => mapPictureUrl(basePicture(map).picture);

/** What sits inside a place's pin: its Group's symbol (from the group's name; a Block's own
 *  `symbols` are for its first filter, Region), else the Block's usual symbol, else initials. */
export function pinMark(e: Entry, block: Block) {
  const symbol = drawable(groupSymbol(e.categories[GROUP])) ?? symbolFor(e, block);
  return symbol ? <BlockIcon name={symbol} size={13} strokeWidth={2.6} /> : initials(e.name);
}

/** A symbol only when we can draw it. */
const drawable = (name?: string) => (hasIcon(name) ? name : undefined);

export const clearKey = (block: Block, e: Entry) => `cleared:${block.id}.${e.id}`;

export function PictureMap({ block, ctx, map, places, onOpenPlace, src: sample }: {
  block: Block; ctx: BlockContext; map: BlockMap;
  /** The places the player can see (on their route, spoilers only when shown). */
  places: Entry[];
  onOpenPlace: (e: Entry) => void;
  /** The sample page only (/lab/map): a picture of our own, not one from the bucket. */
  src?: string;
}) {
  const [ticks] = useTicks(ctx.gameId);
  const { open } = useOpenEntry();
  const [picked, setPicked] = useState<string | null>(null);
  // The picked place's tray: hidden, peeking from the bottom, or pulled all the way up.
  const [tray, setTray] = useState<'off' | 'peek' | 'open'>('off');
  // Asks the map to leave full screen (before the place's full panel opens over the page).
  const [exit, setExit] = useState(0);
  // The tray lines up with this Block on wide screens, unless the map is full screen.
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [full, setFull] = useState(false);
  // Groups shown on the map; none picked shows every place. Never remembered: a fresh visit
  // always shows everything, so no place is ever missing without the player knowing why (Matt).
  const [only, setOnly] = useState<string[]>([]);
  const src = useMemo(() => sample ?? mapSrc(map), [sample, map]);
  // Which layers show (pins and labels; zones all the time or only under the mouse): a view setting, so every
  // visit starts with pins and labels, and zones showing only under the mouse.
  const [layers, setLayers, layersMeta] = useViewSetting(`${ctx.gameId}:${block.id}:layers`, PLAYER_LAYERS);
  const zones = map.zones ?? [];
  // A tapped zone's card, and "pins in this zone", a filter like the groups (never remembered either).
  const [zonePick, setZonePick] = useState<string | null>(null);
  const [inside, setInside] = useState<string | null>(null);
  const zone = zones.find((z) => z.id === zonePick);
  const within = zones.find((z) => z.id === inside);

  const groups = groupsOf(places);
  const flip = (g: string) => setOnly(only.includes(g) ? only.filter((x) => x !== g) : [...only, g]);
  const showing = places.filter((e) => (!only.length || inGroups(e, only)) && (!within || Boolean(spotOf(e) && inZone(spotOf(e)!, within))));
  const filtered = only.length > 0 || Boolean(within);
  const showAll = () => { setOnly([]); setInside(null); };
  const onMap = showing.filter((e) => spotOf(e));
  const missing = places.filter((e) => !spotOf(e)).length;
  const label = (g: string) => g || 'No group';
  const cleared = places.filter((e) => ticks.has(clearKey(block, e))).length;
  const pins: CanvasPin[] = onMap.map((e) => ({ id: e.id, ...spotOf(e)!, name: e.name, mark: pinMark(e, block), done: ticks.has(clearKey(block, e)) }));

  // A place opened from a link (?e=block.place) is picked, centered and zoomed in on the map; its
  // full panel opens over the page, so no tray.
  const [openBlock, openId] = open?.split('.') ?? [];
  const linked = openBlock === block.id ? onMap.find((e) => e.id === openId) : undefined;
  const [followed, setFollowed] = useState<string | undefined>(undefined);
  const [fromLink, setFromLink] = useState(false);
  if (linked?.id !== followed) { setFollowed(linked?.id); if (linked) { setPicked(linked.id); setTray('off'); setFromLink(true); } }
  const pick = picked ? onMap.find((e) => e.id === picked) : undefined;
  const focus = pick ? { ...spotOf(pick)!, key: pick.id + (fromLink ? ':link' : ''), zoom: fromLink } : null;

  // Tapping a pin picks it and its tray peeks up; tapping it again pulls the tray up (or down).
  const tapPin = (id: string) => {
    setFromLink(false);
    setZonePick(null);
    if (id === picked && tray !== 'off') setTray(tray === 'open' ? 'peek' : 'open');
    else { setPicked(id); setTray('peek'); }
  };

  // While a filter is on, the map says so in yellow (your choice) over its top left, with how
  // many places it hides and one tap to show them all again.
  const overlay = filtered ? (
    <div role="status" className="flex items-center gap-1.5 rounded-full bg-signal py-1 pl-2.5 pr-1 text-xs font-bold text-ink shadow-[0_1px_4px_rgb(0_0_0/.35)] ring-1 ring-ink/30">
      <Filter size={13} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">{showing.length} of {places.length}{only.length ? ` · only ${only.map(label).join(', ')}` : ''}{within ? ` · in ${within.name}` : ''}</span>
      <button type="button" onClick={showAll} className="shrink-0 rounded-full bg-ink px-2 py-0.5 text-white">Show all</button>
    </div>
  ) : null;

  // A tapped zone: its name, the entry it's about, and "pins in this zone".
  const zoneCard = zone ? (
    <div data-zone-card className="mx-auto flex w-fit max-w-full flex-wrap items-center gap-2 rounded-2xl bg-card py-1.5 pl-3 pr-1.5 text-sm shadow-[0_2px_10px_rgb(0_0_0/.35)] ring-1 ring-ink/20">
      <span className="size-3 shrink-0 rounded-sm ring-1 ring-ink/30" style={{ background: mapColor(zone.color) }} aria-hidden="true" />
      <b className="min-w-0 truncate">{zone.name}</b>
      {zone.link && (
        <EntryLink href={`/g/${ctx.gameId}/${zone.link.page}?e=${zone.link.block}.${zone.link.entry}`} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-xs font-bold text-white">
          Open <ExternalLink size={11} aria-hidden="true" />
        </EntryLink>
      )}
      <button type="button" data-capture-hide onClick={() => setInside(inside === zone.id ? null : zone.id)} aria-pressed={inside === zone.id}
        className={'shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ' + (inside === zone.id ? 'bg-signal ring-ink' : 'ring-line hover:ring-ink')}>
        {inside === zone.id ? 'Showing pins here' : 'Only pins here'}
      </button>
      <button type="button" data-capture-hide onClick={() => setZonePick(null)} aria-label="Close" className="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={15} aria-hidden="true" /></button>
    </div>
  ) : null;

  return (
    <div ref={setRoot} className="mt-4">
      {groups.length > 0 && (
        // The Profiles strip's scroller: arrows at whichever end has more, the wheel scrolls it, no bar.
        <ScrollRow role="group" label="Show on the map" className="-mx-1 mb-1 flex gap-1.5 px-1 py-1 [contain:inline-size]">
          <button type="button" onClick={() => setOnly([])} aria-pressed={!only.length}
            className={'shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ' + (!only.length ? 'bg-ink text-white ring-ink' : 'bg-card text-muted ring-line hover:text-ink')}>
            All · {places.length}
          </button>
          {groups.map((g) => {
            const on = only.includes(g.name);
            const sym = drawable(groupSymbol(g.name));
            return (
              <button key={g.name || '-'} type="button" onClick={() => flip(g.name)} aria-pressed={on}
                className={'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ' + (on ? 'bg-signal text-ink ring-ink' : 'bg-card text-ink ring-line hover:ring-ink')}>
                {on ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : sym ? <BlockIcon name={sym} size={14} aria-hidden="true" /> : null}
                {label(g.name)} <span className={on ? 'text-ink/70' : 'text-muted'}>{g.count}</span>
              </button>
            );
          })}
        </ScrollRow>
      )}
      <MapCanvas src={src} pic={map} alt={`Map of ${block.title}`} pins={pins} selected={picked} tint={ctx.tint}
        onPin={tapPin} focus={focus} overlay={overlay} credit={map.credit} exitRequest={exit} onFullChange={setFull}
        labels={map.labels} zones={zones} layers={layers} onLayers={setLayers} pickedZone={zonePick} bar={zoneCard}
        onZone={zones.length ? (id) => { setZonePick(id); if (id) { setTray('off'); setPicked(null); } } : undefined} />
      {pick && tray !== 'off' && (
        <PlaceSheet entry={pick} block={block} ctx={ctx} clearKey={clearKey(block, pick)} open={tray === 'open'} anchor={full ? null : root}
          onOpenChange={(o) => setTray(o ? 'open' : 'peek')} onClose={() => { setTray('off'); setPicked(null); }}
          onFull={() => { setTray('off'); setExit((n) => n + 1); onOpenPlace(pick); }} />
      )}
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1 font-bold text-ink"><MapPin size={12} aria-hidden="true" /> {cleared} of {places.length} cleared</span>
        {filtered ? (
          <span className="font-bold text-ink">Showing {showing.length} of {places.length}: <button type="button" onClick={showAll} className="underline underline-offset-2">show all</button></span>
        ) : <span>Tap a pin to see the place{zones.length ? '. Point at an area (or tap it) for its name' : ''}.</span>}
        {!layersMeta.isDefault && (
          <ResetChip label={[layers.zones ? 'All zones shown' : '', ...(['pins', 'labels'] as const).filter((k) => !layers[k]).map((k) => `${k[0].toUpperCase()}${k.slice(1)} hidden`)].filter(Boolean).join(' · ')}
            onReset={layersMeta.reset} />
        )}
        {missing > 0 && (
          <Link href={`/g/${ctx.gameId}/workshop?pins=${block.id}`} prefetch={false} className="font-bold text-ink underline underline-offset-2">
            {missing} not on the map yet: place {missing === 1 ? 'it' : 'them'}
          </Link>
        )}
      </p>
    </div>
  );
}
