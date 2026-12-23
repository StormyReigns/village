'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { GESTURE } from '@/lib/home-gesture';
import { HOME_MOTION } from '@/lib/home-motion';
import { Overlay } from '@/components/Overlay';
import { useHint } from '@/components/useHint';
import { Popover } from '@/app/g/[game]/workshop/chat/Popover';

// A message's menu (Build 30, docs/chat.md): the Home button's hold menu, for a message. Held with a finger, the message
// lifts off a dimmed page with the menu under it; with a mouse the same menu opens at the pointer (right-click) or
// beside the "…".

/** The Home button's motion (src/lib/home-motion.ts), for a chat's messages and their menu (`.msg*` in globals.css). */
export const HOLD_VARS = {
  '--hm-ease': HOME_MOTION.ease, '--hm-menu': `${HOME_MOTION.menuMs}ms`, '--hm-hint': `${HOME_MOTION.idleHintMs}ms`,
  '--hm-hold-fill': `${GESTURE.holdMs - HOME_MOTION.ringDelayMs}ms`,
} as CSSProperties;

export type MenuWay = 'hold' | 'more' | { x: number; y: number };
const LABEL = 'Message options';

export function MessageMenu({ way, row, more, onClose, children }: {
  /** How it was opened: a finger's hold, the "…", or a right-click at a point. Null: closed. */
  way: MenuWay | null;
  row: RefObject<HTMLElement | null>; more: RefObject<HTMLElement | null>;
  onClose: () => void; children: ReactNode;
}) {
  if (way === 'hold') return <Overlay onClose={onClose} className="bg-ink/40 backdrop-blur-[2px]" data-message-menu="hold"><Held row={row} onClose={onClose}>{children}</Held></Overlay>;
  return (
    <Popover anchor={more} at={typeof way === 'object' && way ? way : undefined} open={way !== null} onClose={onClose} label={LABEL} boxClassName="hb-menu" style={HOLD_VARS}>
      {children}
    </Popover>
  );
}

const GAP = 8, EDGE = 12;

function Held({ row, onClose, children }: { row: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), copy = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState<{ left: number; width: number; top: number; height: number; from: number; skip: number; menu: number } | null>(null);

  useLayoutEffect(() => {
    const el = row.current, list = el?.closest<HTMLElement>('[data-chat-list]');
    if (!el || !copy.current || !box.current) return;
    // The message itself can't rise above the dim (it's inside its list), so a picture of it does.
    const twin = el.cloneNode(true) as HTMLElement;
    for (const x of [twin, ...twin.querySelectorAll('[id]')]) x.removeAttribute('id');
    twin.removeAttribute('data-message');
    twin.querySelectorAll('[data-message-tools]').forEach((x) => x.remove());
    copy.current.replaceChildren(twin);
    // The finger is still down on the list: it mustn't scroll behind the menu.
    const overflow = list?.style.overflowY ?? '';
    if (list) list.style.overflowY = 'hidden';
    const r = el.getBoundingClientRect(), l = list?.getBoundingClientRect() ?? r;
    const top = Math.max(r.top, l.top), seen = Math.max(24, Math.min(r.bottom, l.bottom) - top);
    const place = () => {
      if (!box.current) return;
      const screen = window.visualViewport?.height ?? window.innerHeight, h = box.current.offsetHeight;
      const height = Math.min(seen, Math.max(48, screen - h - GAP - 2 * EDGE));
      const y = Math.max(EDGE, Math.min(top, screen - EDGE - h - GAP - height));
      setAt({ left: r.left, width: r.width, top: y, height, from: top - y, skip: top - r.top, menu: y + height + GAP });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(box.current);
    window.visualViewport?.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      window.visualViewport?.removeEventListener('resize', place);
      if (list) list.style.overflowY = overflow;
    };
  }, [row]);

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [onClose]);

  return (
    <>
      <div aria-hidden="true" inert data-held-message className="msg-lift fixed overflow-hidden rounded-xl bg-card text-ink shadow-soft"
        style={{ ...HOLD_VARS, '--from': `${at?.from ?? 0}px`, left: at?.left, width: at?.width, top: at?.top, height: at?.height, visibility: at ? undefined : 'hidden' } as CSSProperties}>
        <ul ref={copy} style={{ transform: `translateY(${-(at?.skip ?? 0)}px)` }} />
      </div>
      <div ref={box} role="dialog" aria-modal="true" aria-label={LABEL} tabIndex={-1} onClick={(e) => e.stopPropagation()}
        className="hb-menu fixed left-4 rounded-2xl bg-card p-1 text-ink shadow-soft outline-none ring-1 ring-line"
        style={{ ...HOLD_VARS, top: at?.menu ?? 0, visibility: at ? undefined : 'hidden' }}>
        {children}
      </div>
    </>
  );
}

/** The hint that messages can be held: after a pause in a chat, a message near the bottom slides aside and shows the
 *  reactions behind it. Touch screens only (a mouse has the "…"), three times at most, never again once the menu was opened. */
export const HOLD_HINT = { name: 'message-hold', afterMs: 2500, max: 3, polite: true } as const;

/** The message to nudge right now, if any. `on`: the chat has loaded and has messages this person can react to. */
export function usePeek(chat: string, on: boolean): number | null {
  // `on` only turns true in the browser. With reduced motion there's no nudge, so none is counted as shown.
  const able = on && matchMedia('(hover: none)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { showing } = useHint(HOLD_HINT.name, able ? chat : null, HOLD_HINT);
  const [id, setId] = useState<number | null>(null);
  const find = useCallback(() => {
    const list = document.querySelector<HTMLElement>(`[data-chat-list="${CSS.escape(chat)}"]`), l = list?.getBoundingClientRect();
    const whole = l && [...list!.querySelectorAll<HTMLElement>('[data-message]')].filter((m) => {
      const r = m.getBoundingClientRect();
      return r.top >= l.top && r.bottom <= Math.min(l.bottom, window.innerHeight) + 1;
    });
    setId(whole?.length ? Number(whole.at(-1)!.dataset.message) : null);
  }, [chat]);
  useEffect(() => {
    if (!showing) return;
    const f = requestAnimationFrame(find);
    return () => cancelAnimationFrame(f);
  }, [showing, find]);
  return showing ? id : null;
}
