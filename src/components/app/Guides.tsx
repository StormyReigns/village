'use client';

import { EntryBuiltBy } from './EntryBuiltBy';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Clock, EyeOff, MapPin, StickyNote, TriangleAlert } from 'lucide-react';
import type { Block, Entry, EntryContent, FieldDef, Route } from '@/data/pages';
import { ShareButton } from '@/components/ShareButton';
import { entrySharePath } from '@/components/shareVersions';
import { BlockIcon } from '@/components/Icon';
import { Piece } from '@/components/Piece';
import { Tip } from '@/components/Tip';
import { ScrollRow } from '@/components/ScrollRow';
import { closest, nameSearch, rank, words } from '@/lib/search';
import { DESCRIPTION, besideText, hasValue, isCategory, listItems, shownFields, spotOf, valueOf, type FieldValue } from '@/lib/fields';
import { LIST_NAME, STEPS, TIP, WATCH_OUT, WALK_NAME, WRITEUP, isList, isWalkthrough, paragraphs, parseSteps, parseWalkthrough, parseWriteup, stepKeys, stepsDone, walkCount, walkVideos, type Step, type WalkSection, type WriteSection } from '@/lib/guides';
import { plainTextRefs } from '@/lib/text-refs';
import { landOn } from '@/lib/land';
import { wantedRestore } from '@/lib/back-spot';
import type { RouteOption } from './EntryPanel';
import { symbolFor } from './symbols';
import { onRoute, rememberEntry, textIn, useOpenHere, useTicks } from './entries';
import { useCapturing } from '@/components/capture/capturing';
import { RichText, TextCards, useEntryNames, useTextGame } from './TextLinks';
import { WalkBar, WalkFrame, WalkSteps, type WalkHere } from './Walkthrough';
import { AskFromSearch } from '@/components/questions/Questions';
import { FilterChip, HiddenNote, RouteMiss, searchOut, useBlockSearch, useVisible, type BlockContext } from './blockParts';
import { Videos, cardIdOf, type StepShared } from '@/components/videos/Videos';
import { useSearchParams } from 'next/navigation';
import { relatedTo } from '@/lib/related-videos';
import { useBlockLinks } from './EntryLinks';
import { wordColor } from '@/lib/skins';
import { useViewSetting } from '@/components/useViewSetting';
import { fieldPart } from '@/lib/changes';
import { useFixSheet } from '@/components/fix/FixSheet';
import { createPortal } from 'react-dom';
import { FixButton } from './FixButton';
import { EntryPicture, FieldPicture, PictureOf, SamplePicture } from './Pictures';
import { GhostBody, GhostMark, useGhostView } from './Ghost';
import { tagText, hasTag, tagCounts } from '@/lib/tags';

/** What a guide card needs from its Block (a Workshop sample has no entries or id). */
type GuideBlock = Pick<Block, 'title' | 'icon'> & Partial<Pick<Block, 'id' | 'type' | 'fields' | 'symbols' | 'filters' | 'entries'>>;

/** The player's ticks, for a guide's steps. Without `onTick` (a preview, an update being read) the boxes only show. */
interface StepTicks { entryId: string; ticks: Set<string>; onTick?: (key: string) => void }

/** A field's text for the player's route: their route's own, else the shared text. */
const forRoute = (v: FieldValue, route: Route | 'all') => (route !== 'all' ? v.byRoute.find(([r]) => r === route)?.[1] : undefined) ?? v.text ?? '';

/** The first line of a guide's answer, for its row in the list (and the home's "New to …?" card). */
export function gist(e: EntryContent) {
  const first = (t?: string) => t?.split('\n').find((l) => l.trim())?.trim();
  const section = (label: string) => e.sections.find((x) => x.label === label)?.text;
  return plainTextRefs(first(e.description)
    ?? parseSteps(section(STEPS)).find((x) => !x.spoiler)?.text
    ?? first(parseWriteup(section(WRITEUP)).find((x) => !x.spoiler && x.text)?.text) ?? '') || undefined;
}

/**
 * Guides (Block 3, docs/blocks/guides.md): a list to find a guide, then one guide at a time.
 * The open guide is in the address (?e=block.entry), like every entry, so links, share cards
 * and the phone's back button work. Each guide leads with "In short", then its steps.
 */
export function Guides({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const { shown, out, spoilers } = useVisible(block, ctx);
  const { open, set, close } = useOpenHere();
  const [blockId, entryId] = open?.split('.') ?? [];
  const entry = blockId === block.id ? block.entries.find((e) => e.id === entryId) : undefined;
  const [query] = useBlockSearch('What are you stuck on?'); // the box is in the Block's header
  const [pick, setPick] = useViewSetting<string | null>(`${ctx.gameId}:${block.id}:pick`, null); // a view setting: the default on every visit
  const [ticks] = useTicks(ctx.gameId);
  const fields = shownFields(block);
  // A tag with two or more values here (Kind, Difficulty...) gives chips to narrow the list.
  const tag = useMemo(() => fields.filter((f) => isCategory(f) && !f.spoiler)
    .find((f) => tagCounts(shown, f.key).length > 1), [fields, shown]);
  const chips = tag ? tagCounts(shown, tag.key).map(([v]) => v) : [];
  const picked = tag && pick && chips.includes(pick) ? shown.filter((e) => hasTag(e, tag.key, pick)) : shown;
  const list = query.trim() ? rank(picked, query, textIn(block, ctx.spoilers)) : picked;
  const names = useEntryNames();
  const own = useMemo(() => new Set(block.entries.map((e) => e.name)), [block.entries]);
  const top = useRef<HTMLDivElement>(null);
  // The row under the guide, where "Add a video" waits until a guide has one.
  const [after, setAfter] = useState<HTMLSpanElement | null>(null);
  // Its chat and pencil, beside Share: drawn by the guide's own card, which they open and edit.
  const [tools, setTools] = useState<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!entry) return;
    rememberEntry(ctx.gameId, { href: `/g/${ctx.gameId}/${ctx.page.id}?e=${block.id}.${entry.id}`, name: entry.name, where: `${ctx.pageTitle} · ${block.title}` });
    // Opening a guide (or stepping to the next) brings its top up under the top bar, so on a
    // phone "In short" and the first steps fill the screen instead of the Page's header.
    const el = top.current;
    const y = el?.getBoundingClientRect().top ?? 0;
    // A link to a step of a walkthrough lands on the step (Walkthrough.tsx).
    if (new URLSearchParams(window.location.search).has('step')) return;
    if (!el || (y >= 0 && y <= 140)) return;
    // From a link the server sent the guide, so this comes while the page above it still settles: it's kept in place until that's
    // done or the player moves (it was 9px under the bar, 2026-12-29). Not on the way back to where they were.
    const here = `/g/${ctx.gameId}/${ctx.page.id}`;
    if (window.location.pathname !== here && wantedRestore(`${here}?e=${block.id}.${entry.id}`) === null) return landOn(el, { hold: 2000 });
    el.scrollIntoView({ block: 'start' });
  }, [entry, block.id, block.title, ctx.gameId, ctx.page.id, ctx.pageTitle]);

  if (entry) {
    // Arrows step through the guides as the list shows them (the whole Block if opened from a link).
    const along = list.some((e) => e.id === entry.id) ? list : shown.some((e) => e.id === entry.id) ? shown : [entry];
    const at = along.findIndex((e) => e.id === entry.id);
    const prev = along[at - 1], next = along[at + 1];
    const go = (e: Entry) => set(`${block.id}.${e.id}`, 'replace');
    const hidden = entry.spoiler && !ctx.spoilers;
    return (
      <div ref={top} data-capture className="mt-3 scroll-mt-(--header-h)">
        <div className="flex items-center gap-1">
          <button data-capture-hide type="button" onClick={close} className="-ml-1 inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-bold text-muted hover:bg-card-2 hover:text-ink">
            <ArrowLeft size={16} aria-hidden="true" /> All guides
          </button>
          <span data-capture-hide className="ml-auto text-xs font-bold text-muted"><span className="hidden sm:inline">{along.length > 1 && `${at + 1} of ${along.length}`}</span></span>
          <span ref={setTools} className="flex min-w-8 shrink-0 items-center gap-1" />
          {/* This guide's own link, always in view: it's what gets pasted in Discord or attached elsewhere. */}
          <ShareButton path={entrySharePath(ctx.gameId, ctx.page, block, entry)} title={entry.name} what="guide" tint={ctx.tint} />
          <button data-capture-hide type="button" onClick={() => prev && go(prev)} disabled={!prev} aria-label={prev ? `Previous: ${prev.name}` : 'Previous'}
            className="grid size-10 place-items-center rounded-full hover:bg-card-2 disabled:opacity-30"><ChevronLeft size={20} aria-hidden="true" /></button>
          <button data-capture-hide type="button" onClick={() => next && go(next)} disabled={!next} aria-label={next ? `Next: ${next.name}` : 'Next'}
            className="grid size-10 place-items-center rounded-full hover:bg-card-2 disabled:opacity-30"><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
        <GuideReader key={entry.id} block={block} entry={entry} ctx={ctx} videoAddTo={after} tools={tools} hidden={Boolean(hidden)}>
        {/* Who built this guide, each with their title (docs/rewards.md). */}
        <EntryBuiltBy gameId={ctx.gameId} cardId={entry.ref?.card} className="mt-2 px-1" />
        <div data-capture-hide className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span ref={setAfter} className="contents" />
          {next && (
            <button type="button" onClick={() => go(next)} className="ml-auto inline-flex min-w-0 items-center gap-1 rounded-full px-3 py-1.5 font-bold hover:bg-card-2">
              <span className="truncate">Next: {next.name}</span> <ChevronRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        </GuideReader>
      </div>
    );
  }

  const searching = query.trim().length >= 2;
  const missed = searchOut(out, query, block, ctx, (e) => picked === shown || hasTag(e, tag!.key, pick!));
  const near = searching && !list.length ? closest(picked, query, textIn(block, ctx.spoilers)) : [];
  const spoilerHits = searching && !list.length && !ctx.spoilers
    ? rank(block.entries.filter((e) => e.spoiler && onRoute(e, ctx.route)), query, textIn(block, ctx.spoilers)).length : 0;
  // The answer often lives on another card ("how does Anna join?" is on Anna's): names only, so
  // only entries the player named turn up, never everything that mentions a word.
  const named = searching ? nameSearch(query) : '';
  // A word of the name must start with a word typed ("anna" finds Anna and Anna's Paralogue, not Fianna).
  const typed = words(named);
  const elsewhere = named ? rank(names.filter((n) => !own.has(n.name) && words(n.name).some((w) => typed.some((t) => w.startsWith(t)))),
    named, (n) => ({ name: n.name, text: '' })).slice(0, 3) : [];
  const pageOf = (href: string) => ctx.pages?.find((p) => p.id === href.split('/')[3])?.title;
  const askPages = [{ id: ctx.page.id, title: ctx.page.title, short: ctx.page.short, tint: ctx.page.tint }, ...(ctx.pages ?? []).filter((p) => p.id !== ctx.page.id)];
  const alsoHere = elsewhere.length > 0 && (
    <div className="mt-3">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">{list.length ? 'Also in the app' : 'In the app'}</p>
      <ul className="mt-1 space-y-0.5">
        {elsewhere.map((n) => (
          <li key={n.href}>
            <Link href={n.href} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-card-2">
              <span className="min-w-0 flex-1 truncate"><span className="font-bold">{n.name}</span>{pageOf(n.href) && <span className="text-muted"> · {pageOf(n.href)}</span>}</span>
              <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="mt-3">
      {chips.length > 1 && (
        <ScrollRow className="-mx-1 mt-1 flex gap-1.5 px-1 py-1" role="group" label={tag?.label ?? 'Filter'}>
          <FilterChip on={!pick} tint={ctx.tint} onClick={() => setPick(null)}>All</FilterChip>
          {chips.map((c) => <FilterChip key={c} on={pick === c} tint={ctx.tint} onClick={() => setPick(pick === c ? null : c)}>{c}</FilterChip>)}
        </ScrollRow>
      )}
      <RouteMiss out={missed} ctx={ctx} nothing={list.length ? undefined : query} />
      <ul className="mt-2 grid gap-2">
        {list.map((e) => <GuideRow key={e.id} entry={e} block={block} route={ctx.route} ticks={ticks} color={`var(--${ctx.tint})`} onOpen={() => set(`${block.id}.${e.id}`)} />)}
      </ul>
      {searching && !list.length && !missed.length && <p className="mt-3 text-sm text-muted">No guide for &ldquo;{query.trim()}&rdquo; yet.</p>}
      {alsoHere}
      {/* Nothing here: a stuck player wants an answer, so asking comes first and writing is the quiet way. */}
      {searching && list.length > 0 && (
        // A search's best match can still be the wrong guide: asking stays one tap away.
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
          Not it? <AskFromSearch gameId={ctx.gameId} pages={askPages} links={names} query={query} />
        </div>
      )}
      {searching && !list.length && (
        <div className="mt-3 grid justify-items-start gap-2 text-sm text-muted">
          {near.length > 0 && (
            <p>Did you mean {near.map((e, i) => (
              <span key={e.id}>{i > 0 && ', '}<button type="button" onClick={() => set(`${block.id}.${e.id}`)} className="font-bold text-ink underline underline-offset-2">{e.name}</button></span>
            ))}?</p>
          )}
          {spoilerHits > 0 && <p>{spoilerHits} more hidden as spoilers.</p>}
          <AskFromSearch gameId={ctx.gameId} pages={askPages} links={names} query={query} />
          <Link href={`/g/${ctx.gameId}/workshop?add=${block.id}`} className="font-bold text-muted underline underline-offset-2 hover:text-ink">Know the answer? Write this guide</Link>
        </div>
      )}
      <HiddenNote out={out} spoilers={spoilers} ctx={ctx} searching={query.trim() !== ''} />
    </div>
  );
}

/** A guide in the list: its piece, name, the first line of its answer, and when and how long. */
function GuideRow({ entry, block, route, ticks, color, onOpen }: { entry: Entry; block: Block; route: Route | 'all'; ticks: Set<string>; color: string; onOpen: () => void }) {
  const symbol = symbolFor(entry, block) ?? block.icon;
  const when = shownFields(block).find((f) => f.kind === 'when');
  const stepsField = shownFields(block).find((f) => f.key === STEPS);
  const text = stepsField && forRoute(valueOf(entry, stepsField), route), list = isList(text); // a list has nothing to tick or count
  const walk = isWalkthrough(text) ? walkCount(parseWalkthrough(text)) : ''; // long: how much there is, nothing to tick
  const all = list || walk ? [] : parseSteps(text), steps = all.length;
  const done = stepsDone(stepKeys(block.id, entry.id, all), ticks);
  const writeup = parseWriteup(entry.sections.find((s) => s.label === WRITEUP)?.text).length > 0;
  const meta = [when && valueOf(entry, when).text, done ? done.text : steps ? `${steps} step${steps === 1 ? '' : 's'}` : walk ? `${WALK_NAME} · ${walk}` : list ? 'List' : writeup ? 'Write-up' : ''].filter(Boolean).join(' · ');
  const line = gist(entry);
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl bg-card-2 p-3 text-left ring-1 ring-line hover:ring-ink">
        <Piece size={46} color={color} image={entry.icon}>{entry.icon ? null : <BlockIcon name={symbol} size={16} strokeWidth={2.4} />}</Piece>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-display text-lg leading-tight">{entry.name}</span>
          {/* Two lines, so the row itself answers ("Give them a gift to unlock Recruit, then…"). */}
          {line && <span className="line-clamp-2 text-sm text-muted">{line}</span>}
          {meta && <span className="flex items-center gap-1 text-xs font-bold text-muted">{done?.all && <Check size={13} strokeWidth={3} className="text-leaf" aria-hidden="true" />}{meta}</span>}
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
      </button>
    </li>
  );
}

/**
 * One guide, laid out by its Block's fields: the name with its tags and when, then every
 * other field in the builders' order. The starter order is "In short", "Watch out", the steps
 * and the tip. Also the Workshop's preview, so it must look exactly like the app.
 */
/** The open guide's card, with its waiting updates (Ghost.tsx): the cue above it, the bar over its top edge. */
function GuideReader({ block, entry, ctx, videoAddTo, tools, hidden, children }: {
  block: Block; entry: Entry; ctx: BlockContext; videoAddTo: Element | null;
  /** A spoiler guide, covered until the player asks. */
  hidden: boolean;
  /** The place for its chat and pencil, on the line above the guide. */
  tools: Element | null;
  /** The row under the guide (who built it, Next). */
  children: React.ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const step = useSearchParams().get('step');
  const [ticks, toggle] = useTicks(ctx.gameId);
  // Its pencil turns the guide itself into the editor (Build 17), over the app, never off to the Workshop.
  const focus = useRef<(id: string) => void>(() => {});
  const fix = useFixSheet({ gameId: ctx.gameId, blockId: block.id, entryId: entry.id, routes: ctx.routes, card: { path: `${block.title} › ${entry.name}` }, onPosted: (id) => focus.current(id) });
  const ghost = useGhostView({ gameId: ctx.gameId, block, entry, routes: ctx.routes, host: box, onEdit: (g) => fix.openReplace(g.draft.id, g.draft.content) });
  const focusDraft = ghost.focusDraft;
  useEffect(() => { focus.current = focusDraft; });
  const { open: ghostOpen, onKey: ghostKey } = ghost;
  useEffect(() => {
    if (!ghostOpen) return;
    const onKey = (e: KeyboardEvent) => { if (ghostKey(e)) e.preventDefault(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ghostOpen, ghostKey]);
  if (fix.editing) return <div className="mt-2">{fix.editor}</div>;
  return (
    <div onClickCapture={fix.onClickCapture}>
      {tools && createPortal(<>{!hidden && ghost.talk}<FixButton href={`/g/${ctx.gameId}/workshop?fix=${block.id}.${entry.id}`} editable={ghostOpen} /></>, tools)}
      {hidden ? (
        <article className="mt-2 rounded-2xl bg-card-2 p-4 ring-1 ring-line sm:p-5">
          <div className="grid justify-items-center gap-2 py-6 text-center">
            <EyeOff size={20} className="text-muted" aria-hidden="true" />
            <p className="font-bold">This guide is a spoiler.</p>
            <button type="button" onClick={ctx.onShowSpoilers} className="rounded-full px-4 py-2 text-sm font-bold ring-1 ring-line hover:ring-ink">Show it</button>
          </div>
        </article>
      ) : (
        <>
          {ghost.cue && <div className="mt-2 -mb-2">{ghost.cue}</div>}
          <article ref={box} {...ghost.swipe} className={'relative rounded-2xl bg-card-2 p-4 ring-1 ring-line sm:p-5 ' + (ghost.open ? 'mt-6 touch-pan-y pt-7 sm:pt-8' : 'mt-2')}>
            {ghost.bar}
            {ghost.head}
            {ghost.wrap(<GuideCard entry={ghost.content} block={block} route={ctx.route} routes={ctx.routes} color={`var(--${ctx.tint})`} spoilers={ctx.spoilers} videoAddTo={videoAddTo}
              walk={{ gameId: ctx.gameId, entryId: entry.id, path: entrySharePath(ctx.gameId, ctx.page, block, entry), step, live: ghost.content === entry }}
              steps={{ entryId: entry.id, ticks, onTick: ghost.open ? undefined : toggle }} />)}
          </article>
        </>
      )}
      {fix.note && <div className="mt-2">{fix.note}</div>}
      {children}
    </div>
  );
}

/** A walkthrough's sections and the videos in its steps, read once for as long as its words stay the same. */
const useWalkOf = (text?: string) => useMemo(() => (isWalkthrough(text) ? { sections: parseWalkthrough(text), films: walkVideos(text).map((v) => v.id) } : null), [text]);

export function GuideCard({ entry, block, route, routes, color = 'var(--ink)', spoilers = false, sample = false, videoAddTo, steps, walk: here }: {
  /** In the app: a walkthrough's links, and where the player is in it. */
  walk?: WalkHere;
  /** The player's ticks on its steps. */
  steps?: StepTicks;
  entry: EntryContent; block: GuideBlock; route: Route | 'all'; routes: RouteOption[];
  color?: string;
  /** In the app: where "Add a video" goes while the guide has none (under the guide). */
  videoAddTo?: Element | null;
  /** Show spoiler steps and fields without a tap (the player turned spoilers on). */
  spoilers?: boolean;
  /** The builders' made-up sample. */
  sample?: boolean;
}) {
  const fields = shownFields(block).filter((f) => hasValue(entry, f));
  const at = (...spots: ReturnType<typeof spotOf>[]) => fields.filter((f) => spots.includes(spotOf(f)));
  const routeName = (r: Route) => routes.find((o) => o.key === r)?.label ?? r;
  const parts = at('body', 'section', 'chart');
  const card = sample ? null : cardIdOf(entry) ?? null;
  // Its own videos, then those on the entries and Blocks it links to (docs/blocks/videos.md, "On a guide").
  const names = useEntryNames(), { targets } = useBlockLinks();
  const related = useMemo(() => (card ? relatedTo(entry, block, { names, titles: targets, route, spoilers }) : null), [card, entry, block, names, targets, route, spoilers]);
  // A walkthrough (Walkthrough.tsx): its sections, and the videos that play in its steps instead of in the list above them.
  const stepsF = parts.find((f) => f.kind === 'steps'), text = stepsF && forRoute(valueOf(entry, stepsF), route);
  const walk = useWalkOf(text);
  const [shared, setShared] = useState<StepShared | null>(null);
  const videos = <Videos cardId={card ?? undefined} size="big" name={entry.name} addTo={videoAddTo} related={related} waiting={card || sample ? undefined : entry.videos} inSteps={walk?.films} onSteps={walk?.films.length ? setShared : undefined} />;
  const of = useMemo(() => ({ card, where: `${entry.name}, in ${block.title}` }), [card, entry.name, block.title]);
  const inside = (
    <>
      <header>
        {sample && <p className="text-xs font-bold uppercase tracking-wide text-muted">Sample</p>}
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="font-display text-2xl leading-tight"><GhostMark k="name" inline><GhostBody inline>{entry.name}</GhostBody></GhostMark></h3>
          {at('beside').map((f) => <GhostMark key={f.key} k={fieldPart(f)} inline><span className="text-sm font-bold text-muted"><Covered f={f} on={spoilers} small><GhostBody inline>{besideText(f, forRoute(valueOf(entry, f), route))}</GhostBody></Covered></span></GhostMark>)}
        </div>
        {at('tags').length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {at('tags').map((f) => {
              const v = f.kind === 'tag' ? tagText(valueOf(entry, f).text) : forRoute(valueOf(entry, f), route);
              if (f.kind === 'yesno' && !/^y/i.test(v)) return null;
              return <GhostMark key={f.key} k={fieldPart(f)} inline><span className="rounded-full bg-card px-2.5 py-0.5 text-sm font-bold ring-1 ring-line"><Covered f={f} on={spoilers} small>{f.kind === 'yesno' ? f.label : <GhostBody inline>{v}</GhostBody>}</Covered></span></GhostMark>;
            })}
          </div>
        )}
        {at('meta').length > 0 && (
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {at('meta').map((f) => {
              const Icon = f.kind === 'place' ? MapPin : Clock;
              return <GhostMark key={f.key} k={fieldPart(f)} inline><span className="inline-flex items-center gap-1"><Icon size={14} aria-hidden="true" /><Covered f={f} on={spoilers} small><GhostBody inline>{forRoute(valueOf(entry, f), route)}</GhostBody></Covered></span></GhostMark>;
            })}
          </p>
        )}
      </header>
      {walk && (!stepsF!.spoiler || spoilers) && <WalkBar />}
      {/* Videos (docs/blocks/videos.md): right under "In short", or first if there's none. */}
      {!parts.some((f) => f.key === DESCRIPTION) && videos}
      {parts.map((f) => (
        <Fragment key={f.key}>
          <GhostMark k={fieldPart(f)}><GuidePart f={f} v={valueOf(entry, f)} route={route} routeName={routeName} name={entry.name} color={color} spoilers={spoilers} blockId={block.id} steps={steps} sample={sample} walk={f === stepsF ? walk?.sections : undefined} /></GhostMark>
          {f.key === DESCRIPTION && videos}
        </Fragment>
      ))}
    </>
  );
  return (
    <PictureOf.Provider value={of}>
      {/* The bar stays in view for as long as the card does, so it can't sit in a grid's row. */}
      {walk ? <WalkFrame sections={walk.sections} here={here} blockId={block.id} name={entry.name} shared={shared}>{inside}</WalkFrame> : <div className="grid gap-4">{inside}</div>}
    </PictureOf.Provider>
  );
}

/** One part of a guide, shaped by what it is: the answer box, the warning, the steps, the tip, or plain text. */
function GuidePart({ f, v, route, routeName, name, color, spoilers, blockId, steps, sample, walk }: {
  /** A walkthrough's sections, when that's what the steps are. */
  walk?: WalkSection[];
  sample?: boolean; blockId?: string; steps?: StepTicks; f: FieldDef; v: FieldValue; route: Route | 'all'; routeName: (r: Route) => string; name: string; color: string; spoilers: boolean;
}) {
  const text = forRoute(v, route);
  // Showing every route: the other routes' versions follow, each named.
  const others = route === 'all' ? v.byRoute : [];
  const extra = others.length > 0 && (
    <dl className="mt-2 grid gap-1">
      {others.map(([r, t]) => <div key={r} className="flex gap-3 rounded-xl bg-card px-3 py-1.5 text-sm"><dt className="w-20 shrink-0 font-bold">{routeName(r)}</dt><dd><RichText text={t} skip={name} /></dd></div>)}
    </dl>
  );
  const mine = route !== 'all' && v.byRoute.some(([r]) => r === route);
  const called = f.kind === 'steps' && isList(text) ? LIST_NAME : f.label;
  const label = mine ? `${called} as ${routeName(route as Route)}` : called;

  if (f.key === DESCRIPTION) {
    return (
      <section className="rounded-2xl px-4 py-3" style={{ background: `color-mix(in srgb, ${color} 14%, var(--card))` }}>
        <h4 className="text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(`color-mix(in srgb, ${color} 70%, var(--ink))`) }}>{f.label}</h4>
        <Covered f={f} on={spoilers}><GhostBody><p className="mt-1 text-[1.05rem] leading-relaxed"><RichText text={text} skip={name} /></p></GhostBody></Covered>
      </section>
    );
  }
  if (walk) {
    return (
      <section>
        <h4 className="sr-only">{WALK_NAME}</h4>
        <Covered f={f} on={spoilers}><GhostBody>
          <WalkSteps sections={walk} color={color} body={(s, video, first) => <StepBody step={s} spoilers={spoilers} name={name} full={f.full} sample={sample && first} out="-ml-11 w-[calc(100%+2.75rem)]" video={video} />} />
        </GhostBody></Covered>
        {extra}
      </section>
    );
  }
  if (f.kind === 'steps' && isList(text)) return <ChoiceList f={f} label={label} text={text} color={color} spoilers={spoilers} name={name} extra={extra} sample={sample} />;
  if (f.kind === 'steps') return <Steps f={f} label={label} text={text} color={color} spoilers={spoilers} name={name} extra={extra} blockId={blockId} ticks={steps} sample={sample} />;
  if (f.kind === 'writeup') return <Writeup f={f} text={text} spoilers={spoilers} name={name} extra={extra} sample={sample} />;
  if (f.kind === 'picture') {
    return (
      <section>
        <h4 className="text-xs font-bold uppercase tracking-wide text-muted">{label}</h4>
        <Covered f={f} on={spoilers}><GhostBody whole><FieldPicture f={f} text={text} name={name} /></GhostBody></Covered>
      </section>
    );
  }
  if (f.key === TIP) {
    return (
      <div className="flex -rotate-[0.6deg] gap-2 rounded-xl bg-sun-soft px-3 py-2.5 text-sm">
        <StickyNote size={16} className="mt-0.5 shrink-0 text-sun" aria-hidden="true" />
        <div className="min-w-0 flex-1"><span className="sr-only">{f.label}: </span><Covered f={f} on={spoilers}><GhostBody><RichText text={text} skip={name} /></GhostBody></Covered>{extra}</div>
      </div>
    );
  }
  const lines = text.split('\n').filter((l) => l.trim());
  const body = f.kind === 'list' || f.kind === 'links' || lines.length > 1
    ? <ul className="mt-1 grid gap-1">{(f.kind === 'list' || f.kind === 'links' ? listItems(text).map((i) => (i.note ? `${i.name}: ${i.note}` : i.name)) : lines).map((l, i) => (
        <li key={i} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-current opacity-60" /><span><RichText text={l} skip={name} /></span></li>
      ))}</ul>
    : <p className="mt-1 leading-relaxed"><RichText text={text} skip={name} /></p>;
  if (f.key === WATCH_OUT) {
    return (
      <section className="rounded-2xl bg-berry-soft px-4 py-3 text-berry">
        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide"><TriangleAlert size={14} aria-hidden="true" /> {label}</h4>
        <div className="text-ink"><Covered f={f} on={spoilers}><GhostBody>{body}</GhostBody></Covered></div>{extra}
      </section>
    );
  }
  return (
    <section>
      <h4 className="text-xs font-bold uppercase tracking-wide text-muted">{label}</h4>
      <Covered f={f} on={spoilers}><GhostBody>{body}</GhostBody></Covered>{extra}
    </section>
  );
}

/**
 * The steps, down a line. Each number is a tick box, the split outline until it's done (docs/blocks/guides.md, "Ticking off
 * steps"); one step alone has none. A spoiler step is covered until tapped, and can be ticked covered; a picture sits under its step.
 */
function Steps({ f, label, text, color, spoilers, name, extra, blockId = '', ticks: mine, sample }: {
  sample?: boolean; blockId?: string; ticks?: StepTicks; f: FieldDef; label: string; text: string; color: string; spoilers: boolean; name: string; extra: React.ReactNode;
}) {
  const steps = parseSteps(text);
  const [snapped, setSnapped] = useState<string | null>(null);
  // What "Start over" cleared, so one tap by mistake can be taken back.
  const [cleared, setCleared] = useState<string[]>([]);
  // A picture of the guide (Copy as image) is for someone else: without this player's ticks.
  const capturing = useCapturing();
  const keys = stepKeys(blockId, mine?.entryId ?? '', steps);
  const ticks = capturing ? undefined : mine?.ticks, onTick = mine?.onTick;
  const done = stepsDone(keys, ticks);
  const tick = (k: string) => { setSnapped(ticks?.has(k) ? null : k); setCleared([]); onTick?.(k); };
  const small = 'tap rounded-full px-2 py-0.5 text-xs font-bold text-muted underline underline-offset-2 hover:text-ink';
  return (
    <section>
      <div className="flex flex-wrap items-center gap-x-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-muted">{label}</h4>
        {steps.length > 1 && !capturing && (
          <span data-capture-hide className="ml-auto flex items-center gap-1 text-xs text-muted">
            <span aria-live="polite" className={done ? 'font-bold text-ink' : ''}>{done ? done.text : 'Tick each one as you do it'}</span>
            {done && onTick && <button type="button" className={small} onClick={() => { const was = keys.filter((k) => ticks?.has(k)); was.forEach(onTick); setCleared(was); setSnapped(null); }}>Start over</button>}
            {!done && cleared.length > 0 && onTick && <button type="button" className={small} onClick={() => { cleared.forEach(onTick); setCleared([]); }}>Undo</button>}
          </span>
        )}
      </div>
      <Covered f={f} on={spoilers}>
        <GhostBody>
        <ol className="mt-2 grid">
          {steps.map((s, i) => (
            <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
              {i < steps.length - 1 && <span className={'absolute bottom-1 w-0.5 bg-line ' + (steps.length > 1 ? 'left-[1.3125rem] top-12' : 'left-[0.95rem] top-8')} aria-hidden="true" />}
              {steps.length > 1 ? <StepBox n={i + 1} on={Boolean(ticks?.has(keys[i]))} snap={snapped === keys[i]} color={color} onTick={onTick && (() => tick(keys[i]))} />
                : <span className="z-10 grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ background: color }}>{i + 1}</span>}
              <div className={'min-w-0 flex-1 transition-opacity ' + (steps.length > 1 ? 'pt-2.5' : 'pt-1') + (ticks?.has(keys[i]) ? ' opacity-60' : '')}><StepBody step={s} spoilers={spoilers} name={name} full={f.full} sample={sample && i === 0} out={steps.length > 1 ? '-ml-14 w-[calc(100%+3.5rem)]' : '-ml-11 w-[calc(100%+2.75rem)]'} /></div>
            </li>
          ))}
        </ol>
        </GhostBody>
      </Covered>
      {extra}
    </section>
  );
}

/** A list: choices, or things to look up. The steps' lines without numbers, boxes or a line joining them. */
function ChoiceList({ f, label, text, color, spoilers, name, extra, sample }: { sample?: boolean; f: FieldDef; label: string; text: string; color: string; spoilers: boolean; name: string; extra: React.ReactNode }) {
  return (
    <section>
      <h4 className="text-xs font-bold uppercase tracking-wide text-muted">{label}</h4>
      <Covered f={f} on={spoilers}>
        <GhostBody>
          <ul className="mt-2 grid gap-3">
            {parseSteps(text).map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-2 size-2 shrink-0 rounded-full" style={{ background: wordColor(color) }} aria-hidden="true" />
                <div className="min-w-0 flex-1"><StepBody step={s} spoilers={spoilers} name={name} full={f.full} sample={sample && i === 0} out="-ml-5 w-[calc(100%+1.25rem)]" what="line" /></div>
              </li>
            ))}
          </ul>
        </GhostBody>
      </Covered>
      {extra}
    </section>
  );
}

/** A step's tick box: a piece with its number, solid with a check once it's done. */
function StepBox({ n, on, snap, color, onTick }: { n: number; on: boolean; snap: boolean; color: string; onTick?: () => void }) {
  const box = <Piece size={44} color={color} outline={!on} snap={on && snap}>{on ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : <span className="text-sm font-bold text-ink">{n}</span>}</Piece>;
  if (!onTick) return <span className="grid size-11 shrink-0 place-items-center">{box}</span>;
  return (
    <Tip text={on ? 'Done. Tap to untick' : 'Tick it once it\'s done'} className="shrink-0 self-start">
      <button type="button" onClick={onTick} role="checkbox" aria-checked={on} aria-label={`Done: step ${n}`} className="grid size-11 place-items-center">{box}</button>
    </Tip>
  );
}

function StepBody({ step, spoilers, name, full, sample, out, what = 'step', video }: { what?: string; /** A walkthrough's step can have one. */ video?: React.ReactNode; step: Step; spoilers: boolean; name: string; full?: boolean; sample?: boolean;
  /** Past the number beside it, so a full width picture is as wide as the card. */ out: string }) {
  const [shown, setShown] = useState(false), game = useTextGame();
  if (step.spoiler && !spoilers && !shown) {
    return (
      // The chat's spoiler look: the whole step, picture and all, stays behind one tap.
      <button type="button" onClick={() => setShown(true)} aria-label={`Show this ${what} (spoiler)`}
        className="inline-flex items-center gap-1.5 rounded-xl bg-ink/80 px-3 py-1 text-sm font-bold text-paper hover:bg-ink">
        <EyeOff size={14} aria-hidden="true" /> Spoiler · tap to show
      </button>
    );
  }
  return (
    <>
      {step.text && <p className="leading-relaxed"><RichText text={step.text} skip={name} /></p>}
      <TextCards game={game} text={step.text} />
      {step.picture ? <EntryPicture picture={step.picture} size={step.size} full={full} alt={step.text ? `For this ${what}: ${plainTextRefs(step.text)}` : `A picture for this ${what}`} wide={out} box="mt-2" />
        : sample && <SamplePicture full={full} wide={out} box="mt-2" />}
      {video}
    </>
  );
}

/**
 * A write-up: sections, each with its heading, paragraphs and picture, read like a short
 * article. A spoiler section is covered, heading and all, until tapped.
 */
function Writeup({ f, text, spoilers, name, extra, sample }: { sample?: boolean; f: FieldDef; text: string; spoilers: boolean; name: string; extra: React.ReactNode }) {
  const sections = parseWriteup(text);
  return (
    <section>
      <h4 className="sr-only">{f.label}</h4>
      <Covered f={f} on={spoilers}>
        <GhostBody>
        <div className="grid gap-4">
          {sections.map((s, i) => <WriteBody key={i} section={s} spoilers={spoilers} name={name} full={f.full} sample={sample && i === 0} />)}
        </div>
        </GhostBody>
      </Covered>
      {extra}
    </section>
  );
}

function WriteBody({ section: s, spoilers, name, full, sample }: { section: WriteSection; spoilers: boolean; name: string; full?: boolean; sample?: boolean }) {
  const [shown, setShown] = useState(false), game = useTextGame();
  const heading = s.heading && <h4 className="font-display text-lg leading-tight">{s.heading}</h4>;
  if (s.spoiler && !spoilers && !shown) {
    return (
      <div className="grid justify-items-start gap-1.5">
        <button type="button" onClick={() => setShown(true)} aria-label={`Show ${s.heading || 'this part'} (spoiler)`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-ink/80 px-3 py-1 text-sm font-bold text-paper hover:bg-ink">
          <EyeOff size={14} aria-hidden="true" /> Spoiler · tap to show
        </button>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      {heading}
      {paragraphs(s.text).map((p, i) => (
        <p key={i} className="leading-relaxed">
          {p.split('\n').map((line, j) => <span key={j}>{j > 0 && <br />}<RichText text={line} skip={name} /></span>)}
        </p>
      ))}
      <TextCards game={game} text={s.text} />
      {s.picture ? <EntryPicture picture={s.picture} size={s.size} full={full} tall={20} alt={s.heading ? `For ${s.heading}` : 'A picture for this part'} box="justify-self-start" />
        : sample && <SamplePicture full={full} box="" />}
    </div>
  );
}

/** A spoiler field stays covered until tapped (or until the player turns spoilers on). */
function Covered({ f, on, small = false, children }: { f: FieldDef; on: boolean; small?: boolean; children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  if (!f.spoiler || on || shown) return <>{children}</>;
  return (
    <button type="button" onClick={() => setShown(true)} aria-label={`Show ${f.label} (spoiler)`}
      className={'spoiler-cover inline-flex items-center gap-1.5 font-bold text-muted ring-1 ring-line hover:text-ink '
        + (small ? 'rounded-full px-2 py-0.5 text-xs' : 'mt-1 w-full justify-center rounded-xl py-2 text-sm')}>
      <EyeOff size={small ? 12 : 14} aria-hidden="true" /> {small ? f.label : `${f.label} is a spoiler. Tap to show`}
    </button>
  );
}
