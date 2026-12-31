'use client';

import { useCapturing } from '@/components/capture/capturing';
import { createContext, useContext, useState } from 'react';
import { EntryLink } from './Peek';
import type { Block, Entry, Route } from '@/data/pages';
import { hasTag, tagText } from '@/lib/tags';
import { symbolFor } from './symbols';
import { BlockIcon } from '@/components/Icon';
import { holdStart, placedFrom, type BlockLinks, type Incoming, type LinkRow, type LinkTarget } from '@/lib/entry-links';
import { Check } from 'lucide-react';
import { KeptMiss, useRouteKept } from '@/components/Kept';
import { EntryPiece } from '@/components/EntryPiece';
import { amountText } from '@/lib/fields';
import { initials } from './entries';
import { pieceHold, pieceHolds, usePlay, type PieceOf } from './MyPlay';
import { pieceOf } from '@/lib/recipes';

// Links across Blocks (docs/blocks/entry-links.md): what a Page's cards know about the Blocks their
// links point at, and the other sides they show from Blocks elsewhere. Built on the server by
// blockLinks in src/lib/entry-links.ts and handed down here, like the units-and-classes kin.
// Without a provider (Workshop previews, samples), links to other Blocks show as plain names.

const LinksContext = createContext<BlockLinks>({ targets: {}, incoming: {} });

export function LinksProvider({ links, children }: { links?: BlockLinks; children: React.ReactNode }) {
  return <LinksContext.Provider value={links ?? { targets: {}, incoming: {} }}>{children}</LinksContext.Provider>;
}

export const useBlockLinks = () => useContext(LinksContext);

/** Whether an entry of another Block is on the player's route (no routes: every one). */
export const onRoute = (r: Pick<LinkRow, 'routes'>, route: Route | 'all') => route === 'all' || !r.routes?.length || r.routes.includes(route);

/** How many linked pieces show before "See all": enough for most, short enough for a big town's 40 items. */
export const LINKS_SHOWN = 8;

/** A row of linked pieces, the first few and then "See all 40" (and back to fewer). */
export function LinkRow({ items }: { items: { key: string; node: React.ReactNode }[] }) {
  const [all, setAll] = useState(false);
  // A picture of it (Copy as image) shows them all.
  const capturing = useCapturing();
  const shown = all || capturing ? items : items.slice(0, LINKS_SHOWN);
  return (
    <ul className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
      {shown.map((x) => <li key={x.key}>{x.node}</li>)}
      {items.length > LINKS_SHOWN && !capturing && (
        <li>
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all}
            className="rounded-full px-3 py-1 text-xs font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
            {all ? 'Show fewer' : `See all ${items.length}`}
          </button>
        </li>
      )}
    </ul>
  );
}

/** One linked entry: a small piece in its Page's color, its name and note, opening it when it's known. */
export function LinkChip({ name, note, row, color, amounts = false, ticked = false, symbol, piece }: { name: string; note: string; row?: LinkRow; color: string; amounts?: boolean; /** The player has it already: a small check on its piece. */ ticked?: boolean; /** Its group's symbol, in place of its initials. */ symbol?: string; /** Inside a PieceHold: its entry, to hold. It's cut then, as everything that can be held. */ piece?: PieceOf }) {
  const text = amounts ? amountText(note) : note, can = pieceHolds(usePlay(), piece);
  const inner = (
    <>
      <span className="relative">
        <EntryPiece size={34} cut={row && can ? (ticked ? 'on' : 'rest') : undefined} color={color} image={row?.icon} frame={row?.iconFrame}>{row?.icon ? null : symbol ? <BlockIcon name={symbol} size={13} strokeWidth={2.4} /> : initials(name)}</EntryPiece>
        {ticked && <span role="img" aria-label="You have this one" className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full bg-leaf text-white ring-2 ring-card"><Check size={10} strokeWidth={4} aria-hidden="true" /></span>}
      </span>
      <span className="grid text-left leading-tight"><span className="text-sm font-bold">{name}</span>{text && <span className="text-xs text-muted">{text}</span>}</span>
    </>
  );
  return row ? <EntryLink href={row.href} held={pieceHold(can, piece ?? {}, name)} className="flex items-center gap-2 rounded-xl hover:bg-card-2">{inner}</EntryLink>
    : <span className="flex items-center gap-2">{inner}</span>;
}

/** For a Block's cards: the entries of another Block that a tag's value shows (Set up's "Tapping one also shows"). */
export function useTagged(blockId?: string) {
  const { tagged, targets } = useBlockLinks();
  return (tag: string, value: string): LinkTarget['rows'] => {
    const t = tagged?.[`${blockId}.${tag}`];
    return (t?.byValue[value.trim().toLowerCase()] ?? []).flatMap((i) => targets[t!.to]?.rows[i] ?? []);
  };
}

/** Those entries, under the card's tags: each opens on top. `onEveryone` shows who else here has the tag. */
export function TagShows({ blockId, tag, value, route, all: who = 'everyone', onEveryone }: { blockId?: string; /** People are "everyone", items "everything". */ all?: string; tag: string; value: string; route: Route | 'all'; onEveryone?: () => void }) {
  const { tagged, targets } = useBlockLinks();
  const all = useTagged(blockId)(tag, value);
  const target = targets[tagged?.[`${blockId}.${tag}`]?.to ?? ''];
  const keptRoute = useRouteKept();
  if (!target) return null;
  const rows = all.filter((r) => onRoute(r, route));
  return (
    <section data-tag-shows className="rounded-2xl bg-card-2 px-3 pb-3 pt-2">
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{target.title}: {value} · {rows.length}</h3>
      <LinkRow items={rows.map((r) => ({ key: r.href, node: <LinkChip name={r.name} note="" row={r} color={`var(--${target.tint})`} /> }))} />
      {keptRoute && <KeptMiss out={all.filter((r) => !onRoute(r, route))} filters={[keptRoute]} className="mt-2" />}
      {onEveryone && <button type="button" onClick={onEveryone} className="mt-2 text-xs font-bold text-muted underline hover:text-ink">Show {who} with {value}</button>}
    </section>
  );
}

/** A card opened on top (Peek.tsx): the entries of its Block the player can see, in its order, and where each opens. */
interface Mates { block: Block; list: Entry[]; color: string; href: (e: Entry) => string }
const MatesContext = createContext<Mates | null>(null);
export const MatesProvider = MatesContext.Provider;

/** The others here with a tag. Nowhere but on a card opened on top: none. */
export function useMates(name: string) {
  const m = useContext(MatesContext);
  return (tag: string, value: string): Entry[] => (m?.list ?? []).filter((e) => e.name !== name && hasTag(e, tag, value));
}

/** Those, under the card's tags, each opening on top, with the group it's in (an accessory's "Head"). */
export function TagMates({ name, tag, value }: { name: string; tag: string; value: string }) {
  const m = useContext(MatesContext), rows = useMates(name)(tag, value);
  if (!m || !rows.length) return null;
  const group = m.block.filters?.[0] ?? m.block.fields?.find((f) => f.kind === 'tag' && !f.off)?.key;
  return (
    <section data-tag-mates className="rounded-2xl bg-card-2 px-3 pb-3 pt-2">
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{m.block.title}: {value} · {rows.length} more</h3>
      <LinkRow items={rows.map((e) => {
        const symbol = symbolFor(e, m.block);
        return { key: e.id, node: <LinkChip name={e.name} note={group && group !== tag ? tagText(e.categories[group]) : ''} color={m.color}
          row={{ id: e.id, name: e.name, href: m.href(e), icon: e.icon, iconFrame: e.iconFrame }} symbol={symbol} /> };
      })} />
    </section>
  );
}

type Away = { inc: Incoming; after?: string; rows: Incoming['byName'][string]; out: Incoming['byName'][string] };

/**
 * What links to this entry from other Blocks (an item's "Where to get it" on a place, the Pokémon a habitat brings):
 * where this Block's Set up put each (after one of its fields, '' for the top), `after` missing for the end.
 */
export function useAway(block: { id?: string } & Partial<Pick<Block, 'fields'>>, name: string, route: Route | 'all', sample = false): Away[] {
  const { incoming } = useBlockLinks();
  const placed = placedFrom(block.fields);
  return sample ? [] : (incoming[block.id ?? ''] ?? []).filter((inc) => !placed[inc.key]?.off).flatMap((inc) => {
    const all = inc.byName[name.trim().toLowerCase()] ?? [];
    return all.length ? [{ inc, after: placed[inc.key] ? placed[inc.key].after ?? '' : undefined, rows: all.filter((r) => onRoute(r, route)), out: all.filter((r) => !onRoute(r, route)) }] : [];
  });
}

/** One of them, with its heading; with `ticks`, the ones the player has already are marked. */
export function AwaySection({ away: { inc, rows, out }, ticks, held = false, className = 'text-xs font-bold uppercase tracking-wide text-muted', style }: { away: Away; ticks?: Set<string>; /** Inside a PieceHold: each can be held to mark it. */ held?: boolean; className?: string; style?: React.CSSProperties }) {
  const keptRoute = useRouteKept();
  if (!rows.length && !keptRoute) return null;
  return (
    <section className="mt-4">
      <h3 className={className} style={style}>{inc.label}</h3>
      <LinkRow items={rows.map((r) => ({ key: r.href, node: <LinkChip name={r.name} note={r.note} row={r} amounts color={`var(--${inc.tint})`} ticked={Boolean(inc.tick && ticks?.has(inc.tick + r.id))} piece={held ? pieceOf(inc.key.split('.')[0], r, holdStart(inc.tick)) : undefined} /> }))} />
      {keptRoute && <KeptMiss out={out} filters={[keptRoute]} className="mt-2" />}
    </section>
  );
}
