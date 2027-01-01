'use client';

import Link from 'next/link';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { Hammer, ShieldCheck } from 'lucide-react';
import { SoonLink } from '@/components/SoonLink';
import { Tip } from '@/components/Tip';
import { FRESH } from '@/lib/fresh';
import { badgeText } from '@/lib/chat-bubble';
import { waitingTotal, waitingWords } from '@/lib/work-waiting';
import { useWorkWaiting } from '@/components/work';
import { useVillager } from '@/components/useVillager';

/**
 * The way between the app and the Workshop keeps your place: from a Page in the app, the
 * Workshop opens on that Page; from a Page in the Workshop, the app opens on it.
 */
export function WorkshopLink({ gameId, className, label, children }: { gameId: string; className?: string; label?: string; children: React.ReactNode }) {
  const at = useParams<{ page?: string }>().page, page = at === FRESH ? undefined : at;
  return <SoonLink href={`/g/${gameId}/workshop${page ? `?page=${encodeURIComponent(page)}` : ''}`} aria-label={label} className={className}>{children}</SoonLink>;
}

/**
 * The way to the Workshop from the header of a game's screens (Build 61): a hammer on a square tile, nothing like the round bell and
 * avatar, the chat bubble or the yellow pencil, with a number for what waits for you there (src/lib/work-waiting.ts), none at
 * zero. Gold for someone signed in, who can build; plain for a visitor, so the bright one on a player's screen isn't a
 * builder's tool. Its look per skin is `.work-button` in globals.css and skins/fantasy.css.
 */
export function WorkshopButton({ gameId }: { gameId: string }) {
  const me = useVillager(), work = useWorkWaiting(gameId, usePathname()), text = badgeText(waitingTotal(work));
  return (
    <Tip text={text ? `Workshop: ${waitingWords(work)}` : 'Workshop'} className="shrink-0">
      <WorkshopLink gameId={gameId} label={text ? `Workshop, ${text} waiting` : 'Workshop'} className={'work-button tap ' + (me ? 'work-button-mine' : '')}>
        <Hammer size={20} strokeWidth={2.3} aria-hidden="true" />
        {text && <span aria-hidden="true" data-work-badge className="count-badge">{text}</span>}
      </WorkshopLink>
    </Tip>
  );
}

/** On the Workshop's own page: this game's part of the Staff Room's queue, for staff, only while something is in it. The
 *  hammer's number counts it, so the way to it is where the hammer leads. */
export function StaffQueue({ gameId }: { gameId: string }) {
  const { staff } = useWorkWaiting(gameId, 'workshop');
  if (!staff) return null;
  return (
    // On a phone it's a line in "Waiting on you" (Workshop.tsx).
    <Tip text="Staff Room" className="shrink-0 max-sm:hidden">
      <SoonLink href="/staff" aria-label={`Staff Room, ${badgeText(staff)} waiting`} className="work-button tap">
        <ShieldCheck size={20} aria-hidden="true" /><span aria-hidden="true" className="count-badge">{badgeText(staff)}</span>
      </SoonLink>
    </Tip>
  );
}

/** The Workshop's "Open the app": the Page picked in the Workshop (?page=), else the app's front. */
export function OpenAppLink({ gameId, pageIds, className, label, children }: {
  gameId: string; pageIds: string[]; className?: string; label?: string; children: React.ReactNode;
}) {
  const page = useSearchParams().get('page');
  const href = page && pageIds.includes(page) ? `/g/${gameId}/${page}` : `/g/${gameId}`;
  return <Link href={href} aria-label={label} className={className}>{children}</Link>;
}
