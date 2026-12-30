'use client';

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Place } from '@/lib/chat-data';
import { useBeHere } from './here';

// The right end of the header's path strip (PageLine.tsx; 2026-12-30). A chat that is the page puts its small buttons there
// (Follow, Fix, the search), so the path and the chat's own line are one row, not two. The header is drawn by the page's layout, so the
// chat finds the place here. Next keeps a screen you've left in the page, with its own header: each place says whether it's in use.
let slots: HTMLElement[] = [];
const listeners = new Set<() => void>();
const say = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const latest = () => slots.at(-1) ?? null;

export function StripSlot() {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const mine = el.current!;
    slots = [...slots, mine];
    say();
    return () => { slots = slots.filter((s) => s !== mine); say(); };
  }, []);
  return <div ref={el} className="strip-tools" />;
}

/** What an open chat offers, on the strip. Whoever has it on screen counts as here (here.ts). */
export function StripTools({ id, place, children }: { id: string; place: Place; children: ReactNode }) {
  const slot = useSyncExternalStore(subscribe, latest, () => null);
  // The screen's own effects are off while Next has it put away; its buttons go with them.
  const [on, setOn] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- shown only while this screen is
  useLayoutEffect(() => { setOn(true); return () => setOn(false); }, []);
  return slot && on ? createPortal(<Tools id={id} place={place}>{children}</Tools>, slot) : null;
}

function Tools({ id, place, children }: { id: string; place: Place; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useBeHere(place, box);
  return <div ref={box} data-chat-header={id} className="flex items-center">{children}</div>;
}
