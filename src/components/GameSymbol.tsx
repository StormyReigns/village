'use client';

import { useParams } from 'next/navigation';
import { BlockIcon } from '@/components/Icon';
import { Tip } from '@/components/Tip';
import { useGame } from '@/components/GamesProvider';
import type { FieldDef } from '@/data/pages';
import { sourceLine, symbolIds, type GameSymbol, type SourceKind } from '@/lib/symbol-library';

// A game's symbols and kinds of source as small badges (docs/blocks/items.md, "Symbols"). A symbol is its glyph in
// white on its Page hue, so every skin's shade handles it; its name shows in a Tip (tap or hover), never a title.

const NONE: GameSymbol[] = [];

/** The symbols of the game this screen belongs to (from its address), or none. */
export function useGameSymbols(gameId?: string): GameSymbol[] {
  const params = useParams<{ game?: string }>();
  return useGame(gameId ?? params?.game)?.symbols ?? NONE;
}

/** A Block's symbols field (a list with `symbols: true`), if it has one switched on. */
export const symbolFieldOf = (fields: FieldDef[]) => fields.find((f) => f.symbols && f.kind === 'list' && !f.off);
/** A Block's "Where to get it" field with kinds of source, if it has one switched on. */
export const sourceFieldOf = (fields: FieldDef[]) => fields.find((f) => f.kind === 'list' && f.sources?.length && !f.off);

/** One symbol: a rounded square in its hue with its glyph. `tip` names it on tap or hover; off, a label sits beside it. */
export function SymbolBadge({ s, size = 18, tip = true, className = '' }: { s: GameSymbol; size?: number; tip?: boolean; className?: string }) {
  const badge = (
    // With its name beside it (tip off), the badge is decoration; alone, it says its name.
    <span {...(tip ? { role: 'img', 'aria-label': s.name } : { 'aria-hidden': true })} className={'inline-grid shrink-0 place-items-center rounded-[28%] text-white ' + className}
      style={{ width: size, height: size, background: `var(--${s.color})` }}>
      <BlockIcon name={s.glyph} size={Math.round(size * 0.64)} strokeWidth={2.4} />
    </span>
  );
  return tip ? <Tip bare text={s.name}>{badge}</Tip> : badge;
}

/** A symbol with its name beside it, as a pill (the full card, filters). */
export function SymbolPill({ s, className = '' }: { s: GameSymbol; className?: string }) {
  return (
    <span className={'inline-flex items-center gap-1.5 rounded-full bg-card-2 py-0.5 pl-0.5 pr-2.5 text-sm font-bold ' + className}>
      <SymbolBadge s={s} size={20} tip={false} />{s.name}
    </span>
  );
}

/** An item's symbols (one id per line) as named pills, from the game's set; ids no longer in the set don't show. */
export function SymbolList({ text, className = '' }: { text: string; className?: string }) {
  const set = useGameSymbols();
  const ids = symbolIds(text, set);
  if (!ids.length) return null;
  return <ul className={'flex flex-wrap gap-1.5 ' + className}>{ids.map((id) => <li key={id}><SymbolPill s={set.find((x) => x.id === id)!} /></li>)}</ul>;
}

/** A kind of source, small and muted: its glyph and name ("Shop"). */
export function SourceBadge({ kind, className = '' }: { kind: SourceKind; className?: string }) {
  return (
    <span className={'inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-muted ' + className}>
      {kind.symbol && <BlockIcon name={kind.symbol} size={12} strokeWidth={2.2} />}{kind.name}
    </span>
  );
}

/** "Where to get it" lines with their kinds: a glyph, the kind in bold, then where. A line with no kind reads as text.
 *  `draw` draws the where, so an entry it names can open (a card, an opened row; not a table's cells). */
export function SourceLines({ text, kinds, className = '', draw }: { text: string; kinds: SourceKind[]; className?: string; draw?: (where: string) => React.ReactNode }) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return (
    <ul className={'grid gap-1 ' + className}>
      {lines.map((l, i) => {
        const { kind, text: where } = sourceLine(l, kinds);
        return (
          <li key={i} className="flex items-start gap-2 text-sm leading-snug">
            <span className="mt-0.5 grid size-4 shrink-0 place-items-center text-muted">{kind?.symbol ? <BlockIcon name={kind.symbol} size={14} strokeWidth={2.2} /> : <span className="size-1.5 rounded-full bg-muted/60" />}</span>
            <span>{kind && <b>{kind.name}</b>}{kind && where ? ' · ' : ''}{draw ? draw(where) : where}</span>
          </li>
        );
      })}
    </ul>
  );
}
