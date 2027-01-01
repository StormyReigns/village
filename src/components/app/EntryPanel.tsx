'use client';

import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil, TriangleAlert, X } from 'lucide-react';
import { FixButton } from './FixButton';
import type { Block, Entry, EntryContent, Route } from '@/data/pages';
import { EntryIcon } from './EntryIcon';
import { PictureNote } from '@/components/concern/PictureNote';
import { ShareButton } from '@/components/ShareButton';
import { RichText } from './TextLinks';
import { tintFor, useTicks } from './entries';
import { preloadPiece } from '@/components/Piece';
import type { Mention } from '@/data/pages/links';
import { heatFill, placeText, statFacts } from '@/lib/stats';
import { CharacterCard } from './CharacterCard';
import { GuideCard } from './Guides';
import type { WalkHere } from './Walkthrough';
import { Videos, cardIdOf } from '@/components/videos/Videos';
import { WikiLink } from '@/components/wiki/WikiLink';
import { EntryLink } from './Peek';
import { DESCRIPTION, FROM, fieldsOf, linkItems, listLook } from '@/lib/fields';
import { FieldPicture, PictureOf } from './Pictures';
import { rowNamed, tickPrefix } from '@/lib/entry-links';
import { AwaySection, LinkChip, LinkRow, useAway, useBlockLinks } from './EntryLinks';
import { EntryBuiltBy } from './EntryBuiltBy';
import { Overlay } from '@/components/Overlay';
import { usePullDown } from '@/components/usePullDown';
import { KeptMiss, useRouteKept } from '@/components/Kept';
import { useFixSheet } from '@/components/fix/FixSheet';
import { useKeyboard } from '@/components/forum/useKeyboard';
import { GhostBody, GhostMark, StatDiff, useGhostStat, useGhostView } from './Ghost';
import { tagText } from '@/lib/tags';
import { isRecipes, recipeOf, recipeParts, sidesOf } from '@/lib/recipes';
import { capital, tickWord } from '@/lib/collect';
import { Piece } from '@/components/Piece';


/** Parts most entries in this Block have, which this one is missing: invitations to add them. */
function missingParts(entry: Entry, block: Block) {
  const n = block.entries.length;
  const counts = new Map<string, number>();
  for (const e of block.entries) for (const s of e.sections) counts.set(s.label, (counts.get(s.label) ?? 0) + 1);
  const common = [...counts].filter(([, c]) => c >= Math.max(2, n * 0.4)).map(([l]) => l);
  return common.filter((l) => !entry.sections.some((s) => s.label === l));
}

/** A small pencil beside one part of an entry: fix just that part. It turns the Fix button's yellow when pointed at. */
function FixPencil({ href, what }: { href: string; what: string }) {
  return (
    <Link prefetch={false} href={href} aria-label={`Fix ${what}`} className="tap grid size-7 shrink-0 place-items-center rounded-full text-muted/70 hover:bg-signal hover:text-ink">
      <Pencil size={13} aria-hidden="true" />
    </Link>
  );
}

export interface RouteOption { key: Route; label: string }

/** Text with several lines reads as a list; one line reads as a sentence. */
/** Entry text: one paragraph, or a bullet list when it has several lines. Names and game
 *  words inside it link up (see TextLinks). `skip` is the entry's own name. */
export function Lines({ text, skip }: { text: string; skip?: string }) {
  const lines = text.split('\n').filter((l) => l.trim());
  if (lines.length < 2) return <p><RichText text={text} skip={skip} /></p>;
  return <ul className="grid gap-1">{lines.map((l, i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted/60" /><span><RichText text={l} skip={skip} /></span></li>)}</ul>;
}

export { symbolFor } from './symbols';
export { EntryIcon } from './EntryIcon';
import { CardIcon, PieceHold, PlayLine } from './MyPlay';


/** Fetches the picture an entry's card will show, at the card's size (see EntryDetails), before it opens. */
export function preloadEntryCard(entry: Pick<Entry, 'icon' | 'iconFrame'>, block: Pick<Block, 'type'>) {
  if (block.type === 'guide') return;
  preloadPiece(entry.icon, block.type === 'items' || block.type === 'classes' ? 96 : 136);
}

/**
 * An entry's details: a popup on computers, a sheet from the bottom on phones. Its top never moves once it's open, whatever
 * loads late (videos, who built it): full height on phones, and hung from one line on computers, so only the lower edge moves.
 * Arrows (or ← →) step through the entries the player is looking at.
 */
export function EntryPanel({ entry, block, list, route, routes, gameId, sharePath, step, place, color, pull = false, onGo, onClose }: {
  entry: Entry; block: Block; list: Entry[]; route: Route | 'all'; routes: RouteOption[]; gameId: string; sharePath: string;
  /** The step or section a walkthrough opens at. */
  step?: string;
  /** The Page's color, for the entry's piece. */
  color?: string;
  /** A place on a map Block: its "cleared" mark, and what else in the app mentions it. */
  place?: { clearKey: string; here: Mention[] };
  /** On a phone, a swipe down from its top closes it (a card opened over a chat). */
  pull?: boolean;
  onGo: (e: Entry) => void; onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const at = list.findIndex((e) => e.id === entry.id);
  const prev = at > 0 ? list[at - 1] : undefined;
  const next = at >= 0 && at < list.length - 1 ? list[at + 1] : undefined;
  const [ticks, toggleTick] = useTicks(gameId);
  const fixHref = (field: string) => `/g/${gameId}/workshop?fix=${block.id}.${entry.id}&field=${encodeURIComponent(field)}`;
  // Fix links on this card open the fix sheet over it, and it comes back here when sent.
  // Fix turns the card itself into the editor (Build 17); posting opens the player's update as its ghost.
  const focus = useRef<(id: string) => void>(() => {});
  const fix = useFixSheet({ gameId, blockId: block.id, entryId: entry.id, routes, card: { path: `${block.title} › ${entry.name}` }, onPosted: (id) => focus.current(id) });
  // While it's edited the card fits what the keyboard leaves, as a chat does, so its Cancel and Post stay in view.
  useKeyboard(true, fix.editing);
  // Waiting updates on this entry, drawn over the card on a tap (Ghost.tsx). The Page loads them for every card at
  // once (waiting.ts), so the card asks nothing of its own.
  const ghost = useGhostView({ gameId, block, entry, routes, host: box, onEdit: (g) => fix.openReplace(g.draft.id, g.draft.content) });
  const ghostKey = ghost.onKey;
  const focusDraft = ghost.focusDraft;
  useEffect(() => { focus.current = focusDraft; });
  // Not while it's being edited: a slip of the thumb would lose what's typed.
  usePullDown(box, onClose, pull && !fix.editing && !ghost.open);

  // The page behind holds still through the Overlay (src/lib/scroll-lock.ts). This panel used to pin it a second
  // time, after the Overlay had, reading a scroll of 0, so the page behind jumped to its top while a card was open.
  useEffect(() => { box.current?.focus(); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // It closed a sheet over the card, which may be gone from the page by now.
      if (e.defaultPrevented && e.key === 'Escape') return;
      // With a pop-up opened on top (src/components/app/Peek.tsx), only the top one listens.
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs.length && dialogs[dialogs.length - 1] !== box.current) return;
      // In ghost view, Escape closes it and the arrows step through the updates.
      if (ghostKey(e)) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && prev) onGo(prev);
      if (e.key === 'ArrowRight' && next) onGo(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, onGo, onClose, ghostKey]);

  return (
    <Overlay onClose={onClose} escape={false} className={(fix.editing ? 'above-keyboard ' : '') + 'flex items-end justify-center overscroll-none bg-ink/30 backdrop-blur-sm sm:items-start sm:px-6 sm:pt-[6dvh]'}>
      <div ref={box} data-capture tabIndex={-1} role="dialog" aria-modal="true" aria-label={entry.name} onClick={(e) => e.stopPropagation()} onClickCapture={fix.onClickCapture}
        className="rise relative flex h-[88dvh] w-full in-data-keyboard:h-full sm:h-auto sm:max-h-[88dvh] max-w-lg flex-col rounded-t-[2rem] bg-card shadow-soft outline-none sm:rounded-[2rem]">
        {!fix.editing && ghost.bar}
        <div data-capture-hide className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div className="flex shrink-0 items-center gap-1 px-4 pt-3">
          <p className="min-w-0 truncate text-xs font-bold uppercase tracking-wide text-muted">{block.title}{at >= 0 && <span data-capture-hide>{` · ${at + 1} of ${list.length}`}</span>}</p>
          <span className="ml-auto" />
          {!fix.editing && ghost.talk}
          {/* In ghost view it carries the "you can edit this" outline (Build 17). */}
          {!fix.editing && <FixButton href={`/g/${gameId}/workshop?fix=${block.id}.${entry.id}`} className="mr-1" editable={ghost.open} />}
          <ShareButton path={sharePath} title={entry.name} what="entry" className="mr-1" />
          <button data-capture-hide onClick={() => prev && onGo(prev)} disabled={!prev || ghost.open} aria-label="Previous" className="tap grid size-9 place-items-center rounded-full hover:bg-card-2 disabled:opacity-30"><ChevronLeft size={18} aria-hidden="true" /></button>
          <button data-capture-hide onClick={() => next && onGo(next)} disabled={!next || ghost.open} aria-label="Next" className="tap grid size-9 place-items-center rounded-full hover:bg-card-2 disabled:opacity-30"><ChevronRight size={18} aria-hidden="true" /></button>
          <button data-capture-hide onClick={onClose} aria-label="Close" className="tap grid size-9 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>

        <div {...ghost.swipe} className={'thin-scroll min-h-0 overflow-y-auto overscroll-contain px-5 pb-6 ' + (ghost.open ? 'touch-pan-y pt-6' : 'pt-3')}>
          {fix.note}
          {/* Edit mode: the card itself is the editor (Build 17). */}
          {fix.editing ? fix.editor : (
            <>
              {ghost.cue}
              {/* In ghost view the card is for reading the update: no pencils or "Add it" on parts that may not be there.
                  Otherwise it's the entry with any updates you keep in your own view laid in (Pending). */}
              {ghost.wrap(ghost.open
                ? <EntryDetails entry={ghost.content} block={block} ticks={ticks} route={route} routes={routes} color={color} onGo={onGo} />
                : <EntryDetails entry={ghost.content} block={block} walk={{ gameId, entryId: entry.id, path: sharePath, step, live: ghost.content === entry }} ticks={ticks} onTick={toggleTick} route={route} routes={routes} fixHref={fixHref} color={color} onGo={onGo}
                    invite={{ description: !entry.description && block.type === 'collection', sections: missingParts(entry, block) }} />)}
            </>
          )}

          {place && (
            <>
              <button type="button" onClick={() => toggleTick(place.clearKey)} aria-pressed={ticks.has(place.clearKey)}
                className={'mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ring-1 ' + (ticks.has(place.clearKey) ? 'bg-leaf text-white ring-leaf' : 'ring-line hover:ring-leaf')}>
                <Check size={15} aria-hidden="true" /> {ticks.has(place.clearKey) ? 'Cleared' : 'Mark as cleared'}
              </button>
              {place.here.length > 0 && (
                <section className="mt-5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted">What&apos;s here</h3>
                  <ul className="mt-1.5 grid gap-1">
                    {place.here.map((m) => (
                      <li key={m.href}>
                        <EntryLink href={m.href} className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 hover:bg-card-2">
                          <span className="font-bold">{m.name}</span><span className="truncate text-xs text-muted">{m.where}</span>
                        </EntryLink>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}

          {entry.source && <p className="mt-6 text-xs text-muted">Source: {entry.source}</p>}
          <EntryBuiltBy gameId={gameId} cardId={entry.ref?.card} className={entry.source ? 'mt-1' : 'mt-6'} />
        </div>
      </div>
      {fix.sheet}
    </Overlay>
  );
}

/** What an entry says: used in the app's panel and in Workshop previews. */
/** The entry's numbers, each colored and placed against the rest of its Block. */
function StatTiles({ entry, block, fix, color = 'var(--ink)' }: { entry: EntryContent; block: Partial<Pick<Block, 'stats' | 'entries'>>; fix?: string; color?: string }) {
  // A Draft's numbers are compared against everyone else as they are now.
  const me = { ...entry, id: '' } as Entry;
  const among = [...(block.entries ?? []).filter((e) => e.name !== entry.name), me];
  return (
    <section className="mt-4">
      <div className="flex items-center">
        <h3 className="flex-1 text-xs font-bold uppercase tracking-wide text-muted">Stats</h3>
        {fix && <FixPencil href={fix} what="the stats" />}
      </div>
      <dl className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {block.stats!.map((d) => <StatTile key={d.key} d={d} me={me} among={among} color={color} />)}
      </dl>
    </section>
  );
}

/** One number: in ghost view, an update's new number beside the old one struck through (Ghost.tsx). */
function StatTile({ d, me, among, color }: { d: NonNullable<Block['stats']>[number]; me: Entry; among: Entry[]; color: string }) {
  const f = statFacts(d, me, among);
  const ghost = useGhostStat(d.key);
  return (
    <div data-ghost={ghost ? 'changed' : undefined} className={'rounded-xl px-3 py-2 ' + (f ? '' : 'bg-card-2') + (ghost ? ' ghost-part' : '')} style={f ? { background: heatFill(f.goodness, color) } : undefined}>
      <dt className="text-xs font-bold">{d.label}</dt>
      <dd className="font-display text-2xl leading-tight tabular-nums">{ghost ? <StatDiff change={ghost} /> : f ? f.value : '–'}</dd>
      <dd className="text-xs">{f ? placeText(f) || ' ' : 'Not added yet'}</dd>
    </div>
  );
}

export function EntryDetails({ entry, block, route, routes, fixHref, invite, color, ticks, onTick, onGo, walk }: {
  /** In the app: a walkthrough's links, and where the player is in it. */
  walk?: WalkHere;
  /** With its stats and entries, the stats show how this entry compares. */
  entry: EntryContent; block: Pick<Block, 'title' | 'icon'> & Partial<Pick<Block, 'id' | 'type' | 'fields' | 'stats' | 'entries' | 'symbols' | 'filters' | 'look'>>; route: Route | 'all'; routes: RouteOption[];
  /** In the app, each part gets a pencil that opens a fix for just that part. */
  fixHref?: (field: string) => string;
  /** In the app, parts this entry is missing, shown as invitations to add them. */
  invite?: { description: boolean; sections: string[] };
  /** The Page's color, for the entry's piece. */
  color?: string;
  /** The player's ticks: a Checklist marks what links here that they have already. */
  ticks?: Set<string>;
  /** Ticks or unticks one: a guide's steps. */
  onTick?: (key: string) => void;
  /** Characters: open someone named in Relationships. */
  onGo?: (e: Entry) => void;
}) {
  const allLinks = useBlockLinks(), { targets } = allLinks;
  const keptRoute = useRouteKept();
  // What links here from other Blocks (docs/blocks/entry-links.md). The cards below draw their own, and a place has What's here.
  const away = useAway(block, entry.name, route, block.type !== 'checklist');
  // The ones the player has ticked (Recruited, Got it) come first in "Goes well with".
  const { id: blockId, type, fields: setFields, look } = block;
  const has = useMemo(() => {
    const start = ticks && blockId && type ? tickPrefix({ id: blockId, type, fields: setFields, look }) : undefined;
    return start ? (e: Entry) => ticks!.has(start + e.id) : undefined;
  }, [ticks, blockId, type, setFields, look]);
  // Characters, Items and Classes lay themselves out by their Block's fields (an item's or class's picture is smaller).
  if (block.type === 'characters') return <CharacterCard entry={entry} block={block} route={route} routes={routes} color={color} fixHref={fixHref} onGo={onGo} has={has} size={136} />;
  if (block.type === 'items' || block.type === 'classes') return <CharacterCard entry={entry} block={block} route={route} routes={routes} color={color} fixHref={fixHref} onGo={onGo} has={has} size={96} />;
  if (block.type === 'guide') return <GuideCard entry={entry} block={block} route={route} routes={routes} color={color} steps={ticks && { entryId: (entry as Partial<Entry>).id ?? '', ticks, onTick }} walk={walk} />;
  const name = (r: Route) => routes.find((o) => o.key === r)?.label ?? r;
  // A Checklist or Timeline set up with fields: its parts take the names Set up gives them, in Set up's order,
  // and switched-off fields stay out (docs/blocks/checklist.md). Without a Set up, as before.
  const setUp = block.type && listLook({ type: block.type }) && block.fields?.length ? fieldsOf({ type: block.type, fields: block.fields }) : null;
  const labelOf = (key: string) => setUp?.find((f) => f.key === key)?.label ?? key;
  // A Checklist field whose names point at another Block (You need → Items) shows them as pieces that open them.
  const linkedTo = (key: string) => { const f = setUp?.find((x) => x.key === key); return f?.kind === 'links' && f.to ? targets[f.to] : undefined; };
  const pictured = (key: string) => setUp?.find((f) => f.key === key && f.kind === 'picture');
  // A Checklist that shows as recipes leads with the picture, then what it needs, how, and what it gives (docs/blocks/checklist.md, "Recipes").
  const recipe = block.type && isRecipes({ type: block.type, fields: block.fields }) ? recipeParts({ type: block.type, fields: block.fields }, sidesOf({ id: block.id ?? '' }, allLinks)) : null;
  const made = recipe && recipeOf(entry, { id: block.id ?? '', type: 'checklist', fields: block.fields }, recipe, allLinks, route);
  // The picture and the number are at the top, so they have no section of their own.
  const onTop = [recipe?.number?.key, recipe?.picture?.key];
  const sections = setUp
    ? [...setUp.filter((f) => !f.off && f.key !== DESCRIPTION).flatMap((f) => entry.sections.filter((s) => s.label === f.key)),
       ...entry.sections.filter((s) => !setUp.some((f) => f.key === s.label))]
    : entry.sections;
  // Each goes after the last field shown above its spot in Set up; one Set up never placed goes last.
  const spot = (label: string) => setUp?.findIndex((f) => f.key === label) ?? -1;
  const awayAt = (x: (typeof away)[number]) => {
    if (x.after === undefined) return sections.length;
    const at = spot(x.after);
    return at < 0 ? 0 : sections.filter((s) => { const i = spot(s.label); return i >= 0 && i <= at; }).length;
  };
  const awayBefore = (i: number) => away.filter((x) => awayAt(x) === i).map((x) => <AwaySection key={x.inc.key} away={x} ticks={ticks} held={Boolean(recipe)} />);
  const mine = route !== 'all' ? entry.perRoute?.[route] : undefined;
  // In the game's own route order (the database keeps object keys in its own order).
  const allRoutes = route === 'all' && entry.perRoute
    ? routes.filter((r) => entry.perRoute?.[r.key]?.length).map((r) => [r.key, entry.perRoute![r.key]!] as [Route, Entry['sections']])
    : [];
  const description = entry.description && (
    <GhostMark k="description">
      <div className="mt-4 flex items-start gap-1 leading-relaxed">
        <div className="min-w-0 flex-1">
          {recipe?.how?.key === DESCRIPTION && <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{recipe.how.label}</h3>}
          <GhostBody><Lines text={entry.description} skip={entry.name} /></GhostBody>
        </div>
        {fixHref && <FixPencil href={fixHref('description')} what="the description" />}
      </div>
    </GhostMark>
  );
  const section = (s: Entry['sections'][number]) => (
    <GhostMark k={`section:${s.label}`} filter={(c) => !c.route}>
    <section className="mt-4">
      <div className="flex items-center">
        <h3 className="flex-1 text-xs font-bold uppercase tracking-wide text-muted">{labelOf(s.label)}</h3>
        {fixHref && <FixPencil href={fixHref(`section:${s.label}`)} what={s.label} />}
      </div>
      <GhostBody whole={pictured(s.label) !== undefined}>{(() => {
        const t = linkedTo(s.label), f = pictured(s.label);
        if (f) return <PictureOf.Provider value={{ card: cardIdOf(entry) ?? null, where: `${entry.name}, in ${block.title}` }}><FieldPicture f={f} text={s.text} name={entry.name} /></PictureOf.Provider>;
        // On a recipe each piece can be held too, and says when it's had already.
        const holds = recipe && [recipe.needs?.key, recipe.gives?.key].includes(s.label) ? new Map([...made!.needs, ...made!.gives].map((x) => [x.row?.href, x])) : null;
        return t
          ? <LinkRow items={linkItems(s.text).map((it, i) => { const row = rowNamed(t, it.name), piece = row && holds?.get(row.href); return { key: `${i}.${it.name}`, node: <LinkChip name={it.name} note={it.note} amounts={Boolean(recipe)} color={`var(--${t.tint})`} row={row} piece={piece} ticked={Boolean(piece?.hold && ticks?.has(piece.hold))} /> }; })} />
          : <div className="mt-1"><Lines text={s.text} skip={entry.name} /></div>;
      })()}</GhostBody>
    </section>
    </GhostMark>
  );
  // A recipe's parts in their own order, then the rest as Set up has it. A part nobody has filled in says so, to those who can.
  const recipeBody = () => {
    const gives = recipe!.gives?.key.startsWith(FROM) ? recipe!.gives.key.slice(FROM.length) : undefined;
    const part = (f?: { key: string; label: string }) => {
      if (!f) return null;
      if (f.key.startsWith(FROM)) return away.filter((x) => x.inc.key === gives).map((x) => <AwaySection key={x.inc.key} away={x} ticks={ticks} held />);
      const s = sections.find((x) => x.label === f.key);
      return f.key === DESCRIPTION ? description || (fixHref && <Invite label={f.label} href={fixHref('description')} />)
        : s ? section(s) : fixHref && !entry.perRoute && <Invite label={f.label} href={fixHref(`section:${f.key}`)} />;
    };
    const { needs, how } = recipe!, used = [needs?.key, how?.key, recipe!.gives?.key, ...onTop];
    return (
      <>
        {part(needs)}
        {part(how)}
        {part(recipe!.gives)}
        {how?.key !== DESCRIPTION && description}
        {sections.filter((s) => !used.includes(s.label)).map((s) => <Fragment key={s.label}>{section(s)}</Fragment>)}
        {away.filter((x) => x.inc.key !== gives).map((x) => <AwaySection key={x.inc.key} away={x} ticks={ticks} held />)}
        {fixHref && recipe!.picture && !made!.picture && <Invite label={recipe!.picture.label} href={fixHref(`section:${recipe!.picture.key}`)} />}
      </>
    );
  };
  const id = (entry as Partial<Entry>).id, tick = recipe && onTick && id && block.id ? `${block.id}.${id}` : null;
  return (
    <>
      {recipe?.picture && made?.picture && (
        <GhostMark k={`section:${recipe.picture.key}`} filter={(c) => !c.route}>
          <div data-recipe-picture className="-mt-1.5 mb-3"><GhostBody whole><PictureOf.Provider value={{ card: cardIdOf(entry) ?? null, where: `${entry.name}, in ${block.title}` }}><FieldPicture f={{ ...recipe.picture, full: true }} text={made.picture} name={entry.name} /></PictureOf.Provider></GhostBody></div>
        </GhostMark>
      )}
      {/* A recipe has its tick box here too: it goes under the name where there is no room beside it. */}
      <div className={'flex items-center gap-x-4 gap-y-2 ' + (tick ? 'flex-wrap' : '')}>
        {!(made?.picture && !entry.icon) && <GhostMark k="icon" inline><CardIcon block={block as Block} entry={entry} live={Boolean(onGo && block.id)}>{(cut) => <EntryIcon entry={entry} block={block} size={made?.picture ? 'md' : 'lg'} color={color} cut={cut} />}</CardIcon></GhostMark>}
        <div className={tick ? 'min-w-min max-w-full flex-1 break-words' : 'min-w-0'}>
          <h2 className="font-display text-2xl leading-tight">{recipe?.number && made?.number && <GhostMark k={`section:${recipe.number.key}`} inline><span data-recipe-number className="mr-2 text-muted"><GhostBody inline>{made.number}</GhostBody></span></GhostMark>}<GhostMark k="name" inline><GhostBody inline>{entry.name}</GhostBody></GhostMark></h2>
          {/* The wiki link right under the name, as on character and item cards (docs/blocks/wiki-links.md). */}
          {onGo && block.id && 'id' in entry && <PlayLine block={block as Block} entry={entry as Entry} />}
          {block.type === 'collection' && <WikiLink cardId={cardIdOf(entry)} className="mt-0.5" />}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {Object.entries(entry.categories).map(([k, v]) => (
              <GhostMark key={k} k={`cat:${k}`} inline><span className={'rounded-full px-2 py-0.5 text-xs font-bold ' + tintFor(v)}><GhostBody inline>{tagText(v)}</GhostBody></span></GhostMark>
            ))}
            {entry.routes?.length ? (
              <GhostMark k="routes" inline><span className="rounded-full bg-card-2 px-2 py-0.5 text-xs font-bold text-muted ring-1 ring-line"><GhostBody inline>{entry.routes.map(name).join(', ')} only</GhostBody></span></GhostMark>
            ) : null}
          </div>
        </div>
        {tick && <MadeBox key={tick} name={entry.name} word={tickWord({ type: 'checklist', fields: block.fields })} on={Boolean(ticks?.has(tick))} color={color} onTick={() => onTick!(tick)} />}
      </div>
      <PictureNote src={entry.icon} under />

      {entry.flag && (
        <GhostMark k="flag">
          <p className="mt-4 flex gap-2 rounded-2xl bg-sun-soft px-3 py-2 text-sm">
            <TriangleAlert size={16} className="mt-0.5 shrink-0 text-sun" aria-hidden="true" />
            {entry.flag === 'disputed' ? 'Guides disagree on this one. Check it in your game.' : 'Not confirmed yet.'}
          </p>
        </GhostMark>
      )}

      {mine && (
        <GhostMark k="section:*" filter={(c) => c.route === route}>
          <div className="mt-4 rounded-2xl bg-leaf-soft p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-leaf">As {name(route as Route)}</p>
            {mine.map((s) => <p key={s.label} className="mt-1"><span className="font-bold">{labelOf(s.label)}:</span> <RichText text={s.text} skip={entry.name} /></p>)}
            <GhostBody>{null}</GhostBody>
          </div>
        </GhostMark>
      )}

      {/* Only other routes have words of their own: it says which, instead of leaving them out unsaid. */}
      {!mine && route !== 'all' && keptRoute && (
        <KeptMiss out={routes.filter((r) => entry.perRoute?.[r.key]?.some((s) => !entry.sections.some((x) => x.label === s.label))).map((r) => ({ name: r.label, routes: [r.key] }))} filters={[keptRoute]} className="mt-4" />
      )}

      {!recipe && description}

      {block.stats?.length && entry.stats ? <GhostMark k="stats"><StatTiles entry={entry} block={block} fix={fixHref?.('stats')} color={color} /></GhostMark> : null}

      {allRoutes.length > 0 && (
        <GhostMark k="section:*" filter={(c) => Boolean(c.route)}>
        <div className="mt-4">
          <div className="flex items-center">
            <p className="flex-1 text-xs font-bold uppercase tracking-wide text-muted">{labelOf(allRoutes[0][1][0]?.label ?? '')} by route</p>
            {fixHref && <FixPencil href={fixHref('routes')} what="the route details" />}
          </div>
          <dl className="mt-1.5 grid gap-1">
            {allRoutes.map(([r, ss]) => (
              <div key={r} className="flex gap-3 rounded-xl bg-card-2 px-3 py-1.5 text-sm">
                <dt className="w-20 shrink-0 font-bold">{name(r)}</dt><dd><RichText text={ss.map((s) => s.text).join(' · ')} skip={entry.name} /></dd>
              </div>
            ))}
          </dl>
          <GhostBody>{null}</GhostBody>
        </div>
        </GhostMark>
      )}

      {fixHref && invite?.description && <Invite label="About" href={fixHref('description')} />}
      {fixHref && invite && block.stats?.length && !entry.stats ? <Invite label="Stats" href={fixHref('stats')} /> : null}

      {recipe ? <PieceHold data-recipe-card>{recipeBody()}</PieceHold> : (
        <>
          {sections.map((s, i) => <Fragment key={s.label}>{awayBefore(i)}{section(s)}</Fragment>)}
          {awayBefore(sections.length)}
        </>
      )}

      {fixHref && invite?.sections.filter((l) => !recipe || !Object.values(recipe).some((f) => f?.key === l)).map((l) => <Invite key={l} label={l} href={fixHref(`section:${l}`)} />)}

      {/* Videos (docs/blocks/videos.md): the large card, as on character and item cards. */}
      <Videos cardId={cardIdOf(entry)} size="small" name={entry.name} className="mt-4" />
    </>
  );
}

/** The tick on a recipe's card, the same one as its tile's: it's built, cooked, made. */
function MadeBox({ name, word, on, color, onTick }: { name: string; word: string; on: boolean; color?: string; onTick: () => void }) {
  const [touched, setTouched] = useState(false);
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={`${capital(word)}: ${name}`} onClick={() => { setTouched(true); onTick(); }} data-capture-hide
      className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-card-2 pl-2 pr-3.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
      <Piece key={String(on)} size={28} color={color} outline={!on} snap={on && touched}>{on ? <Check size={12} strokeWidth={3.5} aria-hidden="true" /> : null}</Piece> {capital(word)}
    </button>
  );
}

/** A part nobody has added yet, with a way to add it. */
function Invite({ label, href }: { label: string; href: string }) {
  return (
    <section className="mt-4 rounded-2xl border border-dashed border-line px-3 py-2.5">
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{label}</h3>
      <p className="text-sm text-muted">Nobody&apos;s added this yet. Know it?{' '}
        {/* A missing part is a fix to this entry, so it takes the Fix button's yellow. */}
        <Link prefetch={false} href={href} className="tap btn-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 align-middle text-xs font-bold">
          <Pencil size={11} strokeWidth={2.5} aria-hidden="true" /> Add it
        </Link>
      </p>
    </section>
  );
}
