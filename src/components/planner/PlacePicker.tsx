'use client';

import { useMemo, useState } from 'react';
import type { Entry } from '@/data/pages';
import { valueOf } from '@/lib/fields';
import { PickSheet, type Choice, type Group } from '@/components/app/PickSheet';
import type { BlockContext } from '@/components/app/blockParts';
import { useKin } from '@/components/classes/kin';
import { classesFor } from '@/lib/class-fit';
import { likely } from '@/lib/together';
import { onRoute } from '@/components/app/entries';
import type { Party } from './useParty';

// Filling an empty place on a member's card (docs/blocks/planner.md, "Cards"): the same sheet as "Use with…", with only what fits there.
// A class place has the ones that suit them first; a gear place has what the player owns first. It closes once the place is full.

export type Place = { band: string } | { slot: string };

export default function PlacePicker({ party, unit, place, ctx, onClose }: { party: Party; unit: Entry; place: Place; ctx: BlockContext; onClose: () => void }) {
  const { roster, rb, ladder, slots, ticks, put, withOf } = party;
  const kin = useKin(rb.id), [said, setSaid] = useState<string | null>(null);
  const band = 'band' in place ? place.band : undefined, spot = 'slot' in place ? slots.find((s) => s.slot.key === place.slot) : undefined;
  const { build } = withOf(unit), has = band ? [build.classes?.[band]?.id].filter((x): x is string => Boolean(x)) : spot ? build.gear?.[spot.slot.key] ?? [] : [];
  // The order is set as it opens and then holds, so nothing moves under a finger.
  const [start] = useState({ has, ticks });
  const groups = useMemo<Group[]>(() => {
    const now: Choice[] = [];
    if (band && ladder && roster.classes) {
      const { block, page } = roster.classes, all = ladder.inBand(band).filter((e) => ctx.spoilers || !e.spoiler || start.has.includes(e.id));
      const choice = (e: Entry, why?: string): Choice => ({ key: `${block.id}.${e.id}`, name: e.name, block: block.id, categories: e.categories, tint: page.tint, entry: e, from: block,
        note: [ladder.exam(e), why && `Raises ${why}`].filter(Boolean).join(' · ') || undefined });
      const suits = kin && unit.stats ? classesFor(unit.stats, rb.entries.map((e) => e.stats), kin.rows.filter((r) => r.band === band && all.some((e) => e.id === r.id)), kin.defs).slice(0, 3)
        .flatMap((f) => { const e = ladder.byId.get(f.row.id); return e && !start.has.includes(e.id) ? [choice(e, f.reason.map((d) => d.label).join(', '))] : []; }) : [];
      for (const e of all) if (start.has.includes(e.id)) now.push(choice(e));
      const rest = all.filter((e) => !start.has.includes(e.id) && !suits.some((s) => s.entry === e)).map((e) => choice(e));
      return [{ id: '', title: 'Together now', choices: now }, { id: 'suits', title: `Suits ${unit.name}`, choices: suits }, { id: 'all', title: `${suits.length ? 'Other' : 'Every'} ${band} class${suits.length ? 'es' : ''}`, choices: rest }];
    }
    if (!spot) return [];
    const { slot, src, where } = spot, rest: (Choice & { party: boolean; have: boolean; here: boolean })[] = [];
    for (const e of src.block.entries) {
      const key = `${src.block.id}.${e.id}`, c: Choice = { key, name: e.name, block: src.block.id, categories: e.categories, tint: src.page.tint, entry: e, from: src.block };
      if (start.has.includes(e.id)) { now.push(c); continue; }
      if (!party.fits(slot.key, key) || (e.spoiler && !ctx.spoilers)) continue;
      const have = start.ticks.has(`got:${key}`), here = !src.block.byRoute || onRoute(e, ctx.route), at = where ? valueOf(e, where).text?.split('\n')[0] : undefined;
      rest.push({ ...c, party: false, have, here, note: !here ? 'On another route' : have ? 'You have it' : at });
    }
    return [{ id: '', title: 'Together now', choices: now }, { id: slot.key, title: slot.label, choices: rest.sort(likely) }];
  }, [band, spot, ladder, roster.classes, ctx.spoilers, ctx.route, kin, unit, rb.entries, start, party]);
  const isOn = (c: Choice) => has.includes(c.entry!.id);
  const flip = (c: Choice) => {
    const on = !isOn(c);
    setSaid(null);
    void put(unit, c, on, spot?.slot.key).then((failed) => {
      if (failed) setSaid(failed);
      else if (on && (band || has.length + 1 >= party.countOf(spot!.slot.key))) onClose();
    });
  };
  const what = band ? `${band} class` : spot?.slot.label ?? '';
  return (
    <PickSheet title={`${what} for ${unit.name}`} label={`${what} for ${unit.name}`} groups={groups} isOn={isOn} onFlip={flip} said={said} status={has.length ? `${has.length} with ${unit.name}` : ''}
      none={band ? 'No classes in this tier on your route.' : 'Nothing fits here yet.'} onClose={onClose} />
  );
}
