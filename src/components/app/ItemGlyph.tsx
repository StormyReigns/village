import type { ItemKind } from '@/lib/item-kinds';

/**
 * The Village's own generic item glyphs (Build 5, 2026-12-19), for an item with no picture and no type symbol: a sword,
 * a shield, a flask, a key, a hammer, a chunk of ore and a pouch. Drawn here from scratch, as round-capped lines like
 * the rest of the app's symbols, in the current text color, so each skin and Page tints them. Never a game's icons.
 */
const PATHS: Record<ItemKind, string[]> = {
  weapon: ['M19.5 3.5V7L10 16.5 7.5 14 17 4.5Z', 'M5.5 12.5l6 6', 'M4 20l3.2-3.2'],
  armor: ['M12 3.2 5.5 5.8v5.4c0 4.3 2.8 7.6 6.5 9.6 3.7-2 6.5-5.3 6.5-9.6V5.8Z', 'M12 3.2v17.6', 'M5.8 10.5h12.4'],
  potion: ['M9.5 3h5', 'M10.5 3v5.2L5.6 16.6A2.6 2.6 0 0 0 7.9 20.5h8.2a2.6 2.6 0 0 0 2.3-3.9L13.5 8.2V3', 'M7.7 14.5h8.6'],
  key: ['M10.6 13.4a4.1 4.1 0 1 1-1-1', 'M9.6 12.4 19.5 2.5', 'M16 6l2.6 2.6', 'M18.2 3.8l2.2 2.2'],
  tool: ['M13.2 4.6 15.8 2l6 6-2.6 2.6Z', 'M15 7.4 4.3 18.1a1.5 1.5 0 0 0 2.1 2.1L17.1 9.5'],
  material: ['M8 4.5h8l4 5.5-8 10-8-10Z', 'M4 10h16', 'M10 4.5 8.5 10l3.5 10 3.5-10L14 4.5'],
  other: ['M9 7.2 7.2 4h9.6L15 7.2', 'M8.5 7.2h7c2.8 1.5 4.5 4.3 4.5 7.6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5c0-3.3 1.7-6.1 4.5-7.6Z', 'M10 13.5h4'],
};

export function ItemGlyph({ kind, size = 18, label }: { kind: ItemKind; size?: number; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {PATHS[kind].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
