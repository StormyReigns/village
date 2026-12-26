'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import type { Place } from '@/lib/chat-data';
import { useNameRole } from './live-table';

/** A chat's message, small, where the chat itself isn't open (the home's cards): the chat's own row (Message in Chat.tsx),
 *  picture, name in its color, words, on a soft ground so it reads as something said. `grouped`: carries on from the same
 *  person's message just before. `href`: where a tap goes, or its card's own link if it has none. */
export function Bubble({ who, own = false, place, grouped = false, href, children }: {
  who: { id: string; name: string; avatarUrl?: string | null }; own?: boolean; place: Place; grouped?: boolean; href?: string; children: ReactNode;
}) {
  const role = useNameRole(who.id, place) ?? undefined;
  const look = 'block w-fit min-w-0 max-w-full rounded-2xl bg-card-2 px-3 py-1 text-sm leading-snug ' + (grouped ? '' : 'rounded-tl-md ');
  const said = (
    <>
      <span data-role={own ? undefined : role} className={grouped ? 'sr-only' : 'chat-name block truncate text-xs font-bold leading-4'}>{own ? 'You' : who.name}</span>
      {children}
    </>
  );
  return (
    <li data-bubble={grouped ? 'grouped' : ''} className="flex min-w-0 gap-2">
      <span className="w-6 shrink-0 pt-0.5">{!grouped && <Avatar name={who.name} url={who.avatarUrl} size={24} />}</span>
      {href ? <Link href={href} className={look + 'relative hover:ring-1 hover:ring-line'}>{said}</Link> : <span className={look}>{said}</span>}
    </li>
  );
}
