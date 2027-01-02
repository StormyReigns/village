'use client';

import { useCallback, useEffect, useSyncExternalStore, type RefObject } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { signedOut } from '@/components/asked';
import { browserClient } from '@/lib/supabase/browser';
import { onWhose } from '@/lib/whose';
import { placeOf, type Place } from '@/lib/chat-data';
import { Around, hereLine } from '@/lib/forum-live';
import { placeCode, placeFromCode } from '@/lib/chat-search';
import { pictureFolder } from '@/lib/forum';

// "12 here now" (Build 35, docs/forums.md, "Alive"): one presence line per forum, joined while the forum or any chat of it
// is on screen, left when it closes or the tab hides. All anyone sends is a random name for their browser, so two tabs
// count once and nobody can tell who it is. Browsers driven by a program (our own tests, crawlers) aren't people and
// never join.

const KEY = 'village:here';
let mine = '';
function myName(): string {
  try { mine ||= localStorage.getItem(KEY) ?? ''; } catch { /* storage unavailable: a name for this page */ }
  if (!mine) {
    mine = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(KEY, mine); } catch { /* as above */ }
  }
  return mine;
}

/** Long enough for the next page's header to take over from this one's. */
const HANDOVER_MS = 1000;

class Room {
  /** Those with the forum open, who are counted; and those only reading the number (the home's feed), who aren't. */
  private open = { here: 0, watching: 0 };
  private joined = false;
  private counted = false;
  private around = new Around();
  private line: RealtimeChannel | null = null;
  private leaving: Promise<unknown> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  words = '';
  private topic: string;
  constructor(topic: string) { this.topic = topic; }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private anyone = () => this.open.here + this.open.watching > 0;
  private wanted = () => this.anyone() && document.visibilityState === 'visible';

  enter(as: 'here' | 'watching' = 'here') {
    // Adding the same listener twice is one listener.
    document.addEventListener('visibilitychange', this.look);
    this.open[as] += 1;
    this.look();
    return () => {
      this.open[as] -= 1;
      setTimeout(() => {
        if (!this.anyone()) document.removeEventListener('visibilitychange', this.look);
        this.look();
      }, HANDOVER_MS);
    };
  }

  /** On the line, say you're here only while the forum is open. */
  private count() {
    const line = this.line, here = this.open.here > 0;
    if (!line || !this.joined || this.counted === here) return;
    this.counted = here;
    (here ? line.track({}) : line.untrack()).catch(() => {});
  }

  private look = () => {
    const db = browserClient();
    if (!db || navigator.webdriver) return;
    if (this.wanted()) {
      if (this.line) { this.count(); return; }
      // The same line can't be joined again until it's been left.
      if (this.leaving) { this.leaving.then(this.look); return; }
      const line = db.channel(`here:${this.topic}`, { config: { presence: { key: myName() } } });
      this.line = line;
      line.on('presence', { event: 'sync' }, () => { if (this.line === line) this.saw(Object.keys(line.presenceState())); })
        .subscribe((status) => { if (status === 'SUBSCRIBED' && this.line === line) { this.joined = true; this.counted = false; this.count(); } });
    } else if (this.line) {
      const line = this.line;
      this.line = null;
      this.joined = this.counted = false;
      this.saw([]);
      const left: Promise<unknown> = db.removeChannel(line).catch(() => {}).then(() => { if (this.leaving === left) this.leaving = null; });
      this.leaving = left;
    }
  };

  private saw(present: string[]) { this.around.sync(present, Date.now()); this.tell(); }
  private tell = () => {
    clearTimeout(this.timer);
    const now = Date.now(), words = hereLine(this.around.count(now)), next = this.around.next(now);
    if (next !== null) this.timer = setTimeout(this.tell, next + 20);
    if (words === this.words) return;
    this.words = words;
    this.listeners.forEach((fn) => fn());
  };
}

const rooms = new Map<string, Room>();
const roomOf = (place: Place) => {
  const topic = pictureFolder(place);
  let r = rooms.get(topic);
  if (!r) { r = new Room(topic); rooms.set(topic, r); }
  return r;
};

/** Counts you in while `box` (the forum's or chat's line) is on the page. A chat kept but hidden, as on the Workshop's
 *  other tabs on a phone, isn't open. `list`: a list that's only read while signed out, with no line (docs/database-use.md, "Signed out"). */
export function useBeHere(place: Place, box: RefObject<HTMLElement | null>, list = false) {
  const scope = place.scope, game = place.scope === 'game' ? place.game : null;
  useEffect(() => {
    const el = box.current;
    if (!el || game === '') return;
    const room = roomOf(placeOf(scope, game)!);
    let leave: (() => void) | null = null;
    const look = () => {
      const open = el.offsetWidth > 0 && !(list && signedOut());
      if (open && !leave) leave = room.enter();
      else if (!open && leave) { leave(); leave = null; }
    };
    const watch = new ResizeObserver(look);
    watch.observe(el);
    look();
    const off = list ? onWhose(look) : null;
    return () => { watch.disconnect(); off?.(); leave?.(); };
  }, [scope, game, box, list]);
}

/** Listens to these forums for their "here now" without being counted in any (the home's feed, Build 37; the forum home, Build 62). */
export function useWatchHere(places: Place[]) {
  const list = [...new Set(places.map(placeCode))].sort().join(' ');
  useEffect(() => {
    const leave = list.split(' ').filter(Boolean).map((code) => roomOf(placeFromCode(code)).enter('watching'));
    return () => leave.forEach((go) => go());
  }, [list]);
}

/** "12 here now", or nothing. */
export function useHereLine(place: Place): string {
  const room = roomOf(place);
  return useSyncExternalStore(room.subscribe, useCallback(() => room.words, [room]), () => '');
}
