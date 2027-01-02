'use client';

import type { ReactNode } from 'react';
import { ThingIcon } from '@/components/forum/LinkCards';
import { useThing, type Thing, type ThingRef } from '@/components/forum/linked';

/** The top of an entry's own chat on the front page (Build 93): its picture, its name, and what was asked or said with the poll or picture under it.
 *  `known`: the entry, when it came along (null: gone). The picture's place is held while it's looked up. */
export function EntryHead({ at, known, title, say }: { at: ThingRef; known?: Thing | null; title: ReactNode; say: string }) {
  const looked = useThing(known === undefined ? at : null), t = known === undefined ? looked.data : known;
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-11 shrink-0 place-items-center">
        {known === undefined && looked.state === 'loading' ? <span className="shimmer size-11 rounded-xl" /> : <ThingIcon block={t?.block} page={t?.page} content={t?.entry} />}
      </span>
      <div className="min-w-0 flex-1">
        {title}
        <p className="mt-0.5 line-clamp-2 break-words text-sm leading-snug text-muted">{say}</p>
      </div>
    </div>
  );
}
