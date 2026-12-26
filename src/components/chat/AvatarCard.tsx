'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import { Award, ChevronRight, Hammer, Sparkles } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { rankFor, useBuilderRanks } from '@/components/BuilderName';
import { useGames } from '@/components/GamesProvider';
import { SkinPortal } from '@/components/SkinPortal';
import { AVATAR_CARD, avatarLabel, cardGame, highlights, nameRole, type Highlight, type NameRole } from '@/lib/avatar-card';
import type { Place } from '@/lib/chat-data';
import { HOME_MOTION } from '@/lib/home-motion';
import { seedLine } from '@/lib/seed-lines';
import { useLiveTable } from './live-table';
import { closeCard, listen, stateOf, toggleCard } from './card-out';

interface Person { id: string; name: string; username: string; avatarUrl?: string | null }


const useCard = (card: string) => useSyncExternalStore(listen, () => stateOf(card), () => null);

/** An avatar in a chat, yours too: a tap opens the card of what they built. A screen reader hears the same highlights as its
 *  name. `card`: this message's own, shared with the name beside it (NameButton). */
export function AvatarButton({ card, person, place, size, own = false }: { card: string; person: Person; place: Place; size: number; own?: boolean }) {
  const button = useRef<HTMLButtonElement>(null);
  const state = useCard(card);
  const ranks = useBuilderRanks(), live = useLiveTable(), games = useGames();
  const game = cardGame(place);
  // A made-up villager (the seed content) has a playful line instead: they never build anything.
  const line = seedLine(person.id);
  const list = useMemo((): Highlight[] | null => (line ? [{ kind: 'title', text: line }] : ranks && live
    ? highlights(live[person.id], rankFor({ id: person.id, name: person.name }, ranks), game, (g) => games.find((x) => x.id === g)?.shortTitle ?? g)
    : null), [line, ranks, live, games, game, person.id, person.name]);

  // Its message left the page: the card goes with it.
  useEffect(() => () => { if (stateOf(card)) closeCard(true); }, [card]);

  return (
    <>
      <button ref={button} type="button" data-avatar="" data-card-of={card} aria-label={avatarLabel(person.name, list ?? [])} aria-expanded={state === 'out'}
        className="relative block rounded-full after:absolute after:-inset-1.5"
        onClick={() => toggleCard(card)}>
        <Avatar name={person.name} url={person.avatarUrl} size={size} />
      </button>
      {state && <Card role={nameRole(live?.[person.id], rankFor({ id: person.id, name: person.name }, ranks), game)} card={card} person={person} own={own} list={list ?? []} state={state} avatar={button} />}
    </>
  );
}

/** The name beside the avatar: a tap opens the same card. */
export function NameButton({ card, className = '', role, children }: { card: string; className?: string; role?: NameRole; children: string }) {
  return <button type="button" data-card-of={card} data-role={role} aria-expanded={useCard(card) === 'out'} onClick={() => toggleCard(card)} className={'text-left hover:underline ' + className}>{children}</button>;
}

const ICON = { built: Hammer, badge: Award, title: Sparkles };
const GAP = 6, EDGE = 8;
/** What was pressed to open the card: the name or the avatar. */
const opener = (card: string) => { const el = document.activeElement?.closest<HTMLElement>('[data-card-of]'); return el?.dataset.cardOf === card ? el : null; };

function Card({ card, person, own, role, list, state, avatar }: { card: string; person: Person; own: boolean; role: NameRole | null; list: Highlight[]; state: 'out' | 'leaving'; avatar: RefObject<HTMLButtonElement | null> }) {
  const box = useRef<HTMLAnchorElement>(null);
  const [at, setAt] = useState<{ left: number; top: number; x: number; below: boolean } | null>(null);

  // Over the message before, so the one being read stays in view; under the avatar at the top of the chat.
  useLayoutEffect(() => {
    const a = avatar.current?.getBoundingClientRect(), b = box.current;
    if (!a || !b) return;
    const ceiling = Math.max(EDGE, avatar.current!.closest('[data-chat-list]')?.getBoundingClientRect().top ?? 0);
    const below = a.top - GAP - b.offsetHeight < ceiling;
    const left = Math.max(EDGE, Math.min(a.left, window.innerWidth - b.offsetWidth - EDGE));
    setAt({ left, top: below ? a.bottom + GAP : a.top - GAP - b.offsetHeight, x: a.left + a.width / 2 - left, below });
  }, [avatar, list]);

  // Opened with the keyboard, the card is the next thing to press.
  const placed = at !== null;
  useEffect(() => {
    if (placed && state === 'out' && opener(card)?.matches(':focus-visible')) box.current?.focus({ preventScroll: true });
  }, [placed, state, card]);

  useEffect(() => {
    // The name and the avatar close it themselves.
    const inside = (e: Event) => box.current?.contains(e.target as Node) || (e.target as Element).closest?.<HTMLElement>('[data-card-of]')?.dataset.cardOf === card;
    const from = opener(card);
    const down = (e: PointerEvent) => { if (!inside(e)) closeCard(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (box.current?.contains(document.activeElement)) (from ?? avatar.current)?.focus({ preventScroll: true });
        closeCard();
      } else if (!inside(e)) closeCard();
    };
    const gone = () => closeCard(true);
    // Its message moved: not a chat holding its place while pictures load, nor a phone's Page bar gliding by itself.
    const top = () => avatar.current?.getBoundingClientRect().top ?? 0, was = top();
    const scrolled = () => { if (Math.abs(top() - was) > EDGE) closeCard(); };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', gone);
    window.addEventListener('scroll', scrolled, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', gone);
      window.removeEventListener('scroll', scrolled, true);
    };
  }, [avatar, card]);

  return (
    <SkinPortal>
      <Link ref={box} href={`/u/${person.username}`} data-avatar-card={state} onClick={() => closeCard()}
        className="avatar-card fixed z-(--z-pop) block w-max max-w-72 rounded-2xl bg-card px-3 py-2.5 text-ink shadow-soft ring-1 ring-line"
        style={{
          '--ac-ms': `${AVATAR_CARD.slideMs}ms`, '--ac-ease': HOME_MOTION.ease, '--ac-from': at?.below ? '-1.25rem' : '1.25rem',
          left: at?.left ?? 0, top: at?.top ?? 0, transformOrigin: `${at?.x ?? 0}px ${at?.below ? '0%' : '100%'}`, visibility: at ? undefined : 'hidden',
        } as CSSProperties}>
        <span className="flex items-center gap-1 font-display text-base leading-tight">
          <span data-role={role ?? undefined} className="chat-name min-w-0 truncate">{person.name}</span><ChevronRight size={15} className="shrink-0 text-muted" aria-hidden="true" />
        </span>
        {list.length ? (
          <span className="mt-1.5 grid gap-1">
            {list.map((h) => {
              const Icon = ICON[h.kind];
              return <span key={h.text} data-highlight={h.kind} className="flex items-center gap-2 text-sm font-bold"><Icon size={14} className="shrink-0 text-muted" aria-hidden="true" />{h.text}</span>;
            })}
          </span>
        ) : <span className="mt-0.5 block text-sm text-muted">{own ? 'See your profile' : 'See their profile'}</span>}
      </Link>
    </SkinPortal>
  );
}
