'use client';

import { useRef, useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import type { Entry } from '@/data/pages';
import { Piece } from '@/components/Piece';
import { entryMark } from '@/components/app/find-entry';
import { cutOf, holdMark, MarkPiece, usePlay } from '@/components/app/MyPlay';
import { EntryLink } from '@/components/app/Peek';
import { bandShown, bandToPick, type Line } from '@/lib/plan-cards';
import type { Named } from '@/lib/together';
import type { Place } from './PlacePicker';
import { Empty, Gem, ThingPiece } from './things';
import { TieChips } from './TieChips';
import type { Party } from './useParty';

// The party, drawn from what the player put together (docs/blocks/planner.md, "Cards"; Build 78b, Matt's picks 1B, 2A and 3B): a card for
// each member with their next step, their class and their gear, a table of the same in gems only, and, folded under them, what was put
// together without anyone in the party.

export interface Opens { unit: (e: Entry) => void; steps: (e: Entry) => void; place: (e: Entry, at: Place) => void }

/** What a member has in each of their places, and which are empty. */
function placesOf(party: Party, e: Entry) {
  const { ladder, bands, roster, slots, ticks, thingOf } = party, { build, also } = party.withOf(e);
  const band = ladder && bandShown(build, ladder.bands), step = band ? build.classes![band] : undefined;
  return {
    cls: step && roster.classes ? { thing: thingOf(`${roster.classes.block.id}.${step.id}`, ladder!.byId.get(step.id)?.name ?? ''), done: Boolean(step.done), band: band! } : undefined,
    pickBand: bandToPick(build, bands),
    gear: slots.flatMap(({ slot, src }) => (build.gear?.[slot.key] ?? []).map((id) => {
      const key = `${src.block.id}.${id}`;
      return { thing: thingOf(key, id), got: ticks.has(`got:${key}`) };
    })),
    room: party.roomIn(e),
    also,
  };
}

/** The tick on a line, at once and for a moment after, so the snap is seen before the next step takes its place. */
const HELD_MS = 700;

/** A member's one line: what to do next, with its tick, or a pale gem where there's something to pick. */
function NextStep({ party, unit, hot, opens }: { party: Party; unit: Entry; hot: boolean; opens: Opens }) {
  const [held, setHeld] = useState<Line | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const line = held ?? party.lineOf(unit), color = `var(--${party.rosterTint})`;
  if (!line) return null;
  const tick = () => {
    if (held) return;
    setHeld(line);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHeld(null), HELD_MS);
    if (line.kind === 'recruit') party.toggle(party.recruitKey(unit));
    if (line.kind === 'class') party.toggleStep(unit, line.band!);
    if (line.kind === 'gear') { const src = party.slots.find((s) => s.slot.key === line.slot)?.src; if (src) party.toggle(`got:${src.block.id}.${line.id}`); }
  };
  const pick = () => {
    const band = line.band ?? party.bands[0], slot = party.roomIn(unit)[0];
    if (band) opens.place(unit, { band }); else if (slot) opens.place(unit, { slot: slot.key });
  };
  const words = <span className="min-w-0 leading-tight"><b className="block text-sm">{line.title}</b>{line.note && <span className="line-clamp-2 text-xs text-muted">{line.note}</span>}</span>;
  // What it hangs on that's ticked somewhere else, for the one thing to do next.
  const ties = hot && !held ? (line.kind === 'recruit' ? party.tiesOf(unit) : []) : [];
  return (
    <div data-next-line data-hot={hot || undefined} className={'mt-1.5 rounded-xl ' + (hot ? 'bg-signal/20 p-1.5 ring-1 ring-signal' : '')}>
      {hot && <span className="sr-only">Next up: </span>}
      {line.tick ? (
        <button type="button" role="checkbox" aria-checked={Boolean(held)} aria-label={`Done: ${line.title}, ${unit.name}`} onClick={tick} className="tap relative flex w-full items-start gap-2 text-left">
          <Piece size={22} color={color} outline={!held} snap={Boolean(held)}>{held ? <Check size={10} strokeWidth={3} aria-hidden="true" /> : ''}</Piece>{words}
        </button>
      ) : line.kind === 'done' ? <p className="flex items-start gap-2 text-sm text-muted"><Check size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{line.title}</p> : (
        <button type="button" onClick={pick} aria-label={`${line.title}${line.note ? ` (${line.note})` : ''} for ${unit.name}`} className="tap relative flex w-full items-start gap-2 text-left">
          <Piece size={22} color="var(--pale)" cut="pale"><Plus size={9} strokeWidth={3} aria-hidden="true" /></Piece>{words}
        </button>
      )}
      {ties.length > 0 && <TieChips ties={ties} ticks={party.ticks} toggle={party.toggle} color={color} label={`${unit.name} needs`} />}
    </div>
  );
}

/** A unit's icon and name: a tap opens their card, a hold is their My play. */
function Who({ party, unit, size, small, onOpen, children }: { party: Party; unit: Entry; size: number; small?: boolean; onOpen: () => void; children?: React.ReactNode }) {
  const marks = usePlay()?.of(party.rb, unit), toGet = party.stepOf(unit).kind === 'recruit';
  return (
    <div className="flex min-w-0 items-start gap-2.5" {...entryMark(party.rb.id, unit.id)} {...holdMark(marks)}>
      <button type="button" onClick={onOpen} aria-label={`Open ${unit.name}${toGet ? ', still to recruit' : ''}`} className="relative shrink-0 rounded-xl">
        <ThingPiece entry={unit} block={party.rb} name={unit.name} color={`var(--${party.rosterTint})`} outline={toGet} size={size} cut={cutOf(marks)} />
        {marks?.have && <span className="absolute -bottom-0.5 -right-1"><MarkPiece kind="have" size={small ? 13 : 16} label="You have them" /></span>}
      </button>
      <div className="min-w-0 flex-1 self-center">
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={onOpen} className={'block max-w-full text-left font-bold leading-tight ' + (small ? 'line-clamp-2 text-sm' : 'truncate')}>{unit.name}</button>
        {children}
      </div>
    </div>
  );
}

function AlsoWith({ party, also }: { party: Party; also: Named[] }) {
  if (!also.length) return null;
  return (
    <p data-also-with className="mt-2 text-xs text-muted">Also with{' '}
      {also.map((t, i) => {
        const x = party.thingOf(t.key, t.name);
        return <span key={t.key}>{i > 0 && ', '}{x.href ? <EntryLink href={x.href} className="font-bold text-ink underline decoration-line underline-offset-2 hover:decoration-ink">{x.name}</EntryLink> : x.name}</span>;
      })}
    </p>
  );
}

const SCROLL = { scrollMarginTop: 'calc(var(--header-h) + var(--tabs-h) + 0.75rem)' };

export function MemberCards({ party, hot, opens, children }: { party: Party; hot?: string; opens: Opens; children?: React.ReactNode }) {
  return (
    <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-2 xl:grid-cols-3">
      {party.members.map((e) => {
        const p = placesOf(party, e);
        return (
          <li key={e.id} id={`member-${e.id}`} data-member-card style={SCROLL} className="rounded-2xl bg-card-2 p-2.5 ring-1 ring-line">
            <Who party={party} unit={e} size={48} onOpen={() => opens.unit(e)}><NextStep party={party} unit={e} hot={hot === e.id} opens={opens} /></Who>
            <div className="mt-1.5 flex flex-wrap items-start gap-y-1">
              {p.cls ? <Gem thing={p.cls.thing} outline={!p.cls.done} size={38} named label={`${e.name}’s classes: ${p.cls.thing.name}, ${p.cls.done ? 'reached' : 'planned'}`} onPress={() => opens.steps(e)} />
                : p.pickBand && <Empty name="Class" size={38} named label={`Pick a class for ${e.name}`} onPress={() => opens.place(e, { band: p.pickBand! })} />}
              {(p.cls || p.pickBand) && party.slots.length > 0 && <span aria-hidden="true" className="mx-1.5 my-2 w-px self-stretch bg-line" />}
              {p.gear.map((g) => <Gem key={g.thing.key} thing={g.thing} outline={!g.got} size={38} named label={`${g.thing.name}, ${g.got ? 'you have it' : 'still to get'}`} />)}
              {p.room.map((s) => <Empty key={s.key} name={s.label} size={38} named label={`Add to ${s.label} for ${e.name}`} onPress={() => opens.place(e, { slot: s.key })} />)}
            </div>
            <AlsoWith party={party} also={p.also} />
          </li>
        );
      })}
      {children}
    </ul>
  );
}

/** The same party in gems only: short rows, so gaps show. Names are read out, and a tap opens each. */
export function MemberTable({ party, hot, opens }: { party: Party; hot?: string; opens: Opens }) {
  const { ladder, slots } = party, rows = party.members.map((e) => ({ e, p: placesOf(party, e) }));
  const also = rows.some((r) => r.p.also.length);
  const head = 'px-1.5 pb-1 text-left text-xs font-bold text-muted';
  return (
    <table data-party-table className="mt-3 w-full border-collapse text-sm">
      <thead><tr>
        <th scope="col" className={head}>Unit</th>
        {ladder && <th scope="col" className={head}>Class</th>}
        {slots.length > 0 && <th scope="col" className={head}>{slots.length === 1 ? slots[0].slot.label : 'Gear'}</th>}
        {also && <th scope="col" className={head}>Also with</th>}
      </tr></thead>
      <tbody>
        {rows.map(({ e, p }) => (
          <tr key={e.id} id={`member-${e.id}`} style={SCROLL} data-hot={hot === e.id || undefined} className={'border-t border-line align-middle ' + (hot === e.id ? 'bg-signal/20' : '')}>
            <th scope="row" className="py-1.5 pr-1.5 text-left font-normal"><Who party={party} unit={e} size={34} small onOpen={() => opens.unit(e)}>{hot === e.id && <span className="sr-only">Next up</span>}</Who></th>
            {ladder && <td className="px-0.5 py-1.5">
              {p.cls ? <Gem thing={p.cls.thing} outline={!p.cls.done} size={34} label={`${e.name}’s classes: ${p.cls.thing.name}, ${p.cls.done ? 'reached' : 'planned'}`} onPress={() => opens.steps(e)} />
                : p.pickBand && <Empty name="Class" size={34} label={`Pick a class for ${e.name}`} onPress={() => opens.place(e, { band: p.pickBand! })} />}
            </td>}
            {slots.length > 0 && <td className="px-0.5 py-1.5"><span className="flex flex-wrap items-center">
              {p.gear.map((g) => <Gem key={g.thing.key} thing={g.thing} outline={!g.got} size={34} label={`${g.thing.name}, ${g.got ? 'you have it' : 'still to get'}`} />)}
              {p.room.map((s) => <Empty key={s.key} name={s.label} size={34} label={`Add to ${s.label} for ${e.name}`} onPress={() => opens.place(e, { slot: s.key })} />)}
            </span></td>}
            {also && <td className="px-0.5 py-1.5"><span className="flex flex-wrap items-center">{p.also.map((t) => <Gem key={t.key} thing={party.thingOf(t.key, t.name)} outline={!party.isThere(t.key)} size={34} label={party.thingOf(t.key, t.name).name} />)}</span></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What was put together without anyone in the party: two short lines under it, folded until asked for. */
export function Outside({ party }: { party: Party }) {
  const { units, pairs } = party.others;
  return (
    <>
      {units.length > 0 && (
        <Fold title="Not in your party" n={units.length} says={units.map((u) => u.unit.name).join(', ')}>
          <ul className="grid gap-1.5 md:grid-cols-2">{units.map((u) => <Together key={u.unit.key} party={party} things={[u.unit, ...u.with]} />)}</ul>
        </Fold>
      )}
      {pairs.length > 0 && (
        <Fold title="Pairs" n={pairs.length} says={pairs.map((p) => p.map((x) => x.name).join(' and ')).join(', ')}>
          <ul className="grid gap-1.5 md:grid-cols-2">{pairs.map((p) => <Together key={`${p[0].key}|${p[1].key}`} party={party} things={p} />)}</ul>
        </Fold>
      )}
    </>
  );
}
const Together = ({ party, things }: { party: Party; things: Named[] }) => (
  <li className="flex flex-wrap items-start rounded-xl bg-card-2 p-1.5 ring-1 ring-line">
    {things.map((t) => { const x = party.thingOf(t.key, t.name); return <Gem key={t.key} thing={x} outline={!party.isThere(t.key)} size={38} named label={`Open ${x.name}`} />; })}
  </li>
);
function Fold({ title, n, says, children }: { title: string; n: number; says: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label={title} className="mt-2 rounded-2xl ring-1 ring-line">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left">
        <span className="min-w-0 flex-1 leading-tight"><b className="block text-sm">{title} <span className="font-normal text-muted">· {n}</span></b><span className="block truncate text-xs text-muted">{says}</span></span>
        <ChevronDown size={18} className={'shrink-0 text-muted ' + (open ? 'rotate-180' : '')} aria-hidden="true" />
      </button>
      {open && <div className="px-2 pb-2">{children}</div>}
    </section>
  );
}
