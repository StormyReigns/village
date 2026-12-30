'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useWorkWaiting } from '@/components/work';
import { badgeText } from '@/lib/chat-bubble';
import { waitingTotal } from '@/lib/work-waiting';
import { Popover } from './chat/Popover';

const ROW = 'flex min-h-11 w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm hover:bg-card-2';

/**
 * "Waiting on you · 3" (Build 63b, docs/workshop.md): on a phone, the one counter at the Workshop's top. Its number is the header
 * hammer's (useWorkWaiting), so the two always agree. A tap lists what it's made of, a label for each kind. Nothing at zero.
 */
export function WaitingChip({ gameId, votes, onOpen, onVotes }: {
  gameId: string; /** The updates here still without a vote of yours: the first few are named. */ votes: { id: string; title: string }[];
  onOpen: (draft: string) => void; /** Shows all that's open for votes. */ onVotes: () => void;
}) {
  const work = useWorkWaiting(gameId, 'workshop'), total = badgeText(waitingTotal(work));
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (!total) return null;
  const then = (go: () => void) => () => { setOpen(false); go(); };
  const group = (kind: string, label: string, n: number, children: React.ReactNode) => n > 0 && (
    <section data-waiting-kind={kind} aria-label={label}>
      <h3 className="px-2.5 pt-2 text-xs font-bold uppercase tracking-wide text-muted">{label} · {badgeText(n)}</h3>
      {children}
    </section>
  );
  const go = <ChevronRight size={15} className="ml-auto shrink-0 text-muted" aria-hidden="true" />;
  return (
    <div className="w-full sm:hidden">
      <button ref={button} type="button" data-waiting-chip onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog"
        className="tap inline-flex h-9 items-center gap-1.5 rounded-full bg-signal px-3.5 text-sm font-bold text-ink">
        Waiting on you · {total} <ChevronDown size={15} aria-hidden="true" />
      </button>
      <Popover anchor={button} open={open} onClose={() => setOpen(false)} align="start" label="Waiting on you">
        <div className="grid w-[min(20rem,calc(100vw-2rem))] gap-1 pb-1">
          {group('votes', 'To vote on', work.votes, <>
            {votes.slice(0, Math.min(3, work.votes)).map((v) => <button key={v.id} type="button" onClick={then(() => onOpen(v.id))} className={ROW}><span className="truncate font-bold">{v.title}</span>{go}</button>)}
            {(work.votes > 3 || votes.length < work.votes) && <button type="button" onClick={then(onVotes)} className={ROW}>See all that&apos;s open for votes{go}</button>}
          </>)}
          {group('replies', 'Your updates, with news', work.replies, <Link href="/inbox" className={ROW}>Read the replies{go}</Link>)}
          {group('staff', 'For staff', work.staff, <Link href="/staff" className={ROW}>Open the Staff Room{go}</Link>)}
        </div>
      </Popover>
    </div>
  );
}
