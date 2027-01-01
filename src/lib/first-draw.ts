import type { Page } from '@/data/pages';
import { canMiss } from './deadline.ts';
import { SIGN_IN } from './shelf.ts';
import { startsOver } from './starts-over.ts';
import { YOURS_NONE } from './whose.ts';

// What a page is before its code has run. Its HTML is the same for everyone and is drawn for someone new; what only this device knows (been here,
// signed in) is marked on it by a small script as it arrives, so the right places are held and nothing moves once the code has
// (CLAUDE.md, "Motion and loading"). The scripts say what the components work out a moment later, in the same words: first-draw.test.ts.

/** What may be coming up for somebody in this game, worked out once for all. Nothing is held for what no one could have. */
export interface ComesUp { /** A last chance on some route. */ chance: boolean; /** A party to plan: once a route is picked, in games where each has its own. */ party: 'always' | 'picked' | null }
export function comesUp(pages: Page[]): ComesUp {
  const blocks = pages.flatMap((p) => p.blocks), planner = blocks.find((b) => b.type === 'planner' && b.planSetup?.roster);
  return {
    chance: blocks.some((b) => b.type === 'checklist' && !startsOver(b) && b.entries.some((e) => !e.header && canMiss(e, 'all'))),
    party: planner ? (planner.byRoute ? 'picked' : 'always') : null,
  };
}

/** How many entries someone has opened before they've been here (AppHome). */
export const BEEN_HERE = 3;
// The element around the script gets the marks. A sign-in is a cookie (src/lib/shelf.ts), and whose things are whose is src/lib/whose.ts.
const script = (body: string) => `(function(){try{var d=document.currentScript.parentElement.dataset,s=localStorage,j=function(k){try{return JSON.parse(s.getItem(k))}catch(e){return null}},i=${SIGN_IN}.test(document.cookie);${body}}catch(e){}})()`;

/** A game's home: `data-back` for someone who's been here (no "New to …?"), `data-recent` with something opened lately, `data-picked` with a route. */
export const homeScript = (gameId: string) => script(
  `var g='village:'+${JSON.stringify(gameId)}+':',r=j(g+'recent')||[],p=j(g+'prefs')||{},w=i&&s.getItem('village:whose'),t=(w&&j(g+'ticks@'+w))||j(g+'ticks')||[],k=p.route&&p.route!=='all';`
  + `if(r.length)d.recent='';if(k)d.picked='';if(j(g+'new-here-hidden')||r.length>=${BEEN_HERE}||k||t.length)d.back=''`);

/** How tall Yours was on this device, in pixels, and how wide the screen was: what it's given while it loads. */
export const YOURS_KEPT = 'village:yours-tall';
/** Yours with no chats in it (YOURS_NONE): its one line, till it's been measured. */
const ONE_LINE = '7.375rem';
/** The forum home: `data-in` for someone signed in, unless they're a moderator seeing it as a visitor. */
export const forumsScript = script(
  `if(i&&s.getItem('village:view-as')!=='visitor'){d.in='';var y=j('${YOURS_KEPT}'),h=y&&y.w===innerWidth?Number(y.h)+'px':s.getItem('${YOURS_NONE}')&&'${ONE_LINE}';if(h)document.currentScript.parentElement.style.setProperty('--yours-tall',h)}`);
