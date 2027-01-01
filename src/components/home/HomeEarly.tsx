'use client';

import { useSyncExternalStore } from 'react';
import { KEPT } from '@/components/useVillager';
import { KEY as VIEW_AS } from '@/components/viewAs';
import { RECENT_GAMES } from './RememberGame';

/** Set once this device has seen the new home's animation. */
export const HOME_PLAYED = 'village:home-played';
const STYLE = 'home-early-tile';

// What only this device knows, read as the page's HTML arrives, so nothing moves once its code has: the game opened last
// leads the tiles, a first visit has the animation's strip, and someone signed in isn't told what Village is (WhatLine), unless
// they're a moderator seeing the site as a visitor (seenAs). The components take over as they start.
const EARLY = `(function(){try{var s=localStorage,put=function(c,id){var e=document.createElement('style');e.id=id;e.textContent=c;document.head.appendChild(e)};`
  + `if(!s.getItem(${JSON.stringify(HOME_PLAYED)}))put('.home-strip:not([data-on]){display:grid}','');`
  + `var me=JSON.parse(s.getItem(${JSON.stringify(KEPT)}));if(me&&!(s.getItem(${JSON.stringify(VIEW_AS)})==='visitor'&&(me.isModerator||me.isFounder)))put('[data-what-line=""]{display:none}','');`
  + `var g=JSON.parse(s.getItem(${JSON.stringify(RECENT_GAMES)})||'[]')[0];if(/^[a-z0-9-]{1,64}$/.test(g||'')){var t='[data-game-tile="'+g+'"]';`
  // One from behind "Your game next?" pushes the second game behind it, so that gem stays the third.
  + `put(t+'{order:-3}.home-tiles>:first-child:has(~[data-start-tile]~'+t+'){order:-2}[data-start-tile]:has(~'+t+'){order:-1}',${JSON.stringify(STYLE)})}}catch(e){}})()`;

const noChange = () => () => {};
export function HomeEarly() {
  const firstPaint = useSyncExternalStore(noChange, () => false, () => true);
  return firstPaint ? <script dangerouslySetInnerHTML={{ __html: EARLY }} /> : null;
}
/** The tiles are in this device's own order by now. The strip's rule stops counting by itself, once it has a `data-on`. */
export const earlyDone = () => document.getElementById(STYLE)?.remove();
