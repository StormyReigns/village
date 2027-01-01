'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, LayoutList, SquareUser } from 'lucide-react';
import { FixButton } from './FixButton';
import type { Block, Entry } from '@/data/pages';
import { ShareButton } from '@/components/ShareButton';
import { entrySharePath } from '@/components/shareVersions';
import { ScrollRow } from '@/components/ScrollRow';
import { EntryPiece } from '@/components/EntryPiece';
import { BlockIcon } from '@/components/Icon';
import { useViewSetting } from '@/components/useViewSetting';
import { ResetChip, ViewSelect } from '@/components/ViewSelect';
import { byStat } from '@/lib/stats';
import { allStatDefs, besideText, isCategory, shownFields, spotOf, valueOf } from '@/lib/fields';
import { CharacterCard, TagPick } from './CharacterCard';
import { symbolFor } from './symbols';
import { initials, openInPage, tappedOpen, useOpenEntry, useTicks } from './entries';
import { EntryAnchor } from './EntryAnchor';
import { entryMark, showEntry } from './find-entry';
import type { Marks } from '@/lib/my-play';
import { cutOf, holdMark, PlayMarks, usePlay } from './MyPlay';
import { FilterChip, HiddenNote, OpenPanel, useVisible, type BlockContext } from './blockParts';
import { statSort } from './StatTable';
import { LetterRail, PictureGrid } from './LongList';
import { EntryBuiltBy } from './EntryBuiltBy';
import { useFixSheet } from '@/components/fix/FixSheet';
import { useGhostView } from './Ghost';
import { useWaitingCounts } from './waiting';
import { KeptChips } from '@/components/Kept';
import type { KeptFilter } from '@/lib/kept';
import { GRID_PAST, eitherFilter, isEither, isLong, opensAsList } from '@/lib/cast';
import { defaultViewOf } from '@/lib/block-views';
import { letterSteps, type LetterStep } from '@/lib/letters';
import { hasTag, holdsSeveral, passesPicks, pickCounts, tagCounts, tagText, togglePick, type Picked } from '@/lib/tags';
import { glide } from '@/lib/motion';

type View = 'profiles' | 'grid' | 'list';
const VIEWS = { profiles: ['Profiles', SquareUser], grid: ['Grid', LayoutGrid], list: ['List', LayoutList] } as const;
const NO_STEPS: LetterStep[] = [];
const NO_PICKS: Picked[] = [];
type Dir = -1 | 0 | 1;

/**
 * Characters: a wall of pictures with letters down its side (how a long cast opens; LongList.tsx), a List to scan, sort and filter
 * (how a big one does), or one profile at a time with a strip of pieces to jump between them (a small one; src/lib/cast.ts).
 * The card is laid out by the Block's fields (see CharacterCard).
 */
export function Characters({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const { shown, out, spoilers } = useVisible(block, ctx);
  const long = isLong(block), chosen = defaultViewOf(block) as View | undefined;
  // View settings: the default on every visit (useViewSetting). The view is the one Set up chose, else by the cast's size.
  const [picked, setView] = useViewSetting<View>(`${ctx.gameId}:${block.id}:view`, chosen ?? (long ? 'grid' : opensAsList(block) ? 'list' : 'profiles'));
  // Everything picked, across tags: an entry shows when it has them all (src/lib/tags.ts).
  const [picks, setPicks, picksMeta] = useViewSetting<Picked[]>(`${ctx.gameId}:${block.id}:picks`, NO_PICKS);
  const [sort, setSort, sortMeta] = useViewSetting<string>(`${ctx.gameId}:${block.id}:sort`, 'az');
  // "Met as": Child, Adult. Someone who's both shows under each (src/lib/cast.ts).
  const either = useMemo(() => eitherFilter(block, block.entries), [block]);
  const [half, setHalf] = useViewSetting<string | null>(`${ctx.gameId}:${block.id}:either`, null);
  const { open, set } = useOpenEntry();
  const view = picked;
  // Come to by a link to someone (shared, or from elsewhere): their card over the Page, in every view (Build 85). In Profiles one picked
  // from the strip, or found by the Page's search, is shown in the page.
  // Asked as the address changes, and kept: what opens over a card (its chat, a fix) takes a step of its own in the history.
  const [came, setCame] = useState<{ open: string | null; inPage: boolean }>({ open: null, inPage: false });
  if (came.open !== open) setCame({ open, inPage: Boolean(open) && (tappedOpen() || openInPage()) });
  const over = view !== 'profiles' || (Boolean(open?.startsWith(`${block.id}.`)) && !came.inPage);
  // Their card closed in Profiles: they stay on the page's own, which comes into view.
  const left = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (over || !left.current) return;
    showEntry(block.id, left.current, () => {});
    left.current = null;
  }, [over, block.id]);
  const [ticks] = useTicks(ctx.gameId), play = usePlay();
  // Entries with waiting updates get a small dashed dot in the strip and the list (Ghost.tsx).
  const waiting = useWaitingCounts(ctx.gameId, block);
  const color = `var(--${ctx.tint})`;
  const fields = shownFields(block);
  // Any tag can sort and filter the cast (Group, Role or class, Playable or NPC...), not just
  // the first: the ones with at least two different values here. The Block's own filter is
  // the default on every visit.
  const tags = useMemo(() => fields.filter((f) => isCategory(f) && !f.spoiler)
    .filter((f) => tagCounts(shown, f.key).length > 1), [fields, shown]);
  const fallback = tags.find((t) => t.key === block.filters?.[0])?.key ?? tags[0]?.key ?? '';
  const [groupBy, setGroupBy, groupMeta] = useViewSetting<string>(`${ctx.gameId}:${block.id}:groupBy`, fallback);
  // A tag tapped on a card counts even when everyone shares it.
  const filter = groupBy && (tags.some((t) => t.key === groupBy) || shown.some((e) => e.categories[groupBy])) ? groupBy : fallback || undefined;
  const filterLabel = tags.find((t) => t.key === filter)?.label ?? filter;
  const labelOf = (key: string) => fields.find((f) => f.key === key)?.label ?? key;
  // Whether a tag's picks add up (an entry can have both) or swap.
  const adds = (key: string) => Boolean(fields.find((f) => f.key === key)?.many) || holdsSeveral(shown, key);
  const unpick = (p: Picked) => picksMeta.change((now) => now.filter((x) => x.key !== p.key || x.value !== p.value));
  // A tag tapped on a card: everyone with it, in the grid or the List, with that tag's chip on.
  const showTag = (key: string, value: string) => {
    setGroupBy(key);
    setPicks([{ key, value }]);
    setHalf(null);
    switchTo(view !== 'profiles' ? view : long ? 'grid' : 'list');
    top.current?.scrollIntoView({ behavior: glide(), block: 'start' });
  };
  const top = useRef<HTMLDivElement>(null);
  // The chip that's on stays in sight, even far along the row (after a tag was tapped, say).
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!picks.length) return;
    chips.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: glide() });
  }, [picks, filter]);
  // Games where people join you get a "Recruited" tick on each one.
  const recruits = fields.some((f) => /recruit/i.test(`${f.key} ${f.label}`));
  const has = useMemo(() => (recruits ? (e: Entry) => ticks.has(`recruited:${block.id}.${e.id}`) : undefined), [recruits, ticks, block.id]);

  const inHalf = useCallback((e: Entry) => !either || !half || isEither(e, either, half), [either, half]);
  const pool = useMemo(() => shown.filter(inHalf), [shown, inHalf]);
  const several = filter ? adds(filter) : false;
  const { all, values } = useMemo(() => (filter ? pickCounts(pool, filter, picks, several) : { all: pool.length, values: [] }), [pool, filter, picks, several]);

  const list = useMemo(() => {
    const found = pool.filter((e) => passesPicks(e, picks));
    const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name);
    if (sort === 'za') return found.sort((a, b) => byName(b, a));
    const by = sort.startsWith('group:') ? sort.slice(6) : null;
    if (by) return found.sort((a, b) => (tagText(a.categories[by]) || '\uffff').localeCompare(tagText(b.categories[by]) || '\uffff') || byName(a, b));
    const def = allStatDefs(block).find((d) => sort === statSort(d.key));
    if (def) return found.sort((a, b) => byStat(def)(a, b) || byName(a, b));
    return found.sort(byName);
  }, [pool, picks, sort, block]);

  // The picks as filters that can each be cleared (CLAUDE.md, "Remembered filters").
  const kept: KeptFilter<Entry>[] = picks.map((p) => ({
    id: `${p.key}:${p.value}`, label: `${labelOf(p.key)}: ${p.value}`, short: p.value, passes: (e) => hasTag(e, p.key, p.value),
    where: () => `without ${p.value}`, clear: () => unpick(p),
  }));

  // The character on the card: the one in the address (?e=), else the first.
  const [blockId, entryId] = open?.split('.') ?? [];
  const cur = list.find((e) => blockId === block.id && e.id === entryId) ?? list[0];
  const at = cur ? list.indexOf(cur) : -1;
  // Which side the next card slides in from: 1 the right (going forward), -1 the left, 0 just fades in.
  const [enter, setEnter] = useState<Dir>(0);
  const go = (e: Entry | undefined, dir: Dir = 0) => { if (e) { setEnter(dir); set(`${block.id}.${e.id}`, 'replace', true); setCame({ open: `${block.id}.${e.id}`, inPage: true }); } };
  const switchTo = (v: View) => {
    setView(v);
    // The address holds the card in Profiles, but opens a panel in List.
    if (blockId === block.id) set(null, 'replace');
  };

  // A long cast in name order has its letters down the side; in another order, or once filters leave a few
  // rows, they step aside, and the grid says what it's sorted by.
  const steps = useMemo(() => (long && list.length > GRID_PAST / 2 && (sort === 'az' || sort === 'za') ? letterSteps(list) : NO_STEPS), [long, sort, list]);
  // Where most have a picture, the ones without sit on the same tile. With only a few, they stay the plain pieces they are.
  const pictured = useMemo(() => shown.filter((e) => e.icon).length * 2 >= shown.length, [shown]);
  const note = useMemo(() => {
    const by = sort.startsWith('group:') ? sort.slice(6) : null, def = allStatDefs(block).find((d) => sort === statSort(d.key));
    return by ? (e: Entry) => tagText(e.categories[by]) : def ? (e: Entry) => { const v = e.stats?.[def.key]; return v === undefined ? undefined : `${def.label} ${v}`; } : undefined;
  }, [sort, block]);
  const openOne = useCallback((e: Entry) => set(`${block.id}.${e.id}`), [set, block.id]);
  // A long cast is its pictures or a List; a short one Profiles or a List. The third is there where its Builders chose it.
  const order: View[] = long ? ['grid', 'list', 'profiles'] : ['profiles', 'list', 'grid'];
  const views = order.filter((v, i) => i < 2 || v === chosen || v === view);

  // How the cast shows and its order. On a phone they start the chips' row (Build 63: one row, so the first of the cast starts
  // higher); on a computer, and where there are no chips, they have a row of their own.
  const hasChips = values.length > 1 || picks.length > 0;
  const controls = (
    <>
      {/* Yellow marks the player's own choice. */}
      <div role="group" aria-label="Show as" className="flex rounded-full bg-card-2 p-0.5 text-sm font-bold ring-1 ring-line">
        {views.map((v) => [v, ...VIEWS[v]] as const).map(([v, label, Icon]) => (
          <button key={v} type="button" onClick={() => switchTo(v)} aria-pressed={view === v} aria-label={label}
            className={'tap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ' + (view === v ? 'bg-signal text-ink' : 'text-muted hover:text-ink')}>
            <Icon size={15} aria-hidden="true" /><span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>
      {view !== 'profiles' && (
        <ViewSelect value={sort} meta={sortMeta} label="Sort" chip="Sorted by" onChange={(v) => {
          setSort(v);
          // Sorting by a tag also brings its chips up for filtering.
          if (v.startsWith('group:')) setGroupBy(v.slice(6));
        }} options={[{ value: 'az', label: 'A to Z' }, { value: 'za', label: 'Z to A' },
          ...tags.map((t) => ({ value: `group:${t.key}`, label: `By ${t.label.toLowerCase()}` })),
          ...allStatDefs(block).map((d) => ({ value: statSort(d.key), label: `Best ${d.label.toLowerCase()}` }))]} />
      )}
      {either && (
        <div role="group" aria-label={either.field.label} className="flex rounded-full bg-card-2 p-0.5 text-sm font-bold ring-1 ring-line">
          {[null, ...either.values].map((v) => (
            <button key={v ?? ''} type="button" onClick={() => setHalf(v)} aria-pressed={half === v}
              className={'tap rounded-full px-3 py-1.5 ' + (half === v ? 'bg-signal text-ink' : 'text-muted hover:text-ink')}>{v ?? 'All'}</button>
          ))}
        </div>
      )}
      {!groupMeta.isDefault && filter !== fallback && <ResetChip label={`Filtered by ${filterLabel}`} onReset={() => { groupMeta.reset(); picksMeta.reset(); }} />}
    </>
  );
  return (
    <TagPick.Provider value={showTag}>
      <div ref={top} className={'mt-2 flex scroll-mt-24 flex-wrap items-center gap-2 sm:mt-3' + (hasChips ? ' max-sm:hidden' : '')}>{controls}</div>
      {hasChips && (
        <div ref={chips}>
        <ScrollRow className="-mx-1 -mb-1 mt-0.5 flex items-center gap-1.5 px-1 py-2 sm:mt-1" role="group" label={`Filter by ${filterLabel}`} chips={values.length}>
          <span className="contents sm:hidden [&>*]:shrink-0 [&_select]:h-9 [&_select]:py-0">{controls}</span>
          {/* Which tag the chips filter by, when there's more than one to choose from. */}
          {tags.length > 1 && (
            <label className="shrink-0">
              <span className="sr-only">Filter by</span>
              <select value={filter} onChange={(e) => setGroupBy(e.target.value)}
                className="max-w-32 rounded-full bg-card px-2.5 py-1 text-sm font-bold text-muted ring-1 ring-line hover:text-ink">
                {tags.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
          )}
          <FilterChip on={!picks.some((p) => p.key === filter)} tint={ctx.tint} onClick={() => setPicks(picks.filter((p) => p.key !== filter))}>All · {all}</FilterChip>
          {values.map(([v, n]) => <FilterChip key={v} on={picks.some((p) => p.key === filter && p.value === v)} tint={ctx.tint} onClick={() => filter && setPicks(togglePick(picks, { key: filter, value: v }, several))}>{v} · {n}</FilterChip>)}
        </ScrollRow>
        </div>
      )}
      {/* More than one thing picked, or one on a tag whose chips aren't up: each says so, and clears in one tap. */}
      <KeptChips filters={kept} said={picks.length === 1 && picks[0].key === filter} className="mt-2" />

      {list.length === 0 ? (
        <p className="mt-6 text-center text-sm text-muted">Nobody here with that filter.</p>
      ) : view === 'profiles' && cur ? (
        <>
          <Strip block={block} list={list} cur={cur} color={color} waiting={waiting} onPick={(e) => go(e, Math.sign(list.indexOf(e) - at) as Dir)} />
          {over ? <div inert aria-hidden="true" className="mt-3 rounded-2xl bg-card p-4 pt-14 ring-1 ring-line"><div className="mx-auto max-w-xl"><CharacterCard entry={cur} block={block} route={ctx.route} routes={ctx.routes} color={color} spoilers={ctx.spoilers} /></div></div>
            // Under their own card they're only a picture of the profile: two of one card would both open its chat and its waiting updates.
            : <Profile key={cur.id} block={block} ctx={ctx} e={cur} prev={list[at - 1]} next={list[at + 1]} n={at + 1} of={list.length} color={color} onGo={go} enter={enter} has={has} />}
        </>
      ) : view === 'grid' ? (
        <LetterRail steps={steps} blockId={block.id} color={color}>
          <PictureGrid list={list} pictured={pictured} block={block} color={color} marks={steps} note={note} waiting={waiting} onOpen={openOne} />
        </LetterRail>
      ) : (
        <LetterRail steps={steps} blockId={block.id} color={color}>
        <ul className="grid grid-cols-1 sm:mt-3">
          {list.map((e, i) => <Row key={e.id} e={e} block={block} color={color} first={i === 0} pictured={pictured} waiting={waiting.has(e.id)} onOpen={() => set(`${block.id}.${e.id}`)} marks={play?.of(block, e)} />)}
        </ul>
        </LetterRail>
      )}
      <HiddenNote out={out} spoilers={spoilers} ctx={ctx} />
      {over && <OpenPanel block={block} list={list} ctx={ctx} onLeave={view === 'profiles' ? (e) => { left.current = e.id; go(e); } : undefined} />}
    </TagPick.Provider>
  );
}

/** What's in an entry's piece: its picture, else its group's symbol, else initials. */
function Mark({ e, block, px }: { e: Entry; block: Block; px: number }) {
  if (e.icon) return null;
  const symbol = symbolFor(e, block);
  return symbol ? <BlockIcon name={symbol} size={Math.round(px * 0.22)} strokeWidth={2.4} /> : <>{initials(e.name)}</>;
}

/** A row of small pieces, one per character: tap one to put them on the card. */
function Strip({ block, list, cur, color, waiting, onPick }: { block: Block; list: Entry[]; cur: Entry; color: string; waiting: Map<string, number>; onPick: (e: Entry) => void }) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-current="true"]');
    const row = el?.closest('.chip-strip') as HTMLElement | null;
    if (el && row) row.scrollTo({ left: el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2, behavior: glide() });
  }, [cur.id]);
  return (
    <div ref={ref as never}>
      <ScrollRow as="ul" label="Characters" className="-mx-1 mt-3 flex gap-2 px-1 pb-1 pt-1">
        {list.map((e) => {
          const on = e.id === cur.id;
          return (
            <li key={e.id} className="shrink-0">
              <EntryAnchor block={block} entry={e} onOpen={() => onPick(e)} aria-current={on} aria-label={waiting.has(e.id) ? `${e.name}, updates waiting` : e.name} className="group flex w-14 flex-col items-center gap-1">
                <span className={'relative rounded-lg p-0.5 transition ' + (on ? 'bg-signal' : 'group-hover:-translate-y-0.5')}>
                  <EntryPiece size={46} color={color} image={e.icon} frame={e.iconFrame}><Mark e={e} block={block} px={46} /></EntryPiece>
                  {waiting.has(e.id) && <span data-waiting className="ghost-dot absolute -right-0.5 -top-0.5 bg-card" aria-hidden="true" />}
                </span>
                <span className={'w-full truncate text-center text-[11px] leading-tight ' + (on ? 'font-bold text-ink' : 'text-muted')}>{e.name}</span>
              </EntryAnchor>
            </li>
          );
        })}
      </ScrollRow>
    </div>
  );
}

/**
 * The card for one character, with arrows to the next. On a touchscreen it follows a
 * sideways swipe: let go past a quarter of the way and it slides off as the next one
 * slides in; let go sooner and it springs back. Up-and-down still scrolls the page.
 */
function Profile({ block, ctx, e, prev, next, n, of, color, onGo, enter, has }: {
  block: Block; ctx: BlockContext; e: Entry; prev?: Entry; next?: Entry; n: number; of: number; color: string;
  onGo: (e: Entry | undefined, dir?: Dir) => void; enter: Dir; has?: (e: Entry) => boolean;
}) {
  const card = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; side?: boolean } | null>(null);
  // Fix (the yellow pencil) opens over this profile and comes back to it (src/components/fix/FixSheet.tsx).
  // Fix turns this card into the editor (Build 17); posting opens the player's update as its ghost.
  const focus = useRef<(id: string) => void>(() => {});
  const fix = useFixSheet({ gameId: ctx.gameId, blockId: block.id, entryId: e.id, routes: ctx.routes, card: { path: `${block.title} › ${e.name}` }, onPosted: (id) => focus.current(id) });
  // Waiting updates, over this card on a tap (Ghost.tsx). While they're open a sideways swipe steps through them
  // instead of the characters.
  const ghost = useGhostView({ gameId: ctx.gameId, block, entry: e, routes: ctx.routes, host: card, onEdit: (g) => fix.openReplace(g.draft.id, g.draft.content) });
  const focusDraft = ghost.focusDraft;
  useEffect(() => { focus.current = focusDraft; });
  const { open: ghostOpen, onKey: ghostKey } = ghost;
  useEffect(() => {
    if (!ghostOpen) return;
    const onKey = (k: KeyboardEvent) => { if (ghostKey(k)) k.preventDefault(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ghostOpen, ghostKey]);
  const arrow = 'tap grid size-9 shrink-0 place-items-center rounded-full bg-card-2 ring-1 ring-line hover:ring-ink disabled:opacity-30';
  // The card moves by its style directly, so a swipe never waits on React.
  const place = (dx: number, animate: boolean) => {
    const el = card.current;
    if (!el) return;
    el.style.transition = animate ? 'transform 220ms cubic-bezier(.2,.8,.2,1), opacity 220ms ease-out' : 'none';
    el.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 60}deg)` : '';
    el.style.opacity = dx ? String(Math.max(0.4, 1 - Math.abs(dx) / el.offsetWidth)) : '';
  };
  const down = (p: React.PointerEvent) => {
    // While the card is being edited, a sideways drag is someone selecting words, not moving on.
    if (fix.editing) return;
    if (ghostOpen) { ghost.swipe.onPointerDown(p); return; }
    // Only touches on the card itself: the fix sheet is drawn elsewhere, but React still passes its touches up here.
    if (p.pointerType === 'mouse' || !card.current?.contains(p.target as Node)) return;
    drag.current = { x: p.clientX, y: p.clientY, dx: 0 };
  };
  const move = (p: React.PointerEvent) => {
    if (ghostOpen || card.current?.dataset.menu !== undefined) return;
    const d = drag.current;
    if (!d) return;
    const mx = p.clientX - d.x, my = p.clientY - d.y;
    // Decide once which way the finger is going: sideways is ours, up and down is the page's.
    if (d.side === undefined) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      d.side = Math.abs(mx) > Math.abs(my);
      if (!d.side) { drag.current = null; return; }
      try { card.current?.setPointerCapture(p.pointerId); } catch { /* the pointer already ended */ }
    }
    // Past the first or last character it drags with a pull, so it's clear there's no more.
    d.dx = (mx < 0 ? next : prev) ? mx : mx * 0.25;
    place(d.dx, false);
  };
  const up = (p: React.PointerEvent) => {
    if (ghostOpen) { ghost.swipe.onPointerUp(p); return; }
    const d = drag.current;
    drag.current = null;
    if (!d?.side) return;
    const to = d.dx < 0 ? next : prev;
    const width = card.current?.offsetWidth ?? 320;
    if (to && Math.abs(d.dx) > width * 0.25) {
      const dir: Dir = d.dx < 0 ? 1 : -1;
      place(-dir * width * 1.1, true);
      setTimeout(() => onGo(to, dir), 180);
    } else place(0, true);
  };
  return (
    // Clipped (not hidden, which would keep the editor's bar from pinning), so a card on its way out never widens the page.
    // In ghost view it leaves room above the card for the bar that sits over its top edge.
    <div className={'-mx-1 overflow-x-clip px-1 pb-px ' + (ghostOpen ? 'mt-0 pt-5' : 'mt-3 pt-px')}>
    <div ref={card} data-capture {...entryMark(block.id, e.id)} onClickCapture={fix.onClickCapture} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(p) => (ghostOpen ? ghost.swipe.onPointerCancel() : up(p))}
      className={'relative touch-pan-y rounded-2xl bg-card p-4 ring-1 ring-line ' + (ghostOpen ? 'pt-6 ' : '') + (enter === 1 ? 'card-in-right' : enter === -1 ? 'card-in-left' : 'card-in')}>
      {!fix.editing && ghost.bar}
      <div className="flex items-center gap-1">
        <p className="flex-1 text-xs font-bold uppercase tracking-wide text-muted"><span data-capture-hide>{n} of {of}</span></p>
        {!fix.editing && ghost.talk}
        {!fix.editing && <FixButton href={`/g/${ctx.gameId}/workshop?fix=${block.id}.${e.id}`} className="mr-1" editable={ghostOpen} />}
        {/* Always shown: "quiet" hides it on computers until you point at a card, which suits lists, not one profile. */}
        <ShareButton path={entrySharePath(ctx.gameId, ctx.page, block, e)} title={e.name} what="character" tint={ctx.tint} />
        <button data-capture-hide type="button" onClick={() => onGo(prev!, -1)} disabled={!prev || ghostOpen} aria-label={prev ? `Back to ${prev.name}` : 'Back'} className={arrow}><ChevronLeft size={18} aria-hidden="true" /></button>
        <button data-capture-hide type="button" onClick={() => onGo(next!, 1)} disabled={!next || ghostOpen} aria-label={next ? `On to ${next.name}` : 'Next'} className={arrow}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <div className="mx-auto mt-1 max-w-xl">
        {fix.editing ? <div className="mt-2">{fix.editor}</div> : (
          <>
            {ghost.cue && <div className="mt-2">{ghost.cue}</div>}
            {ghost.head && <div className="mt-2">{ghost.head}</div>}
            {ghost.wrap(<CharacterCard entry={ghost.content} block={block} route={ctx.route} routes={ctx.routes} color={color} spoilers={ctx.spoilers} onGo={onGo} has={has} />)}
          </>
        )}
        {fix.note && <div className="mt-4">{fix.note}</div>}
        {fix.sheet}
        {e.source && <p className="mt-4 text-xs text-muted">Source: {e.source}</p>}
        {/* Who built this character, each with their title (docs/rewards.md). */}
        <EntryBuiltBy gameId={ctx.gameId} cardId={e.ref?.card} className={e.source ? 'mt-1' : 'mt-4'} />
      </div>
    </div>
    </div>
  );
}

/** One character in the List: piece, name, what they are and where, and when they turn up. */
function Row({ e, block, color, first, onOpen, marks, waiting, pictured }: { e: Entry; block: Block; color: string; first: boolean; /** Most have a picture: bigger ones, and those without sit on the same tile. */ pictured: boolean; onOpen: () => void; marks?: Marks | null; waiting?: boolean }) {
  const fields = shownFields(block).filter((f) => !f.spoiler);
  const text = (spot: string, kind?: string) => fields.filter((f) => spotOf(f) === spot && (!kind || f.kind === kind))
    .map((f) => valueOf(e, f)).map((v) => v.text ?? v.byRoute[0]?.[1]).filter(Boolean) as string[];
  const besideField = fields.find((f) => spotOf(f) === 'beside');
  const beside = besideField && text('beside')[0] ? besideText(besideField, text('beside')[0]) : undefined;
  const sub = [tagText(text('tags', 'tag')[0]), text('meta', 'place')[0]].filter(Boolean).join(' · ');
  const when = text('meta', 'when')[0];
  return (
    <li {...entryMark(block.id, e.id)} {...holdMark(marks)} className={first ? '' : 'border-t border-line'}>
      <EntryAnchor block={block} entry={e} onOpen={onOpen} className={'flex w-full items-center gap-3 rounded-xl px-1 text-left hover:bg-card-2 ' + (pictured ? 'py-1.5' : 'py-2.5')}>
        <EntryPiece size={pictured ? 58 : 46} cut={cutOf(marks)} tile={pictured} color={color} image={e.icon} frame={e.iconFrame}><Mark e={e} block={block} px={pictured ? 44 : 46} /></EntryPiece>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate font-bold">{e.name}</span>
            {beside && <span className="shrink-0 text-xs text-muted">{beside}</span>}
            <PlayMarks marks={marks} />
            {waiting && <span data-waiting className="ghost-dot self-center" role="img" aria-label="Updates waiting" />}
          </span>
          {sub && <span className="block truncate text-sm text-muted">{sub}</span>}
        </span>
        {when && <span className="max-w-[40%] shrink-0 text-right text-xs font-bold leading-tight">{when}</span>}
      </EntryAnchor>
    </li>
  );
}
