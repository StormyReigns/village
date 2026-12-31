import type { Block, EntryContent } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { EntryPiece } from '@/components/EntryPiece';
import { colorFor, initials } from './entries';
import { symbolFor } from './symbols';

// On its own, not in EntryPanel.tsx: the chat shows entries' pieces, and must not bring the whole entry card with them
// (docs/forums.md, "Fast to open").

/**
 * An entry's picture, whole on a pale tile, or its piece with a symbol or initials (EntryPiece). In a Page it takes
 * the Page's `color`; elsewhere (Workshop, search) a steady color from its type.
 */
export function EntryIcon({ entry, block, size = 'md', color }: {
  entry: EntryContent; block: Pick<Block, 'title' | 'icon'> & Partial<Pick<Block, 'symbols' | 'filters'>>; size?: 'sm' | 'md' | 'lg'; color?: string;
}) {
  const px = size === 'lg' ? 136 : size === 'sm' ? 46 : 64;
  const symbol = symbolFor(entry, block);
  return (
    <EntryPiece size={px} color={color ?? colorFor(Object.values(entry.categories)[0] ?? block.title)} image={entry.icon} frame={entry.iconFrame}>
      {entry.icon ? null : symbol ? <BlockIcon name={symbol} size={Math.round(px * 0.2)} strokeWidth={2.4} />
        : initials(entry.name) || <BlockIcon name={block.icon} size={Math.round(px * 0.2)} />}
    </EntryPiece>
  );
}
