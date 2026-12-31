'use client';

import { Fragment } from 'react';
import { Clock, MapPin, Users } from 'lucide-react';
import type { Block, EntryContent, FieldDef, Route } from '@/data/pages';
import { linkItems, valueOf } from '@/lib/fields';
import { startsOver } from '@/lib/starts-over';
import { rowNamed } from '@/lib/entry-links';
import { wordColor } from '@/lib/skins';
import { RichText } from './TextLinks';
import { EntryLink } from './Peek';
import { useBlockLinks } from './EntryLinks';
import { FieldPicture, PictureOf } from './Pictures';
import { FieldSpot } from './FieldSpot';
import { GhostBody, GhostMark } from './Ghost';
import { fieldPart } from '@/lib/changes';
import { cardIdOf } from '@/components/videos/Videos';
import { tintFor } from './entries';

// The fields a Builder adds to a Checklist or Timeline in Set up (docs/blocks/checklist.md, timeline.md), as
// players see them: small chips on a Checklist row, short lines on a Timeline card. Used by the app and by
// Set up's preview, so the preview is exactly the app.

/** A field's value for the player's route: their route's own, else the shared one. */
export function fieldText(entry: EntryContent, f: FieldDef, route: Route | 'all' = 'all') {
  const v = valueOf(entry, f);
  return (route !== 'all' ? v.byRoute.find(([r]) => r === route)?.[1] : undefined) ?? v.text ?? '';
}

/** Lines joined into one, for a chip or a short line ("Lantern · Mine key"). */
const oneLine = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean).join(' · ');

/** How many of what links here are left ("1 of 2 to meet"), on a Checklist's row. */
export const LeftChip = ({ text }: { text: string }) => (
  <span data-left className="mt-1 flex w-fit items-center gap-1 rounded-full bg-card px-2 py-0.5 text-xs font-bold ring-1 ring-line"><Users size={12} className="shrink-0 text-muted" aria-hidden="true" /> {text}</span>
);

/** A links field on a row: each name opens the entry it points at, exactly as on the opened card. Looking for names in the
 *  text (RichText) left out a part called the same as its own row ("Tall grass"), and could open the wrong Block's. */
function LinkedNames({ entry, f, route, text }: { entry: EntryContent; f: FieldDef; route?: Route | 'all'; text: string }) {
  const target = useBlockLinks().targets[f.to ?? ''];
  if (!target) return <RichText text={text} skip={entry.name} />;
  return linkItems(fieldText(entry, f, route)).map((i, n) => {
    const row = rowNamed(target, i.name);
    return (
      <Fragment key={n}>
        {n > 0 && ' · '}
        {row ? <EntryLink href={row.href} className="font-bold text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink">{i.name}</EntryLink> : i.name}
        {i.note && (/^× \d/.test(i.note) ? ` ×${i.note.slice(2)}` : `: ${i.note}`)}
      </Fragment>
    );
  });
}

/** A Checklist row's chips: a place with a pin, a time with a clock, a tag as a pill, anything else "Name: value". */
export function FieldChips({ entry, fields, route, tint }: { entry: EntryContent; fields: FieldDef[]; route?: Route | 'all'; tint: string }) {
  const shown = fields.map((f) => ({ f, text: oneLine(fieldText(entry, f, route)) })).filter((x) => x.text);
  if (!shown.length) return null;
  return (
    <>
      {shown.map(({ f, text }) => <FieldSpot key={f.key} k={fieldPart(f)} inline>{f.kind === 'tag' ? (
        <span className={'mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-bold ' + tintFor(text)}>{text}</span>
      ) : (
        <span className="mt-1 inline-flex max-w-full items-start gap-1 rounded-lg bg-card px-2 py-0.5 text-sm ring-1 ring-line">
          {f.kind === 'place' ? <MapPin size={13} className="mt-1 shrink-0" style={{ color: wordColor(tint) }} aria-label={f.label} />
            : f.kind === 'when' ? <Clock size={13} className="mt-1 shrink-0" style={{ color: wordColor(tint) }} aria-label={f.label} />
            : <span className="shrink-0 font-bold">{f.label}:</span>}
          <span className="min-w-0">{f.kind === 'links' ? <LinkedNames entry={entry} f={f} route={route} text={text} /> : <RichText text={text} skip={entry.name} />}</span>
        </span>
      )}</FieldSpot>)}
    </>
  );
}

/** A Timeline card's lines: each field's name and value, between the title and the description. */
export function FieldLines({ entry, fields, route }: { entry: EntryContent; fields: FieldDef[]; route?: Route | 'all' }) {
  const shown = fields.filter((f) => f.kind !== 'picture').map((f) => ({ f, text: oneLine(fieldText(entry, f, route)) })).filter((x) => x.text);
  if (!shown.length) return null;
  return (
    <dl className="mt-2 grid gap-1 text-sm">
      {shown.map(({ f, text }) => (
        <FieldSpot key={f.key} k={fieldPart(f)}>
        <div className="flex gap-3">
          <dt className="w-24 shrink-0 font-bold text-muted">{f.label}</dt>
          <dd className="min-w-0">{f.spoiler ? <Hidden text={text} /> : <RichText text={text} />}</dd>
        </div>
        </FieldSpot>
      ))}
    </dl>
  );
}

/** A Timeline card's Picture fields, each under its name, after the card's words. */
export function FieldPictures({ entry, fields, route, title }: { entry: EntryContent; fields: FieldDef[]; route?: Route | 'all'; title: string }) {
  const shown = fields.filter((f) => f.kind === 'picture').map((f) => ({ f, text: fieldText(entry, f, route) })).filter((x) => x.text);
  if (!shown.length) return null;
  return (
    <PictureOf.Provider value={{ card: cardIdOf(entry) ?? null, where: `${entry.name}, in ${title}` }}>
      {shown.map(({ f, text }) => {
        const picture = <FieldPicture f={f} text={text} name={entry.name} />;
        return (
          <GhostMark key={f.key} k={fieldPart(f)}>
            <div className="mt-3 text-sm">
              <h4 className="font-bold text-muted">{f.label}</h4>
              <GhostBody whole>{f.spoiler ? <details className="group"><summary className="cursor-pointer list-none text-xs font-bold group-open:hidden"><span className="rounded bg-ink/80 px-2 text-paper">Spoiler: tap to show</span></summary>{picture}</details> : picture}</GhostBody>
            </div>
          </GhostMark>
        );
      })}
    </PictureOf.Provider>
  );
}

/** A spoiler field: covered until tapped. */
function Hidden({ text }: { text: string }) {
  return (
    <details className="group inline">
      <summary className="cursor-pointer list-none rounded bg-ink/80 px-2 text-xs font-bold text-paper group-open:hidden">Spoiler: tap to show</summary>
      <RichText text={text} />
    </details>
  );
}

/** A Checklist's groups when nothing in it has a deadline: by its group field, in the field's own order. */
export function groupsBy<E extends EntryContent>(entries: E[], f: FieldDef): { name: string; items: E[] }[] {
  const map = new Map<string, E[]>();
  for (const e of entries) {
    const name = oneLine(fieldText(e, f)) || 'Somewhere else';
    map.set(name, [...(map.get(name) ?? []), e]);
  }
  const order = (f.choices ?? []).map((c) => c.name);
  const rank = (n: string) => (order.includes(n) ? order.indexOf(n) : n === 'Somewhere else' ? Infinity : order.length);
  return [...map.entries()].map(([name, items]) => ({ name, items }))
    .sort((a, b) => rank(a.name) - rank(b.name) || (rank(a.name) === order.length ? a.name.localeCompare(b.name, undefined, { numeric: true }) : 0));
}

/** Whether any entry in a Checklist has a deadline (then it's in deadline order, not grouped). */
/** One that starts over never has any. */
export const hasDeadlines = (block: Pick<Block, 'entries' | 'type' | 'fields'>, key: string) =>
  !startsOver(block) && block.entries.some((e) => e.sections.some((s) => s.label === key && s.text.trim()) || Object.values(e.perRoute ?? {}).some((ss) => ss?.some((s) => s.label === key && s.text.trim())));
