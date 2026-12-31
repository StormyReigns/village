'use client';

import { Search } from 'lucide-react';
import { AccountButton } from '@/components/AccountButton';
import { findBox } from '@/components/GameBrowser';
import { TopBar } from '@/components/Logo';
import { homeHref } from '@/lib/home-switch';

/** The new home's header (Build 37, docs/home.md): the bar every page has, with the chat bubble out of the "e", your bell and
 *  your account, and one more: a search icon, which goes to the big search under the bar from anywhere down the page. Not on a phone,
 *  where that search stays on screen (Build 79). */
export function HomeBar() {
  const find = () => {
    // Focused in the tap itself, or an iPhone won't open its keyboard.
    findBox()?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  return (
    <TopBar front home={homeHref('new')} actions={
      <>
        <button type="button" onClick={find} aria-label="Find your game" className="-mr-1 hidden size-10 sm:grid place-items-center rounded-full text-white/85 hover:bg-white/10 hover:text-white">
          <Search size={21} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <AccountButton quiet dark next={homeHref('new')} />
      </>
    } />
  );
}
