import { BlockIcon } from '@/components/Icon';
import type { Block } from '@/data/pages';
import { kindOf } from '@/lib/block-types';

/** What kind of Block it is, in Add Block's own word and symbol (docs/workshop.md, "A Block's kind"). Builder tools only, never the app. */
export function BlockKind({ block, color, plain }: {
  block: Pick<Block, 'type' | 'look' | 'planSetup'>;
  /** Its Page's color, for the symbol. */
  color?: string;
  /** Under an editor's title: no pill, so the bar stays slim. */
  plain?: boolean;
}) {
  const kind = kindOf(block);
  return (
    <span data-block-kind className={'inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-bold ' + (plain ? 'text-muted' : 'rounded-full bg-card-2 px-2 py-0.5 ring-1 ring-line')}>
      <BlockIcon name={kind.icon} size={13} className="shrink-0" style={color ? { color } : undefined} aria-hidden="true" /> {kind.name}
    </span>
  );
}
