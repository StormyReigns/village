// The way back between chats (Build 28, docs/forums.md, "Moving between chats"). Every chat and forum list is a stop,
// and every jump is an ordinary step in the browser's history, so the phone's Back, the browser's buttons, Alt+Left and
// the chat header's own swipe all walk the same steps. This file knows which chat each step was and how far down it was
// read. It's kept for this tab only (sessionStorage). Every other page is a stop too (Build 44, PageLine.tsx): a phone app on
// the home screen has no browser buttons, so the arrows are its way back. Only sheets and menus over a page are left out.
//
// The browser names each step (the Navigation API's entry keys). An older one (iPhones before iOS 26.2) doesn't, so
// there a step carries a name of ours in its history state, and the header's back is a plain Back.

import { askRestore, readSpot } from './back-spot.ts';

/** One step in the history that was a chat or a forum's list. */
export interface Stop {
  /** The step's own name. */
  key: string;
  /** Which chat it is: two steps in the same chat (a link to an older message in it) count as one on the way back. */
  id: string;
  label: string;
  href: string;
}
/** How far down a chat was: the first message in view and how far it sat from the top, and the plain scroll. */
export interface Spot { y: number; at?: string; off?: number }
export interface Trail { here: Stop | null; prev: Stop | null; next: Stop | null }

export const NOWHERE: Trail = { here: null, prev: null, next: null };

/** A chat's id: a thread's key, or a game's main chat, in its game ('' outside one). */
export const chatId = (gameId: string, key: string) => `${gameId}|${key}`;
/** A forum's list. */
export const listId = (path: string) => `list|${path}`;
/** Any other page, by its address: two entries open on one Page are two. */
export const pageId = (address: string) => `page|${address}`;
export const isPage = (id: string) => id.startsWith('page|');

/** The chats either side of the step `key`, in the order the history has them. */
export function around(order: string[], stops: Stop[], key: string): Trail {
  const byKey = new Map(stops.map((s) => [s.key, s]));
  const here = byKey.get(key) ?? null, i = order.indexOf(key);
  if (!here || i < 0) return NOWHERE;
  const other = (k: string) => { const s = byKey.get(k); return s && s.id !== here.id ? s : null; };
  let prev: Stop | null = null, next: Stop | null = null;
  for (let j = i - 1; j >= 0 && !prev; j--) prev = other(order[j]);
  for (let j = i + 1; j < order.length && !next; j++) next = other(order[j]);
  return { here, prev, next };
}

/** Where the browser doesn't name its steps: a new step after `last` drops whatever was ahead of it. */
export const stepTo = (order: string[], last: string | null, key: string) =>
  (order.includes(key) ? order : [...order.slice(0, last === null ? 0 : order.indexOf(last) + 1), key]);

// In the browser -------------------------------------------------------------------------------------------------------

const EARLY_BUBBLE = 'village-early-bubble';
const STOPS = 'village:chat-stops', SPOTS = 'village:chat-spots', ORDER = 'village:chat-order';
const MAX = 60;

interface Entries { currentEntry: { key: string } | null; entries(): { key: string }[]; traverseTo(key: string): { committed: Promise<unknown>; finished: Promise<unknown> } }
const nav = () => {
  const n = (window as unknown as { navigation?: Entries }).navigation;
  return n?.currentEntry?.key && typeof n.traverseTo === 'function' ? n : null;
};

function read<T>(key: string, none: T): T {
  try { return (JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null) ?? none; } catch { return none; }
}
function write(key: string, v: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable: Back still works, at the newest message */ }
}
interface Order { keys: string[]; last: string | null }
const order = () => read<Order>(ORDER, { keys: [], last: null });

/** The step the browser is on. */
export function stepKey(): string | null {
  return nav()?.currentEntry?.key ?? (window.history.state as { villageStop?: string } | null)?.villageStop ?? null;
}
/** The same, naming the step first where the browser doesn't. */
function nameStep(): string {
  const had = stepKey(), key = had ?? crypto.randomUUID();
  // Everything already in the state stays (Next keeps its own there, and passes its own through untouched).
  if (!had) window.history.replaceState({ ...window.history.state, villageStop: key }, '');
  if (!nav()) { const o = order(); write(ORDER, { keys: stepTo(o.keys, o.last, key).slice(-MAX), last: key }); }
  return key;
}

let trail: Trail = NOWHERE;
/** This step's chat was opened by going back or forward to it (or a refresh), not by a new jump. */
let returned: string | null = null;
let flush: () => void = () => {};
const listeners = new Set<() => void>();
export const subscribeTrail = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const getTrail = () => trail;
export const getServerTrail = () => NOWHERE;
function tell(next: Trail) { trail = next; listeners.forEach((fn) => fn()); }

const steps = () => nav()?.entries().map((e) => e.key) ?? order().keys;

/**
 * Runs in the server's HTML as the last child of the line with the arrows (WayLine.tsx): on a page load (a refresh, a link opened in this tab) it puts
 * the arrows to the chats before and after this one in their places (`.ch-way`), before the header is drawn, so nothing
 * beside them moves as the page starts. When it did, a press begun just then was lost (2026-12-23). An address that opens a
 * chat makes room for the phone's bubble the same way (ChatBubble's `tabs`), until the chat itself is there (chatIsHere).
 */
export const WAY_JS = `(function(){try{if(/\\/forum$/.test(location.pathname)&&/[?&](chat|msg)=/.test(location.search)){var y=document.createElement('style');`
  + `y.id='${EARLY_BUBBLE}';y.textContent='@media(width<64rem){.top-bar .chat-bubble[data-tabs]{display:block}}';document.head.append(y)}`
  + `var h=document.currentScript.parentNode,id,`
  + `r=function(k){return JSON.parse(sessionStorage.getItem(k)||'null')},s={},n=window.navigation,c=n&&n.currentEntry&&n.currentEntry.key,`
  + `o=c?n.entries().map(function(e){return e.key}):(r(${JSON.stringify(ORDER)})||{keys:[]}).keys,`
  + `k=c||(history.state||{}).villageStop,i=o.indexOf(k);if(i<0)i=o.length;`
  + `(r(${JSON.stringify(STOPS)})||[]).forEach(function(x){s[x.key]=x});id=h.getAttribute('data-chat-header')||(s[k]||{}).id;`
  + `var w=function(l,q){for(var j=0;j<l.length;j++){var x=s[l[j]];if(x&&x.id!==id){h.querySelector(q).setAttribute('data-name',x.label);return}}};`
  + `w(o.slice(0,i).reverse(),'.ch-room-back');w(o.slice(i+1),'.ch-room-ahead')}catch(e){}})()`;

/** The forum's list or chat is on the page: globals.css knows about the bubble from here. */
export const chatIsHere = () => document.getElementById(EARLY_BUBBLE)?.remove();

/** The step now open is this chat. Says which step it is, and the spot to go back to, if it was here before. `label` is
 *  null while its name is still loading. */
export function arrive(id: string, label: string | null): { key: string; spot: Spot | null } {
  const key = nameStep(), href = window.location.pathname + window.location.search;
  const all = read<Stop[]>(STOPS, []), had = all.find((s) => s.key === key);
  const spots = read<Record<string, Spot>>(SPOTS, {});
  // Another chat took this step over (an editor's thread in the Workshop): its spot isn't this one's.
  if (had && had.id !== id) delete spots[key];
  const stop: Stop = { key, id, href, label: label ?? (had?.id === id ? had.label : all.findLast((s) => s.id === id)?.label ?? 'Chat') };
  const keys = new Set(steps());
  const stops = [...all.filter((s) => s.key !== key && (keys.has(s.key) || s.href === href)), stop].slice(-MAX);
  write(STOPS, stops);
  write(SPOTS, Object.fromEntries(Object.entries(spots).filter(([k]) => stops.some((s) => s.key === k))));
  returned = spots[key] ? key : null;
  tell(around(steps(), stops, key));
  return { key, spot: spots[key] ?? null };
}
/** This step is a page (PageLine.tsx). A chat open over the page has its step to itself: when its sheet is closed, the step
 *  back may still be to come, and going forward should find that chat. */
export function arriveAtPage(address: string, label: string) {
  const href = window.location.pathname + window.location.search;
  // The page is on its way out: the address is the next one's already.
  if (href !== address) return;
  const key = nameStep(), id = pageId(address), now = trail.here;
  if (now?.key === key && (now.id === id || !isPage(now.id))) { if (now.id === id) nameStop(key, label); return; }
  const all = read<Stop[]>(STOPS, []), had = all.find((s) => s.key === key), keys = new Set(steps());
  if (had && !isPage(had.id) && had.href === href) { tell(around(steps(), all, key)); return; }
  const stops = [...all.filter((s) => s.key !== key && keys.has(s.key)), { key, id, href, label }].slice(-MAX);
  write(STOPS, stops);
  returned = null;
  tell(around(steps(), stops, key));
}
/** Its name, once it's loaded. */
export function nameStop(key: string, label: string) {
  const stops = read<Stop[]>(STOPS, []), s = stops.find((x) => x.key === key);
  if (!s || s.label === label) return;
  s.label = label;
  write(STOPS, stops);
  if (trail.here?.key === key) tell(around(steps(), stops, key));
}
export function leave(key: string) { if (trail.here?.key === key) tell(NOWHERE); }

export function saveSpot(key: string, spot: Spot) { write(SPOTS, { ...read<Record<string, Spot>>(SPOTS, {}), [key]: spot }); }
/** Whether the chat now open was returned to, so it opens where it was left and not at the message in its address. */
export const wasReturnedTo = () => returned !== null && returned === stepKey();

/** For rewriting the address in the Workshop: a state of our own, so Next notices the change (it ignores its own), that
 *  still says which thread this step has open, and its name where the browser gives it none. */
export function freshState() {
  const { villageThread, villageStop } = (window.history.state ?? {}) as { villageThread?: string; villageStop?: string };
  return { ...(villageThread && { villageThread }), ...(villageStop && { villageStop }) };
}

/** This step is a sheet over a chat (the search), about to lead somewhere: it's that chat too, left at the same spot, for
 *  when Back returns to it. */
export function sameStop() {
  const from = trail.here, key = stepKey();
  if (!from || !key || key === from.key) return;
  const spot = read<Record<string, Spot>>(SPOTS, {})[from.key];
  write(STOPS, [...read<Stop[]>(STOPS, []).filter((s) => s.key !== key), { ...from, key }].slice(-MAX));
  if (spot) saveSpot(key, spot);
}

/** What saves the open chat's spot, run just before the header leaves it. */
export function onLeaving(fn: () => void) { flush = fn; return () => { if (flush === fn) flush = () => {}; }; }

/** Goes to the chat or page before or after this one, by its own step in the history. */
export function go(way: 'back' | 'forward') {
  const to = way === 'back' ? trail.prev : trail.next;
  if (!to) return;
  flush();
  // A game's page left for one outside the game: it may still be filling in when it's back, so it waits for its spot (BackSpot.tsx).
  const spot = isPage(to.id) ? readSpot() : null;
  if (spot && spot.href.split('#')[0] === to.href) askRestore(spot);
  const n = nav();
  if (!n) { if (way === 'back') window.history.back(); else window.history.forward(); return; }
  const quiet = () => { /* another tap got there first */ };
  const moved = n.traverseTo(to.key);
  moved.committed.catch(quiet);
  moved.finished.catch(quiet);
}
