import type { Route } from '@/data/pages';
import { runsSeen, slotsFor, type PartyPlace } from '@/lib/my-play';
import { inRun, linkOf, type Link, type Named } from '@/lib/together';
import type { RouteOption } from './EntryPanel';
import { partyIndex, setGear } from './party-store';
import { linksNow, setLink } from './play-store';

// "Use with…" (docs/blocks/my-play.md): where a pair is kept. An item for someone in the picked run's party, with room for it, is their
// gear in the plan, as the Planner has always kept it; anything else is a link. Taking apart works wherever it was kept, both included.

/** An entry of a pair: its Block, and its tags, which a gear slot may ask for. */
export interface Half extends Named { block: string; categories: Record<string, string> }
interface Asked { gameId: string; places: PartyPlace[]; route: Route | 'all'; routes: RouteOption[]; me?: string; one: Half; two: Half }
/** What was done: resolves to words when it couldn't be, and `undo` puts it back exactly as it was. */
export interface Done { failed: Promise<string | null>; undo: () => Promise<string | null> }

const saidBy = (all: Promise<boolean | string | null>[]) => Promise.all(all).then((r) => r.find((x): x is string => typeof x === 'string') ?? null);

/** Which of the two is a unit of this party, and which an item it has a slot for. */
function asGear({ places, one, two }: Asked) {
  return places.flatMap((place) => [[one, two], [two, one]].flatMap(([unit, item]) => {
    const slots = unit.block === place.roster ? slotsFor(place, item.block, item) : [];
    return slots.length ? [{ place, unit, item, slots }] : [];
  }));
}

export function putTogether(o: Asked): Done {
  const { gameId, places, route, routes, me, one, two } = o;
  const byRoute = route !== 'all' && routes.length > 0 && places.some((p) => p.byRoute && p.uses.includes(one.block) && p.uses.includes(two.block));
  const link = linkOf(one, two, byRoute ? route : '');
  const gear = asGear(o).map((g) => ({ ...g, run: g.place.byRoute && route !== 'all' && routes.length ? route as string : '' }))
    .find((g) => partyIndex(gameId)?.byRoute[g.run]?.members.includes(g.unit.key));
  let kept: 'gear' | 'link' = 'link';
  const failed = (async () => {
    if (gear) {
      const r = await setGear({ gameId, me, ...gear, on: true });
      if (typeof r === 'string') return r;
      if (r) { kept = 'gear'; return null; }
    }
    return setLink(gameId, link, true);
  })();
  return { failed, undo: async () => {
    await failed;
    return kept === 'gear' && gear ? saidBy([setGear({ gameId, me, ...gear, on: false })]) : setLink(gameId, link, false);
  } };
}

export function takeApart(o: Asked): Done {
  const { gameId, route, routes, me, one, two } = o, pair = linkOf(one, two, '');
  const links: Link[] = [...linksNow(gameId).values()].filter((l) => l.a === pair.a && l.b === pair.b && inRun(l.run, route));
  const index = partyIndex(gameId);
  // Every slot it's planned in counts, whatever its tags say today: it has to be possible to take it out.
  const gear = [[one, two], [two, one]].flatMap(([unit, item]) => o.places.filter((p) => p.roster === unit.block).flatMap((place) => runsSeen(route, routes)
    .filter(([run]) => index?.byRoute[run]?.members.includes(unit.key) && index.byRoute[run].items[item.key]?.includes(unit.name))
    .map(([run]) => ({ place, unit, item, run, slots: place.slots.filter((s) => s.from === item.block) }))));
  const all = (on: boolean) => saidBy([...links.map((l) => setLink(gameId, l, on)), ...gear.map((g) => setGear({ gameId, me, ...g, on }))]);
  const failed = all(false);
  return { failed, undo: async () => { await failed; return all(true); } };
}
