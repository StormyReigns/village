'use client';

import { useMemo } from 'react';
import type { Page, Tint } from '@/data/pages';
import { symbolFor } from '@/components/app/symbols';
import { sourceOf } from '@/lib/player-sheets';
import { SAMPLE_CREW, SAMPLE_SHEET } from '@/lib/sample-game';
import { SheetGrid, useLaidOut } from './SheetGrid';

const nothing = () => {};

/** A filled-in sheet of the made-up game's crew, for the Workshop's preview of a Sheets Block (docs/blocks/planner.md, "Sheets"). */
export function SampleSheet({ tint }: { tint: Tint }) {
  const src = useMemo(() => {
    const page: Page = { id: 'sample-page', title: 'Crew', short: 'Crew', icon: 'Users', tint, blurb: '', blocks: [SAMPLE_CREW] };
    return sourceOf(page, SAMPLE_CREW, (e) => symbolFor(e, SAMPLE_CREW));
  }, [tint]);
  const laid = useLaidOut(SAMPLE_SHEET, src);
  return <div className="mt-3"><SheetGrid laid={laid} src={src} sort={SAMPLE_SHEET.sort} look={{ open: nothing, shares: nothing }} onSort={nothing} /></div>;
}
