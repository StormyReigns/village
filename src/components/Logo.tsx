import Image from 'next/image';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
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
 * The word "village" in Rubik at its heaviest, with the same slice as the piece: one band
 * through the middle of the letters slides right. Drawn as three clipped copies of the
 * word, so it stays real text in the site's font. Set the size and color with className.
 * `slice={false}` draws the word whole: every header and the front page use it, where the band read as a line crossing the
 * name out (Matt, 2026-12-12 and 12-29).
 */
export function Wordmark({ className = '', glitch = false, slice = true }: { className?: string; glitch?: boolean; slice?: boolean }) {
  // The band sits across the middle of the lowercase letters (Rubik, line height 1). Its edges and its step are whole pixels:
  // between two, they blurred on an ordinary screen (2026-12-29).
  const copy = 'absolute inset-0', from = 'round(0.52em, 1px)', to = 'round(0.64em, 1px)';
  // The loud version: yellow and violet copies just off the letters, like the glitch piece.
  const split = glitch ? { textShadow: '0.045em -0.02em 0 var(--signal), -0.045em 0.02em 0 #8b3dff' } : undefined;
  if (!slice) {
    return <span role="img" aria-label="Village" style={split} className={`inline-block font-extrabold leading-none tracking-[-0.03em] ${className}`}><span aria-hidden="true">village</span></span>;
  }
  return (
    <span role="img" aria-label="Village" style={split} className={`relative inline-block font-extrabold leading-none tracking-[-0.03em] ${className}`}>
      <span aria-hidden="true" className="invisible">village</span>
      <span aria-hidden="true" className={copy} style={{ clipPath: `inset(-0.3em -0.3em calc(1em - ${from}) -0.3em)` }}>village</span>
      <span aria-hidden="true" className={copy} style={{ clipPath: `inset(${from} -0.3em calc(1em - ${to}) -0.3em)`, transform: 'translateX(round(0.09em, 1px))' }}>village</span>
      <span aria-hidden="true" className={copy} style={{ clipPath: `inset(${to} -0.3em -0.3em -0.3em)` }}>village</span>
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
            {/* Whole on every page: at this size the slice blurs the letters and reads as a line through the name. */}
            <Wordmark slice={false} className="text-[26px]" />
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
