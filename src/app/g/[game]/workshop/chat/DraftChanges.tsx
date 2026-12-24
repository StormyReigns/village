'use client';

import { useGameSymbols } from '@/components/GameSymbol';
import { changesBetween } from '@/lib/changes';
import { ChangeList } from '../ChangeList';

type Args = Parameters<typeof changesBetween>;

/** What a published Draft changed. Loaded only when a chat shows one (Chat.tsx, DraftNote): reading a Draft takes every
 *  Block's rules, which a forum chat has no use for. */
export default function DraftChanges({ before, after, block, routes }: { before: Args[0]; after: Args[1]; block: Args[2]; routes: Args[3] }) {
  // The game's symbols, so a Draft's symbols read as names (docs/blocks/items.md).
  const changes = changesBetween(before, after, block, routes, useGameSymbols());
  return changes.length > 0 ? <ChangeList changes={changes} /> : null;
}
