'use client';

import { useCallback, useEffect, useSyncExternalStore, type RefObject } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { browserClient } from '@/lib/supabase/browser';
import { placeOf, type Place } from '@/lib/chat-data';
import { Around, hereLine } from '@/lib/forum-live';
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
  private users = 0;
  private around = new Around();
  private line: RealtimeChannel | null = null;
  private leaving: Promise<unknown> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  words = '';
  private topic: string;
  constructor(topic: string) { this.topic = topic; }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private wanted = () => this.users > 0 && document.visibilityState === 'visible';

  enter() {
    this.users += 1;
    if (this.users === 1) document.addEventListener('visibilitychange', this.look);
    this.look();
    return () => {
      this.users -= 1;
      setTimeout(() => {
        if (this.users) return;
        document.removeEventListener('visibilitychange', this.look);
        this.look();
      }, HANDOVER_MS);
    };
  }

  private look = () => {
    const db = browserClient();
    if (!db || navigator.webdriver) return;
    if (this.wanted()) {
      if (this.line) return;
      // The same line can't be joined again until it's been left.
      if (this.leaving) { this.leaving.then(this.look); return; }
      const line = db.channel(`here:${this.topic}`, { config: { presence: { key: myName() } } });
      this.line = line;
      line.on('presence', { event: 'sync' }, () => { if (this.line === line) this.saw(Object.keys(line.presenceState())); })
        .subscribe((status) => { if (status === 'SUBSCRIBED' && this.line === line) line.track({}).catch(() => {}); });
    } else if (this.line) {
      const line = this.line;
      this.line = null;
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
 *  other tabs on a phone, isn't open. */
export function useBeHere(place: Place, box: RefObject<HTMLElement | null>) {
  const scope = place.scope, game = place.scope === 'game' ? place.game : null;
  useEffect(() => {
    const el = box.current;
    if (!el || game === '') return;
    const room = roomOf(placeOf(scope, game)!);
    let leave: (() => void) | null = null;
    const look = () => {
      const open = el.offsetWidth > 0;
      if (open && !leave) leave = room.enter();
      else if (!open && leave) { leave(); leave = null; }
    };
    const watch = new ResizeObserver(look);
    watch.observe(el);
    look();
    return () => { watch.disconnect(); leave?.(); };
  }, [scope, game, box]);
}

/** "12 here now", or nothing. */
export function useHereLine(place: Place): string {
  const room = roomOf(place);
  return useSyncExternalStore(room.subscribe, useCallback(() => room.words, [room]), () => '');
}
