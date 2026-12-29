import Image from 'next/image';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { WORD_CLASS, WORD_PARTS } from '@/lib/wordmark';
import { AwayMark } from './AwayMark';
import { BackPill } from './BackPill';
import { ChatBubble } from './chat/ChatBubble';
import { PageLine, PageLineRoom, type PagePlace } from './PageLine';

// The Village logo: the Gem hive, six genre gems around a house, beside the "village"
// wordmark with the slice (brand rules in CLAUDE.md). Works in server and client components.

/** The logo, sized by its height: the approved files in public/brand, as they are (Matt, 2026-12-29). No genre icons under 40px,
 *  by design. Nothing here restyles them: no shadow, no filter. */
export function LogoMark({ height, className = '' }: { height: number; className?: string }) {
  return <Image src={height < 40 ? '/brand/gem-hive-small.svg' : '/brand/gem-hive.svg'} alt="" width={Math.round(height * 90 / 86.2)} height={height} className={`shrink-0 object-contain ${className}`} />;
}

/**
 * The word "village" in Rubik at its heaviest, with the same slice as the piece: one band through the middle of the
 * letters slides right (src/lib/wordmark.ts). It stays real text in the site's font, so it's sharp on every screen. The one
 * way to write the name as a logo: every place looks alike (Matt, 2026-12-29). Set the size and color with className.
 */
export function Wordmark({ className = '', glitch = false }: { className?: string; glitch?: boolean }) {
  // The loud version: yellow and violet copies just off the letters, like the glitch piece.
  const split = glitch ? { textShadow: '0.045em -0.02em 0 var(--signal), -0.045em 0.02em 0 #8b3dff' } : undefined;
  return (
    <span role="img" aria-label="Village" style={split} className={`${WORD_CLASS} ${className}`}>
      <span aria-hidden="true" className="invisible">village</span>
      {WORD_PARTS.map(({ box, word }, i) => <span key={i} aria-hidden="true" style={box}><span style={word}>village</span></span>)}
    </span>
  );
}

/**
 * The ink bar across the top of every screen: the logo (back to the village square) on
 * the left, then whatever the screen adds, and its actions on the right. `compact` hides
 * the wordmark on phones, where the screen's own name needs the room. The logo sits
 * whole inside the bar, level with the wordmark and its bubble (Matt, 2026-12-29). Under it, the line with the path
 * and the arrows back and forward (PageLine.tsx).
 */
export function TopBar({ children, actions, compact = false, wide = false, front = false, home = '/', at = {} }: { children?: ReactNode; actions?: ReactNode; compact?: boolean; /** As wide as a full-screen workspace (the Workshop). */ wide?: boolean;
  /** The front page (Build 37): no way "back". */ front?: boolean; /** Where the logo goes. */ home?: string;
  /** Where the page is, for the line under the bar. `null`: a forum, whose own line is there. `chats`: the Workshop. */ at?: (PagePlace & { chats?: boolean }) | null }) {
  return (
    <>
    <header className="top-bar sticky top-0 z-(--z-sticky) bg-ink text-white">
      <AwayMark />
      <div className={`mx-auto flex w-full ${wide ? "max-w-screen-2xl" : "max-w-6xl"} items-center gap-3 px-4 py-2.5 sm:px-6`}>
        <Link href={home} aria-label="Village square" className="flex shrink-0 items-center rounded-lg">
          {/* As big as fits inside the bar, so its icons read; the bar keeps its height. Smaller on the narrowest phones. */}
          <LogoMark height={56} className="-my-1.5 h-[56px] w-[58px] max-[359px]:h-[44px] max-[359px]:w-[46px]" />
          {/* A little low, so the word and the bubble above its "e" are together level with the logo. */}
          <span className={`top-bar-word relative top-1 ml-1.5 ${compact ? 'hidden sm:flex' : 'flex'}`}>
            <Wordmark className="text-[26px]" />
          </span>
        </Link>
        {/* Your chats, out of the "e" (Build 29): a button of its own beside the logo's link. */}
        <ChatBubble tight={compact} className={compact ? 'max-sm:-mx-3.5 sm:-ml-5' : '-ml-5'} />
        {/* "‹ Back to …" on Village-level pages reached from a game (hidden inside a game's app). */}
        {/* It reads the address, so it waits in its own boundary (CLAUDE.md: URL data inside <Suspense>). */}
        {!front && <Suspense fallback={null}><BackPill /></Suspense>}
        {children}
        <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>
      </div>
    </header>
    {/* It reads the address too. */}
    {at && <Suspense fallback={<PageLineRoom />}><PageLine {...at} front={front} wide={wide} /></Suspense>}
    </>
  );
}
