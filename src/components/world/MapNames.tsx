import { ScrollRow } from '@/components/ScrollRow';
import type { NamedMap } from '@/lib/world-map';

/** The names of a Block's maps, to switch between them (docs/blocks/world.md, "Several maps"). Nothing while there's only one. */
export function MapNames({ maps, at, onPick, children }: {
  maps: Pick<NamedMap, 'id' | 'name'>[]; at: string; onPick: (id: string) => void;
  /** After the names: the Workshop's "New map". */
  children?: React.ReactNode;
}) {
  if (maps.length < 2 && !children) return null;
  return (
    <ScrollRow role="group" label="Maps" chips={maps.length} className="-mx-1 flex items-center gap-4 px-1 [contain:inline-size]">
      {maps.map((m) => (
        <button key={m.id || '-'} type="button" data-map-name={m.id} aria-pressed={m.id === at} onClick={() => onPick(m.id)}
          className={'max-w-60 shrink-0 truncate border-b-[3px] px-0.5 py-2 font-bold ' + (m.id === at ? 'border-signal text-ink' : 'border-transparent text-muted hover:text-ink')}>{m.name}</button>
      ))}
      {children}
    </ScrollRow>
  );
}
