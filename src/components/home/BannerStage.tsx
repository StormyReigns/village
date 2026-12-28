'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MapPin } from 'lucide-react';
import { Piece } from '@/components/Piece';
import { BlockIcon } from '@/components/Icon';
import { SymbolBadge } from '@/components/GameSymbol';
import { SUPABASE_URL } from '@/lib/supabase/config';
import { MAP_PICTURES } from '@/lib/world-map';
import { checkWords } from '@/lib/checks';
import { BANNER_MAX, pickCards, type BannerCard, type BannerPart } from '@/lib/banner';
import { PACE, STEP_ORDER, type PaceStep } from '@/lib/banner-pace';

// The front page banner's centrepiece (Build 19, docs/home.md; calmer, and one card on phones, Build 21): a real
// published Draft as a small card. It waits on the builders' side as a ghost (the violet dashed edge and hatch of
// Build 14, its "saw this" count) and, on a computer, slides across the line. The part it changed fills in (bars fill,
// a picture snaps in, symbols or a pin appear), its edge turns solid and "Added by <builder>" shows. On a phone it
// changes in place and the hatching behind it fades away, so it ends as a player's entry. Then the next. Every timing
// is in src/lib/banner-pace.ts. With reduced motion: the finished card, still, and no autoplay.

const reduceQuery = '(prefers-reduced-motion: reduce)';
/** Where the banner has its diagonal (the same width as `lg` in the banner's layout). */
const wideQuery = '(min-width: 64rem)';
const subscribeTo = (query: string) => (fn: () => void) => { const m = matchMedia(query); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); };
const subscribeMotion = subscribeTo(reduceQuery), subscribeWide = subscribeTo(wideQuery);
/** True when the player asked for less motion; false on the server. */
function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, () => matchMedia(reduceQuery).matches, () => false);
}
/** True on a computer, where the card crosses the diagonal; false on narrower screens and on the server. */
function useWide() {
  return useSyncExternalStore(subscribeWide, () => matchMedia(wideQuery).matches, () => false);
}

/** The step after this one. On a phone the card has no line to cross: it changes in place. */
function nextStep(step: PaceStep, wide: boolean): PaceStep {
  const next = STEP_ORDER[(STEP_ORDER.indexOf(step) + 1) % STEP_ORDER.length];
  return next === 'cross' && !wide ? 'fill' : next;
}

export function BannerStage({ live, fallback, max = BANNER_MAX, pending = false, inPlace = false, onEnd }: {
  live: BannerCard[]; fallback: BannerCard[]; max?: number;
  /** Still loading: the split outline, the loading look, where the first ghost will wait. */
  pending?: boolean;
  /** The card changes where it is at every width, as on a phone (the new home, Build 37). */
  inPlace?: boolean;
  /** Plays one card, stops on it and says so. Never with reduced motion: that card is finished and still from the start. */
  onEnd?: () => void;
}) {
  // Picked at random in the browser, after the page shows: the server's copy is cached for everyone.
  const [cards, setCards] = useState<BannerCard[] | null>(null);
  useEffect(() => {
    if (!pending) setCards(pickCards(live, fallback, { max })); // eslint-disable-line react-hooks/set-state-in-effect -- a random pick, made once per visit in the browser
  }, [live, fallback, max, pending]);
  const reduced = useReducedMotion();
  const wide = useWide() && !inPlace;
  const [at, setAt] = useState(0);
  const [step, setStep] = useState<PaceStep>('ghost');
  const stage = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  // Only moving while it's on screen and the tab is in front.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [cards]);
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const on = () => setShown(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  const running = Boolean(cards && cards.length && !reduced && inView && shown);
  useEffect(() => {
    if (!running || !cards) return;
    const t = setTimeout(() => {
      if (onEnd && step === 'done') { onEnd(); return; }
      if (step === 'leave') setAt((n) => (n + 1) % cards.length);
      setStep(nextStep(step, wide));
    }, PACE[step]);
    return () => clearTimeout(t);
  }, [running, step, cards, wide, onEnd]);
  // Nothing to play.
  useEffect(() => { if (cards && !cards.length) onEnd?.(); }, [cards, onEnd]);

  if (!cards) return <div ref={stage} className="banner-stage" aria-hidden="true"><div className="banner-slot"><Piece size={40} outline /></div></div>;
  if (!cards.length) return <div ref={stage} className="banner-stage" />;

  const card = cards[at % cards.length];
  // Reduced motion: the finished card, where it lands.
  const now: PaceStep = reduced ? 'done' : step;
  const crossed = now !== 'ghost';
  // The part fills in first, then the edge turns solid.
  const filled = now !== 'ghost' && now !== 'cross';
  const solid = filled && now !== 'fill';
  // Computers only: the next ghost waiting behind this one, and the one after it as a blank edge. Each is opaque and
  // sits under the one in front of it (z-index by depth), and only the nearest has a face, so two names never show one
  // over the other (Build 21: they were see-through and the deeper one was drawn on top). The nearest wears the same
  // ghost face the card will have, so when it steps up nothing cross-fades. On a phone: one card, no stack.
  const queue = reduced || !wide ? [] : [1, 2].map((n) => cards[(at + n) % cards.length]).filter((c) => c && c.id !== card.id).slice(0, cards.length > 2 ? 2 : 1);

  return (
    <div ref={stage} className="banner-stage" data-step={now}>
      {queue.map((c, n) => (
        <div key={`${c.id}.${n}`} aria-hidden="true" data-banner-queued={n + 1} className="banner-card banner-queued ghost-part" style={{ '--depth': n + 1 } as React.CSSProperties}>
          {n === 0 && <CardFace card={c} solid={false} filled={false} narrow={wide} />}
        </div>
      ))}
      <Link key={`${card.id}.${at}`} href={card.href} data-banner-card={card.id} data-state={solid ? 'entry' : 'ghost'}
        aria-label={solid ? `${card.name}, ${card.game}: ${card.part.label.toLowerCase()} by ${card.by.name}. Open it` : `${card.name}, ${card.game}: ${card.part.label.toLowerCase()}, waiting to be checked. Open it`}
        className={'banner-card banner-moving ' + (solid ? 'is-solid' : 'ghost-part') + (crossed ? ' is-crossed' : '') + (now === 'leave' ? ' is-leaving' : '')}>
        <CardFace card={card} solid={solid} filled={filled} narrow={wide} />
      </Link>
    </div>
  );
}

/** `narrow`: the old home's cards on a computer, small enough to cross the diagonal. */
function CardFace({ card, solid, filled, narrow }: { card: BannerCard; solid: boolean; filled: boolean; narrow: boolean }) {
  const { part, look } = card;
  return (
    <>
      <span className="flex min-w-0 items-start gap-2.5">
        {part.kind === 'pin' ? <PinWindow part={part} filled={filled} /> : <CardPiece card={card} solid={solid} filled={filled} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold leading-tight text-ink">{card.name}</span>
          <span data-banner-where className="line-clamp-2 text-xs leading-4 text-muted">{card.game} · {narrow ? card.short ?? card.where : card.where}</span>
          <span className="mt-1.5 block"><PartView part={part} filled={filled} color={look.color} /></span>
        </span>
      </span>
      <span className="mt-1 block truncate py-px text-xs leading-5">
        {solid
          ? <span className="banner-credit text-muted">Added by <b className="text-ink">{card.by.name}</b></span>
          : <span className="inline-flex items-center gap-1.5 font-bold banner-violet"><span className="ghost-dot" aria-hidden="true" />{card.seen > 0 ? checkWords(card.seen) : 'Waiting for players to check'}</span>}
      </span>
    </>
  );
}

/** The entry's piece: before the change while it's a ghost, after it once it's in. A new picture snaps in. */
function CardPiece({ card, solid, filled }: { card: BannerCard; solid: boolean; filled: boolean }) {
  const { look, part } = card;
  const size = 52;
  const inner = (image?: string) => (image ? null : look.symbol ? <BlockIcon name={look.symbol} size={Math.round(size * 0.24)} strokeWidth={2.4} /> : look.initials);
  if (part.kind === 'picture') {
    // Not built yet: the split outline, until the picture lands.
    if (!filled) return <span className="shrink-0"><Piece size={size} outline={!solid && !look.before} color={look.color} image={look.before}>{look.before ? null : solid ? look.initials : null}</Piece></span>;
    return <span className="shrink-0"><Piece key="after" size={size} color={look.color} image={part.image} snap /></span>;
  }
  const image = solid ? look.after : look.before;
  return <span className={'shrink-0 ' + (solid ? '' : 'opacity-70')}><Piece size={size} color={look.color} image={image}>{inner(image)}</Piece></span>;
}

/** Only the part that changed, as something to watch. */
function PartView({ part, filled, color }: { part: BannerPart; filled: boolean; color: string }) {
  if (part.kind === 'stats') {
    return (
      <span className="grid gap-0.5" aria-label={part.label}>
        {part.bars.slice(0, 2).map((b) => {
          const v = filled ? b.after : b.before;
          return (
            <span key={b.label} className="grid grid-cols-[2.2rem_1fr_1.6rem] items-center gap-1 text-[10px] font-bold leading-none text-muted">
              <span className="truncate">{b.label}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-card-2 ring-1 ring-line">
                <span className="banner-bar block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, ((v ?? 0) / part.top) * 100))}%`, background: color }} />
              </span>
              <span className="text-right text-ink">{v ?? '–'}</span>
            </span>
          );
        })}
      </span>
    );
  }
  if (part.kind === 'symbols') {
    const all = [...part.after, ...part.before.filter((s) => !part.after.some((a) => a.id === s.id))];
    return (
      <span className="flex items-center gap-1.5" aria-label={part.label}>
        {all.map((s) => {
          const added = !part.before.some((b) => b.id === s.id), removed = !part.after.some((a) => a.id === s.id);
          const state = added ? (filled ? 'in' : 'waiting') : removed ? (filled ? 'out' : 'in') : 'in';
          return (
            <span key={s.id} className="banner-symbol" data-state={state}>
              {state === 'waiting' ? <span className="block size-5 rounded-[28%] border-[1.5px] border-dashed border-[#8b3dff]" /> : <SymbolBadge s={s} size={20} tip={false} />}
            </span>
          );
        })}
        <span className="ml-0.5 truncate text-xs font-bold text-muted">{part.label}</span>
      </span>
    );
  }
  if (part.kind === 'words') {
    return (
      <span className="block truncate text-xs">
        <span className="font-bold text-muted">{part.label}: </span>
        {filled ? <span className="banner-words text-ink">{part.after}</span> : <span className="inline-block h-2.5 w-16 rounded-full border-[1.5px] border-dashed border-[#8b3dff] align-middle" />}
      </span>
    );
  }
  return <span className="text-xs font-bold text-muted">{part.label}</span>;
}

/** A pin's part: a small window on the map, centred where the pin goes. The pin drops (or moves) into place. */
function PinWindow({ part, filled }: { part: Extract<BannerPart, { kind: 'pin' }>; filled: boolean }) {
  const side = 52, zoom = 3.2;
  const w = side * zoom, h = (w * part.h) / part.w;
  const px = (s: { x: number; y: number }) => ({ x: (s.x / 100) * w, y: (s.y / 100) * h });
  const a = px(part.after);
  // The map slides so the new spot is in the middle, kept inside the picture.
  const ox = Math.min(0, Math.max(side - w, side / 2 - a.x)), oy = Math.min(0, Math.max(side - h, side / 2 - a.y));
  const at = filled || !part.before ? a : px(part.before);
  const clamp = (n: number) => Math.max(6, Math.min(side - 6, n));
  return (
    <span className="relative block shrink-0 overflow-hidden rounded-xl ring-1 ring-line" style={{ width: side, height: side }}>
      <span aria-hidden="true" className="absolute inset-0 bg-no-repeat"
        style={{ backgroundImage: `url(${mapUrl(part.picture)})`, backgroundSize: `${w}px ${h}px`, backgroundPosition: `${ox}px ${oy}px` }} />
      {/* Where it goes, dashed, until the pin lands there. */}
      {!filled && <span aria-hidden="true" className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-dashed border-[#8b3dff] bg-white/60" style={{ left: clamp(a.x + ox), top: clamp(a.y + oy) }} />}
      {(filled || part.before) && (
        <span aria-hidden="true" className="banner-pin absolute -translate-x-1/2 -translate-y-full text-ink" data-on={filled ? 'true' : 'false'} style={{ left: clamp(at.x + ox), top: clamp(at.y + oy) + 2 }}>
          <MapPin size={18} strokeWidth={2.5} fill="var(--signal)" />
        </span>
      )}
    </span>
  );
}

/** A map picture's public address (the same as PictureMap's, without loading the map's code on the front page). */
const mapUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/${MAP_PICTURES}/${path.split('/').map(encodeURIComponent).join('/')}`;
