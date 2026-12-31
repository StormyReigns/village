'use client';

import { useMemo, type CSSProperties } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppNav } from '@/components/app/AppNav';
import { PageView } from '@/components/app/PageView';
import { TopBar } from '@/components/Logo';
import { PIXEL_MASKS } from '@/components/Piece';
import { isSkin } from '@/lib/skins';
import { samplePage } from './sample';

export function LongListSample() {
  const at = useSearchParams();
  const n = Math.min(1000, Math.max(1, Number(at.get('n')) || 394)), two = at.has('two'), bare = at.has('bare'), view = at.get('view') ?? undefined, skin = at.get('skin');
  const page = useMemo(() => samplePage({ n, two, view, bare }), [n, two, view, bare]);
  // The same frame as the app's own (src/app/g/[game]/(app)/layout.tsx), so what fits a screen here is what fits there.
  return (
    <div data-skin={isSkin(skin) ? skin : 'clean'} style={PIXEL_MASKS as CSSProperties} className="thin-scroll flex flex-1 flex-col">
      <TopBar tabs />
      <div className="mx-auto w-full max-w-6xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-x-8 lg:pb-16 lg:pt-6">
        <AppNav game={{ id: 'lab', shortTitle: 'Long list', routes: [] }} pages={[{ id: page.id, title: page.title, short: page.short, icon: page.icon, tint: page.tint, count: n, blocks: [], byRoute: false }]} />
        <main className="min-w-0 lg:col-start-2"><PageView game={{ id: 'lab', shortTitle: 'Long list', title: 'Long list', routes: [] }} page={page} /></main>
      </div>
    </div>
  );
}
