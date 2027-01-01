'use client';

import type { Block, Entry } from '@/data/pages';
import { useGameSymbols } from '@/components/GameSymbol';
import { Diff } from '@/components/app/Diff';
import { changesBetween, type RouteName } from '@/lib/changes';
import { needsBase } from '@/lib/ghost';
import { useMergePlan } from '../useMergePlan';
import type { LiveDraft } from '../useWorkshop';

/** Enough to check an update by; the rest is on the card. */
const SOME = 4;

/** The words a waiting update changes, in a chat, drawn as on the card (Build 86). Loaded only when a chat has one, like DraftChanges.
 *  `short`: run together, for the forum list's two lines, with `none` where there's nothing to show. */
export default function WaitingWords({ draft, entry, block, routes, short = false, none = null }: { draft: LiveDraft; entry?: Entry; block: Block; routes: RouteName[]; short?: boolean; none?: React.ReactNode }) {
  const symbols = useGameSymbols();
  const merge = useMergePlan(draft, entry);
  // Written on an older version that isn't read yet: nothing, rather than newer edits shown as undone.
  if (draft.cardId && (!entry || (needsBase(draft, entry) && !merge))) return none;
  // A new entry's name is the chat's own.
  const changes = changesBetween(entry, merge?.merged ?? draft.content, block, routes, symbols)
    .filter((c) => entry || (c.key !== 'name' && c.key !== 'routes'));
  if (!changes.length) return none;
  if (short) return <span data-waiting-words>{changes.slice(0, SOME).map((c, i) => <span key={i}>{i > 0 && ' · '}<b>{c.label}: </b><Diff cut before={c.before} after={c.after} /></span>)}</span>;
  return (
    <ul data-waiting-words className="grid gap-1.5 text-sm leading-relaxed">
      {changes.slice(0, SOME).map((c, i) => <li key={i} className="min-w-0 break-words"><b>{c.label}: </b><Diff cut before={c.before} after={c.after} /></li>)}
      {changes.length > SOME && <li className="text-muted">and {changes.length - SOME} more</li>}
    </ul>
  );
}
