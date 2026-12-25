'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { BellPlus, BellRing } from 'lucide-react';
import { SignInSheet } from '@/components/SignInPrompt';
import type { Reading } from './useReading';

/** Follow, in a chat's header: one tap on, one tap off (Build 29). Following it, new posts count on the header's bubble.
 *  A chat you started is followed already, and says so quietly. */
export function FollowButton({ me, reading }: { me: { id: string } | null | undefined; reading: Reading }) {
  const path = usePathname() || '/';
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const on = reading.follow === 'self' || reading.follow === 'auto';
  // Its room is kept while it's looked up (and before that, who you are), so the path beside it doesn't shift: a press
  // begun just then landed on another part of it (2026-12-23).
  const looking = me === undefined || (me !== null && reading.follow === undefined);
  return (
    <>
      <button type="button" aria-pressed={on} disabled={looking} data-follow data-command="follow"
        onClick={async () => { if (!me) { setAsking(true); return; } setError((await reading.toggle()) ?? ''); }}
        className={'tap tap-room inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-xs font-bold hover:bg-card-2 ' + (looking ? 'invisible ' : '') + (on ? 'text-muted' : 'text-ink')}>
        {/* Just the bell where the path needs the room. */}
        {on ? <BellRing size={16} aria-hidden="true" /> : <BellPlus size={16} aria-hidden="true" />}<span className="sr-only @lg:not-sr-only">{on ? 'Following' : 'Follow'}</span>
      </button>
      {error && <p role="status" className="order-last basis-full pb-1 text-xs text-berry">{error}</p>}
      {asking && <SignInSheet next={typeof window === 'undefined' ? path : window.location.pathname + window.location.search} onClose={() => setAsking(false)} />}
    </>
  );
}
