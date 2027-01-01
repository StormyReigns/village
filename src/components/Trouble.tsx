'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { RotateCw } from 'lucide-react';
import { useGame } from '@/components/GamesProvider';
import { Piece } from '@/components/Piece';
import { tellOops } from '@/lib/oops-browser';

/** Where "Try again" was last pressed: pressed twice in one place, the whole page is loaded anew. */
let tried = '';

/**
 * What stands in a page's place when it couldn't be shown (the `error.tsx` files in src/app). The header and navigation around it
 * stay, in the game's skin. It never says what went wrong: that goes to the console, and to the team (docs/errors.md).
 */
export function Trouble({ error, retry }: { error: unknown; retry: () => void }) {
  const { game } = useParams<{ game?: string }>();
  const at = usePathname(), name = useGame(game)?.shortTitle;
  useEffect(() => { console.error("This page couldn't be shown:", error); tellOops(error); }, [error]);
  const again = () => {
    // Trying again asks the server anew. Code that's gone since a deploy only comes back with the page itself.
    if (tried === at || (error instanceof Error && error.name === 'ChunkLoadError')) { location.reload(); return; }
    tried = at;
    retry();
  };
  // Its own page is no way out of itself.
  const home = game && at !== `/g/${game}` ? { href: `/g/${game}`, words: `Back to ${name ?? 'the game'}` } : { href: '/', words: 'Back to the village square' };
  return (
    <div role="alert" data-trouble className="mx-auto grid w-full max-w-md justify-items-center px-4 py-12">
      <div className="surface grid w-full justify-items-center gap-3 rounded-2xl p-8 text-center">
        <Piece size={88} outline><RotateCw size={22} strokeWidth={2.4} aria-hidden="true" /></Piece>
        <h1 className="font-display text-3xl">That didn&apos;t load</h1>
        <p className="text-muted">Something went wrong on the way here. It&apos;s often over in a moment.</p>
        <button type="button" onClick={again} className="btn-primary mt-2 rounded-full px-5 py-2.5 font-bold">Try again</button>
        <Link href={home.href} className="rounded-full px-3 py-2 text-sm font-bold underline underline-offset-4">{home.words}</Link>
      </div>
    </div>
  );
}
