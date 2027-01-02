'use client';

import { useCallback, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Sheet } from '@/components/HowItWorks';

/** What the front page's footer had, now that its conversations keep going (Build 92, docs/home.md, "What was at the bottom"): a few quiet links, under
 *  Most wanted among the posts, or under the games in a wide screen's left column. `makers`: who made each game (docs/games.md, "Who made it").
 *  `children`: one more link. */
export function HomeLinks({ makers, children }: { makers: string[]; children?: ReactNode }) {
  return (
    <nav aria-label="More of the village" className="home-links">
      <Link href="/talk" className="hover:underline">Village talk</Link>
      <Link href="/builders" className="hover:underline">Builders</Link>
      {children}
      <Link href="/concern" className="hover:underline">Report a concern</Link>
      <Credits makers={makers} />
    </nav>
  );
}

/** The small print. */
function Credits({ makers }: { makers: string[] }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="hover:underline">Credits</button>
      {open && (
        <Sheet label="Credits" onClose={close}>
          <h2 className="font-display text-2xl">Credits</h2>
          <p className="mt-2 text-muted">Made by players, for players. What villagers write is shared under CC BY-SA, with sources cited.</p>
          <p className="mt-3 text-sm text-muted">Reaction pictures: <a href="https://github.com/jdecked/twemoji" className="underline underline-offset-2 hover:text-ink">Twemoji</a>, CC BY 4.0.</p>
          <p className="mt-3 text-sm text-muted">{makers.length > 0 && <>{makers.join(' ')}{' '}</>}Village is an unofficial fan project, not affiliated with any game&apos;s makers or publishers.</p>
        </Sheet>
      )}
    </>
  );
}
