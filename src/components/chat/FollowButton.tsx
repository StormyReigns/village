'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { BellPlus, Check } from 'lucide-react';
import { SignInSheet } from '@/components/SignInPrompt';
import type { Reading } from './useReading';

/** Follow, in a chat's header: one tap on, one tap off (Build 29). Following it, new posts count on the header's bubble.
 *  A chat you started is followed already, and says so quietly. */
export function FollowButton({ me, reading }: { me: { id: string } | null | undefined; reading: Reading }) {
  const path = usePathname() || '/';
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  if (me === undefined) return null;
  const on = reading.follow === 'self' || reading.follow === 'auto';
  // Its room is kept while it's looked up, so the header doesn't shift.
  const looking = me !== null && reading.follow === undefined;
  return (
    <>
      <button type="button" aria-pressed={on} disabled={looking} data-follow data-command="follow"
        onClick={async () => { if (!me) { setAsking(true); return; } setError((await reading.toggle()) ?? ''); }}
        className={'ml-auto inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-bold hover:bg-white/10 ' + (looking ? 'invisible ' : '') + (on ? 'text-paper/70' : 'text-signal')}>
        {on ? <Check size={14} aria-hidden="true" /> : <BellPlus size={14} aria-hidden="true" />}{on ? 'Following' : 'Follow'}
      </button>
      {error && <p role="status" className="order-last basis-full pb-1 text-xs text-signal">{error}</p>}
      {asking && <SignInSheet next={typeof window === 'undefined' ? path : window.location.pathname + window.location.search} onClose={() => setAsking(false)} />}
    </>
  );
}
