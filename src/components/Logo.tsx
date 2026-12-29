import Image from 'next/image';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { AwayMark } from './AwayMark';
import { BackPill } from './BackPill';
import { ChatBubble } from './chat/ChatBubble';
import { PageLine, PageLineRoom, type PagePlace } from './PageLine';

// The Village logo: the Gem hive, six genre gems around a house, beside the "village"
// wordmark with the slice (brand rules in CLAUDE.md). Works in server and client components.

/** Which drawing of the logo reads at this height (Matt, 2026-12-29): under 64px the Fused badge without symbols, which
 *  only blurred there; from 64px the Gem hive, with bolder symbols up to 100px. All made by scripts/build-logo.ts. */
const drawing = (height: number) => `/brand/${height < 64 ? 'fused-badge-small' : height <= 100 ? 'gem-hive-mid' : 'gem-hive'}.svg`;

/** The logo, sized by its height. `phone`: its height on a phone, when that's another. Its box is a little wider than the
 *  drawing: the old logo's proportions, so nothing beside it moved. */
export function LogoMark({ height, phone, className = '' }: { height: number; phone?: number; className?: string }) {
  const mark = <Image src={drawing(height)} alt="" width={Math.round(height * 320 / 290)} height={height} style={{ aspectRatio: '320 / 290' }} className={`shrink-0 object-contain ${className}`} />;
  // The browser loads only the one that fits. 639.98px: just under Tailwind's `sm`.
  return phone ? <picture className="contents"><source media="(max-width: 639.98px)" srcSet={drawing(phone)} />{mark}</picture> : mark;
}

/**
 * The word "village" in Rubik at its heaviest, with the same slice as the piece: one band
 * through the middle of the letters slides right. Drawn as three clipped copies of the
 * word, so it stays real text in the site's font. Set the size and color with className.
 * `slice={false}` draws the word whole: the front page uses it, where the band read as a line crossing the name out
 * (Matt, 2026-12-12).
 */
export function Wordmark({ className = '', glitch = false, slice = true }: { className?: string; glitch?: boolean; slice?: boolean }) {
  // The band sits across the middle of the lowercase letters (Rubik, line height 1).
  const copy = 'absolute inset-0';
  // The loud version: yellow and violet copies just off the letters, like the glitch piece.
  const split = glitch ? { textShadow: '0.045em -0.02em 0 var(--signal), -0.045em 0.02em 0 #8b3dff' } : undefined;
  if (!slice) {
    return <span role="img" aria-label="Village" style={split} className={`inline-block font-extrabold leading-none tracking-[-0.03em] ${className}`}><span aria-hidden="true">village</span></span>;
  }
  return (
    <span role="img" aria-label="Village" style={split} className={`relative inline-block font-extrabold leading-none tracking-[-0.03em] ${className}`}>
      <span aria-hidden="true" className="invisible">village</span>
      <span aria-hidden="true" className={copy} style={{ clipPath: 'inset(-0.3em -0.3em 48% -0.3em)' }}>village</span>
      <span aria-hidden="true" className={copy} style={{ clipPath: 'inset(52% -0.3em 36% -0.3em)', transform: 'translateX(0.09em)' }}>village</span>
      <span aria-hidden="true" className={copy} style={{ clipPath: 'inset(64% -0.3em -0.3em -0.3em)' }}>village</span>
    </span>
  );
}

/**
 * The ink bar across the top of every screen: the logo (back to the village square) on
 * the left, then whatever the screen adds, and its actions on the right. `compact` hides
 * the wordmark on phones, where the screen's own name needs the room. The logo is bigger
 * than the bar and hangs over its lower edge; the wordmark tucks over it in an ink glow. Under it, the line with the path
 * and the arrows back and forward (PageLine.tsx).
 */
export function TopBar({ children, actions, compact = false, wide = false, front = false, home = '/', at = {} }: { children?: ReactNode; actions?: ReactNode; compact?: boolean; /** As wide as a full-screen workspace (the Workshop). */ wide?: boolean;
  /** The front page (Build 37): the word whole, and no way "back". */ front?: boolean; /** Where the logo goes. */ home?: string;
  /** Where the page is, for the line under the bar. `null`: a forum, whose own line is there. `chats`: the Workshop. */ at?: (PagePlace & { chats?: boolean }) | null }) {
  return (
    <>
    <header className="top-bar sticky top-0 z-(--z-sticky) bg-ink text-white">
      <AwayMark />
      <div className={`mx-auto flex w-full ${wide ? "max-w-screen-2xl" : "max-w-6xl"} items-center gap-3 px-4 py-2.5 sm:px-6`}>
        <Link href={home} aria-label="Village square" className="flex shrink-0 items-center rounded-lg">
          {/* On wider screens it hangs below the bar, taking 38px of its height. On phones it sits inside
              the bar, where hanging over the Page looked like a mistake (review, 2026-11-20). */}
          <LogoMark height={68} phone={42} className="-my-1 h-[42px] w-auto drop-shadow-[0_3px_4px_rgb(0_0_0/0.3)] sm:-mb-[26px] sm:-mt-1 sm:h-[68px]" />
          {/* Nudged down toward the logo's middle (which sits below the bar's), but only
              so far that the "g" stays inside the bar. */}
          <span className={`top-bar-word relative ml-1 translate-y-[4px] ${compact ? 'hidden sm:flex' : 'flex'}`}>
            {/* Whole on the front page, like the old one's (Matt, 2026-12-12). */}
            <Wordmark slice={!front} className="text-[26px] [text-shadow:0_0_2px_var(--ink),0_0_4px_var(--ink),0_0_8px_var(--ink)]" />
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
