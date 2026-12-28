import type { Block } from '../data/pages/types.ts';

/**
 * A Block's symbols by tag value (docs/blocks/items.md): what it came with, and on Items the ones builders picked for a
 * tag's choices in Set up ("Worn on": Head, a crown), which win.
 */
export function tagSymbols(block: Pick<Block, 'type' | 'symbols' | 'fields'>): Record<string, string> | undefined {
  if (block.type !== 'items') return block.symbols;
  const picked = (block.fields ?? []).filter((f) => f.kind === 'tag' && !f.off && !f.many)
    .flatMap((f) => (f.choices ?? []).filter((c) => c.symbol && c.name.trim()).map((c) => [c.name.trim(), c.symbol!] as const));
  return picked.length ? { ...block.symbols, ...Object.fromEntries(picked) } : block.symbols;
}
