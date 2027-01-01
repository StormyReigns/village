'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';
import type { PinSpot } from '@/data/pages';
import { cleanPin, FIRST_MAP, type NamedMap } from '@/lib/world-map';
import { MapCanvas } from './MapCanvas';
import { MapNames } from './MapNames';
import { mapSrc } from './PictureMap';

/** "Where on the map", in a place's form (docs/blocks/world.md): tap the map to put its pin
 *  there. The pin goes in with the rest of the Draft. With several maps, their names choose the one to tap. */
export function MapSpotInput({ maps, value, name, mark, tint, onChange }: {
  /** The Block's maps (mapsOf): at least one. */
  maps: NamedMap[]; value?: PinSpot; name: string; mark?: React.ReactNode; tint: string;
  onChange: (spot: PinSpot | undefined) => void;
}) {
  const pin = cleanPin(value);
  const [chosen, setChosen] = useState<string | null>(null);
  const map = maps.find((m) => m.id === (chosen ?? pin?.map ?? FIRST_MAP)) ?? maps[0];
  const spot = pin && (pin.map ?? FIRST_MAP) === map.id ? pin : undefined, other = pin && !spot ? maps.find((m) => m.id === (pin.map ?? FIRST_MAP)) : undefined;
  return (
    <div role="group" aria-labelledby="map-spot-label" className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span id="map-spot-label" className="flex items-center gap-1 text-sm font-bold"><MapPin size={14} aria-hidden="true" /> Where on the map <span className="font-normal text-muted">(tap where it is)</span></span>
        {pin && <button type="button" onClick={() => onChange(undefined)} className="text-xs font-bold text-muted underline underline-offset-2 hover:text-ink">Take it off the map</button>}
      </div>
      <MapNames maps={maps} at={map.id} onPick={setChosen} />
      {other && <p className="text-xs text-muted">It&apos;s on {other.name} now. Tap here to move it to {map.name}.</p>}
      <MapCanvas key={map.id} src={mapSrc(map)} pic={map} labels={map.labels} zones={map.zones} alt={maps.length > 1 ? `${map.name}: tap to place the pin` : 'Map: tap to place the pin'} tint={tint} frameClass="h-64"
        pins={spot ? [{ id: 'here', x: spot.x, y: spot.y, name: name || 'This place', mark, done: true, ring: true }] : []}
        onSpot={(s) => onChange({ x: s.x, y: s.y, ...(map.id ? { map: map.id } : {}) })} focus={spot ? { x: spot.x, y: spot.y, key: 'here' } : null} credit={map.credit} />
    </div>
  );
}
