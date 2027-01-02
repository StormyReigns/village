'use client';

import { EntryLink } from './Peek';
import { Suspense, createContext, lazy, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LINK_FROM, cardFor, namesByWord, wordsRe, type TextName } from '@/lib/text-names';
import { splitTextRefs } from '@/lib/text-refs';

// Entry text that helps you along: another entry's name becomes a link to it, and a game
// word like "Renown" can be tapped for a one-sentence explanation (src/data/glossary.ts).

export interface TextLinkData {
  /** The game these words are in, for "#" links in them. */
  game?: string;
  names: TextName[];
  /** False while the rest of the game's names are on their way (entry-names.ts). */
  settled?: boolean;
  terms: Record<string, string>;
  /** Dates in this game are in-game calendar days. */
  gameDates?: boolean;
}

/** "Ch 9, 9/2–9/8" becomes "Ch 9, in-game 9/2–9/8", so nobody reads it as a real date. */
// Only date ranges ("9/2–9/8") and single dates right after a chapter ("Ch 9, 9/15"), so a
// fraction like "1/2 HP" is left alone.
const markGameDates = (t: string) => t
  .replace(/(?<!in-game )(?<![\d/])(\d{1,2}\/\d{1,2}\s*[–-]\s*\d{1,2}\/\d{1,2})(?![\d/])/g, 'in-game $1')
  .replace(/(Ch \d{1,2}, )(\d{1,2}\/\d{1,2})(?![\d/–-])/g, '$1in-game $2');

const TextLinks = createContext<TextLinkData | null>(null);
export const TextLinksProvider = TextLinks.Provider;

export const useNamesSettled = () => useContext(TextLinks)?.settled !== false;

const NO_NAMES: TextLinkData['names'] = [];
/** Every entry in the game the player can see (no spoilers), with where it opens. */
export const useEntryNames = () => useContext(TextLinks)?.names ?? NO_NAMES;

/** Text with names linked and game words explained. `skip` is the entry's own name. */
export function RichText({ text, skip }: { text: string; skip?: string }) {
  const game = useTextGame();
  if (!text.includes('[[')) return <NamedText text={text} skip={skip} />;
  // "#" links (src/lib/text-refs.ts) are what they are; names are looked for in the words between them.
  return splitTextRefs(text).map((p, i) => ('text' in p ? <NamedText key={i} text={p.text} skip={skip} />
    : game ? <Suspense key={i} fallback={<span className="font-bold">#{p.ref.label}</span>}><TextRefLink game={game} to={p.ref} /></Suspense> : <span key={i} className="font-bold">#{p.ref.label}</span>));
}
// Few guides have these, so their code (the chat's live cards) comes only with one that does.
const TextRefLink = lazy(() => import('./TextRef').then((m) => ({ default: m.TextRefLink })));
const Cards = lazy(() => import('./TextRef').then((m) => ({ default: m.TextCards })));
/** A live card for each step of a walkthrough these words point at, under them. */
export const TextCards = ({ game, text }: { game?: string; text: string }) => (text.includes('[[') ? <Suspense><Cards game={game} text={text} /></Suspense> : null);

/** The game the words around here are in. */
export const useTextGame = () => useContext(TextLinks)?.game;

function NamedText({ text: raw, skip }: { text: string; skip?: string }) {
  const data = useContext(TextLinks);
  const text = data?.gameDates ? markGameDates(raw) : raw;
  const found = useMemo(() => {
    if (!data) return null;
    const names = namesByWord(data.names.filter((n) => n.name.length >= LINK_FROM && n.name !== skip));
    const terms = new Map(Object.entries(data.terms).map(([k, v]) => [k.toLowerCase(), v]));
    const all = [...names.keys(), ...terms.keys()];
    if (!all.length) return null;
    return { names, terms, re: wordsRe(all) };
  }, [data, skip]);
  if (!found) return <>{text}</>;

  const out: React.ReactNode[] = [];
  const used = new Set<string>();
  let at = 0;
  for (const m of text.matchAll(found.re)) {
    const word = m[0], key = word.toLowerCase(), i = m.index ?? 0;
    if (used.has(key)) continue; // once per text is enough
    used.add(key);
    out.push(text.slice(at, i));
    const href = cardFor(found.names.get(key), text.slice(i + word.length));
    out.push(href
      ? <EntryLink key={i} href={href} className="font-bold text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink">{word}</EntryLink>
      : <Term key={i} word={word} explain={found.terms.get(key) ?? ''} />);
    at = i + word.length;
  }
  out.push(text.slice(at));
  return <>{out}</>;
}

/** A game word with a dotted underline; tap it for a short explanation. */
function Term({ word, explain }: { word: string; explain: string }) {
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    // Slide the bubble left if it would run off the right edge of the screen.
    const left = box.current?.getBoundingClientRect().left ?? 0;
    setShift(Math.min(0, document.documentElement.clientWidth - 12 - (left + 256)));
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span ref={box} className="relative inline-block">
      {/* data-term: a word in the text, so it can be picked with the rest of it on a card that's held (globals.css). */}
      <button type="button" data-term onClick={() => setOpen(!open)} aria-expanded={open}
        className="underline decoration-muted decoration-dotted decoration-2 underline-offset-4 hover:decoration-ink">
        {word}
      </button>
      {open && (
        <span role="note" style={{ '--tint': 'var(--sky)', left: shift } as React.CSSProperties}
          className="tip tip-in absolute top-full z-30 mt-2 block w-64 rounded-2xl px-3 py-2 text-left text-sm font-normal leading-snug">
          <span className="font-bold">{word}: </span>{explain}
        </span>
      )}
    </span>
  );
}
