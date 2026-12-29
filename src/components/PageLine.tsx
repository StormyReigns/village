'use client';

import { Suspense, useLayoutEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ChatPath } from '@/components/forum/ChatPath';
import { WayLine } from '@/components/forum/WayLine';
import { arriveAtPage, getTrail, isPage, leave, subscribeTrail } from '@/lib/chat-trail';
import type { Crumb } from '@/lib/forum';

// The line under the header on every page that isn't a forum or a chat, which have their own (docs/forums.md, "On every
// page", Build 44): the same path on the left and the same arrows at the right end. A phone app on the home screen has no
// browser buttons, so this is the way back.

/** Where a page is, under Village. `pages`: a game's own Pages, by the part of the address after the game. */
export interface PagePlace { here?: string; game?: { id: string; name: string }; pages?: Record<string, string> }

export function PageLine({ here, game, pages, front = false, wide = false, chats = false }: PagePlace & {
  /** Village's front page. Told, not read from the address: it's built as another one (/home/new), and a line that differs
   *  between the two is a mismatch for everyone who comes before the page's first refresh. */ front?: boolean;
  /** As wide as a full-screen workspace. */ wide?: boolean;
  /** The Workshop: it says itself which chat is open (useChatStop), so the page isn't a stop of its own. */ chats?: boolean;
}) {
  const path = usePathname();
  const part = game && path.startsWith(`/g/${game.id}/`) ? decodeURIComponent(path.split('/')[3] ?? '') : '';
  const name = here ?? (path.startsWith('/u/') ? `@${decodeURIComponent(path.split('/')[2])}` : part ? pages?.[part] : undefined);
  // A page still loading may not know what it is: it's a stop once it does.
  const known = front || !!name || !!game;
  const parts: Crumb[] = [
    { label: 'Village', href: '/' },
    ...(game ? [{ label: game.name, href: `/g/${game.id}` }] : []),
    ...(name ? [{ label: name, href: part ? `/g/${game!.id}/${part}` : path }] : []),
  ];
  return (
    <WayLine id={null} data-page-line="" className={'page-line mx-auto w-full ' + (wide ? 'max-w-screen-2xl' : 'max-w-6xl')}>
      {/* Home has nowhere above it: a path of only "Village" read as a stray title (Matt, 2026-12-29). */}
      {front ? <span className="flex-1" /> : <ChatPath parts={parts} />}
      {known && !chats && <Suspense fallback={null}><Stop label={parts.at(-1)!.label} /></Suspense>}
    </WayLine>
  );
}

/** Its room, until the address is known. */
export const PageLineRoom = () => <div className="ch page-line" />;

/** Makes the page a stop on the way back, whenever no chat is open over it. */
function Stop({ label }: { label: string }) {
  const search = useSearchParams().toString(), path = usePathname(), address = path + (search ? `?${search}` : '');
  useLayoutEffect(() => {
    const here = () => arriveAtPage(address, label);
    here();
    // A sheet over the page closed, or the browser stepped back to the page from one.
    const off = subscribeTrail(here);
    window.addEventListener('popstate', here);
    return () => {
      off();
      window.removeEventListener('popstate', here);
      const now = getTrail().here;
      if (now && isPage(now.id)) leave(now.key);
    };
  }, [address, label]);
  return null;
}
