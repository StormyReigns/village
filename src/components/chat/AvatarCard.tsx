'use client';

import Link from 'next/link';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import { Award, ChevronRight, Hammer, Sparkles } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { rankFor, useBuilderRanks } from '@/components/BuilderName';
import { useGames } from '@/components/GamesProvider';
import { SkinPortal } from '@/components/SkinPortal';
import { AVATAR_CARD, avatarLabel, cardGame, highlights, type Highlight, type LiveTable } from '@/lib/avatar-card';
import type { Place } from '@/lib/chat-data';
import { HOME_MOTION } from '@/lib/home-motion';
import { seedLine } from '@/lib/seed-lines';
import { avatars, closeCard, listen, openCard, sawCard, stateOf } from './idle-card';

interface Person { id: string; name: string; username: string; avatarUrl?: string | null }

let table: Promise<LiveTable> | null = null;
/** What every builder has live, read once a visit (null until it arrives). */
function useLiveTable(): LiveTable | null {
  const [got, setGot] = useState<LiveTable | null>(null);
  useEffect(() => {
    let live = true;
    table ??= fetch('/api/highlights').then((r): Promise<LiveTable> | LiveTable => (r.ok ? r.json() : {})).catch(() => { table = null; return {}; });
    table.then((t) => { if (live) setGot(t); });
    return () => { live = false; };
  }, []);
  return got;
}

/** Someone else's avatar in a chat: a tap opens the card of what they built; so does stopping on their message
 *  (idle-card.ts). A screen reader hears the same highlights as its name. */
export function AvatarButton({ person, place, size }: { person: Person; place: Place; size: number }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const state = useSyncExternalStore(listen, () => stateOf(id), () => null);
  const ranks = useBuilderRanks(), live = useLiveTable(), games = useGames();
  const game = cardGame(place);
  // A made-up villager (the seed content) has a playful line instead: they never build anything.
  const line = seedLine(person.id);
  const list = useMemo((): Highlight[] | null => (line ? [{ kind: 'title', text: line }] : ranks && live
    ? highlights(live[person.id], rankFor({ id: person.id, name: person.name }, ranks), game, (g) => games.find((x) => x.id === g)?.shortTitle ?? g)
    : null), [line, ranks, live, games, game, person.id, person.name]);

  const any = list ? list.length > 0 : undefined;
  useEffect(() => {
    const el = button.current;
    if (!el) return;
    avatars.set(el, { avatar: id, person: person.id, any });
    return () => { avatars.delete(el); };
  }, [id, person.id, any]);
  // Its message left the page: the card goes with it.
  useEffect(() => () => { if (stateOf(id)) closeCard(true); }, [id]);

  return (
    <>
      <button ref={button} type="button" data-avatar="" aria-label={avatarLabel(person.name, list ?? [])} aria-expanded={state !== null && state !== 'leaving'}
        className="relative block rounded-full after:absolute after:-inset-1.5"
        onClick={() => {
          if (state === 'tap') { closeCard(); return; }
          sawCard(button.current!, person.id);
          openCard(id, 'tap');
        }}>
        <Avatar name={person.name} url={person.avatarUrl} size={size} />
      </button>
      {state && <Card person={person} list={list ?? []} state={state} avatar={button} />}
    </>
  );
}

const ICON = { built: Hammer, badge: Award, title: Sparkles };
const GAP = 6, EDGE = 8;

function Card({ person, list, state, avatar }: { person: Person; list: Highlight[]; state: 'idle' | 'tap' | 'leaving'; avatar: RefObject<HTMLButtonElement | null> }) {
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
    if (placed && state === 'tap' && avatar.current?.matches(':focus-visible')) box.current?.focus({ preventScroll: true });
  }, [placed, state, avatar]);

  useEffect(() => {
    const inside = (e: Event) => box.current?.contains(e.target as Node) || avatar.current?.contains(e.target as Node);
    const down = (e: PointerEvent) => { if (!inside(e)) closeCard(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (box.current?.contains(document.activeElement)) avatar.current?.focus({ preventScroll: true });
        closeCard();
      } else if (!inside(e)) closeCard();
    };
    const gone = () => closeCard(true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', gone);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', gone);
    };
  }, [avatar]);

  return (
    <SkinPortal>
      <Link ref={box} href={`/u/${person.username}`} data-avatar-card={state} onClick={() => closeCard()}
        className="avatar-card fixed z-(--z-pop) block w-max max-w-72 rounded-2xl bg-card px-3 py-2.5 text-ink shadow-soft ring-1 ring-line"
        style={{
          '--ac-ms': `${AVATAR_CARD.slideMs}ms`, '--ac-ease': HOME_MOTION.ease, '--ac-from': at?.below ? '-1.25rem' : '1.25rem',
          left: at?.left ?? 0, top: at?.top ?? 0, transformOrigin: `${at?.x ?? 0}px ${at?.below ? '0%' : '100%'}`, visibility: at ? undefined : 'hidden',
        } as CSSProperties}>
        <span className="flex items-center gap-1 font-display text-base leading-tight">
          <span className="min-w-0 truncate">{person.name}</span><ChevronRight size={15} className="shrink-0 text-muted" aria-hidden="true" />
        </span>
        {list.length ? (
          <span className="mt-1.5 grid gap-1">
            {list.map((h) => {
              const Icon = ICON[h.kind];
              return <span key={h.text} data-highlight={h.kind} className="flex items-center gap-2 text-sm font-bold"><Icon size={14} className="shrink-0 text-muted" aria-hidden="true" />{h.text}</span>;
            })}
          </span>
        ) : <span className="mt-0.5 block text-sm text-muted">See their profile</span>}
      </Link>
    </SkinPortal>
  );
}
