import type { ReactNode } from 'react';
import Link from 'next/link';
import { LogoMark, Wordmark } from '@/components/Logo';
import type { Game } from '@/data/games';
import { makersOf } from '@/lib/made-by';

/** The front page's footer. `children`: more links beside the forums'; `games`: who made each is said here
 *  (docs/games.md, "Who made it"). */
export function HomeFooter({ games, children }: { games: Game[]; children?: ReactNode }) {
  const makers = makersOf(games);
  return (
    <footer className="mt-16 border-t border-line bg-card">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <Link href="/" aria-label="Village square" className="flex shrink-0 items-center gap-1">
          <LogoMark height={36} className="h-9 w-auto" />
          <Wordmark className="text-[22px] text-ink" />
        </Link>
        <nav aria-label="More of the village" className="flex flex-wrap gap-x-4 font-bold text-ink lg:shrink-0">
          <Link href="/forums" className="py-1.5 hover:underline">Forums</Link>
          <Link href="/talk" className="py-1.5 hover:underline">Village talk</Link>
          <Link href="/builders" className="py-1.5 hover:underline">Builders</Link>
          {children}
          <Link href="/concern" className="py-1.5 hover:underline">Report a concern</Link>
        </nav>
        <p className="max-w-xl lg:text-right">
          Made by players, for players. What villagers write is shared under CC BY-SA, with sources cited.
          Reaction pictures: <a href="https://github.com/jdecked/twemoji" className="underline underline-offset-2 hover:text-ink">Twemoji</a>, CC BY 4.0.
          {' '}{makers.length > 0 && <>{makers.join(' ')}{' '}</>}
          Village is an unofficial fan project, not affiliated with any game&apos;s makers or publishers.
        </p>
      </div>
    </footer>
  );
}
