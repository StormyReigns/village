'use client';

import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, ExternalLink, Filter, MapPin, X } from 'lucide-react';
import type { Block, BlockMap, Entry } from '@/data/pages';
import { SoonLink } from '@/components/SoonLink';
import { BlockIcon, hasIcon } from '@/components/Icon';
import { initials, useOpenEntry, useTicks } from '@/components/app/entries';
import { symbolFor } from '@/components/app/symbols';
import type { BlockContext } from '@/components/app/blockParts';
import { browserClient } from '@/lib/supabase/browser';
import { FIRST_MAP, GROUP, MAP_PICTURES, basePicture, groupSymbol, groupsOf, inGroups, inZone, mapColor, mapIdOf, spotOf as pinSpot, type NamedMap } from '@/lib/world-map';
import { useViewSetting } from '@/components/useViewSetting';
import { ResetChip } from '@/components/ViewSelect';
import { EntryLink } from '@/components/app/Peek';
import { FIND } from '@/components/app/find-entry';
import { PlaceCards, type PlaceGroups } from './PlaceCards';
import { MapCanvas, PLAYER_LAYERS, type CanvasPin } from './MapCanvas';
import { MapNames } from './MapNames';
import { useOwnPins } from './useOwnPins';
import { ScrollRow } from '@/components/ScrollRow';

// A Places Block's real map (docs/blocks/world.md): the Builders' picture with a pin for every
// place on it, and the places as a row of cards under it (PlaceCards). A card lights its pin, then opens the place; a pin opens it at
// once, and has its card in view behind it. The map stays put behind an open card.
// The player's own pins (useOwnPins) are a layer over it, theirs alone.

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

/** Where a search lands for a place: the map's top, just clear of what's pinned (find-entry.ts). */
export const FIND_HOME = 'scroll-mt-[calc(var(--header-h)+var(--chips-h,0px)+0.5rem)]';

export const clearKey = (block: Block, e: Entry) => `cleared:${block.id}.${e.id}`;

interface Props {
  /** The Block's maps (mapsOf), the first first. */
  maps: NamedMap[];
  /** What changes the order of the row of cards. */
  order?: React.ReactNode;
  /** The places as they stand in the row, by region. None given: as they come. */
  groups?: PlaceGroups;
  block: Block; ctx: BlockContext;
  /** The places the player can see (on their route, spoilers only when shown). */
  places: Entry[];
  onOpenPlace: (e: Entry) => void;
  /** The sample page only (/lab/map): a picture of our own, not one from the bucket. */
  src?: string;
}

/** The Block's maps, one at a time: with several, their names stand in a row over the map (docs/blocks/world.md, "Several maps"). The cards,
 *  the groups and the zones are the chosen map's own; a place with no pin yet waits on the first. Every visit starts there. */
export function PictureMap({ maps, places, groups, ...rest }: Props) {
  const { block, ctx } = rest;
  const [at, setAt, atMeta] = useViewSetting(`${ctx.gameId}:${block.id}:map`, FIRST_MAP);
  const turn = atMeta.change;
  const map = maps.find((m) => m.id === at) ?? maps[0];
  const home = (e: Entry) => mapIdOf(maps, e) ?? FIRST_MAP;
  // A card opened from a link, a search or another card: its map comes with it.
  const { open } = useOpenEntry();
  const [openBlock, openId] = open?.split('.') ?? [];
  const opened = openBlock === block.id ? openId : undefined;
  const [followed, setFollowed] = useState<string | undefined>(undefined);
  if (opened !== followed) {
    setFollowed(opened);
    const e = places.find((x) => x.id === opened);
    if (e && home(e) !== map.id) turn(() => home(e));
  }
  // The Page's search found a place on another map: that one shows at once, so the search can land on its card.
  useEffect(() => {
    if (maps.length < 2) return;
    const onFind = (ev: Event) => {
      const e = places.find((x) => `${block.id}.${x.id}` === (ev as CustomEvent<string>).detail);
      if (e) flushSync(() => turn(() => mapIdOf(maps, e) ?? FIRST_MAP));
    };
    window.addEventListener(FIND, onFind);
    return () => window.removeEventListener(FIND, onFind);
  }, [maps, places, block.id, turn]);
  const mine = (es: Entry[]) => (maps.length > 1 ? es.filter((e) => home(e) === map.id) : es);
  return (
    <>
      <MapNames maps={maps} at={map.id} onPick={setAt} />
      <OneMap key={map.id} {...rest} map={map} places={mine(places)} groups={groups?.map(([name, es]): PlaceGroups[number] => [name, mine(es)]).filter(([, es]) => es.length)} />
    </>
  );
}

function OneMap({ block, ctx, map, places, groups: order, onOpenPlace, src: sample, order: picker }: Omit<Props, 'maps'> & { map: NamedMap }) {
  // A pin on a map that's gone isn't on this one.
  const spotOf = (e: Entry) => (mapIdOf([map], e) === null ? null : pinSpot(e));
  const [ticks] = useTicks(ctx.gameId);
  const { open } = useOpenEntry();
  const [picked, setPicked] = useState<string | null>(null);
  // The card under the mouse, and the place the map was asked to bring into view (from its card, not from its own pin).
  const [hovered, setHovered] = useState<string | null>(null);
  const [bring, setBring] = useState<string | null>(null);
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

  // The open card's place (?e=block.place) is the picked pin. Opened from a link, the map centers and zooms in on it.
  // Opened from its pin, the map never moves, whatever the card's arrows step to, so closing the card returns to the
  // same spot and zoom, with that place still lit, on the map and in the row.
  const [openBlock, openEntry] = open?.split('.') ?? [];
  const openId = openBlock === block.id ? openEntry : undefined;
  const [followed, setFollowed] = useState<string | undefined>(undefined);
  const [tapped, setTapped] = useState(false);
  const [fromLink, setFromLink] = useState(false);
  if (openId !== followed) {
    setFollowed(openId);
    if (openId) { setPicked(openId); setFromLink(!tapped); }
    else setTapped(false);
  }
  const pick = picked && fromLink ? onMap.find((e) => e.id === picked) : undefined;
  // A card's pin only glides into view when it's near an edge or off it, at the zoom the map has.
  const brought = !pick && bring && bring === picked ? onMap.find((e) => e.id === bring) : undefined;
  const focus = pick ? { ...spotOf(pick)!, key: pick.id, zoom: true } : brought ? { ...spotOf(brought)!, key: `card:${brought.id}` } : null;

  const tapPin = (id: string) => {
    const e = onMap.find((x) => x.id === id);
    if (!e) return;
    setTapped(true);
    setFromLink(false);
    setZonePick(null);
    setBring(null);
    setPicked(id);
    onOpenPlace(e);
  };
  const light = (id: string) => { own.done(); setFromLink(false); setZonePick(null); setBring(id); setPicked(id); };
  const openCard = (e: Entry) => {
    own.done();
    setTapped(true);
    setFromLink(false);
    setZonePick(null);
    setHovered(null);
    // With a mouse the first press opens it: its pin comes into view behind the card.
    setBring(e.id);
    setPicked(e.id);
    onOpenPlace(e);
  };
  const inRow = new Set(showing.map((e) => e.id));
  const row = (order ?? [['', places]] as PlaceGroups).map(([name, es]): PlaceGroups[number] => [name, es.filter((e) => inRow.has(e.id))]).filter(([, es]) => es.length);

  const own = useOwnPins({ block, mapId: map.id, ctx, on: !sample, onPlace: (card) => {
    const e = places.find((x) => x.ref?.card === card);
    if (!e) return false;
    // Opened from a pin, like the place's own: the map stays where it is.
    setTapped(true);
    setFromLink(false);
    setZonePick(null);
    onOpenPlace(e);
    return true;
  } });
  const tapZone = (id: string | null) => { own.done(); setZonePick(id); if (id) setPicked(null); };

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
      <button type="button" data-capture-hide onClick={() => setZonePick(null)} aria-label="Close" className="tap grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={15} aria-hidden="true" /></button>
    </div>
  ) : null;

  return (
    <div className="mt-1.5 sm:mt-4">
      {groups.length > 0 && (
        // The Profiles strip's scroller: arrows at whichever end has more, the wheel scrolls it, no bar.
        <ScrollRow role="group" label="Show on the map" className="-mx-1 mb-1 flex items-center gap-1.5 px-1 py-1 [contain:inline-size]">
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
      <div data-find-home className={FIND_HOME}>
      <MapCanvas cards src={src} pic={map} alt={`Map of ${map.name}`} pins={own.pins.length ? [...pins, ...own.pins] : pins} selected={own.placing ? null : hovered ?? own.picked ?? picked} tint={ctx.tint}
        onPin={own.placing ? undefined : (id) => { if (own.tap(id)) setZonePick(null); else { own.done(); tapPin(id); } }} focus={focus} overlay={own.banner ?? overlay} credit={map.credit}
        labels={map.labels} zones={zones} layers={layers} onLayers={setLayers} pickedZone={zonePick} bar={own.bar ?? zoneCard} {...own.canvas}
        onZone={zones.length || own.picked ? tapZone : undefined} />
      {/* Between the map and its cards: one line, so the two stay close. */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-1 text-xs [&_select]:h-9 [&_select]:py-0">
        <span className="inline-flex items-center gap-1 font-bold text-ink"><MapPin size={12} aria-hidden="true" /> {cleared} of {places.length} cleared</span>
        {picker && <span data-capture-hide className="contents">{picker}</span>}
      </div>
      <PlaceCards block={block} groups={row} color={`var(--${ctx.tint})`} lit={picked} hovered={hovered} onLight={light} onHover={setHovered}
        pinned={(e) => Boolean(spotOf(e))} cleared={(e) => ticks.has(clearKey(block, e))} onOpen={openCard} />
      </div>
      {own.under}
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted empty:hidden">
        {zones.length > 0 && <span>Point at an area on the map (or tap it) for its name.</span>}
        {!layersMeta.isDefault && (
          <ResetChip label={[layers.zones ? 'All zones shown' : '', ...(['pins', 'labels'] as const).filter((k) => !layers[k]).map((k) => `${k[0].toUpperCase()}${k.slice(1)} hidden`)].filter(Boolean).join(' · ')}
            onReset={layersMeta.reset} />
        )}
        {missing > 0 && (
          <SoonLink href={`/g/${ctx.gameId}/workshop?pins=${block.id}`} className="font-bold text-ink underline underline-offset-2">
            {missing} not on the map yet: place {missing === 1 ? 'it' : 'them'}
          </SoonLink>
        )}
      </p>
    </div>
  );
}
