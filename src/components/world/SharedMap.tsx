'use client';

import { useMemo } from 'react';
import type { Page, Tint } from '@/data/pages';
import { PeekProvider } from '@/components/app/Peek';
import { useGame } from '@/components/GamesProvider';
import { usePlayerPrefs } from '@/components/usePlayerPrefs';
import type { MapThing, MyPin } from '@/lib/my-map';
import { EDIT_LAYERS, MapCanvas } from './MapCanvas';
import { canvasBase, useOpenThing, type Under } from './MyMap';
import { mapSrc } from './PictureMap';
import { canvasPins } from './pins';

/** One of the maps someone's pins are on: `over`, the community's as it is; otherwise their own grid, with maybe a faint picture. */
export interface PinnedMap { pins: MyPin[]; under?: Under; over?: boolean }

/** Someone else's pins, to look at: a tap on one opens the entry's card, and nothing moves. Spoilers stay covered unless the
 *  visitor has them showing in this game. */
export function SharedMapView({ gameId, maker, tint, maps, things }: { gameId: string; maker: string; tint: Tint; maps: PinnedMap[]; things: MapThing[] }) {
  const [prefs] = usePlayerPrefs(gameId);
  const game = useGame(gameId);
  // The card opens over this page as over any of the game's; there's no Page here for it to look in first.
  const stand = useMemo<Page>(() => ({ id: '', title: 'My map', short: 'Map', icon: 'MapPin', tint, blurb: '', blocks: [] }), [tint]);
  const all = useMemo(() => new Map(things.map((t) => [t.key, t])), [things]);
  const routes = useMemo(() => game?.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [], [game]);
  const any = maps.some((m) => m.pins.length);
  return (
    <PeekProvider gameId={gameId} page={stand} route={prefs.route} routes={routes} spoilers={prefs.spoilers}>
      <div className="mt-3 grid gap-4" data-shared-map>
        {maps.map((m) => (
          <div key={m.over ? `${m.under!.block} ${m.under!.id ?? ''}` : ''}>
            {maps.length > 1 && <h2 className="mb-1.5 font-display text-lg leading-tight">{m.over ? m.under!.title : 'Their own world'}</h2>}
            <OneMap map={m} things={all} maker={maker} tint={tint} spoilers={prefs.spoilers} />
          </div>
        ))}
      </div>
      <p className="mt-1.5 px-1 text-xs text-muted">{any ? 'Tap a pin to see what it is.' : 'Nothing on this map yet.'} Only {maker} can change it.</p>
    </PeekProvider>
  );
}

function OneMap({ map: { pins, under, over }, things, maker, tint, spoilers }: { map: PinnedMap; things: Map<string, MapThing>; maker: string; tint: Tint; spoilers: boolean }) {
  const drawn = useMemo(() => canvasPins(pins, things, over ? undefined : under, (t) => Boolean(t.spoiler) && !spoilers), [pins, things, under, over, spoilers]);
  const base = useMemo(() => (over && under ? { src: mapSrc(under.map), pic: { ...under.map, pinStyle: undefined }, credit: under.map.credit, labels: under.map.labels } : canvasBase(under)), [under, over]);
  const open = useOpenThing();
  return (
    <MapCanvas {...base} alt={`${maker}’s map`} pins={drawn} tint={tint} layers={EDIT_LAYERS}
      onPin={(id) => { const t = things.get(pins.find((p) => p.id === id)?.thing ?? ''); if (t) open(t); }} />
  );
}
