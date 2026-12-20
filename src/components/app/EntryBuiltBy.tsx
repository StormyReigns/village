'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import { Tip } from '@/components/Tip';
import { useGameCredits } from '@/components/BuilderName';
import { entryCreditParts, unpackEntry } from '@/lib/live-credit';
import type { Credit } from '@/lib/just-built';

/** A name that opens their profile (where the back pill brings the player back here). */
function Name({ p }: { p: Credit }) {
  return p.username
    ? <Link href={`/u/${p.username}`} className="font-bold hover:underline">{p.name}</Link>
    : <span className="font-bold">{p.name}</span>;
}

/** "Sam and Kai", or "Sam and 2 others" with the others named in a tooltip. */
function Fixers({ fixed, others }: { fixed: Credit[]; others: Credit[] }) {
  return (
    <>
      {fixed.map((p, i) => (
        <Fragment key={p.id ?? p.name}>
          {i > 0 && (i === fixed.length - 1 && !others.length ? ' and ' : ', ')}
          <Name p={p} />
        </Fragment>
      ))}
      {others.length > 0 && (
        <>
          {' and '}
          <Tip explain bare text={others.map((p) => p.name).join(', ')}>
            <button type="button" className="font-bold underline decoration-dotted underline-offset-2">
              {others.length} {others.length === 1 ? 'other' : 'others'}
            </button>
          </Tip>
        </>
      )}
    </>
  );
}

/**
 * Who built an entry, in one quiet line (docs/rewards.md, "Credit from what's live"): "Added by Alex · fixed by Sam and
 * 2 others". Added by: whoever's Draft made the entry. Fixed by: whose fixes still show in the live version, latest
 * first. Nothing at all for an entry with no builder data (starter content nobody has fixed). Left out of Copy as image
 * pictures, whose footer credits builders in words.
 */
export function EntryBuiltBy({ gameId, cardId, className = 'mt-2' }: { gameId: string; cardId?: string; className?: string }) {
  const credits = useGameCredits(gameId);
  const e = unpackEntry(credits?.entries, cardId);
  const parts = e && entryCreditParts(e.added, e.fixed);
  if (!parts) return null;
  return (
    <p data-capture-hide data-entry-credit className={`text-xs text-muted ${className}`}>
      {parts.added && <>Added by <Name p={parts.added} /></>}
      {parts.added && parts.fixed.length > 0 && ' · '}
      {parts.fixed.length > 0 && <>{parts.added ? 'fixed' : 'Fixed'} by <Fixers fixed={parts.fixed} others={parts.others} /></>}
    </p>
  );
}
