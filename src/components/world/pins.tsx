'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Link2, Share2, StickyNote, Trash2, Undo2, X } from 'lucide-react';
import { shareLink } from '@/components/ShareButton';
import { SignInPrompt } from '@/components/SignInPrompt';
import { cleanLabel, cleanNote, LABEL_MAX, NOTE_MAX, sharedMapPath, type MapThing, type MyMap, type MyPin } from '@/lib/my-map';
import { mapColor, offMap } from '@/lib/world-map';
import { wordColor } from '@/lib/skins';
import type { CanvasPin } from './MapCanvas';
import type { Under } from './MyMap';
import { ThingMark } from './PinPicker';

// What a player's own pins have in common on My map and over the community's map (docs/blocks/world.md, "My map" and "Your pins"):
// how they're drawn, moved, labeled, removed, listed and shared.

/** Notes are one fixed color, so they never pass for an entry's pin or the map's own. */
const NOTE_COLOR = mapColor('purple');
export const GONE = 'No longer in the app';
export const pinName = (p: MyPin, things: Map<string, MapThing>) => p.note ?? things.get(p.thing)?.name ?? GONE;

/** Pins as the canvas draws them. My map's are kept in percent of the map as it shows (`under`: the picture faintly behind); pins over
 *  the community's map, like the community's own, in percent of its upload. */
export function canvasPins(pins: MyPin[], things: Map<string, MapThing>, under?: Under, spoiler: (t: MapThing) => boolean = () => false): CanvasPin[] {
  return pins.map((p) => {
    const spot = under ? offMap(p, under.map) : { x: p.x, y: p.y };
    if (p.note) return { id: p.id, ...spot, own: true, fill: NOTE_COLOR, name: p.note, mark: <StickyNote size={13} strokeWidth={2.6} aria-hidden="true" /> };
    const t = things.get(p.thing), secret = Boolean(t && spoiler(t));
    return { id: p.id, ...spot, own: true, fill: t ? `var(--${t.tint})` : 'var(--muted)',
      name: secret ? 'Spoiler: tap to open' : p.label || t?.name || GONE, mark: secret || !t ? '?' : <ThingMark thing={t} size={13} /> };
  });
}

/** How long "Removed · Undo" stays. */
const UNDO_MS = 8000;

/** Changing the pins: the one picked (just put down, moved, or a note tapped open), and the one just removed. */
export function usePinTools(map: MyMap | null, change: (next: (m: MyMap) => MyMap) => void) {
  const [picked, setPicked] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ pin: MyPin; at: number } | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [removed]);
  const edit = (f: (pins: MyPin[]) => MyPin[]) => change((m) => ({ ...m, pins: f(m.pins) }));
  const set = (id: string, more: Partial<MyPin>) => edit((all) => all.map((p) => (p.id === id ? { ...p, ...more } : p)));
  return {
    picked, setPicked, removed,
    put: (pin: MyPin) => { edit((all) => [...all, pin]); setPicked(pin.id); setRemoved(null); },
    move: (id: string, to: { x: number; y: number }) => { set(id, to); setPicked(id); setRemoved(null); },
    label: (id: string, words: string) => set(id, { label: words || undefined }),
    note: (id: string, words: string) => set(id, { note: words }),
    remove: (id: string) => {
      const at = map?.pins.findIndex((p) => p.id === id) ?? -1;
      if (!map || at < 0) return;
      setRemoved({ pin: map.pins[at], at });
      edit((all) => all.filter((p) => p.id !== id));
      if (picked === id) setPicked(null);
    },
    undo: () => {
      if (!removed) return;
      edit((all) => [...all.slice(0, removed.at), removed.pin, ...all.slice(removed.at)]);
      setPicked(removed.pin.id);
      setRemoved(null);
    },
  };
}
export type PinTools = ReturnType<typeof usePinTools>;

const round = 'grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink';
/** Over the bottom of the map: "Removed · Undo", or the picked pin with its words. Null for neither. */
export function pinBar(tools: PinTools, at: MyPin | undefined, things: Map<string, MapThing>) {
  const box = 'mx-auto flex w-fit max-w-full items-center gap-1.5 rounded-2xl bg-card py-1.5 pl-3 pr-1.5 text-sm text-ink shadow-[0_2px_10px_rgb(0_0_0/.35)] ring-1 ring-ink/20';
  if (tools.removed) {
    const { pin } = tools.removed;
    return (
      <div role="status" className={box}>
        <span className="min-w-0 truncate">Removed <b>{pin.label || pinName(pin, things)}</b></span>
        <button type="button" onClick={tools.undo} className="btn-primary inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-bold"><Undo2 size={13} aria-hidden="true" /> Undo</button>
      </div>
    );
  }
  if (!at) return null;
  const name = pinName(at, things);
  return (
    <div data-pin-bar className={box}>
      {at.note ? <NoteBox key={at.id} pin={at} onNote={(w) => tools.note(at.id, w)} className="w-80 flex-1" /> : <>
        <b className="min-w-0 max-w-32 truncate sm:max-w-52">{name}</b>
        <LabelBox key={at.id} pin={at} name={name} onLabel={(w) => tools.label(at.id, w)} className="w-38 shrink-0 sm:w-44" />
      </>}
      <button type="button" onClick={() => tools.remove(at.id)} aria-label={`Remove ${name}`} className={round}><Trash2 size={15} aria-hidden="true" /></button>
      <button type="button" onClick={() => tools.setPicked(null)} aria-label="Done with this pin" className={round}><Check size={16} aria-hidden="true" /></button>
    </div>
  );
}

/** Every pin by name, with its label, for the ones a map shows as a count. */
export function PinList({ pins, things, tools, onOpen }: { pins: MyPin[]; things: Map<string, MapThing>; tools: PinTools; onOpen: (p: MyPin) => void }) {
  return (
    <ul className="mt-2 grid gap-1.5 sm:grid-cols-2" aria-label="Your pins">
      {pins.map((p) => {
        const t = things.get(p.thing), name = pinName(p, things);
        return (
          <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-card-2 py-1.5 pl-2 pr-1.5 ring-1 ring-line">
            <span className="grid size-7 shrink-0 place-items-center text-xs font-black" style={{ color: wordColor(p.note ? NOTE_COLOR : t ? `var(--${t.tint})` : 'var(--muted)') }} aria-hidden="true">
              {p.note ? <StickyNote size={16} /> : t ? <ThingMark thing={t} size={16} /> : '?'}
            </span>
            <button type="button" onClick={() => onOpen(p)} disabled={!t && !p.note} className={'min-w-0 flex-1 text-left text-sm font-bold hover:underline disabled:no-underline ' + (p.note ? 'break-words' : 'truncate')}>{name}</button>
            {!p.note && <LabelBox pin={p} name={name} onLabel={(w) => tools.label(p.id, w)} className="w-28 sm:w-32" />}
            <button type="button" onClick={() => tools.remove(p.id)} aria-label={`Remove ${name}`} className={round + ' hover:!bg-card'}><X size={15} aria-hidden="true" /></button>
          </li>
        );
      })}
    </ul>
  );
}

/** Kept when the box is left, or Enter is pressed. */
function useWords(kept: string, clean: (s: string) => string, tell: (words: string) => void) {
  const [words, setWords] = useState(kept);
  // Changed in the other place it can be (the bar and the list), or on another device.
  const [was, setWas] = useState(kept);
  if (was !== kept) { setWas(kept); setWords(kept); }
  const latest = useRef({ words, kept, clean, tell });
  useEffect(() => { latest.current = { words, kept, clean, tell }; });
  const keep = useCallback(() => {
    const l = latest.current, now = l.clean(l.words);
    if (now !== l.kept) l.tell(now);
  }, []);
  // An iPhone never leaves a box as a button is tapped, so "Done" takes the box away with words still in it.
  useEffect(() => keep, [keep]);
  return { words, setWords, keep };
}
const typing = 'min-w-0 bg-card text-base ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-signal sm:text-xs ';

/** A pin's own word or two, never needed. */
function LabelBox({ pin, name, onLabel, className }: { pin: MyPin; name: string; onLabel: (words: string) => void; className: string }) {
  const { words, setWords, keep } = useWords(pin.label ?? '', cleanLabel, onLabel);
  return (
    <input value={words} onChange={(e) => setWords(e.target.value)} onBlur={keep} maxLength={LABEL_MAX} placeholder="Label (optional)" aria-label={`Label for ${name}`} autoComplete="off"
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} className={typing + 'h-8 rounded-full px-3 ' + className} />
  );
}

/** A note, whole, to read and change. Emptied, it keeps what it said: the bin is how one goes. */
function NoteBox({ pin, onNote, className }: { pin: MyPin; onNote: (words: string) => void; className: string }) {
  const kept = pin.note ?? '';
  const { words, setWords, keep } = useWords(kept, (s) => cleanNote(s) || kept, onNote);
  return (
    <textarea value={words} rows={2} onChange={(e) => setWords(e.target.value)} onBlur={() => { keep(); if (!cleanNote(words)) setWords(kept); }} maxLength={NOTE_MAX} aria-label="Your note" autoComplete="off"
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} className={typing + 'resize-none rounded-xl px-2.5 py-1 leading-snug sm:!text-sm ' + className} />
  );
}

type Shares = { shared: string | null; share: (on: boolean) => Promise<{ id?: string; error?: string }> };
/** Turning the link on and off, and what to say about it. */
export function useSharing(gameId: string, { shared, share }: Shares) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  return {
    busy, note, setNote,
    link: async (on: boolean) => {
      setBusy(true);
      const r = await share(on);
      setBusy(false);
      setNote(r.error ?? (on ? null : 'It’s private again: the link no longer opens it.'));
    },
    copy: async () => { if (shared && await shareLink(sharedMapPath(gameId, shared), 'My map') === 'copied') setNote('Link copied.'); },
  };
}
export type Sharing = ReturnType<typeof useSharing>;

const pill = 'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold ring-1 ring-line hover:ring-ink disabled:opacity-60';
/** Share, or "Sign in to share". Nothing once it's shared: SharedLine takes over. */
export function ShareMine({ sharing, signedIn, shared, any }: { sharing: Sharing; signedIn: boolean; shared: string | null; any: boolean }) {
  if (!signedIn) return <SignInPrompt forWhat="keep your map in your account and share it" className={pill}><Share2 size={15} aria-hidden="true" /> Share</SignInPrompt>;
  return shared ? null : <button type="button" onClick={() => sharing.link(true)} disabled={sharing.busy || !any} className={pill}><Share2 size={15} aria-hidden="true" /> {sharing.busy ? 'Sharing…' : 'Share'}</button>;
}
export function SharedLine({ sharing, yours }: { sharing: Sharing; /** What a link never shows. */ yours: string }) {
  return (
    <div data-shared className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl bg-card-2 px-3 py-2 text-sm ring-1 ring-line">
      <span className="min-w-0"><b>Shared.</b> <span className="text-muted">Anyone with the link can look, not change it. {yours} stay yours. In a chat, type #my map.</span></span>
      <button type="button" onClick={sharing.copy} className={pill + ' bg-card'}><Link2 size={15} aria-hidden="true" /> Copy link</button>
      <button type="button" onClick={() => sharing.link(false)} disabled={sharing.busy} className="font-bold underline underline-offset-2 disabled:opacity-60">Make it private</button>
    </div>
  );
}
