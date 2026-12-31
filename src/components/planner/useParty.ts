'use client';

import { useCallback, useEffect, useMemo } from 'react';
import type { Block, Entry, Route } from '@/data/pages';
import { onRoute, useTicks } from '@/components/app/entries';
import { PARTY_EVENT, partyIndexKey } from '@/components/app/party-store';
import { linksNow, setLink, useLinks } from '@/components/app/play-store';
import { valueOf, shownFields } from '@/lib/fields';
import { fillBuild, lineFor, linksToDrop, outside, wholePlan, type Places } from '@/lib/plan-cards';
import { buildOf, partyIndexRoute, partySize, planKey, readPartyIndex, setClassStep, slotCount, slotsOf, stepAt, toggleGear, toggleStepDone, type Build, type Plan, type PlanSetup, type PlanSlot, type Roster, type StepAt } from '@/lib/planner';
import { hasTag } from '@/lib/tags';
import { linkOf, withWhom, type Named } from '@/lib/together';
import { usePlan, type PlanSources } from './usePlan';
import { ladderOf, type ClassLadder } from './sources';
import { tiesFor, wordsOf } from '@/lib/ties';
import { deadlineText } from '@/lib/deadline';
import type { Tie } from './TieChips';
import type { Thing } from './things';

// One Planner's party for the player's route, with each member's next step (docs/blocks/planner.md).
// Shared by the Party Page and the "Your party" card on the game's home. It also keeps a small index
// on the device (who's in the party, which items are planned for whom) so cards on other Pages can say
// "In your party" without loading the Planner.

/** Whether a slot's tag limit takes an item. */
const takes = (slot: PlanSlot, e: Entry) => !slot.tag?.values.length || slot.tag.values.some((v) => hasTag(e, slot.tag!.key, v));
/** What a Planner's plans can hold, whatever the route: its classes with their tiers, and each slot's items. */
export const planSources = (roster: Roster, setup: PlanSetup | undefined, ladder: ClassLadder | undefined): Omit<PlanSources, 'roster'> => ({
  everyone: roster.block.entries.filter((e) => !e.header),
  classes: ladder && roster.classes ? { entries: [...ladder.byId.values()], band: ladder.bandOf } : undefined,
  slots: slotsOf(setup).flatMap((slot) => { const src = roster.slots?.[slot.key]; return src ? [{ key: slot.key, entries: src.block.entries.filter((e) => !e.header), count: slotCount(slot), fits: (e: Entry) => takes(slot, e) }] : []; }),
});
const NOTHING: { build: Build; also: Named[] } = { build: {}, also: [] };

export function useParty(gameId: string, block: Block, roster: Roster, route: Route | 'all', href: string, spoilers = false) {
  const size = partySize(block.planSetup);
  const setup = block.planSetup;
  const rb = roster.block;
  // Every unit on this route (header cards aside).
  const onThisRoute = useMemo(() => rb.entries.filter((e) => !e.header && (!rb.byRoute || onRoute(e, route))), [rb, route]);
  const ladder = useMemo(() => ladderOf(roster.classes, route), [roster.classes, route]);
  // Each slot's items, and the field that says where to get one ("Where to get it").
  const slots = useMemo(() => slotsOf(setup).flatMap((slot) => {
    const src = roster.slots?.[slot.key];
    if (!src) return [];
    const where = shownFields(src.block).find((f) => /where|source|how to get/i.test(`${f.key} ${f.label}`) && f.kind !== 'tag' && f.kind !== 'picture');
    return [{ slot, src, where, byId: new Map(src.block.entries.map((e) => [e.id, e])) }];
  }), [setup, roster.slots]);
  const sources: PlanSources = useMemo(() => ({ roster: onThisRoute, ...planSources(roster, setup, ladder) }), [onThisRoute, roster, setup, ladder]);
  const saving = usePlan(gameId, block.id, sources, route, size);
  const { plan, ready, setPlan } = saving;
  const [ticks, toggle] = useTicks(gameId);
  const recruits = (rb.fields ?? []).some((f) => !f.off && /recruit/i.test(`${f.key} ${f.label}`));
  const byId = useMemo(() => new Map(onThisRoute.map((e) => [e.id, e])), [onThisRoute]);
  const members = useMemo(() => plan.party.map((id) => byId.get(id)).filter((e): e is Entry => Boolean(e)), [plan.party, byId]);
  const recruitKey = (e: Entry) => `recruited:${rb.id}.${e.id}`;

  // What each member is with: their plan, and what was put with them anywhere in the app ("Use with…"), each in its place (src/lib/plan-cards.ts).
  const links = useLinks(gameId);
  const places = useMemo<Places>(() => ({
    bandOf: (key) => { const [b, id] = key.split('.'), c = b === roster.classes?.block.id ? ladder?.byId.get(id) : undefined; return c && ladder?.bandOf(c); },
    slots: slots.map(({ slot, src, byId: items }) => ({ slot, count: slotCount(slot), fits: (key) => {
      const [b, id] = key.split('.'), e = b === src.block.id ? items.get(id) : undefined;
      return Boolean(e && !e.header && takes(slot, e));
    } })),
  }), [roster.classes, ladder, slots]);
  const filled = useMemo(() => {
    const ties = withWhom(links.values(), route);
    return new Map(members.map((e) => [e.id, fillBuild(buildOf(plan, e.id), ties.get(`${rb.id}.${e.id}`) ?? [], places)]));
  }, [links, route, members, plan, rb.id, places]);
  const withOf = (e: Entry) => filled.get(e.id) ?? NOTHING;
  /** The tiers there are to pick from: a spoiler's only when they're shown. */
  const bands = useMemo(() => (ladder ? ladder.bands.filter((b) => spoilers || !ladder.spoilerBands.has(b)) : []), [ladder, spoilers]);

  const stepOf = (e: Entry): StepAt => stepAt(e, {
    roster: rb, route, recruited: recruits ? ticks.has(recruitKey(e)) : undefined, setup, build: withOf(e).build, bands: ladder?.bands,
    classOf: (id) => { const c = ladder?.byId.get(id); return c ? { name: c.name, exam: ladder!.exam(c) } : undefined; },
    itemOf: (slot, id) => {
      const s = slots.find((x) => x.slot.key === slot);
      const item = s?.byId.get(id);
      if (!s || !item) return undefined;
      const v = s.where ? valueOf(item, s.where) : undefined;
      return { name: item.name, where: v?.text ?? '', got: ticks.has(`got:${s.src.block.id}.${id}`) };
    },
  });

  /** Whether something put together is there yet: an item they have, a unit who's theirs. A class says so only as a step. */
  const isThere = (key: string) => {
    const [b, id] = key.split('.'), unit = b === rb.id ? byId.get(id) : undefined;
    return unit ? stepOf(unit).kind !== 'recruit' : !slots.some((s) => s.src.block.id === b) || ticks.has(`got:${key}`);
  };
  const roomIn = (e: Entry) => places.slots.filter((s) => (withOf(e).build.gear?.[s.slot.key]?.length ?? 0) < s.count).map((s) => s.slot);
  const lineOf = (e: Entry) => lineFor(stepOf(e), withOf(e).build, bands, { slots: places.slots.length, room: roomIn(e).length > 0 });

  /** Whether something can go in a slot, and how many it holds. */
  const fits = (slot: string, key: string) => Boolean(places.slots.find((s) => s.slot.key === slot)?.fits(key));
  const countOf = (slot: string) => places.slots.find((s) => s.slot.key === slot)?.count ?? 0;
  /** What something put with a member is: its entry, its Block and its own card. */
  const thingOf = (key: string, name: string): Thing => {
    const [b, id] = key.split('.'), src = b === rb.id ? roster : b === roster.classes?.block.id ? roster.classes : slots.find((s) => s.src.block.id === b)?.src;
    const entry = src?.block.entries.find((e) => e.id === id);
    return { key, name: entry?.name ?? name, entry, block: src?.block, tint: src?.page.tint ?? 'slate', href: src && entry ? `/g/${gameId}/${src.page.id}?e=${key}` : undefined };
  };

  /** Puts a class or an item with a member, or takes it away: in its place in the plan, or, with none free, as a link like one made
   *  anywhere else. `into`: the slot whose place was tapped, for two slots that take the same things. Resolves to words when it
   *  couldn't be kept. */
  const put = useCallback(async (e: Entry, thing: Named, on: boolean, into?: string): Promise<string | null> => {
    const unit = { key: `${rb.id}.${e.id}`, name: e.name }, id = thing.key.slice(thing.key.indexOf('.') + 1), band = places.bandOf(thing.key), now = filled.get(e.id)?.build ?? {};
    const run = block.byRoute && route !== 'all' ? route : '';
    const drop = (key: string, how: Parameters<typeof linksToDrop>[2]) =>
      Promise.all(linksToDrop(linksNow(gameId).values(), linkOf(unit, { key, name: '' }, ''), how).map((l) => setLink(gameId, l, false)));
    if (!on) {
      let next: Plan = plan;
      if (band && buildOf(plan, e.id).classes?.[band]?.id === id) next = setClassStep(plan, e.id, band, null);
      for (const s of places.slots) if ((!into || s.slot.key === into) && s.fits(thing.key) && buildOf(plan, e.id).gear?.[s.slot.key]?.includes(id)) next = toggleGear(next, e.id, s.slot.key, id, s.count);
      setPlan(next);
      return (await drop(thing.key, { apart: route })).find(Boolean) ?? null;
    }
    if (band) {
      // One class a tier: the new one takes the old one's place, in this run.
      const old = now.classes?.[band]?.id;
      setPlan(setClassStep(plan, e.id, band, id));
      return old && old !== id ? (await drop(`${roster.classes!.block.id}.${old}`, { replacedIn: run })).find(Boolean) ?? null : null;
    }
    const slot = places.slots.find((s) => (!into || s.slot.key === into) && s.fits(thing.key) && (now.gear?.[s.slot.key]?.length ?? 0) < s.count);
    if (slot) { setPlan(toggleGear(plan, e.id, slot.slot.key, id, slot.count)); return null; }
    return setLink(gameId, linkOf(unit, thing, run), true);
  }, [rb.id, places, filled, gameId, route, plan, setPlan, roster.classes, block.byRoute]);
  /** Ticks a class as reached, or not. One that was put with them elsewhere is in the plan from then on. */
  const toggleStep = (e: Entry, band: string) => {
    const step = withOf(e).build.classes?.[band];
    if (step) setPlan(toggleStepDone(setClassStep(plan, e.id, band, step.id), e.id, band));
  };
  const others = useMemo(() => outside(links.values(), route, { roster: rb.id, party: plan.party,
    uses: [rb.id, ...(roster.classes ? [roster.classes.block.id] : []), ...slots.map((s) => s.src.block.id)] }), [links, route, rb.id, plan.party, roster.classes, slots]);
  /** Shared, the plan holds what the cards show: what was put with someone elsewhere goes in first. */
  const share = async (on: boolean) => {
    if (on) setPlan(wholePlan(plan, (id) => filled.get(id)?.build ?? {}));
    return saving.share(on);
  };

  // Keep the index for other Pages' marks up to date for this route.
  useEffect(() => {
    if (!ready) return;
    try {
      const prev = readPartyIndex(JSON.parse(localStorage.getItem(partyIndexKey(gameId, saving.of)) ?? 'null'));
      const here = partyIndexRoute(plan, rb.id, (id) => byId.get(id)?.name, (slot) => roster.slots?.[slot]?.block.id, (slot, id) => slots.find((s) => s.slot.key === slot)?.byId.get(id)?.name,
        (id) => { const c = ladder?.byId.get(id); return c && { key: `${roster.classes!.block.id}.${id}`, name: c.name }; });
      const next = { href, byRoute: { ...(prev?.byRoute ?? {}), [planKey(route)]: here } };
      const text = JSON.stringify(next);
      if (localStorage.getItem(partyIndexKey(gameId, saving.of)) === text) return;
      localStorage.setItem(partyIndexKey(gameId, saving.of), text);
      window.dispatchEvent(new Event(PARTY_EVENT));
    } catch { /* storage unavailable */ }
  }, [ready, saving.of, plan, rb.id, byId, roster.slots, roster.classes, ladder, slots, gameId, route, href]);

  // What each unit's plan hangs on that's ticked elsewhere (src/lib/ties.ts): the route's last chances and the game's
  // items, by name both ways. Spoilers stay out unless the player shows them.
  const candidates = useMemo<Tie[]>(() => {
    const on = (e: Entry, byRoute?: boolean) => !e.header && (!byRoute || onRoute(e, route)) && (spoilers || !e.spoiler);
    return [
      ...(roster.deadlines ?? []).flatMap(({ block: b, page: p }) => b.entries.filter((e) => on(e, b.byRoute)).map((e) => ({
        kind: 'deadline' as const, key: `${b.id}.${e.id}`, name: e.name, text: wordsOf(e), href: `/g/${gameId}/${p.id}?e=${b.id}.${e.id}`,
        due: deadlineText(e, route)?.split('\n')[0] }))),
      ...(roster.items ?? []).flatMap(({ block: b, page: p }) => b.entries.filter((e) => on(e, b.byRoute)).map((e) => ({
        kind: 'item' as const, key: `got:${b.id}.${e.id}`, name: e.name, text: wordsOf(e), href: `/g/${gameId}/${p.id}?e=${b.id}.${e.id}` }))),
    ];
  }, [roster.deadlines, roster.items, route, spoilers, gameId]);
  /** A unit's recruiting ties: what their route's line and their own words name, or what names them. */
  const tiesOf = (e: Entry) => {
    const line = route !== 'all' ? (e.perRoute?.[route as Route] ?? []).map((s) => s.text).join(' ') : '';
    return tiesFor(e.name, `${line}\n${e.description ?? ''}`, candidates) as Tie[];
  };
  /** A class's unlock ties: only what its own words name (a class is rarely named by a last chance). */
  const classTiesOf = (c: Entry) => tiesFor(c.name, wordsOf(c), candidates, { reverse: false }) as Tie[];

  return { ...saving, share, size, setup, rb, roster, rosterTint: roster.page.tint, onThisRoute, ladder, bands, slots, ticks, toggle, recruits, recruitKey, byId, members, stepOf, lineOf, withOf, roomIn, fits, countOf, thingOf, isThere, put, toggleStep, others, tiesOf, classTiesOf };
}
export type Party = ReturnType<typeof useParty>;
