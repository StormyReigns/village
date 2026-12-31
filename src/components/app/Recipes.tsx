'use client';

import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { Check, ImageIcon } from 'lucide-react';
import type { Block, Entry, EntryContent } from '@/data/pages';
import { EntryPiece } from '@/components/EntryPiece';
import { Piece, optimizedPicture } from '@/components/Piece';
import { ScrollRow } from '@/components/ScrollRow';
import { Tip } from '@/components/Tip';
import { usePicture } from '@/components/concern/store';
import { fieldPart } from '@/lib/changes';
import { areasOf, capital, tickWord } from '@/lib/collect';
import { groupField } from '@/lib/fields';
import { SAMPLE_PICTURE, pictureIn } from '@/lib/guides';
import { landOn } from '@/lib/land';
import { haveLine, recipeOf, recipeParts, sidesOf, type Recipe, type RecipeThing } from '@/lib/recipes';
import { EntryAnchor } from './EntryAnchor';
import { EntryIcon } from './EntryIcon';
import { FieldSpot } from './FieldSpot';
import { useBlockLinks } from './EntryLinks';
import { useCurrentSection } from './Items';
import { PieceHold, pieceHold, pieceHolds, usePlay } from './MyPlay';
import { usePeek } from './Peek';
import { pictureUrl } from './Pictures';
import type { BlockContext } from './blockParts';
import { initials } from './entries';
import { entryMark } from './find-entry';
import { useOffsets } from './useOffsets';

// A Checklist that shows as recipes (docs/blocks/checklist.md, "Recipes", Build 83): a grid of pictures, each saying its number, its name,
// what it needs and what it gives, so the common question is answered without opening anything. What a tile says is worked out in
// src/lib/recipes.ts; the card is EntryDetails (EntryPanel.tsx). The list can be long (275 habitats): a tile off the screen isn't laid
// out or painted (.recipe-tile in globals.css), its picture waits, a tick redraws one tile, and every piece shares one listener.

/** How many needs and results a tile names; the card has them all. */
const NEEDS_SHOWN = 4, GIVES_SHOWN = 3;

export function Recipes({ block, ctx, shown, ticks, snapped, onTick, onOpen }: {
  block: Block; ctx: BlockContext; /** In the list's order (listOrder). */ shown: Entry[];
  ticks: Set<string>; /** The key just ticked, while its snap plays. */ snapped: string | null;
  onTick: (key: string) => void; onOpen: (e: Entry) => void;
}) {
  const links = useBlockLinks(), peek = usePeek(), play = usePlay();
  const root = useRef<HTMLDivElement>(null), offsets = useOffsets();
  const color = `var(--${ctx.tint})`, word = tickWord(block);
  const recipes = useMemo(() => {
    const parts = recipeParts(block, sidesOf(block, links));
    return new Map(shown.map((e) => [e.id, recipeOf(e, block, parts, links, ctx.route)]));
  }, [block, links, shown, ctx.route]);
  const by = groupField(block), key = (e: Entry) => `${block.id}.${e.id}`;
  const groups = useMemo(() => (by ? areasOf(shown, by, () => false).map((a) => ({ name: a.name, items: a.items })) : [{ name: '', items: shown }]), [shown, by]);
  const chips = groups.length > 1;
  const { current } = useCurrentSection(root, groups.map((g) => g.name), offsets.top);
  // The same two functions for as long as the grid is there, so a tick redraws only its own tile.
  const act = useRef({ onTick, onOpen });
  useEffect(() => { act.current = { onTick, onOpen }; });
  const tick = useCallback((k: string) => act.current.onTick(k), []), open = useCallback((e: Entry) => act.current.onOpen(e), []);

  const piece = (t: EventTarget) => (t as Element).closest<HTMLAnchorElement>('a[data-thing]')?.getAttribute('href');
  const ahead = (t: EventTarget) => { const href = piece(t); if (href) peek?.prefetch(href); };
  return (
    <PieceHold
      onClick={(e) => {
        const href = piece(e.target);
        if (href && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0 && peek?.open(href)) e.preventDefault();
      }}
      onPointerOver={(e) => ahead(e.target)} onTouchStart={(e) => ahead(e.target)}>
      <div ref={root} data-recipes className="items-block mt-1 sm:mt-3" style={{ '--items-top': `${offsets.top}px`, ...(chips ? {} : { '--types-h': '0px' }), ...(by ? {} : { '--section-h': '0px' }) } as React.CSSProperties}>
        {/* The groups, pinned under the top bar: tap one to jump there. */}
        {chips && (
          <div data-chips className="sticky z-20 flex items-center bg-card" style={{ top: 'var(--items-top)', height: 'var(--types-h)' }}>
            <ScrollRow as="nav" label={`Jump to a part of ${block.title.toLowerCase()}`} progress={false} className="flex min-w-0 items-center gap-1.5 px-0.5 py-1">
              {groups.map((g) => (
                <button key={g.name} type="button" aria-current={g.name === current || undefined}
                  onClick={() => { const el = root.current?.querySelector<HTMLElement>(`[data-section="${CSS.escape(g.name)}"]`); if (el) landOn(el); }}
                  className={'tap relative inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs font-bold ring-1 ' + (g.name === current ? 'text-white ring-transparent' : 'bg-card ring-line hover:ring-ink')}
                  style={g.name === current ? { background: color } : undefined}>{g.name}</button>
              ))}
            </ScrollRow>
          </div>
        )}
        {groups.map((g) => {
          const done = g.items.filter((e) => ticks.has(key(e))).length;
          return (
            <section key={g.name} data-section={g.name} aria-label={g.name || block.title} className="items-section relative">
              <span data-mark={g.name} aria-hidden="true" />
              {by && (
                <h3 className="sticky z-10 flex h-(--section-h) items-center gap-2 bg-card px-0.5 text-sm font-bold" style={{ top: 'calc(var(--items-top) + var(--types-h))' }}>
                  <span className="truncate">{g.name}</span>
                  {done > 0 && <span className="shrink-0 font-normal text-muted">{done} {word}</span>}
                </h3>
              )}
              <ul className="grid grid-cols-2 gap-2.5 pb-3 pt-0.5 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-3">
                {g.items.map((e) => {
                  const r = recipes.get(e.id)!, k = key(e);
                  return <Tile key={e.id} e={e} r={r} block={block} color={color} word={word} on={ticks.has(k)} snap={snapped === k}
                    had={[...r.needs, ...r.gives].map((t) => (t.hold && ticks.has(t.hold) ? '1' : pieceHolds(play, t) ? '0' : '-')).join('')} onTick={tick} onOpen={open} />;
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </PieceHold>
  );
}

const Tile = memo(function Tile({ e, r, block, color, word, on, snap, had, onTick, onOpen }: {
  e: Entry; r: Recipe; block: Block; color: string; word: string; on: boolean; snap: boolean;
  /** Which of its needs, then its results, the player has: a 1 or a 0 each, or a dash for one that can't be held. Text, so a tile is only redrawn when it changes. */
  had: string;
  onTick: (key: string) => void; onOpen: (e: Entry) => void;
}) {
  const k = `${block.id}.${e.id}`;
  return (
    <li {...entryMark(block.id, e.id)} data-recipe className="recipe-tile relative isolate flex flex-col rounded-2xl bg-card-2 ring-1 ring-line has-[[data-opens]:hover]:ring-ink">
      {/* The whole tile opens the card: its name is stretched over it (after:), and each piece and the tick box sit above that. */}
      <EntryAnchor data-opens block={block} entry={e} onOpen={() => onOpen(e)} className="block w-full rounded-2xl text-left after:absolute after:inset-0 after:rounded-2xl">
        <Face e={e} r={r} block={block} color={color} />
      </EntryAnchor>
      <Tip text={on ? `${capital(word)}. Tap to untick` : `Tick it once it’s ${word}`} className="absolute right-0 top-0 z-10">
        <button type="button" role="checkbox" aria-checked={on} aria-label={`${capital(word)}: ${e.name}`} onClick={() => onTick(k)} className="grid size-11 place-items-center">
          <Piece size={28} color={color} outline={!on} snap={on && snap}>{on ? <Check size={12} strokeWidth={3.5} aria-hidden="true" /> : null}</Piece>
        </button>
      </Tip>
      <Says r={r} had={had} made={on} />
    </li>
  );
});

/** Which field each part of a tile is, for Set up's preview only: a tap on a part finds its row there (docs/workshop.md). */
type Parts = ReturnType<typeof recipeParts>;
const spot = (f: Parts[keyof Parts] | undefined, part: React.ReactNode, inline = false) => (f ? <FieldSpot k={fieldPart(f)} inline={inline}>{part}</FieldSpot> : part);

/** The top of a tile: the picture, with its number on the corner, and the name. Without a picture, the entry's own piece. */
function Face({ e, r, block, color, parts }: { e: EntryContent; r: Recipe; block: Pick<Block, 'title' | 'icon'> & Partial<Pick<Block, 'symbols' | 'filters'>>; color: string; parts?: Parts }) {
  const { picture } = pictureIn(r.picture), src = picture ? pictureUrl(picture) : '';
  // One that's under review or taken down isn't shown here; the card says what's going on.
  const review = usePicture(src), shown = src && !review;
  return (
    <>
      <span className="recipe-face relative grid h-26 place-items-center overflow-hidden rounded-t-2xl sm:h-32" style={{ '--tile-color': color } as React.CSSProperties}>
        {r.picture === SAMPLE_PICTURE ? spot(parts?.picture, <ImageIcon size={30} className="absolute inset-0 m-auto box-content p-9 text-muted" aria-hidden="true" />, true)
          // eslint-disable-next-line @next/next/no-img-element -- a builder's picture from our own storage, shrunk to the tile
          : shown ? <img src={optimizedPicture(src, 256) ?? src} srcSet={optimizedPicture(src, 256) ? `${optimizedPicture(src, 256)} 1x, ${optimizedPicture(src, 640)} 2x` : undefined} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 size-full object-contain" />
          : <EntryIcon entry={e} block={block} color={color} />}
        {r.number && spot(parts?.number, <span data-recipe-number className="absolute left-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-lg px-1.5 text-[13px] font-bold leading-none text-white" style={{ background: color }}>{r.number}</span>, true)}
      </span>
      <span className="block px-2.5 pt-2 text-[15px] font-bold leading-tight [overflow-wrap:anywhere]">{parts ? <FieldSpot k="name" inline><span>{e.name}</span></FieldSpot> : e.name}</span>
    </>
  );
}

/** The rest of a tile: what it needs, what the player has of that, and what it gives. */
function Says({ r, had, made, parts }: { r: Recipe; had: string; made: boolean; parts?: Parts }) {
  // Once it's made, what it took is behind the player.
  const have = made ? null : haveLine(r.needs, (k) => r.needs.some((n, i) => n.hold === k && had[i] === '1'));
  const more = r.needs.length - NEEDS_SHOWN, others = r.gives.length - GIVES_SHOWN;
  return (
    <div className="flex flex-1 flex-col gap-1 px-2.5 pb-2.5 pt-1 text-[13px] leading-tight">
      {r.needs.length > 0 && spot(parts?.needs,
        <ul data-needs aria-label="Needs" className="grid justify-items-start">
          {r.needs.slice(0, NEEDS_SHOWN).map((t, i) => <li key={i} className="flex max-w-full"><Thing t={t} had={had[i]} /></li>)}
          {more > 0 && <li className="pl-7 text-muted">+{more} more</li>}
        </ul>,
      )}
      {have && <p data-have className={'w-fit rounded-full px-2 py-0.5 text-xs font-bold ' + (have.all ? 'bg-leaf text-white' : 'recipe-have')}>{have.text}</p>}
      {(r.gives.length > 0 || r.elsewhere > 0) && spot(parts?.gives,
        <ul data-gives aria-label="Gives" className="mt-auto flex flex-wrap items-center gap-x-2 border-t border-line pt-1">
          {r.gives.slice(0, GIVES_SHOWN).map((t, i) => <li key={i} className="flex max-w-full"><Thing t={t} had={had[r.needs.length + i]} /></li>)}
          {others > 0 && <li className="text-muted">+{others}</li>}
          {r.elsewhere > 0 && <li className="text-muted">{r.gives.length ? '+' : ''}{r.elsewhere} on other routes</li>}
        </ul>,
      )}
    </div>
  );
}

/** One thing it needs or gives: a small piece with its name. One that's an entry opens its own card, and can be held where it can be marked. */
function Thing({ t, had: is = '-' }: { t: RecipeThing; /** Its place in the tile's `had`. */ had?: string }) {
  const had = is === '1', can = is !== '-';
  const words = <span className="min-w-0"><span className={t.row ? 'font-bold' : ''}>{t.name}</span>{t.amount && <b className="whitespace-nowrap"> ×{t.amount}</b>}</span>;
  if (!t.row) return <span className="flex min-h-7 items-center">{words}</span>;
  return (
    <a data-thing href={t.row.href} draggable={false} {...pieceHold(can, t, t.name)} className="relative z-10 flex min-h-7 min-w-0 items-center gap-1.5 rounded-lg hover:underline pointer-coarse:min-h-8">
      <span className="relative shrink-0">
        <EntryPiece size={22} color={`var(--${t.tint ?? 'ink'})`} image={t.row.icon} frame={t.row.iconFrame} cut={can ? (had ? 'on' : 'rest') : undefined}>{t.row.icon ? null : <span className="text-[9px]">{initials(t.name).slice(0, 1)}</span>}</EntryPiece>
        {had && <span role="img" aria-label="You have this one" className="absolute -bottom-0.5 -right-1 grid size-3 place-items-center rounded-full bg-leaf text-white ring-1 ring-card"><Check size={8} strokeWidth={5} aria-hidden="true" /></span>}
      </span>
      {words}
    </a>
  );
}

/** For Set up's preview: one tile, exactly as the app draws it, with made-up values and nothing to press. */
export function SampleRecipe({ entry, block, color }: { entry: EntryContent; block: Pick<Block, 'type' | 'fields' | 'title' | 'icon'>; color: string }) {
  const parts = recipeParts(block), r = recipeOf(entry, { ...block, id: '' }, parts, { targets: {}, incoming: {} });
  // An other side comes from another Block's entries, so its made-up ones are made here.
  if (parts.gives && !r.gives.length) r.gives = ['Pip', 'Juniper'].map((name) => ({ name, note: '' }));
  return (
    <div data-recipe className="relative isolate flex w-44 flex-col rounded-2xl bg-card-2 ring-1 ring-line">
      <Face e={entry} r={r} block={block} color={color} parts={parts} />
      <span className="absolute right-0 top-0 grid size-11 place-items-center"><Piece size={28} color={color} outline /></span>
      <Says r={r} had="" made={false} parts={parts} />
    </div>
  );
}
