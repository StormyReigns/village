'use client';

import { useState } from 'react';
import { Check, ChevronDown, Hourglass } from 'lucide-react';
import { Piece } from '@/components/Piece';
import { wordColor } from '@/lib/skins';
import type { BlockContext } from '@/components/app/blockParts';
import { EntryLink } from '@/components/app/Peek';
import { onRoute } from '@/components/app/entries';
import type { Entry } from '@/data/pages';
import { byDeadline, deadlineRank, deadlineText } from '@/lib/deadline';
import { byRenownAndLevel, chapterLabel, groupInOrder, renownOf } from '@/lib/my-run';
import { joinKind, type Roster } from '@/lib/planner';
import type { Party } from './useParty';

const END_OF_PART_ONE = 12.5;
/** How many open items "Your run" shows after Next up before folding the rest away. */
const SHOWN = 4;

// The Party Page's run (docs/blocks/planner.md; reshaped 2026-11-22, and again in Build 78b):
//   1. Next up: the one next thing to do. A last chance is a box at the top. When it's a party member's own step there's no box: their
//      line on their card turns yellow (`party` is told whose), so nothing is said twice.
//   2. The party.
//   3. Your run: the route's last chances, by the chapter of their deadline. The next few show; later chapters fold away.
// What's next is still worked out over everything, the members' steps by the Renown and level they need (Matt: "Order by Renown, level").
// The ticks are the same ones as everywhere: a last chance ticked here is ticked on Last chances.

interface Item {
  key: string;
  name: string;
  /** When it's due, one line. */
  needs?: string;
  done: boolean;
  /** Its deadline's rank. */
  rank: number;
  href: string;
}
/** A member's step still to do: whose, and what it waits for (src/lib/my-run.ts). */
interface Step { unit: string; key: string; name: string; needs?: string; renown?: number; first?: boolean }

export function MyRun({ roster, ctx, party, children }: {
  roster: Roster; ctx: BlockContext; party: Party;
  /** The party, told whose step is next (a unit's id), if it's one of theirs. */
  children: (hot?: string) => React.ReactNode;
}) {
  const route = ctx.route, { members, ladder, recruits, recruitKey, ticks, toggle, slots, stepOf, tiesOf, withOf } = party;
  const [showDone, setShowDone] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [snapped, setSnapped] = useState<string | null>(null);
  // A box just ticked stays put for a moment, so the snap plays before it leaves the list.
  const tick = (it: Item) => {
    if (!it.done) { setSnapped(it.key); setTimeout(() => setSnapped((x) => (x === it.key ? null : x)), 700); }
    toggle(it.key);
  };

  // Who each last chance is for ("Leda's Paralogue · for Buccar"), while they're still to recruit (2026-11-22).
  const forWhom: Record<string, string[]> = {};
  for (const e of members) if (stepOf(e).kind === 'recruit') for (const t of tiesOf(e)) (forWhom[t.key] ??= []).push(e.name);
  // The route's last chances, in deadline order.
  const all: Item[] = (roster.deadlines ?? []).flatMap(({ block, page }) =>
    byDeadline(block.entries.filter((e) => (!block.byRoute || onRoute(e, route)) && (ctx.spoilers || !e.spoiler)), route).map((e) => {
      const key = `${block.id}.${e.id}`, text = deadlineText(e, route), who = forWhom[key]?.length ? `for ${forWhom[key].join(', ')}` : undefined;
      return { key, name: e.name, needs: [text?.split('\n')[0], who].filter(Boolean).join(' · ') || undefined, done: ticks.has(key), rank: deadlineRank(text), href: `/g/${ctx.gameId}/${page.id}?e=${key}` };
    })).sort((a, b) => a.rank - b.rank);
  // The members' own steps still to do: recruits, then classes and gear.
  const recruiting: Step[] = recruits ? members.flatMap((e) => {
    const line = e.perRoute?.[route as keyof NonNullable<Entry['perRoute']>]?.[0]?.text;
    return line && joinKind(e, route).kind === 'none' && !ticks.has(recruitKey(e)) ? [{ unit: e.id, key: recruitKey(e), name: e.name, needs: line, first: true }] : [];
  }) : [];
  // A class step can't come before its unit joins: it waits for their recruit's Renown while they're still to recruit.
  const joinsAt = new Map(recruiting.map((r) => [r.unit, renownOf(r.needs) ?? 0]));
  const steps = byRenownAndLevel<Step>([...recruiting, ...members.flatMap((e) => {
    const { build } = withOf(e);
    return [
      ...(ladder?.bands ?? []).flatMap((band): Step[] => {
        const step = build.classes?.[band], cls = step && ladder!.byId.get(step.id);
        if (!cls || step.done) return [];
        const needs = [ladder!.needs(band), ladder!.exam(cls)].filter(Boolean).join(' · '), own = renownOf(needs), wait = joinsAt.get(e.id);
        return [{ unit: e.id, key: `class:${e.id}.${band}`, name: `${e.name}: ${cls.name}`, needs, renown: wait !== undefined ? Math.max(wait, own ?? 0) : own }];
      }),
      ...slots.flatMap(({ slot, src, byId }) => (build.gear?.[slot.key] ?? []).flatMap((id): Step[] => (byId.has(id) && !ticks.has(`got:${src.block.id}.${id}`) ? [{ unit: e.id, key: `got:${e.id}.${id}`, name: `${e.name}: ${byId.get(id)!.name}` }] : []))),
    ];
  })]);

  // The members' steps come just before the end of Part I, when recruiting closes.
  const open = (x: Item) => !x.done && x.key !== snapped;
  const early = all.find((x) => open(x) && x.rank < END_OF_PART_ONE), hot = early ? undefined : steps[0]?.unit;
  const next = early ?? (hot ? undefined : all.find(open) ?? all.find((x) => x.key === snapped));
  const done = all.filter((x) => x.done && x.key !== snapped).length;
  const color = `var(--${ctx.tint})`;

  // The next few open ones in order, then "Later" for the rest (done ones fold under Show done).
  const rest = all.filter((x) => x !== next && (showDone || !x.done || x.key === snapped));
  const openRest = rest.filter((x) => !x.done || x.key === snapped);
  const cut = showAll ? rest.length : (() => { let n = 0, i = 0; for (; i < rest.length && n < SHOWN; i++) if (!rest[i].done) n++; return i; })();
  const shown = rest.slice(0, cut), folded = openRest.length - shown.filter((x) => !x.done).length;
  const groups = groupInOrder(shown, (x) => chapterLabel(x.rank));

  const body = (it: Item, big?: boolean) => (
    <>
      <span className={(big ? 'block font-display text-xl leading-tight ' : 'block font-bold leading-tight ') + (it.done ? 'line-through' : '')}>{it.name}</span>
      {it.needs && <span className="mt-0.5 flex items-start gap-1 text-sm leading-snug text-muted"><Hourglass size={13} className="mt-1 shrink-0" style={{ color: wordColor(color) }} aria-hidden="true" />{it.needs}</span>}
    </>
  );
  const opener = (it: Item, big?: boolean) => <EntryLink href={it.href} className="block min-w-0 flex-1 text-left">{body(it, big)}</EntryLink>;

  return (
    // One column no wider than the screen: a long chip or name wraps or truncates instead of widening the page.
    <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4">
      {/* 1. Next up: the answer to "what's next?", before anything else. */}
      {next ? (
        <section aria-label="Next up" className="rounded-2xl bg-signal/15 p-3 ring-2 ring-signal">
          <p className="text-xs font-bold uppercase tracking-wide text-ink">Next up · {chapterLabel(next.rank)}</p>
          <div className="mt-1.5 flex items-start gap-3">
            {opener(next, true)}
            <button onClick={() => tick(next)} role="checkbox" aria-checked={next.done} aria-label={`Done: ${next.name}`}
              className="grid shrink-0 justify-items-center gap-0.5">
              <Piece size={40} color={color} outline={!next.done} snap={next.done && next.key === snapped}>{next.done ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : null}</Piece>
              <span className="text-[11px] font-bold">{next.done ? 'Done' : 'Done?'}</span>
            </button>
          </div>
        </section>
      ) : !hot && all.length > 0 ? (
        <p className="rounded-2xl bg-card-2 p-3 font-bold">Everything on this run is done. Nothing missed!</p>
      ) : null}

      {/* 2. The party. */}
      {children(hot)}

      {/* 3. Your run: the last chances, in order. */}
      {rest.length > 0 && (
        <section aria-label="Your run">
          <div className="flex items-baseline gap-2 px-1">
            <h3 className="font-display text-lg leading-tight">Your run</h3>
            <span className="text-sm text-muted">{done} of {all.length} done</span>
          </div>
          <ol className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-3">
            {groups.map((g, gi) => (
              <li key={`${g.label}-${gi}`}>
                <h4 className="px-1 text-xs font-bold uppercase tracking-wide text-muted">{g.label}</h4>
                <ul className="mt-1 divide-y divide-line overflow-hidden rounded-2xl bg-card ring-1 ring-line">
                  {g.items.map((it) => (
                    <li key={it.key} className={'flex items-start gap-3 px-3 py-2.5 ' + (it.done ? 'opacity-60' : '')}>
                      <button onClick={() => tick(it)} role="checkbox" aria-checked={it.done} aria-label={`Done: ${it.name}`} className="shrink-0">
                        <Piece size={28} color={color} outline={!it.done} snap={it.done && it.key === snapped}>{it.done ? <Check size={11} strokeWidth={3} aria-hidden="true" /> : null}</Piece>
                      </button>
                      {opener(it)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1">
            {(folded > 0 || showAll) && (
              <button onClick={() => setShowAll(!showAll)} aria-expanded={showAll} className="inline-flex items-center gap-1 text-sm font-bold text-ink hover:underline">
                <ChevronDown size={16} className={showAll ? 'rotate-180' : ''} aria-hidden="true" /> {showAll ? 'Show less' : `Later · ${folded} more`}
              </button>
            )}
            {done > 0 && (
              <button onClick={() => setShowDone(!showDone)} aria-expanded={showDone} className="inline-flex items-center gap-1 text-sm font-bold text-muted hover:text-ink">
                {showDone ? 'Hide done' : `Show done · ${done}`}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
