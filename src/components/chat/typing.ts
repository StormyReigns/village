'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { LIVE, Typers, TypingPace, typingLine, type TypingNote } from '@/lib/forum-live';

// Who's typing in a chat (Build 35, docs/forums.md, "Alive"). It travels on the live line the chat already has
// (useWorkshop), as broadcasts: nothing is stored, and no line is opened for it.

export class TypingRoom {
  private typers = new Typers();
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Puts a note on the chat's line, while there is one. */
  private send: ((n: TypingNote) => void) | null = null;
  connect(send: ((n: TypingNote) => void) | null) { this.send = send; }
  say(n: TypingNote) { this.send?.(n); }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  hear(n: TypingNote, name: string) { this.typers.hear(n, name, Date.now()); this.tell(); }
  /** Their message is in, or they said they stopped. */
  stop(by: string) { this.typers.stop(by); this.tell(); }
  line = (chat: string) => typingLine(this.typers.names(chat, Date.now()));
  private tell = () => {
    clearTimeout(this.timer);
    const next = this.typers.tidy(Date.now());
    if (next !== null) this.timer = setTimeout(this.tell, next + 20);
    this.listeners.forEach((fn) => fn());
  };
}

/** An open chat's typing: the words over its box, and what the box calls as it's typed in (`true`), emptied or sent. */
export function useTyping(room: TypingRoom, chat: string, me: string | null | undefined) {
  const line = useSyncExternalStore(room.subscribe, useCallback(() => room.line(chat), [room, chat]), () => '');
  const mine = useRef<{ pace: TypingPace; timer?: ReturnType<typeof setTimeout>; on: boolean }>(null);
  const onTyping = useCallback((typing: boolean) => {
    if (!me) return;
    const m = mine.current ??= { pace: new TypingPace(), on: false };
    clearTimeout(m.timer);
    const stop = () => { if (m.on) room.say({ by: me, in: chat, stop: true }); m.on = false; };
    if (!typing) { stop(); return; }
    m.timer = setTimeout(stop, LIVE.typingClearMs);
    if (m.pace.key(Date.now())) { m.on = true; room.say({ by: me, in: chat }); }
  }, [room, chat, me]);
  // Leaving the chat, or signing out: not typing in it any more.
  useEffect(() => () => onTyping(false), [onTyping]);
  return { line, onTyping };
}
