import Image from 'next/image';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { WORD_CLASS, WORD_PARTS } from '@/lib/wordmark';
import { AwayMark } from './AwayMark';
import { ChatBubble } from './chat/ChatBubble';
import { PageLine, PageLineRoom, type PagePlace } from './PageLine';

// The Village logo: the Gem hive, six genre gems around a house (in the header, three gems over it), and the "village"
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
export function Wordmark({ className = '', glitch = false, lifted = false }: { className?: string; glitch?: boolean; /** On a soft dark shadow, so it reads on a light page too. */ lifted?: boolean }) {
  // The loud version: yellow and violet copies just off the letters, like the glitch piece.
  const split = glitch ? { textShadow: '0.045em -0.02em 0 var(--signal), -0.045em 0.02em 0 #8b3dff' } : undefined;
  return (
    <span role="img" aria-label="Village" style={split} className={`${WORD_CLASS} ${className}`}>
      {/* It holds the word's room. The shadow is this whole copy's: a window of the cut would crop its own. */}
      <span aria-hidden="true" className={lifted ? 'word-lift' : 'invisible'}>village</span>
      {WORD_PARTS.map(({ box, word }, i) => <span key={i} aria-hidden="true" style={box}><span style={word}>village</span></span>)}
    </span>
  );
}

/**
 * The header of every screen, two slim rows that stay as the page scrolls (2026-12-30; one row before). The ink bar: the logo with its word
 * (back to the village square), the chat bubble, and the screen's actions on the right. Under it the path strip: the ways back and forward
 * and the path (PageLine.tsx), and at its right end what an open chat offers (`StripTools`). The front page has nothing above it, so
 * no strip: its arrows are in the bar. The logo hangs a little over the bar's lower edge on purpose (Matt, 2026-12-29); on computers the
 * bar itself comes down behind it and its word (`.path-strip::before` in globals.css; 2026-12-30).
 */
export function TopBar({ actions, wide = false, front = false, home = '/', tabs = false, at = {} }: { actions?: ReactNode; /** As wide as a full-screen workspace (the Workshop). */ wide?: boolean;
  /** The front page (Build 37): nothing above it, so no path. */ front?: boolean; /** Where the logo goes. */ home?: string;
  /** A phone has the game's bar along the bottom here, whose Forum tab has the bubble's number: so no bubble there, but in an open chat, which puts that bar away. */ tabs?: boolean;
  /** Where the page is. `chats`: a forum or the Workshop. */ at?: PagePlace & { chats?: boolean } }) {
  const width = wide ? 'max-w-screen-2xl' : 'max-w-6xl';
  // It reads the address, so it waits in its own boundary (CLAUDE.md: URL data inside <Suspense>).
  const line = <Suspense fallback={<PageLineRoom />}><PageLine {...at} front={front} /></Suspense>;
  return (
    <header data-wide={wide || undefined} className="top-bar sticky top-0 z-(--z-sticky) bg-ink text-white">
      <AwayMark />
      <div className="bar-row"><div className={`mx-auto flex h-full w-full ${width} items-center gap-1 px-2 sm:gap-2 sm:px-6`}>
        <Link href={home} aria-label="Village square" className="header-logo shrink-0 rounded-lg">
          {/* The approved file, as it is. Where it all sits: `.header-logo` in globals.css. */}
          <Image src="/brand/header-mark.svg" alt="" width={92} height={74} className="header-mark" />
          <span className="top-bar-word flex"><Wordmark lifted /></span>
        </Link>
        {/* The way to the forum home, out of the "e" (Build 29, 62): a link of its own. */}
        <ChatBubble game={at.game?.id} tabs={tabs} />
        {front && line}
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">{actions}</div>
      </div></div>
      {!front && <div className="path-strip"><div className={`mx-auto flex h-full w-full ${width} items-center px-1.5 sm:pr-6`}>{line}</div></div>}
    </header>
  );
}
