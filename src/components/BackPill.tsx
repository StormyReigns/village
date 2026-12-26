'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { carrySpot } from '@/lib/chat-trail';
import { useTrail } from '@/components/forum/useChatStop';
import { askRestore, isGameApp, readSpot, type Spot } from '@/lib/back-spot';

/**
 * "‹ Back to Gladiator" in the ink bar of a Village-level page (a profile, the Workshop, the inbox) reached from
 * inside a game: back to that exact spot, scroll included (BackSpot keeps it). Small, beside the logo; on a phone it
 * takes the wordmark's place (globals.css). Opened directly there's no spot, and nothing shows. Never in a game's app. In the
 * site forum and Village talk only while the chat line's own back arrow has nowhere to go: one way back, not two.
 */
export function BackPill() {
  const path = usePathname();
  const router = useRouter();
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- this tab's storage, read after hydration
    setSpot(isGameApp(path) ? null : readSpot());
  }, [path]);
  const { here, prev } = useTrail();
  if (!spot || (/^\/(forum|talk)$/.test(path) && (!here || prev))) return null;
  return (
    <Link href={spot.href} data-back-pill aria-label={`Back to ${spot.label}`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
        e.preventDefault();
        askRestore(spot);
        // A chat scrolls inside its own box: that spot comes along too.
        carrySpot(spot.href);
        router.push(spot.href, { scroll: false });
      }}
      className="flex min-w-0 max-w-[9rem] items-center gap-0.5 rounded-full bg-white/10 py-1 pl-1 pr-2.5 text-sm font-bold text-white ring-1 ring-white/15 hover:bg-white/20 sm:max-w-[16rem]">
      <ChevronLeft size={16} className="shrink-0" aria-hidden="true" />
      {/* "‹ Items" on a phone, where the bar is tight; "‹ Back to Items" with room. */}
      <span className="truncate"><span className="hidden sm:inline">Back to </span>{spot.label}</span>
    </Link>
  );
}
