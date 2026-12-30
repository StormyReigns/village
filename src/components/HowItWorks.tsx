'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, CircleHelp, Hammer, PencilLine, Users, X } from 'lucide-react';
import { MarketDay } from './Countdown';
import { Tip } from './Tip';
import { Piece } from './Piece';
import { Overlay } from '@/components/Overlay';

// How a fix reaches the app, in plain words. Opened from the Market Day pill and from the
// Workshop's "How it works" button, so newcomers can always find the answer.

const STEPS = [
  {
    icon: PencilLine, tint: 'leaf', title: 'Write it',
    body: 'Tap the yellow pencil on anything in the app, "+ Add" on a list, or "New" in the Workshop. You see how it will look as you type, and your writing is kept until you send it, even if you sign in partway.',
  },
  {
    icon: Users, tint: 'sky', title: 'Villagers check it',
    body: 'Other players vote "Looks right" or "Looks wrong". Totals stay hidden until 5 votes, so nobody just follows the crowd. Saying where to check it (a source) helps a lot.',
  },
  {
    icon: CalendarDays, tint: 'sun', title: 'Market Day',
    body: 'Once a week, on Sunday, a moderator reviews the Drafts that are ready and publishes them to the app, or declines with a short reason and what would get it in. Every Draft gets an answer within two Market Days.',
  },
  {
    icon: Hammer, tint: 'berry', title: "It's in the app",
    body: 'Your change becomes the new version of that entry for everyone. Earlier versions are kept, so a mistake can always be undone.',
  },
] as const;

export function HowItWorks() {
  return (
    <div>
      <h2 className="font-display text-2xl">How a fix reaches the app</h2>
      <ol className="mt-4 grid gap-3">
        {/* The piece fills in as the fix travels: an empty split outline until it's in the app. */}
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex items-start gap-3 rounded-2xl bg-card-2 p-3 ring-1 ring-line">
            <Piece size={52} color={`var(--${s.tint})`} outline={i < STEPS.length - 1}>
              <s.icon size={16} strokeWidth={2.4} aria-hidden="true" />
            </Piece>
            <span>
              <span className="block font-bold">{i + 1}. {s.title}</span>
              <span className="block text-sm text-muted">{s.body}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted">Want to talk it through? Tap &ldquo;Chat&rdquo; on any Draft, or say hello in the Workshop chat.</p>
    </div>
  );
}

export function Sheet({ label = 'How it works', onClose, children }: { label?: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <Overlay onClose={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}
        className="rise max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-card p-5 shadow-soft outline-none sm:rounded-[2rem] sm:p-6">
        <div className="flex justify-end">
          <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </Overlay>
  );
}

/** Makes every "How it works" button give a little bounce (after the note flies into it). */
export const HOW_IT_WORKS_PING = 'village:how-it-works-ping';

/** A "How it works" button that opens the guide. */
export function HowItWorksButton({ className = 'inline-flex', compact = false }: { className?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [ping, setPing] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const onPing = () => { setPing(true); clearTimeout(t); t = setTimeout(() => setPing(false), 900); };
    window.addEventListener(HOW_IT_WORKS_PING, onPing);
    return () => { window.removeEventListener(HOW_IT_WORKS_PING, onPing); clearTimeout(t); };
  }, []);
  return (
    <>
      <Tip text="How a fix reaches the app, step by step">
      <button onClick={() => setOpen(true)} aria-label="How it works" data-howitworks=""
        className={(ping ? 'ping-pop ' : '') + 'items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink ' + className}>
        <CircleHelp size={16} className="text-sky" aria-hidden="true" />{!compact && 'How it works'}
      </button>
      </Tip>
      {open && <Sheet onClose={() => setOpen(false)}><HowItWorks /></Sheet>}
    </>
  );
}

/** Market Day's chip in the Workshop's header and its lines in the Workshop's chat: hidden until the voting system is defined
 *  (Matt, 2026-12-30, Build 63b). True shows both again. */
export const SHOW_MARKET_DAY: boolean = false;

/** The Market Day countdown as a pill that explains itself when tapped. */
export function MarketDayButton({ className = 'inline-flex' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tip text="The village's weekly release day. Tap to see how it works">
      <button onClick={() => setOpen(true)} aria-label="What's Market Day?"
        className={'items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold hover:brightness-95 ' + className}>
        <CalendarDays size={14} aria-hidden="true" /><MarketDay />
      </button>
      </Tip>
      {open && (
        <Sheet onClose={() => setOpen(false)}>
          <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm">
            <span className="font-bold text-sun">Market Day</span> is the village&apos;s weekly release day: every Sunday, the Drafts villagers
            have checked are reviewed and published to the app.
          </p>
          <div className="mt-5"><HowItWorks /></div>
        </Sheet>
      )}
    </>
  );
}
