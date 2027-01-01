'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Hourglass, Repeat, Signpost, X } from 'lucide-react';
import type { Page, Route } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { Piece } from '@/components/Piece';
import { PartyPlace, PartySteps } from '@/components/planner/PartyHome';
import type { ComesUp } from '@/lib/first-draw';
import { byDeadline, canMiss, deadlineText } from '@/lib/deadline';
import { inUse, nextText, startsOver, tickKey } from '@/lib/starts-over';
import { usePeriods } from './usePeriod';
import type { RouteOption } from './EntryPanel';
import { gist } from './Guides';
import { onRoute, useTicks } from './entries';
import { TINT } from './tint';
import { KeptChip } from '@/components/Kept';
import { inText, routeFilter } from '@/lib/kept';

// The game home's route line, "New to …?" card and "Coming up" card (docs/app-design.md, slices 1 and 1b).
// Everything here comes from what builders set up: the game's routes, route question and when players choose,
// guides, checklists and the Planner.

/**
 * For a first visit: what this is, and the first guides to read. The guides are the first few in the game's
 * guide Blocks, in the order builders keep them, so builders decide what a new player reads first. Hidden for
 * good with the X; the home also stops showing it once someone has opened a few cards, picked a route or ticked
 * something (AppHome).
 */
export function NewHere({ gameId, shortTitle, pages, loading, spoilers, early, onHide }: {
  gameId: string; /** In the page's own HTML, where someone who's been here isn't shown it. */ early: boolean; shortTitle: string; pages: Page[]; /** Its entries are on their way: the guides' places are held. */ loading: boolean; spoilers: boolean; onHide: () => void;
}) {
  const guides = pages.flatMap((p) => p.blocks.filter((b) => b.type === 'guide')
    .flatMap((b) => b.entries.filter((e) => !e.header && (spoilers || !e.spoiler)).map((e) => ({ p, b, e })))).slice(0, 3);
  const coming = loading && pages.some((p) => p.blocks.some((b) => b.type === 'guide'));
  return (
    <section aria-labelledby="new-here" className={'surface rounded-2xl p-3 sm:p-4' + (early ? ' group-data-back/home:hidden' : '')}>
      <div className="flex items-start gap-2 pl-2">
        <div className="min-w-0 flex-1 pt-1">
          <h2 id="new-here" className="font-display text-lg leading-tight">New to {shortTitle}?</h2>
          <p className="mt-1 text-sm text-muted">
            {`A guide to the game, made by players. Type any name you see in the game into the search above, or ${guides.length || coming ? 'start with these:' : 'open any Page.'}`}
          </p>
        </div>
        <button onClick={onHide} aria-label="Hide this" className="tap grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {coming && <div aria-hidden="true" className="mt-2 grid gap-0.5">{[0, 1, 2].map((n) => <div key={n} className="shimmer h-[3.25rem] rounded-xl" />)}</div>}
      {guides.length > 0 && (
        <ul className="mt-2 grid grid-cols-1 gap-0.5">
          {guides.map(({ p, b, e }) => {
            const line = gist(e);
            return (
              <li key={`${b.id}.${e.id}`}>
                <Link href={`/g/${gameId}/${p.id}?e=${b.id}.${e.id}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-card-2">
                  <Piece size={40} color={`var(--${p.tint})`}><BlockIcon name={b.icon} size={13} strokeWidth={2.4} /></Piece>
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="block font-bold">{e.name}</span>
                    {line && <span className="block truncate text-sm text-muted">{line}</span>}
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * Your route, always in view on the home: "Flame Lord: Theodora ×" and Change, opening the phone's own picker.
 * `noun` is the game's own word for a route. With none picked it stays quiet, not yellow: a new player often
 * hasn't chosen yet, so "Not chosen yet" is a fine answer, and `when` (the builders' "You choose in Chapter 8")
 * says they can wait (newcomer review, 2026-11-28).
 */
export function RouteLine({ noun, question, when, routes, route, early, onPick }: {
  noun: string; /** In the page's own HTML: nothing to pick with yet, and not shown with a route picked. */ early?: boolean; question?: string; when?: string; routes: RouteOption[]; route: Route | 'all'; onPick: (r: Route | 'all') => void;
}) {
  const picked = routeFilter(route, routes, noun, () => onPick('all'));
  const wait = when ? `${when.trim().replace(/[.!]+$/, '')}. Until you pick, you'll see every ${inText(noun)}.`
    : `Pick one for your deadlines and party. Until then, you'll see every ${inText(noun)}.`;
  return (
    <div className={'relative flex min-h-12 items-center gap-2.5 rounded-2xl bg-card px-4 py-2 ring-1 ring-line hover:ring-ink focus-within:ring-2 focus-within:ring-sky' + (early ? ' group-data-picked/home:hidden' : '')}>
      <Signpost size={18} className="shrink-0 text-muted" aria-hidden="true" />
      <span className="min-w-0 flex-1 leading-tight">
        {picked ? (
          // Above the picker, which covers the whole line.
          <span className="relative z-10 inline-flex max-w-full"><KeptChip label={picked.label} onClear={picked.clear} /></span>
        ) : (
          <><span className="block font-bold">{question ?? `Pick your ${inText(noun)}`}</span>
            <span className="mt-0.5 block text-sm text-muted">{wait}</span></>
        )}
      </span>
      <span className={'inline-flex shrink-0 items-center gap-1 text-sm font-bold' + (picked ? '' : ' rounded-full px-3 py-1.5 ring-1 ring-line')}>
        {picked ? 'Change' : 'Pick'}<ChevronDown size={14} aria-hidden="true" />
      </span>
      <select value={route} disabled={early} onChange={(e) => onPick(e.target.value as Route | 'all')} aria-label={question ?? noun}
        className="absolute inset-0 w-full cursor-pointer opacity-0">
        <option value="all">Not chosen yet</option>
        {routes.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
      </select>
    </div>
  );
}

/** The place of "Coming up" till it's known what is: as tall as a last chance, and the way to a party. For someone who's been here only. */
export function ComingUpPlace({ next, early, picked }: { next: ComesUp; /** In the page's own HTML; after it, while the game's entries are on their way. */ early: boolean; picked: boolean }) {
  if (!next.chance && !next.party) return null;
  return (
    <div aria-hidden="true" className={'surface rounded-2xl p-3 sm:p-4' + (early ? ' hidden group-data-back/home:block' : '')}>
      <p className="px-2 text-xs font-bold uppercase tracking-wide text-muted">Coming up</p>
      <ul className="mt-1.5 grid grid-cols-1 gap-0.5">
        {next.chance && <li className="h-[5.75rem] px-2 py-1.5 sm:h-[4.375rem]"><div className="shimmer h-full rounded-xl" /></li>}
        {next.party && (early || picked || next.party === 'always') && <PartyPlace className={early && next.party === 'picked' ? ' hidden group-data-picked/home:block' : ''} />}
      </ul>
    </div>
  );
}

/**
 * The next thing to do: the first unticked last chance on your route (with Done, the same tick as on its
 * Page), then your party's next steps. Nothing at all when there's neither.
 */
export function NextForYou({ gameId, pages, route, spoilers, hasRoutes, noun }: {
  gameId: string; pages: Page[]; route: Route | 'all'; spoilers: boolean; hasRoutes: boolean; noun: string;
}) {
  const [ticks, toggle] = useTicks(gameId);
  // The last one marked Done here, so a mis-tap is one tap to undo.
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);
  // Lists that start over (today's things), once the player has ticked one: how far they are, a tap from the list.
  const lists = pages.flatMap((p) => p.blocks.filter((b) => startsOver(b)).map((b) => ({ p, b })));
  const periods = usePeriods(lists.map((x) => x.b));
  const today = lists.flatMap(({ p, b }, i) => {
    const period = periods[i];
    const shown = b.entries.filter((e) => !e.header && (!b.byRoute || onRoute(e, route)) && (spoilers || !e.spoiler));
    if (!period || !shown.length || !inUse(ticks, b.id)) return [];
    return [{ p, b, total: shown.length, done: shown.filter((e) => ticks.has(tickKey(b.id, e.id, period.id))).length, when: nextText(startsOver(b)!, period.next) }];
  });
  const next = (() => {
    for (const p of pages) for (const b of p.blocks) {
      if (b.type !== 'checklist' || startsOver(b)) continue;
      const e = byDeadline(b.entries, route).find((x) => !x.header && canMiss(x, route) && onRoute(x, route) && !ticks.has(`${b.id}.${x.id}`) && (spoilers || !x.spoiler));
      if (e) {
        const when = route !== 'all' ? deadlineText(e, route) : e.sections.find((s) => s.label === 'Before')?.text;
        return { p, b, e, when };
      }
    }
    return null;
  })();
  const party = <PartySteps gameId={gameId} pages={pages} route={route} />;
  // PartySteps decides for itself whether it has anything; the card shows when either part might.
  const hasPlanner = pages.some((p) => p.blocks.some((b) => b.type === 'planner' && b.planSetup?.roster));
  if (!next && !hasPlanner && !undo && !today.length) return null;
  const t = next ? TINT[next.p.tint] : null;
  return (
    <section aria-labelledby="next-for-you" className="surface rounded-2xl p-3 sm:p-4">
      {/* "Coming up", not "Next for you": to someone in chapter 1, "Next for you: Last chance … (Ch 8)" read as already
          behind (newcomer review, 2026-11-28). */}
      <h2 id="next-for-you" className="px-2 text-xs font-bold uppercase tracking-wide text-muted">Coming up</h2>
      <ul className="mt-1.5 grid grid-cols-1 gap-0.5">
        {today.map(({ p, b, total, done, when }) => (
          <li key={`${p.id}.${b.id}`}>
            <Link href={`/g/${gameId}/${p.id}#${b.id}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-card-2">
              <Piece size={40} color={`var(--${p.tint})`} outline={done < total}>{done < total ? <Repeat size={13} strokeWidth={2.4} aria-hidden="true" /> : <Check size={15} strokeWidth={3} aria-hidden="true" />}</Piece>
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block font-bold">{b.title}</span>
                <span className="block text-sm text-muted">{done < total ? `${done} of ${total} done` : `All ${total} done`} · {when}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
        {next && t && (
          <li className="flex items-center gap-3 rounded-xl px-2 py-1.5">
            <Piece size={40} color={`var(--${next.p.tint})`}><Hourglass size={13} strokeWidth={2.4} aria-hidden="true" /></Piece>
            <Link href={`/g/${gameId}/${next.p.id}`} className="min-w-0 flex-1 leading-snug">
              <span className={`block text-xs font-bold ${t.text}`}>Last chance</span>
              <span className="block font-bold">{next.e.name}</span>
              {(next.when || hasRoutes) && (
                <span className="block text-sm text-muted">{next.when ? `Before ${next.when.split('\n')[0]}` : `Pick your ${inText(noun)} to see the deadline.`}</span>
              )}
            </Link>
            <button onClick={() => { const id = `${next.b.id}.${next.e.id}`; toggle(id); setUndo({ id, name: next.e.name }); }} aria-label={`Done: ${next.e.name}`}
              className="tap inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-card px-3 text-sm font-bold ring-1 ring-line hover:ring-ink">
              <Check size={15} aria-hidden="true" /> Done
            </button>
          </li>
        )}
        {undo && ticks.has(undo.id) && (
          <li role="status" className="flex items-center gap-2 px-2 pb-1 text-sm text-muted">
            <Check size={14} aria-hidden="true" /><span className="min-w-0 flex-1 truncate">Done: {undo.name}</span>
            <button onClick={() => { toggle(undo.id); setUndo(null); }} className="font-bold text-ink underline underline-offset-2">Undo</button>
          </li>
        )}
        {party}
      </ul>
    </section>
  );
}
