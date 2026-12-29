import type { ReactNode } from 'react';
import Link from 'next/link';
import { LogoMark, Wordmark } from '@/components/Logo';

/** The front page's footer. `home`: where its logo goes; `children`: more links beside the forums'. */
export function HomeFooter({ home = '/', children }: { home?: string; children?: ReactNode }) {
  return (
    <footer className="mt-16 border-t border-line bg-card">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link href={home} aria-label="Village square" className="flex items-center gap-1">
          <LogoMark height={36} className="h-9 w-10" />
          <Wordmark slice={false} className="text-[22px] text-ink" />
        </Link>
        <nav aria-label="More of the village" className="flex flex-wrap gap-x-4 font-bold text-ink">
          <Link href="/forum" className="py-1.5 hover:underline">Forum</Link>
          <Link href="/talk" className="py-1.5 hover:underline">Village talk</Link>
          {children}
          <Link href="/concern" className="py-1.5 hover:underline">Report a concern</Link>
        </nav>
        <p className="max-w-xl sm:text-right">
          Made by players, for players. What villagers write is shared under CC BY-SA, with sources cited.
          Reaction pictures: <a href="https://github.com/jdecked/twemoji" className="underline underline-offset-2 hover:text-ink">Twemoji</a>, CC BY 4.0.
          Unofficial fan project, not affiliated with Nintendo, Intelligent Systems, or any game publisher.
        </p>
      </div>
    </footer>
  );
}
