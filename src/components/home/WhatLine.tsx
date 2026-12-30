'use client';

import { useAccount } from '@/components/useVillager';

/** One line on the front page saying what Village is, for someone signed out (Build 63b). It's in the page's HTML, so a newcomer
 *  reads it at once; HomeEarly keeps it from flashing for someone this device knows, until who's signed in is known. */
export function WhatLine() {
  const me = useAccount();
  if (me) return null;
  return <p data-what-line={me === null ? 'out' : ''} className="mb-3 text-pretty px-1 text-center text-[15px] font-bold leading-snug sm:mb-4 sm:text-lg">Companion guides for your games, written and checked by players</p>;
}
