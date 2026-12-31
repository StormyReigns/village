import type { ReactNode } from 'react';
import Link from 'next/link';
import { LogoMark, Wordmark } from '@/components/Logo';
import type { Game } from '@/data/games';
import { makersOf } from '@/lib/made-by';

/** The front page's footer. `home`: where its logo goes; `children`: more links beside the forums'; `games`: who made each is said here
 *  (docs/games.md, "Who made it"). */
export function HomeFooter({ games, home = '/', children }: { games: Game[]; home?: string; children?: ReactNode }) {
  const makers = makersOf(games);
  return (
    <footer className="mt-16 border-t border-line bg-card">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link href={home} aria-label="Village square" className="flex items-center gap-1">
          <LogoMark height={36} className="h-9 w-10" />
          <Wordmark className="text-[22px] text-ink" />
        </Link>
        <nav aria-label="More of the village" className="flex flex-wrap gap-x-4 font-bold text-ink">
          <Link href="/forums" className="py-1.5 hover:underline">Forums</Link>
          <Link href="/talk" className="py-1.5 hover:underline">Village talk</Link>
          {children}
          <Link href="/concern" className="py-1.5 hover:underline">Report a concern</Link>
        </nav>
        <p className="max-w-xl sm:text-right">
          Made by players, for players. What villagers write is shared under CC BY-SA, with sources cited.
          Reaction pictures: <a href="https://github.com/jdecked/twemoji" className="underline underline-offset-2 hover:text-ink">Twemoji</a>, CC BY 4.0.
          {' '}{makers.length > 0 && <>{makers.join(' ')}{' '}</>}
          Village is an unofficial fan project, not affiliated with any game&apos;s makers or publishers.
        </p>
      </div>
    </footer>
  );
}
