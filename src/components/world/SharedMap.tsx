'use client';

import { useMemo } from 'react';
import type { Page, Tint } from '@/data/pages';
import { PeekProvider } from '@/components/app/Peek';
import { useGame } from '@/components/GamesProvider';
import { usePlayerPrefs } from '@/components/usePlayerPrefs';
import type { MapThing, MyPin } from '@/lib/my-map';
import { EDIT_LAYERS, MapCanvas } from './MapCanvas';
import { canvasBase, canvasPins, useOpenThing, type Under } from './MyMap';

/** Someone else's map, to look at: a tap on a pin opens the entry's card, and nothing moves. Spoilers stay covered unless the
 *  visitor has them showing in this game. */
export function SharedMapView({ gameId, maker, tint, pins, things, under }: { gameId: string; maker: string; tint: Tint; pins: MyPin[]; things: MapThing[]; under?: Under }) {
  const [prefs] = usePlayerPrefs(gameId);
  const game = useGame(gameId);
  // The card opens over this page as over any of the game's; there's no Page here for it to look in first.
  const stand = useMemo<Page>(() => ({ id: '', title: 'My map', short: 'Map', icon: 'MapPin', tint, blurb: '', blocks: [] }), [tint]);
  const all = useMemo(() => new Map(things.map((t) => [t.key, t])), [things]);
  const drawn = useMemo(() => canvasPins(pins, all, under, (t) => Boolean(t.spoiler) && !prefs.spoilers), [pins, all, under, prefs.spoilers]);
  const base = useMemo(() => canvasBase(under), [under]);
  const open = useOpenThing();
  const routes = useMemo(() => game?.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [], [game]);
  return (
    <PeekProvider gameId={gameId} page={stand} route={prefs.route} routes={routes} spoilers={prefs.spoilers}>
      <div className="mt-3" data-shared-map>
        <MapCanvas {...base} alt={`${maker}’s map`} pins={drawn} names tint={tint} layers={EDIT_LAYERS}
          onPin={(id) => { const t = all.get(pins.find((p) => p.id === id)?.thing ?? ''); if (t) open(t); }} />
        <p className="mt-1.5 px-1 text-xs text-muted">{pins.length ? 'Tap a pin to see what it is.' : 'Nothing on this map yet.'} Only {maker} can change it.</p>
      </div>
    </PeekProvider>
  );
}
