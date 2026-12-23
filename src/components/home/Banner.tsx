import Link from 'next/link';
import type { ReactNode } from 'react';
import { Hammer } from 'lucide-react';
import { MarketDayButton } from '@/components/HowItWorks';
import { AccountButton } from '@/components/AccountButton';
import { LogoMark, Wordmark } from '@/components/Logo';
import { ChatBubble } from '@/components/chat/ChatBubble';
import { StickyBar } from './StickyBar';
import { paceVars } from '@/lib/banner-pace';

// The front page's header (Build 19, docs/home.md; replaces the hill picture): a short banner that says in a glance
// what Village is. Players find their game on the left; on the right, the builders' side in the ghost look, where a
// waiting ghost crosses the line and becomes an entry in the app. One action a side: "Find your game" and "Start
// building". On a computer the two sides meet on a diagonal (the line's place is in globals.css, "Home banner"); on a
// phone the players' part comes first, with the search the first thing a thumb reaches, and the builders' strip under it.
// No made-up art: the cards are real entries, and the video slot is a still of real Blocks until its video exists.
// On a computer the builders' side keeps a band at the top for the account pill, so it never covers a card or a button
// (Build 21). The animation's timings come from src/lib/banner-pace.ts, as CSS variables set here.

export function HomeBanner({ search, stage, video }: {
  /** "Find your game": the search, with its chips. */
  search: ReactNode;
  /** The ghost becoming an entry (BannerStage). */
  stage: ReactNode;
  /** The video card; computers only. */
  video: ReactNode;
}) {
  return (
    <>
    {/* The top line stays as the page scrolls, like the bar everywhere else (Build 29): clear over the banner, then a
        panel of its own. The banner starts under it (`-mt`), leaving it room. */}
    <StickyBar>
      <Link href="/" aria-label="Village square" className="flex w-fit shrink-0 items-center gap-1.5">
        <LogoMark height={44} className="h-[44px] w-[49px]" />
        <Wordmark slice={false} className="text-[30px] text-ink" />
      </Link>
      <ChatBubble className="-ml-2" />
      <div data-banner-pill className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-ink p-1">
        <MarketDayButton className="hidden text-signal sm:inline-flex" />
        <AccountButton quiet dark />
      </div>
    </StickyBar>
    <header className="-mt-[58px] home-banner relative z-(--z-sticky) bg-card" style={paceVars()}>
      {/* The builders' side behind everything, cut on the diagonal on a computer, with a violet dashed seam. */}
      <div aria-hidden="true" className="banner-builders-bg banner-hatch hidden lg:block" />
      <div aria-hidden="true" className="banner-seam hidden lg:block" />

      <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6 lg:h-[232px]">
        {/* The players' side. */}
        <div className="banner-players flex gap-6 pb-4 pt-[58px] lg:pb-0">
          <div className="min-w-0 flex-1">
            <h1 className="text-pretty text-base leading-snug text-ink">
              <span className="sr-only">Village: </span>Game companion apps, built by the players
            </h1>
            <div className="mt-2.5">{search}</div>
          </div>
          <div className="hidden w-[184px] shrink-0 self-center xl:block">{video}</div>
        </div>

        {/* The builders' side: a strip under the players' part on a phone (its hatching fades away behind the finished
            card), the right of the diagonal on a computer. */}
        <section aria-labelledby="banner-builders" className="banner-builders -mx-4 border-t-[1.5px] border-dashed border-[#8b3dff]/50 px-4 pb-4 pt-3 sm:-mx-6 sm:px-6 lg:border-0 lg:bg-none">
          <div className="flex items-center gap-3">
            <h2 id="banner-builders" className="min-w-0 flex-1 text-xs font-bold uppercase tracking-wide banner-violet">
              Built by players
            </h2>
            <a href="#help-build" className="btn-primary banner-start inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold">
              <Hammer size={15} aria-hidden="true" /> Start building
            </a>
          </div>
          <div className="mt-2.5 lg:mt-0">{stage}</div>
        </section>
      </div>
    </header>
    </>
  );
}
