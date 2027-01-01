'use client';

import { Plus } from 'lucide-react';
import type { Block, Entry } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { EntryPiece } from '@/components/EntryPiece';
import { Piece } from '@/components/Piece';
import { Tip } from '@/components/Tip';
import { entryMark } from '@/components/app/find-entry';
import { initials } from '@/components/app/entries';
import { cutOf, holdMark, usePlay } from '@/components/app/MyPlay';
import { EntryLink } from '@/components/app/Peek';
import { symbolFor } from '@/components/app/symbols';
import type { Named } from '@/lib/together';

// What the Planner draws its cards and its table from (docs/blocks/planner.md, "Cards"): a unit, a class or an item as its icon, and an
// empty place for one. Planned but not there yet is the split outline, there is solid, as everywhere in Village.

/** A class or an item with a member, and where it lives. `entry`: missing when it's gone from the app. */
export interface Thing extends Named { entry?: Entry; block?: Block; href?: string; tint: string }

export function ThingPiece({ entry, block, name, color, outline, size, cut, snap }: {
  entry?: Entry; block?: Block; name: string; color: string; outline?: boolean; size: number; cut?: 'rest' | 'on'; snap?: boolean;
}) {
  const symbol = entry && block ? symbolFor(entry, block) : undefined;
  const inside = symbol ? <BlockIcon name={symbol} size={Math.round(size * 0.24)} strokeWidth={2.4} /> : initials(name);
  // With a picture, the picture stays in its outline: rows of bare outlines all looked alike on a phone (2026-11-20).
  if (outline && entry?.icon) {
    return (
      <span className="relative inline-grid shrink-0 place-items-center">
        <Piece size={size} outline>{''}</Piece>
        <span className="absolute inset-0 grid place-items-center"><EntryPiece size={Math.round(size * 0.74)} image={entry.icon} frame={entry.iconFrame} color="var(--line)" className="opacity-90" /></span>
      </span>
    );
  }
  if (outline) return <Piece size={size} outline>{inside}</Piece>;
  return <EntryPiece size={size} color={color} image={entry?.icon} frame={entry?.iconFrame} cut={cut} snap={snap}>{entry?.icon ? null : inside}</EntryPiece>;
}

/** Beside or under an icon: its name, or read out only, where there's no room for it. */
const Name = ({ children }: { children: React.ReactNode }) => <span className="line-clamp-2 w-full text-[11px] font-bold leading-tight">{children}</span>;
/** In the table there's no room for a name: a mouse sees it on hover. A finger's hold already has it, on top of the My play menu. */
const Hover = ({ text, off, children }: { text: string; off?: boolean; children: React.ReactNode }) => (off ? children : <Tip bare mouseOnly text={text}>{children}</Tip>);
const PLACE = 'grid justify-items-center gap-1 text-center ';

/** Something with a member: a tap opens it (`onPress`, else its own card), a hold marks it like anywhere else (not on a sheet, `flat`). */
export function Gem({ thing: t, outline, size, named, label, flat, onPress }: {
  flat?: boolean; thing: Thing; outline?: boolean; size: number; named?: boolean; label: string; onPress?: () => void;
}) {
  const play = usePlay(), marks = !flat && t.entry && t.block ? play?.of(t.block, t.entry) : null;
  const inside = <><ThingPiece entry={t.entry} block={t.block} name={t.name} color={`var(--${t.tint})`} outline={outline} size={size} cut={cutOf(marks)} />{named && <Name>{t.name}</Name>}</>;
  const look = PLACE + (named ? 'w-16 rounded-xl p-1 hover:bg-card-2' : 'rounded-lg p-0.5 hover:bg-card-2');
  return (
    <span className="inline-grid" {...(!flat && t.block && t.entry ? entryMark(t.block.id, t.entry.id) : {})} {...holdMark(marks)}>
      <Hover text={t.name} off={named || flat}>
        {onPress || !t.href ? <button type="button" onClick={onPress} aria-label={label} className={look}>{inside}</button>
          : <EntryLink href={t.href} hold label={label} className={look}>{inside}</EntryLink>}
      </Hover>
    </span>
  );
}

/** An empty place: a pale gem that opens the picker. */
export function Empty({ name, size, named, label, onPress }: { name: string; size: number; named?: boolean; label: string; onPress: () => void }) {
  return (
    <Hover text={name} off={named}>
      <button type="button" onClick={onPress} aria-label={label} className={PLACE + (named ? 'w-16 rounded-xl p-1 hover:bg-card-2' : 'rounded-lg p-0.5 hover:bg-card-2')}>
        <Piece size={size} color="var(--pale)" cut="pale"><Plus size={Math.round(size * 0.36)} strokeWidth={2.6} aria-hidden="true" /></Piece>
        {named && <span className="line-clamp-2 w-full text-[11px] leading-tight text-muted">{name}</span>}
      </button>
    </Hover>
  );
}
