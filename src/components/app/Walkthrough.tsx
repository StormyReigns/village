'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Link2, MapPin, Undo2, X } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { readDetails } from '@/lib/video-details';
import type { VideoInfo } from '@/lib/videos';
import { landOn, scrollerOf } from '@/lib/land';
import { findSpot, sectionName, spotName, stepWords, type WalkSection, type WalkStep } from '@/lib/guides';
import { arrive, jumped, keepPlace, keptPlace, stoppedAt, type WalkPlace } from '@/lib/walk-place';
import { wordColor } from '@/lib/skins';
import { shareLink } from '@/components/ShareButton';
import { StepVideo, type StepShared } from '@/components/videos/Videos';
import { Overlay } from '@/components/Overlay';
import { Tip } from '@/components/Tip';
import { useOffsets } from './useOffsets';

// A walkthrough being read (Build 59, docs/blocks/guides.md, "Walkthroughs"): its steps in sections, the "you are here" bar that
// stays in view, the jump list it opens, and "Back to step 7". A step doesn't redraw as the player scrolls: only the bar does.

/** In the app: whose links these are, and the step the address names. A preview has none. */
export interface WalkHere {
  gameId: string; entryId: string;
  /** The guide's own share address. */
  path: string;
  step?: string | null;
  /** What's shown is what's published, not an update being read: a video a moderator took down stays away. */
  live: boolean;
}

interface Api {
  go: (id: string) => void;
  /** The address of one step or section, or null in a preview. */
  link: ((id: string) => { path: string; title: string }) | null;
  /** "block.entry", so a link to a step of this same guide only scrolls. */
  guide: string | null;
  video: (step: WalkStep) => React.ReactNode;
}
const Go = createContext<Api | null>(null);
export const useWalk = () => useContext(Go);

/** The bar's height and the gap under it: where a step's top lands. */
const BAR = 48, GAP = 8;
/** A step counts as read once it's held still for this long, so a flick past ten of them keeps none. */
const SETTLE_MS = 600;

export function WalkFrame({ sections, here, blockId, name, shared, children }: {
  sections: WalkSection[]; here?: WalkHere; blockId?: string; name: string; shared: StepShared | null; children: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { top: pageTop } = useOffsets();
  const [box, setBox] = useState<HTMLElement | null>(null);
  const top = box ? 0 : pageTop;
  const steps = useMemo(() => sections.flatMap((s) => (s.steps.length ? s.steps.map((x) => x.id) : [s.id])), [sections]);
  const [reading, setAt] = useState(steps[0]);
  // While it's being written, the step it was at can go.
  const at = steps.includes(reading) ? reading : steps[0];
  // A sheet's own padding counts for what sticks in it; the bar sits at its very top all the same.
  const [pad, setPad] = useState(0);
  const [back, setBack] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(false);
  const place = useRef<WalkPlace>({ place: null, offer: null, read: 0 });
  // Landed by a jump: that's where the player is, whatever the line says, until they scroll.
  const held = useRef(false);
  const gameId = here?.gameId, entryId = here?.entryId, guide = blockId && entryId ? `${blockId}.${entryId}` : null;

  const put = useCallback((next: WalkPlace) => {
    if (gameId && guide && next.place && next.place !== place.current.place) keepPlace(gameId, guide, next.place);
    place.current = next;
    setBack(next.offer);
  }, [gameId, guide]);

  /** A section is where its first step is. */
  const stepOf = useCallback((id: string) => sections.find((s) => s.id === id)?.steps[0]?.id ?? id, [sections]);
  const land = useCallback((id: string, hold: number) => {
    const el = root.current?.querySelector<HTMLElement>(`[data-spot="${id}"]`);
    if (!el) return false;
    held.current = true;
    setAt(stepOf(id));
    landOn(el, { hold, box: scrollerOf(root.current) });
    el.focus({ preventScroll: true });
    return true;
  }, [stepOf]);
  const now = useRef(at);
  useEffect(() => { now.current = at; }, [at]);
  const go = useCallback((id: string) => {
    put(jumped(steps, place.current, now.current, stepOf(id)));
    land(id, 700);
  }, [land, put, stepOf, steps]);

  useEffect(() => { const el = scrollerOf(root.current); setBox(el); setPad(el ? parseFloat(getComputedStyle(el).paddingTop) || 0 : 0); }, []);

  // Opening it, or following a link to a step of it while it's open.
  const linked = here?.step ?? null, came = useRef<string | null>(null);
  useEffect(() => {
    if (!gameId || !guide || came.current === (linked ?? '')) return;
    const first = came.current === null;
    came.current = linked ?? '';
    // The address let go of the step as the player read on: they haven't gone anywhere.
    if (!linked && !first) return;
    const there = linked && findSpot(sections, linked) ? linked : null;
    setGone(Boolean(linked && !there));
    put(arrive(steps, keptPlace(gameId, guide), there && stepOf(there)));
    if (there) land(there, 2000);
  }, [gameId, guide, linked, sections, steps, put, stepOf, land]);

  // Where the player is: the step crossing a line just under the bar. The browser says when one does; nothing runs as it scrolls.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let line = '', end = false, timer = 0, gone = () => {};
    const scroller = box ?? document.documentElement;
    const settle = () => {
      const id = now.current;
      if (held.current) return;
      put(stoppedAt(steps, place.current, id));
      // The address named the step it opened at. Once they've read on, it's the guide's again, so the same link works twice.
      const url = new URL(window.location.href), step = url.searchParams.get('step');
      if (!box && step && stepOf(step) !== id) { url.searchParams.delete('step'); window.history.replaceState({ villageEntry: Boolean(window.history.state?.villageEntry) }, '', url); }
    };
    const show = (id: string) => {
      if (!id || held.current || id === now.current) return;
      now.current = id;
      setAt(id);
      clearTimeout(timer);
      timer = window.setTimeout(settle, SETTLE_MS);
    };
    // At the very bottom the last steps can't reach the line: it's the last one.
    const tell = () => show(end && scroller.scrollTop > 4 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4 ? steps[steps.length - 1] : line);
    const bottom = () => { if (end) tell(); };
    const watch = () => {
      const height = box ? box.clientHeight : window.innerHeight, y = top + BAR + GAP * 2;
      const spots = [...el.querySelectorAll<HTMLElement>('[data-at]')], on = new Set<Element>();
      const seen = new IntersectionObserver((list) => {
        for (const x of list) if (x.isIntersecting) on.add(x.target); else on.delete(x.target);
        // Where two steps meet, both are on the line: it's the later one. Should that one go back off it, the other never left, so the
        // browser says nothing about it: what's still on the line is asked, not only what just came (2026-12-31; the bar named the next step).
        line = spots.findLast((x) => on.has(x))?.dataset.at ?? line;
        tell();
      }, { root: box, rootMargin: `-${y}px 0px -${Math.max(0, height - y - 1)}px 0px` });
      spots.forEach((x) => seen.observe(x));
      const last = new IntersectionObserver((list) => { end = list[list.length - 1].isIntersecting; tell(); }, { root: box });
      const mark = el.querySelector('[data-walk-end]');
      if (mark) last.observe(mark);
      return () => { seen.disconnect(); last.disconnect(); };
    };
    gone = watch();
    const again = () => { gone(); gone = watch(); };
    const hands = () => { held.current = false; };
    // Dragging the scroll bar is a hand on it too; a tap on the page isn't.
    const drag = (e: PointerEvent) => { if (e.clientX >= (box ? box.getBoundingClientRect().left + box.clientLeft : 0) + scroller.clientWidth) hands(); };
    const on = box ?? window;
    on.addEventListener('scroll', bottom, { passive: true });
    window.addEventListener('resize', again);
    window.addEventListener('pointerdown', drag, { passive: true });
    for (const ev of ['wheel', 'touchmove', 'keydown'] as const) window.addEventListener(ev, hands, { passive: true });
    return () => {
      gone();
      clearTimeout(timer);
      on.removeEventListener('scroll', bottom);
      window.removeEventListener('resize', again);
      window.removeEventListener('pointerdown', drag);
      for (const ev of ['wheel', 'touchmove', 'keydown'] as const) window.removeEventListener(ev, hands);
    };
  }, [box, top, steps, put, stepOf]);

  // A video that isn't one of the guide's yet (it's in an update being read): what YouTube says about it is asked for here.
  const films = useMemo(() => [...new Set(sections.flatMap((s) => s.steps.flatMap((x) => (x.video ? [x.video.id] : []))))], [sections]);
  const state = shared?.data.state, own = shared?.data.videos, live = here?.live;
  const missing = useMemo(() => (state === undefined || state === 'loading' ? '' : films.filter((id) => !own?.some((v) => v.youtubeId === id && v.from === undefined)).join()), [films, own, state]);
  const [known, setKnown] = useState<Map<string, VideoInfo> | null>(null);
  useEffect(() => {
    const db = browserClient();
    if (!missing || live || !db) return;
    let left = false;
    readDetails(db, missing.split(',')).then(({ by }) => { if (!left) setKnown(by); }, () => { if (!left) setKnown(new Map()); });
    return () => { left = true; };
  }, [missing, live]);
  const video = useCallback((step: WalkStep) => {
    if (!step.video) return null;
    const { id, start } = step.video, info = known?.get(id);
    const says = info?.ok ? info : !missing.split(',').includes(id) ? undefined : live || known || !browserClient() ? null : undefined;
    return <StepVideo id={id} start={start} spot={step.id} shared={shared} known={says} />;
  }, [known, live, missing, shared]);

  const path = here?.path;
  const link = useMemo(() => (path ? (id: string) => {
    const spot = findSpot(sections, id);
    return { path: `${path}${path.includes('?') ? '&' : '?'}step=${id}`, title: spot ? `${name}: ${spotName(spot)}` : name };
  } : null), [name, path, sections]);
  const api = useMemo((): Api => ({ go, link, guide, video }), [go, link, guide, video]);

  return (
    <Go.Provider value={api}>
      <div ref={root} data-walkthrough className="space-y-4" style={{ '--walk-top': `${top - pad}px`, '--walk-land': `${top + BAR + GAP}px` } as React.CSSProperties}>
        <Bar.Provider value={{ at, back, gone, sections, openList: () => setOpen(true), stay: () => put({ place: now.current, offer: null, read: 0 }) }}>{children}</Bar.Provider>
      </div>
      {open && <JumpList sections={sections} at={at} onClose={() => setOpen(false)}
        // The sheet lets go of the page first, then the page moves.
        onPick={(id) => { setOpen(false); requestAnimationFrame(() => go(id)); }} />}
    </Go.Provider>
  );
}

const Bar = createContext<{ at: string; back: string | null; gone: boolean; sections: WalkSection[]; openList: () => void; stay: () => void } | null>(null);

/** "You are here": the section and step, always in view, and a tap opens the jump list. Beside it, the way back to your place. */
export function WalkBar() {
  const walk = useWalk(), bar = useContext(Bar);
  if (!walk || !bar) return null;
  const spot = findSpot(bar.sections, bar.at), back = bar.back && findSpot(bar.sections, bar.back);
  if (!spot) return null;
  const same = back && back.section === spot.section;
  return (
    <>
      <nav aria-label="You are here" data-capture-hide data-walk-bar className="sticky z-20 -mx-1 flex items-center gap-1 rounded-2xl bg-card pl-1 pr-1.5 shadow-[0_6px_14px_-8px_rgb(0_0_0/0.35)] ring-1 ring-line"
        style={{ top: 'calc(var(--walk-top) + 4px)', height: BAR }}>
        <button type="button" onClick={bar.openList} aria-haspopup="dialog" aria-label={`You are at ${spotName(spot)}. Jump to another part`} className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left hover:bg-card-2">
          <MapPin size={16} className={'shrink-0' + (back ? ' max-sm:hidden' : '')} style={{ color: wordColor('var(--tint, var(--ink))') }} aria-hidden="true" />
          <span className="grid min-w-0 leading-tight">
            {spot.name && <span className="truncate text-sm font-bold">{spot.name}</span>}
            <span className={spot.name ? 'truncate text-xs text-muted' : 'truncate text-sm font-bold'}>{spot.n ? `Step ${spot.n} of ${spot.section.steps.length}` : 'No steps yet'}</span>
          </span>
          <ChevronDown size={16} className="shrink-0 text-muted" aria-hidden="true" />
        </button>
        {back ? (
          <span className="flex shrink-0 items-center">
            <button type="button" onClick={() => walk.go(bar.back!)} aria-label={`Back to ${spotName(back)}`} className="btn-primary tap inline-flex h-9 min-w-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold">
              <Undo2 size={15} className="shrink-0" aria-hidden="true" />
              <span className="grid text-left leading-tight">Back to {back.n ? `step ${back.n}` : 'your place'}{!same && back.name && <span className="max-w-32 truncate text-[11px] font-normal">{back.name}</span>}</span>
            </button>
            <Tip bare text="Forget it: you’re reading from here now"><button type="button" onClick={bar.stay} aria-label="Read on from here instead" className="tap grid size-8 shrink-0 place-items-center rounded-full text-muted hover:text-ink"><X size={15} aria-hidden="true" /></button></Tip>
          </span>
        ) : walk.link && <CopyLink id={bar.at} what={`this step`} />}
      </nav>
      {bar.gone && <p role="status" className="px-1 text-sm text-muted">The step that link points at was taken out. Here’s the whole walkthrough.</p>}
    </>
  );
}

/** Copies (or, on a phone, shares) the address of a step or section. */
function useCopyLink(id: string) {
  const link = useWalk()?.link, [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1800);
    return () => clearTimeout(t);
  }, [done]);
  const copy = link && (async () => { const { path, title } = link(id); if (await shareLink(path, title) === 'copied') setDone(true); });
  return { copy, done, said: <span role="status" className="sr-only">{done ? 'Link copied' : ''}</span> };
}
function CopyLink({ id, what }: { id: string; what: string }) {
  const { copy, done, said } = useCopyLink(id);
  if (!copy) return null;
  return (
    <Tip bare text={done ? 'Link copied' : `Share a link to ${what}`}><button data-capture-hide type="button" onClick={copy} aria-label={`Share a link to ${what}`} className="tap grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
      {done ? <Check size={16} strokeWidth={3} className="text-leaf" aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />}{said}
    </button></Tip>
  );
}

/** A step's number: a tap shares its link. */
function StepNumber({ id, n, color, label }: { id: string; n: number; color: string; label: string }) {
  const { copy, done, said } = useCopyLink(id);
  const look = 'z-10 grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold text-white', face = done ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : n;
  if (!copy) return <span className={look} style={{ background: color }}>{n}</span>;
  return <Tip bare text={done ? 'Link copied' : 'Share a link to this step'}><button type="button" onClick={copy} aria-label={`Share a link to ${label}`} className={look + ' tap'} style={{ background: color }}>{face}{said}</button></Tip>;
}

/** The sections and their steps, each with a link of its own. `body` draws a step's words and picture, with its video after them. */
export function WalkSteps({ sections, color, body }: { sections: WalkSection[]; color: string; body: (step: WalkStep, video: React.ReactNode, first: boolean) => React.ReactNode }) {
  const walk = useWalk();
  return (
    <div className="grid gap-6">
      {sections.map((s, i) => {
        const name = sectionName(s, i), named = sections.length > 1 || Boolean(s.heading);
        return (
          <section key={s.id} aria-label={named ? name : undefined}>
            {named && (
              <div data-spot={s.id} data-at={s.steps[0]?.id ?? s.id} tabIndex={-1} className="flex items-center gap-1 pb-3 outline-none" style={{ scrollMarginTop: 'var(--walk-land)' }}>
                <h4 className="min-w-0 font-display text-xl leading-tight">{name}</h4><CopyLink id={s.id} what={name} />
              </div>
            )}
            <ol className="grid grid-cols-[minmax(0,1fr)]">
              {s.steps.map((x, k) => (
                <li key={x.id} data-spot={x.id} data-at={x.id} tabIndex={-1} className="relative flex gap-3 pb-5 outline-none last:pb-0" style={{ scrollMarginTop: 'var(--walk-land)' }}>
                  {k < s.steps.length - 1 && <span className="absolute bottom-1 left-[0.95rem] top-9 w-0.5 bg-line" aria-hidden="true" />}
                  <StepNumber id={x.id} n={k + 1} color={color} label={spotName({ name: named ? name : '', n: k + 1 })} />
                  <div className="relative min-w-0 flex-1 pt-1">{body(x, x.video && <div className="mt-2 -ml-11 w-[calc(100%+2.75rem)]">{walk?.video(x)}</div>, i === 0 && k === 0)}</div>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      <span data-walk-end className="-mt-6 h-px" aria-hidden="true" />
    </div>
  );
}

/** Every section, the one you're in opened out to its steps. */
function JumpList({ sections, at, onPick, onClose }: { sections: WalkSection[]; at: string; onPick: (id: string) => void; onClose: () => void }) {
  const here = findSpot(sections, at), mine = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    mine.current?.scrollIntoView({ block: 'center' });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const row = 'flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left ';
  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Jump to" onClick={(e) => e.stopPropagation()} className="rise flex max-h-[80dvh] w-full max-w-md flex-col rounded-t-[2rem] bg-card shadow-soft sm:rounded-[2rem]">
        <div className="flex items-center gap-3 px-5 pb-2 pt-5">
          <h2 className="min-w-0 flex-1 font-display text-2xl leading-tight">Jump to</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="tap grid size-9 shrink-0 place-items-center rounded-full bg-card-2"><X size={18} aria-hidden="true" /></button>
        </div>
        <ol className="thin-scroll min-h-0 overflow-y-auto overscroll-contain px-3 pb-6">
          {sections.map((s, i) => {
            const on = s === here?.section, named = sections.length > 1 || s.heading;
            return (
              <li key={s.id}>
                {named && (
                  <button type="button" onClick={() => onPick(s.id)} className={row + 'hover:bg-card-2'}>
                    <span className="min-w-0 flex-1 truncate font-bold">{sectionName(s, i)}</span>
                    <span className="shrink-0 text-xs text-muted">{s.steps.length} step{s.steps.length === 1 ? '' : 's'}</span>
                  </button>
                )}
                {on && (
                  <ol className="mb-2 grid grid-cols-[minmax(0,1fr)]">
                    {s.steps.map((x, k) => (
                      <li key={x.id}>
                        <button ref={x.id === at ? mine : undefined} type="button" onClick={() => onPick(x.id)} aria-current={x.id === at ? 'step' : undefined}
                          className={row + 'text-sm ' + (x.id === at ? 'bg-signal font-bold text-ink' : 'hover:bg-card-2')}>
                          <span className="w-6 shrink-0 text-right font-bold tabular-nums">{k + 1}</span>
                          <span className="min-w-0 flex-1 truncate">{x.spoiler ? 'Spoiler' : stepWords(x) || (x.video ? 'A video' : '')}</span>
                          {x.id === at && <span className="shrink-0 text-xs">You’re here</span>}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </Overlay>
  );
}
