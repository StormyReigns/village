'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { ImageIcon, ShieldQuestion, X } from 'lucide-react';
import type { FieldDef } from '@/data/pages';
import { GUIDE_PICTURES, SAMPLE_PICTURE, pictureIn, type PicSize } from '@/lib/guides';
import { browserClient } from '@/lib/supabase/browser';
import { formHref, pictureKey } from '@/lib/concerns';
import { MOVE } from '@/lib/motion';
import { TAP_ZOOM, atRest, fitted, hold, zoomBy, type Size, type View } from '@/lib/picture-zoom';
import { useVillager } from '@/components/useVillager';
import { optimizedPicture } from '@/components/Piece';
import { Overlay } from '@/components/Overlay';
import { PictureNote } from '@/components/concern/PictureNote';
import { concernAbout, usePicture } from '@/components/concern/store';
import { mover } from './mover';

// The pictures in an entry's fields (docs/blocks/pictures.md): a Picture field's, and the ones in a guide's Steps and
// Write-up. Small in its place, or as wide as the card when Set up says so (`full` on the field). Either way it's whole,
// and a tap opens it over the screen, where it can be pinched.

/** Where a picture in the guide-pictures bucket can be seen. */
export function pictureUrl(path: string) {
  return browserClient()?.storage.from(GUIDE_PICTURES).getPublicUrl(path).data.publicUrl ?? '';
}

/** The entry a picture is on, for a concern about it. */
export const PictureOf = createContext<{ card?: string | null; where: string; /** A chat message it's in (Build 65). */ message?: number } | null>(null);

/** Shrunk copies of a picture in our own storage, for the browser to pick from by how wide it's drawn. */
function copies(src: string, widths: number[]) {
  const list = widths.map((w) => [optimizedPicture(src, w), w] as const);
  return list.every(([a]) => a) ? { src: list[Math.min(3, list.length - 1)][0]!, srcSet: list.map(([a, w]) => `${a} ${w}w`).join(', ') } : null;
}
/** As wide as the card: nearly the whole of a phone, and at most the widest card on a computer. */
const WIDE = [640, 750, 828, 1080, 1200, 1920], WIDE_SIZES = '(min-width: 48rem) 44rem, 90vw';
const SMALL = [256, 384, 640, 750, 1080];

const LOOK = 'relative block overflow-hidden rounded-xl ring-1 ring-line ';

/** A picture in its place. One under review keeps its size and doesn't open; one taken down isn't there. */
export function EntryPicture({ picture, size, alt, full = false, wide = 'w-full', box = '', tall = 16 }: {
  picture: string;
  /** Its own size, when its mark has it: its place is kept while it loads. */
  size?: PicSize;
  alt: string;
  full?: boolean;
  /** How wide a full one is, where the card is wider than its place (a step, beside its number). */
  wide?: string;
  box?: string;
  /** The most a small one stands, in rem. */
  tall?: 8 | 16 | 20;
}) {
  const src = pictureUrl(picture), review = usePicture(src);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<{ low: string; size?: Size } | null>(null);
  const [there, setThere] = useState(false);
  // The shrunk copies couldn't be had: the picture itself.
  const [plain, setPlain] = useState(false);
  // One in a guide the server sent can be in (or have failed) before anything here listens for it (Build 59).
  const came = useCallback((el: HTMLImageElement | null) => { if (el?.complete && el.currentSrc) (el.naturalWidth ? setThere : setPlain)(true); }, []);
  if (!src || review?.state === 'removed') return null;
  const ratio = size && size.w / size.h;
  const sized = plain ? null : full ? copies(src, WIDE) : size ? copies(src, SMALL) : null;
  const small = size && { width: `min(100%, ${(tall * ratio!).toFixed(2)}rem, ${size.w}px)`, aspectRatio: `${size.w} / ${size.h}` };
  const words = review ? 'A picture, not shown' : alt;
  const img = full ? (
    // eslint-disable-next-line @next/next/no-img-element -- a builder's picture from our own storage, any size
    <img ref={came} loading="lazy" decoding="async" sizes={WIDE_SIZES} srcSet={sized?.srcSet} src={sized?.src ?? src} alt={words} onLoad={() => setThere(true)} onError={() => setPlain(true)}
      className="block h-auto w-full bg-card-2" style={{ aspectRatio: size ? `${size.w} / ${size.h}` : there ? undefined : '16 / 9' }} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- as above
    <img ref={came} loading="lazy" sizes={small && `${Math.round(Math.min(size.w, tall * 16 * ratio!))}px`} srcSet={sized?.srcSet} src={sized?.src ?? src} alt={words} onError={sized ? () => setPlain(true) : undefined}
      className={small ? 'block h-auto max-w-full bg-card-2' : `w-auto max-w-full object-contain ${tall === 20 ? 'max-h-80' : tall === 8 ? 'max-h-32' : 'max-h-64'}`} style={small && { width: `min(${(tall * ratio!).toFixed(2)}rem, ${size.w}px)`, aspectRatio: small.aspectRatio }} />
  );
  const look = LOOK + `${full ? wide : 'w-fit max-w-full'} ${box}`;
  if (review) return <div className={look}>{img}<PictureNote src={src} /></div>;
  const show = () => {
    const el = button.current?.querySelector('img');
    const seen = el?.naturalWidth ? { w: el.naturalWidth, h: el.naturalHeight } : undefined;
    // A copy only tells its shape: drawn wide here, it's drawn as big as the screen has room for.
    setOpen({ low: el?.currentSrc ?? '', size: size ?? (seen && (full ? { w: 1600, h: (1600 * seen.h) / seen.w } : seen)) });
  };
  return (
    <>
      <button ref={button} type="button" onClick={show} aria-label="See the picture bigger" data-picture={full ? 'full' : 'small'} className={look + ' hover:ring-ink'}>{img}</button>
      {open && <Fullscreen src={src} low={open.low} size={open.size} alt={alt} onClose={() => { setOpen(null); button.current?.focus({ preventScroll: true }); }} />}
    </>
  );
}

/** A Picture field's value. */
export function FieldPicture({ f, text, name }: { f: FieldDef; text: string; name: string }) {
  if (text === SAMPLE_PICTURE) return <SamplePicture full={f.full} />;
  const { picture, size } = pictureIn(text);
  return picture ? <EntryPicture picture={picture} size={size} full={f.full} alt={`${f.label}: ${name}`} box="mt-1.5" tall={8} /> : null;
}

/** Where a picture will be, on the builders' sample cards. */
export function SamplePicture({ full, wide = 'w-full', box = 'mt-1.5' }: { full?: boolean; wide?: string; box?: string }) {
  return (
    <span data-sample-picture={full ? 'full' : 'small'} className={`grid aspect-video place-items-center rounded-xl bg-card-2 text-muted ring-1 ring-line ${full ? wide : 'w-40'} ${box}`}>
      <ImageIcon size={full ? 32 : 22} role="img" aria-label="A picture" />
    </span>
  );
}

/**
 * A picture over the whole screen. Two fingers pinch it, one moves it once it's closer, a double tap goes in and out, and
 * the wheel and a drag do the same with a mouse. At rest, a tap anywhere closes it; so do Escape and the X.
 * Also what a picture placed in a post opens (chat/PostFlow.tsx).
 */
export function Fullscreen({ src, low, size, alt, onClose }: { src: string; /** The copy already on the page, shown until the picture itself is here. */ low: string; size?: Size; alt: string; onClose: () => void }) {
  const of = useContext(PictureOf), me = useVillager(), router = useRouter(), ref = pictureKey(src);
  const screen = useRef<HTMLDivElement>(null), pic = useRef<HTMLImageElement>(null), closer = useRef<HTMLButtonElement>(null);
  const [own, setOwn] = useState(size);
  const [there, setThere] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  useEffect(() => closer.current?.focus({ preventScroll: true }), []);
  useZoom(screen, pic, own, onClose);
  // What's behind in React (a card that swipes between updates) mustn't follow the fingers here.
  const mine = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <Overlay role="dialog" aria-modal="true" aria-label="Picture" onClose={onClose} className="bg-ink/85">
      <div ref={screen} data-picture-screen onClick={mine} onPointerDown={mine} onPointerMove={mine} onPointerUp={mine} onTouchStart={mine} onTouchMove={mine} onTouchEnd={mine}
        className="absolute inset-0 select-none overflow-hidden [touch-action:none]">
        {/* eslint-disable-next-line @next/next/no-img-element -- a builder's picture from our own storage, any size */}
        <img ref={pic} src={src} alt={alt} draggable={false} onLoad={(e) => { setThere(true); if (!own) setOwn({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight }); }}
          className={'absolute left-0 top-0 max-w-none origin-top-left ' + (own ? '' : 'invisible')}
          style={{ width: own?.w, height: own?.h, background: there || !low ? undefined : `url("${low}") 0 0 / 100% 100%` }} />
      </div>
      <button ref={closer} type="button" onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label="Close" className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-card text-ink"><X size={18} aria-hidden="true" /></button>
      {ref && me !== undefined && (
        <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); concernAbout([{ ref, ...of }], me?.id ?? null, 'raise', (t) => router.push(formHref(t))); }}
          className="absolute bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 inline-flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full bg-card px-4 text-sm font-bold text-ink shadow-soft ring-1 ring-line hover:ring-ink">
          <ShieldQuestion size={16} aria-hidden="true" /> Report a concern
        </button>
      )}
    </Overlay>
  );
}

/** Two taps closer together than this are one double tap (ms). */
const TWICE = 280;

/** Draws the picture where the fingers take it, without React and without writing to its style (mover.ts). */
function useZoom(screen: RefObject<HTMLDivElement | null>, pic: RefObject<HTMLImageElement | null>, own: Size | undefined, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  const w = own?.w, h = own?.h;
  useLayoutEffect(() => {
    const el = screen.current, img = pic.current;
    if (!el || !img || !w || !h) return;
    const draw = mover(img);
    let room: Size, fit: Size, v: View;
    const look = () => `translate(${v.x.toFixed(2)}px, ${v.y.toFixed(2)}px) scale(${((v.scale * fit.w) / w).toFixed(5)})`;
    const to = (next: View) => { v = next; draw({ transform: look() }); el.dataset.zoom = v.scale.toFixed(2); };
    const lay = () => { room = { w: el.clientWidth, h: el.clientHeight }; fit = fitted(room, { w, h }); to(v ? hold(v, room, fit) : atRest(room, fit)); };
    lay();
    const sized = new ResizeObserver(lay);
    sized.observe(el);
    /** In or out at a double tap, eased. */
    const jump = (at: { x: number; y: number }) => {
      const from = look();
      to(v.scale > 1.05 ? atRest(room, fit) : zoomBy(v, TAP_ZOOM, at, room, fit));
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) img.animate([{ transform: from }, { transform: look() }], { duration: MOVE.openMs, easing: MOVE.ease });
    };

    let start: { dist: number; mid: { x: number; y: number }; v: View } | null = null;
    // A drag that moved isn't a tap, and a click that a touch made waits for a second one.
    let moved = false, touched = -Infinity, waiting: ReturnType<typeof setTimeout> | null = null;
    const read = (ts: TouchList) => {
      const r = el.getBoundingClientRect(), a = ts[0], b = ts[1] ?? ts[0];
      return { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), mid: { x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top } };
    };
    const begin = (e: TouchEvent) => { if (e.touches.length === 1 && e.type === 'touchstart') moved = false; start = { ...read(e.touches), v }; };
    const move = (e: TouchEvent) => {
      e.preventDefault();
      if (!start) return;
      const now = read(e.touches);
      if (e.touches.length > 1 || Math.hypot(now.mid.x - start.mid.x, now.mid.y - start.mid.y) > 6) moved = true;
      if (!moved) return;
      const by = e.touches.length > 1 && start.dist > 1 ? now.dist / start.dist : 1;
      // The spot that was between the fingers stays between them.
      const scale = zoomBy(start.v, by, start.mid, room, fit).scale, k = scale / start.v.scale;
      to(hold({ scale, x: now.mid.x - (start.mid.x - start.v.x) * k, y: now.mid.y - (start.mid.y - start.v.y) * k }, room, fit));
    };
    const end = (e: TouchEvent) => { touched = e.timeStamp; if (e.touches.length) begin(e); else start = null; };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      to(zoomBy(v, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), { x: e.clientX - r.left, y: e.clientY - r.top }, room, fit));
    };
    let drag: { x: number; y: number; v: View } | null = null;
    const down = (e: PointerEvent) => { if (e.pointerType === 'touch' || e.button !== 0) return; moved = false; drag = { x: e.clientX, y: e.clientY, v }; };
    const over = (e: PointerEvent) => {
      if (!drag || e.pointerType === 'touch') return;
      const x = e.clientX - drag.x, y = e.clientY - drag.y;
      if (Math.hypot(x, y) > 4) moved = true;
      if (moved) to(hold({ ...drag.v, x: drag.v.x + x, y: drag.v.y + y }, room, fit));
    };
    const up = () => { drag = null; };
    const click = (e: MouseEvent) => {
      if (moved) { moved = false; return; }
      const r = el.getBoundingClientRect(), at = { x: e.clientX - r.left, y: e.clientY - r.top };
      const on = at.x >= v.x && at.y >= v.y && at.x <= v.x + fit.w * v.scale && at.y <= v.y + fit.h * v.scale;
      if (!on) { close.current(); return; }
      const rest = v.scale <= 1.05;
      if (e.timeStamp - touched > 700) { if (rest) close.current(); return; }
      if (waiting) { clearTimeout(waiting); waiting = null; jump(at); return; }
      waiting = setTimeout(() => { waiting = null; if (rest) close.current(); }, TWICE);
    };
    el.addEventListener('touchstart', begin, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', over);
    window.addEventListener('pointerup', up);
    el.addEventListener('click', click);
    return () => {
      sized.disconnect();
      if (waiting) clearTimeout(waiting);
      el.removeEventListener('touchstart', begin);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', over);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('click', click);
      draw(null);
    };
  }, [screen, pic, w, h]);
}
