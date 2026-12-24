'use client';

import { useSyncExternalStore } from 'react';
import { RECENT_GAMES } from './RememberGame';

/** Set once this device has seen the new home's animation. */
export const HOME_PLAYED = 'village:home-played';
const STYLE = 'home-early-tile';

// What only this device knows, read as the page's HTML arrives, so nothing moves once its code has: the game opened last
// leads the tiles, and a first visit has the animation's strip. The components take over as they start.
const EARLY = `(function(){try{var s=localStorage,put=function(c,id){var e=document.createElement('style');e.id=id;e.textContent=c;document.head.appendChild(e)};`
  + `if(!s.getItem(${JSON.stringify(HOME_PLAYED)}))put('.home-strip:not([data-on]){display:grid}','');`
  + `var g=JSON.parse(s.getItem(${JSON.stringify(RECENT_GAMES)})||'[]')[0];if(/^[a-z0-9-]{1,64}$/.test(g||''))put('[data-game-tile="'+g+'"]{order:-1}',${JSON.stringify(STYLE)})}catch(e){}})()`;

const noChange = () => () => {};
export function HomeEarly() {
  const firstPaint = useSyncExternalStore(noChange, () => false, () => true);
  return firstPaint ? <script dangerouslySetInnerHTML={{ __html: EARLY }} /> : null;
}
/** The tiles are in this device's own order by now. The strip's rule stops counting by itself, once it has a `data-on`. */
export const earlyDone = () => document.getElementById(STYLE)?.remove();
