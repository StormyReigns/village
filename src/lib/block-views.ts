// The views a Block can show itself in, and the one its Builders chose to open it with (Set up's "Default view",
// Build 53, 20270106000000_setup_defaults.sql). A view is a view setting: every visit starts from the default, and a
// player's own pick holds while they stay on the page (useViewSetting). Unset, each Block picks as it always has.

import type { Block } from '../data/pages/types.ts';
import { allStatDefs } from './fields.ts';

export interface BlockViewChoice { id: string; label: string }

/** A Block's views, in the order its own buttons show them. Empty: it only has one. A Checklist's list or board, and how
 *  each category of Items shows, have choices of their own in Set up. */
export function viewsOf(block: Pick<Block, 'type' | 'fields' | 'stats'>): BlockViewChoice[] {
  const numbers = allStatDefs(block).length > 0;
  switch (block.type) {
    case 'characters': return [{ id: 'profiles', label: 'Profiles' }, { id: 'grid', label: 'Grid' }, { id: 'list', label: 'List' }];
    case 'classes': return [{ id: 'ladder', label: 'Ladder' }, { id: 'list', label: 'List' }, ...(numbers ? [{ id: 'compare', label: 'Compare' }] : [])];
    case 'items': return numbers ? [{ id: 'list', label: 'List' }, { id: 'table', label: 'Table' }] : [];
    default: return [];
  }
}

/** The view its Builders chose, if the Block (still) has it: a table goes with its numbers. */
export const defaultViewOf = (block: Pick<Block, 'type' | 'fields' | 'stats' | 'defaultView'>) =>
  viewsOf(block).find((v) => v.id === block.defaultView)?.id;
