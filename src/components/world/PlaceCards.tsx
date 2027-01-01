'use client';

import { useCallback, useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import type { Block, Entry } from '@/data/pages';
import { ScrollRow } from '@/components/ScrollRow';
import { EntryAnchor } from '@/components/app/EntryAnchor';
import { EntryIcon } from '@/components/app/EntryIcon';
import { FOUND, entryMark } from '@/components/app/find-entry';
import { cutOf, holdMark, PlayMarks, usePlay } from '@/components/app/MyPlay';
import { cardAt } from '@/lib/place-row';

// A map's places as cards in one row under it (Build 80, docs/blocks/world.md, "The places under the map"), so the map stays in view while
// you look through them. Pointing at a card, tapping it or swiping to it lights its pin. A lit card opens the place.

/** The places in the order they stand, under the names of their groups ('' with no name over them). */
export type PlaceGroups = [name: string, places: Entry[]][];

/** How long a swiped row is still (ms) before the card it stopped on lights up. */
const STILL = 120;

export function PlaceCards({ block, groups, color, lit = null, hovered = null, onLight, onHover, pinned, cleared, onOpen }: {
  block: Block; groups: PlaceGroups;
  /** The Page's color. */
  color: string;
  /** The picked place: its pin is lit, and its card is in view. */
  lit?: string | null;
  /** The one under the mouse, or reached with the keyboard. */
  hovered?: string | null;
  onLight?: (id: string) => void;
  onHover?: (id: string | null) => void;
  /** Whether a place has a pin to light. One without opens at once. */
  pinned: (e: Entry) => boolean;
  cleared: (e: Entry) => boolean;
  onOpen: (e: Entry) => void;
}) {
  const play = usePlay();
  const box = useRef<HTMLDivElement>(null);
  /** A finger moves the row (`by`), is still on it (`down`), and has moved it (`moved`). Over once the row is still: a filter that makes
   *  the row shorter moves it too, and that's nobody pointing at a card. */
  const hand = useRef({ by: false, down: false, moved: false });
  const letGo = useCallback(() => { hand.current = { by: false, down: hand.current.down, moved: false }; }, []);
  /** What lit a card, when it was this row: a swipe that stopped on it, which leaves it where it is, or a tap. */
  const here = useRef<{ id: string; by: 'swipe' | 'tap' } | null>(null);
  const latest = useRef({ lit, onLight });
  useEffect(() => { latest.current = { lit, onLight }; });

  /** Brings a card to the middle of the row, or after a tap only as far as it takes to show it whole, so the next tap in the same spot is
   *  still on it. Only the row moves, never the page. */
  const bring = useCallback((id: string, tapped = false) => {
    const row = box.current?.querySelector<HTMLElement>('.chip-strip'), card = row?.querySelector<HTMLElement>(`[data-place-card="${CSS.escape(id)}"]`);
    if (!row || !card) return;
    letGo();
    const r = row.getBoundingClientRect(), c = card.getBoundingClientRect();
    const by = !tapped ? c.left - r.left - (r.width - c.width) / 2 : c.left < r.left ? c.left - r.left : Math.max(0, c.right - r.right);
    if (Math.abs(by) > 1) row.scrollTo({ left: row.scrollLeft + by, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [letGo]);
  useEffect(() => {
    const mine = here.current?.id === lit ? here.current : null;
    here.current = null;
    if (lit && mine?.by !== 'swipe') bring(lit, mine?.by === 'tap');
  }, [lit, bring]);

  useEffect(() => {
    const el = box.current, row = el?.querySelector<HTMLElement>('.chip-strip');
    if (!el || !row) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stopped = () => {
      const { by, down, moved } = hand.current;
      if (!down) letGo();
      if (!by || !moved) return;
      const from = row.getBoundingClientRect().left - row.scrollLeft;
      const cards = [...row.querySelectorAll<HTMLElement>('[data-place-card]')];
      const at = cards[cardAt(cards.map((c) => { const r = c.getBoundingClientRect(); return r.left + r.width / 2 - from; }), row.scrollLeft, row.clientWidth, row.scrollWidth)];
      const id = at?.dataset.placeCard;
      if (!id || !('pin' in at.dataset) || id === latest.current.lit) return;
      here.current = { id, by: 'swipe' };
      latest.current.onLight?.(id);
    };
    const settle = () => { clearTimeout(timer); timer = setTimeout(stopped, STILL); };
    const touch = () => { hand.current = { by: true, down: true, moved: false }; };
    // A flick goes on moving after the finger has left: each scroll puts the end off.
    const lift = () => { hand.current.down = false; settle(); };
    const onScroll = () => { if (hand.current.by) hand.current.moved = true; settle(); };
    // The Page's search found one of these: it may be far along the row (find-entry.ts).
    const onFound = (e: Event) => {
      const at = (e.target as HTMLElement).closest<HTMLElement>('[data-place-card]'), id = at?.dataset.placeCard;
      if (!at || !id) return;
      bring(id);
      if ('pin' in at.dataset) latest.current.onLight?.(id);
    };
    row.addEventListener('touchstart', touch, { passive: true });
    for (const end of ['touchend', 'touchcancel']) row.addEventListener(end, lift, { passive: true });
    row.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener(FOUND, onFound);
    return () => { clearTimeout(timer); row.removeEventListener('touchstart', touch); for (const end of ['touchend', 'touchcancel']) row.removeEventListener(end, lift); row.removeEventListener('scroll', onScroll); el.removeEventListener(FOUND, onFound); };
  }, [bring, letGo]);

  return (
    <div ref={box} data-place-cards data-capture-hide className="mt-1.5 [contain:inline-size]">
      <ScrollRow label={`Places in ${block.title}`} role="group" chips={groups.reduce((n, [, es]) => n + es.length, 0)} className="-mx-1 flex gap-4 px-1 py-1">
        {groups.map(([name, places]) => (
          <div key={name || '-'} role={name ? 'group' : undefined} aria-label={name || undefined} className="flex shrink-0 flex-col">
            {/* The name stays at the row's start while its cards go by. */}
            {name && <p data-place-group aria-hidden="true" className="sticky left-0 mb-1 w-fit max-w-52 truncate px-1 text-sm font-bold">{name} <span className="font-normal text-muted">{places.length}</span></p>}
            <ul className="flex flex-1 gap-2">
              {places.map((e) => {
                const has = pinned(e), on = lit === e.id || hovered === e.id, marks = play?.of(block, e), done = cleared(e);
                return (
                  <li key={e.id} data-place-card={e.id} {...(has ? { 'data-pin': '' } : {})} {...(on ? { 'data-lit': '' } : {})} {...entryMark(block.id, e.id)} {...holdMark(marks)} className="flex w-52 shrink-0 data-found:-outline-offset-3!">
                    <EntryAnchor block={block} entry={e}
                      // A key press (0) or a mouse is a choice already: only a finger has nothing to point with, so its first tap points.
                      onOpen={(ev) => { letGo(); if (on || !has || !onLight || ev.detail === 0 || (ev.nativeEvent as PointerEvent).pointerType === 'mouse') onOpen(e); else { here.current = { id: e.id, by: 'tap' }; onLight(e.id); } }}
                      onPointerEnter={(ev) => { if (ev.pointerType === 'mouse' && has) onHover?.(e.id); }} onPointerLeave={(ev) => { if (ev.pointerType === 'mouse') onHover?.(null); }}
                      onFocus={(ev) => { if (has && ev.currentTarget.matches(':focus-visible')) onHover?.(e.id); }} onBlur={() => onHover?.(null)}
                      className={'flex w-full flex-col gap-1.5 rounded-2xl p-2.5 text-left ' + (on ? 'bg-[color-mix(in_srgb,var(--signal)_24%,var(--card))] ring-2 ring-signal' : 'bg-card-2 ring-1 ring-line')}>
                      <span className="flex items-center gap-2.5">
                        <EntryIcon entry={e} block={block} size="sm" color={color} cut={cutOf(marks)} />
                        <span className="min-w-0 flex-1">
                          <span data-row-name className="line-clamp-2 font-bold leading-tight">{e.name}</span>
                          <PlayMarks marks={marks} />
                        </span>
                      </span>
                      {e.description && <span className="line-clamp-1 text-sm text-muted">{e.description}</span>}
                      {/* Always there, so a card doesn't change size as it lights up. */}
                      <span className="mt-auto flex h-6 items-center gap-2 text-xs font-bold text-muted">
                        {e.stat && <span className="max-w-full shrink-0 truncate">{e.stat}</span>}
                        {done && <span className="inline-flex shrink-0 items-center gap-1"><Check size={13} strokeWidth={3} aria-hidden="true" /> Cleared</span>}
                        {!has && onLight && <span className="min-w-0 truncate font-normal">Not on the map yet</span>}
                        {has && <span aria-hidden={!on} className={'ml-auto shrink-0 rounded-full bg-ink px-2.5 py-1 text-white ' + (on ? '' : 'invisible')}>Open</span>}
                      </span>
                    </EntryAnchor>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </ScrollRow>
    </div>
  );
}
