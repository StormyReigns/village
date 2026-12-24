'use client';

import Link from 'next/link';
import { hasPowers, seenAs, useAccount } from '@/components/useVillager';
import { ViewAsReminder } from '@/components/ModPowers';
import { useViewAsSetting } from '@/components/viewAs';
import { homeHref } from '@/lib/home-switch';
import { setHome } from './home-choice';

/** Your account, at the bottom of the new home: its bar holds only the logo, search and chats (Build 37). Staff also get the
 *  way back to the old home, and the reminder that they're seeing the site as someone else. */
export function HomeAccount() {
  const real = useAccount(), view = useViewAsSetting();
  const staff = hasPowers(real), me = staff ? seenAs(real, view) : real;
  const link = 'py-1.5 hover:underline';
  return (
    <>
      {me === undefined ? null : me ? <Link href="/me" className={link}>Your profile</Link>
        : <Link href={`/signin?next=${encodeURIComponent(homeHref('new'))}`} className={link}>Sign in</Link>}
      {staff && view === 'self' && <button type="button" onClick={() => setHome('old')} className={link}>Old home page</button>}
      {staff && <ViewAsReminder view={view} />}
    </>
  );
}
