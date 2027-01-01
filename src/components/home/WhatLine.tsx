'use client';

import { useVillager } from '@/components/useVillager';

/** One line on the front page saying what Village is, for someone signed out (Build 63b), or a moderator seeing the site as a visitor. It's in the page's HTML, so a newcomer
 *  reads it at once; HomeEarly keeps it from flashing for someone this device knows, until who's signed in is known. */
export function WhatLine() {
  const me = useVillager();
  if (me) return null;
  return <p data-what-line={me === null ? 'out' : ''} className="find-line font-display">Companion guides for your games, <span>written and checked by players</span></p>;
}
