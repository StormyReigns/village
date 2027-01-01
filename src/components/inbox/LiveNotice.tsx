'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, PartyPopper, Share2, X } from 'lucide-react';
import { describe, type InboxContext, type InboxItem, type Plain } from '@/lib/inbox';
import { shareLink } from '@/components/ShareButton';

/**
 * "Your fix is live" (docs/rewards.md): when a Draft of yours reaches the app, a card drops from the
 * bell once, with Share up front. A share's card carries your name, so it credits you and brings
 * players to Village at once. Closing it, sharing or opening it marks the news read, so it shows once.
 * Several at once (Market Day) are one card.
 */
export function LiveNotice({ items, ctx, plain, onSeen }: {
  items: InboxItem[]; ctx: InboxContext; plain: Plain;
  /** Marks these items read. */
  onSeen: (ids: number[]) => void;
}) {
  const [copied, setCopied] = useState(false);
  const live = items.filter((x) => !x.readAt && x.type === 'draft_published' && !x.payload.removed);
  if (!live.length) return null;
  const all = live.map((x) => ({ x, d: describe(x, ctx, plain) }));
  const first = all.find((a) => a.d.share) ?? all[0];
  const ids = live.map((x) => x.id);
  const many = all.length > 1;
  const names = all.map((a) => String(a.x.payload.entry ?? a.x.payload.title ?? '')).filter(Boolean);

  const share = async () => {
    if (!first.d.share) return;
    const how = await shareLink(first.d.share.path, first.d.share.title);
    if (how === 'copied') {
      setCopied(true);
      setTimeout(() => onSeen(ids), 1600);
    } else onSeen(ids);
  };

  return (
    <div role="status" className="surface pop absolute right-0 top-full z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl p-4 text-sm text-ink">
      <button onClick={() => onSeen(ids)} aria-label="Close" className="absolute right-2 top-2 grid size-8 place-items-center rounded-full text-muted pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 hover:bg-card-2 hover:text-ink">
        <X size={16} aria-hidden="true" />
      </button>
      <p className="flex items-center gap-1.5 pr-8 text-xs font-bold uppercase tracking-wide text-leaf">
        <PartyPopper size={14} aria-hidden="true" /> {many ? 'In the app now' : 'It’s live'}
      </p>
      <p className="mt-1 font-display text-lg leading-snug">
        {many ? `${all.length} of your changes are live` : first.d.title}
      </p>
      <p className="mt-1 text-muted">
        {many
          ? `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}. Share one: your name is on it.`
          : first.d.share ? 'Share it with your Discord or friends. The card shows your name.' : first.d.body}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {first.d.share && (
          <button onClick={share} className={'inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-bold ' + (copied ? 'bg-leaf text-white' : 'btn-primary')}>
            {copied ? <><Check size={15} aria-hidden="true" /> Link copied</> : <><Share2 size={15} aria-hidden="true" /> Share {many ? first.d.share.title : 'it'}</>}
          </button>
        )}
        {many
          ? <Link href="/inbox" onClick={() => onSeen(ids)} className="btn-quiet rounded-full px-4 py-2 font-bold">See them all</Link>
          : first.d.href && <Link href={first.d.href} onClick={() => onSeen(ids)} className="btn-quiet rounded-full px-4 py-2 font-bold">See it</Link>}
      </div>
    </div>
  );
}
