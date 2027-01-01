'use client';

import { Fragment, createContext, useContext, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Clock, EyeOff, MapPin, Pencil, TriangleAlert, X } from 'lucide-react';
import type { Block, Entry, EntryContent, FieldDef, Route, StatDef } from '@/data/pages';
import { EntryPiece } from '@/components/EntryPiece';
import { PictureNote } from '@/components/concern/PictureNote';
import { SourceLines, SymbolList } from '@/components/GameSymbol';
import { wordColor } from '@/lib/skins';
import { BlockIcon } from '@/components/Icon';
import { RichText } from './TextLinks';
import { initials } from './entries';
import type { RouteOption } from './EntryPanel';
import { symbolFor } from './symbols';
import { classShape, pathAround } from '@/lib/classes';
import { backOf, bothOf, linesOf, mirrored, otherSides, pointsAway, rowNamed } from '@/lib/entry-links';
import { AwaySection, LinkChip, LinkRow, TagMates, TagShows, useMates, useAway, useBlockLinks, useTagged } from './EntryLinks';
import { GoesWith } from './GoesWith';
import { EntryLink } from './Peek';
import { STATS, TIER, amountText, besideText, toggleOptions, chartDefs, linkItems, listItems, shownFields, showsTier, spotOf, valueOf, hasValue, type FieldValue } from '@/lib/fields';
import { byStat, heatFill, placeText, rangeOf, statFacts, statAbbr } from '@/lib/stats';
import { StatTable, statSort } from './StatTable';
import { Videos, cardIdOf } from '@/components/videos/Videos';
import { WikiLink } from '@/components/wiki/WikiLink';
import { CommunityTier } from '@/components/tiers/CommunityTier';
import { CardIcon, PlayLine } from './MyPlay';
import { ClassFit } from '@/components/classes/ClassFit';
import { KeptMiss, useRouteKept } from '@/components/Kept';
import { groupOrder } from '@/lib/items';
import { Tip } from '@/components/Tip';
import { Overlay } from '@/components/Overlay';
import { fieldPart } from '@/lib/changes';
import { FieldPicture, PictureOf } from './Pictures';
import { FieldSpot } from './FieldSpot';
import { GhostBody, GhostMark, StatDiff, useGhostStat, useGhostWords } from './Ghost';
import { tagValues, tagsOf } from '@/lib/tags';

/**
 * Set by the Characters and Items Blocks: tapping a tag on a card (a group, a class, Playable or NPC, a trend)
 * shows everyone, or everything, else with it. Left unset (previews, share cards), tags are plain pills.
 */
export const TagPick = createContext<((key: string, value: string) => void) | null>(null);

type CardBlock = Pick<Block, 'title' | 'icon'> & Partial<Pick<Block, 'id' | 'type' | 'fields' | 'stats' | 'symbols' | 'filters' | 'entries'>>;

/**
 * A character's profile, laid out by its Block's fields: the portrait, the name with
 * anything set beside it, tags, where and when they turn up, the stats chart, then the
 * rest in the builders' order. Empty fields don't show. Used by the Characters Block,
 * its details panel, the Workshop's previews and the builders' "John Doe" sample.
 * Items use it too, as an item's full view: amounts on "Made from", and "Used to make" and
 * "Upgrades from" worked out from the other items. Classes too: a class's "Next steps" and "Steps
 * before" follow its exam, worked out from the other classes' exams (src/lib/classes.ts), and its
 * growth modifiers carry a + or −. (Named for Characters, which came first.)
 */
export function CharacterCard({ entry, block, route, routes, color = 'var(--ink)', spoilers = false, sample = false, size = 152, onGo, fixHref, has }: {
  entry: EntryContent; block: CardBlock; route: Route | 'all'; routes: RouteOption[];
  color?: string;
  /** Show spoiler fields without a tap (the player turned spoilers on). */
  spoilers?: boolean;
  /** The builders' made-up sample: gray portrait, marked as a sample. */
  sample?: boolean;
  /** The portrait's width in pixels. */
  size?: number;
  /** Open another character named in Relationships. */
  onGo?: (e: Entry) => void;
  /** In the app, each part gets a pencil that opens a fix for just that part. */
  fixHref?: (field: string) => string;
  /** Whether the player has ticked an entry here (Recruited, Got it): they come first in "Goes well with". */
  has?: (e: Entry) => boolean;
}) {
  const fields = shownFields(block).filter((f) => hasValue(entry, f));
  const at = (spot: ReturnType<typeof spotOf>) => fields.filter((f) => spotOf(f) === spot);
  const routeName = (r: Route) => routes.find((o) => o.key === r)?.label ?? r;
  // The player's route first, if this field differs by route.
  const short = (v: FieldValue) => (route !== 'all' ? v.byRoute.find(([r]) => r === route)?.[1] : undefined) ?? v.text ?? v.byRoute[0]?.[1] ?? '';
  const symbol = symbolFor(entry, block);
  const portrait = sample ? '#b8bcc8' : color;
  // Charts: the first with a web shows it beside the portrait; the numbers sit lower down.
  const withNumbers = (c: FieldDef) => chartDefs(block, c).filter((d) => typeof entry.stats?.[d.key] === 'number');
  const web = at('chart').find((c) => !c.noWeb && withNumbers(c).length >= 3);
  const [heat, setHeat] = useState<{ chart: FieldDef; sort: string } | null>(null);
  const among = [...(block.entries ?? []).filter((e) => e.name !== entry.name), { ...entry, id: '' } as Entry];
  // The first real tag (not Playable or a yes) carries the Page color.
  const firstTag = at('tags').find((t) => t.kind === 'tag');
  const pickTag = useContext(TagPick);
  const all = block.type === 'items' ? 'everything' : 'everyone';
  const card = sample ? null : cardIdOf(entry) ?? null;
  const of = useMemo(() => ({ card, where: `${entry.name}, in ${block.title}` }), [card, entry.name, block.title]);
  // A tag that shows another Block's entries (Set up's "Tapping one also shows"): a tap opens them under the tags.
  const tagged = useTagged(block.id);
  // On a card opened on top there's no list behind it to narrow, so the others with a tag show under it (`mates`).
  const mates = useMates(entry.name);
  const [openTag, setOpenTag] = useState<{ on: string; key: string; value: string; mates?: boolean } | null>(null);
  const opened = openTag?.on === entry.name && (openTag.mates ? mates : tagged)(openTag.key, openTag.value).length ? openTag : null;
  const tap = (f: FieldDef, x: string): TagTap | undefined => {
    if (f.kind === 'tag' && x && tagged(f.key, x).length) {
      const on = opened?.key === f.key && opened.value === x;
      return { onPick: () => setOpenTag(on ? null : { on: entry.name, key: f.key, value: x }), open: on };
    }
    if (pickTag && x) return { onPick: () => pickTag(f.key, x), all };
    if (!x || !mates(f.key, x).length) return undefined;
    const on = opened?.key === f.key && opened.value === x;
    return { onPick: () => setOpenTag(on ? null : { on: entry.name, key: f.key, value: x, mates: true }), open: on, all, mates: true };
  };
  const chartColor = sample ? '#9aa0ad' : color;
  const webSize = Math.round(Math.max(size * 0.92, 96));
  const others = block.entries ?? [];
  const klass = block.type === 'classes';
  const shape = klass ? classShape({ fields: block.fields, filters: block.filters, type: block.type, entries: others }) : {};
  // The other side of every links field here that has one (docs/blocks/entry-links.md): an item's "Used
  // to make" and "Upgrades from", from every other item, under the field it comes from.
  type Derived = { key: string; label: string; text: string };
  const linkFields = shownFields(block).filter((f) => f.kind === 'links' && !pointsAway(f, block.id));
  const derived: Record<string, Derived[]> = Object.fromEntries(otherSides(entry.name, others, linkFields, block.id, [shape.leads])
    .map((s) => [s.key, [{ key: `@side:${s.key}`, label: s.label, text: linesOf(s.items) }]]));
  // Both ways under one name (Relationships): whoever lists this entry shows in its own list too.
  const mirror: Record<string, string> = Object.fromEntries(linkFields.filter((f) => bothOf(f, block.id))
    .map((f) => [f.key, linesOf(mirrored(entry.name, valueOf(entry, f).text ?? '', others, f.key))]).filter(([, t]) => t));
  // Other sides from link fields in other Blocks (an item's "Where to get it" on a place): where this Block's
  // Set up put them (after one of its fields, at the top, or off), else after the card's own fields.
  const { targets } = useBlockLinks();
  const fromAway = useAway(block, entry.name, route, sample);
  const awaySection = (x: (typeof fromAway)[number]) => <AwaySection key={x.inc.key} away={x} className="text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(color) }} />;
  // Classes (src/lib/classes.ts): what this class leads to and comes from, at its "Leads to" spot (else
  // after its skill ranks). Leads to keeps what builders typed, notes and all, then adds the classes the
  // skill ranks point to; a name that matches no class stays plain text. Comes from (Leads to's other
  // side) is worked out from both.
  if (klass && !entry.header && (shape.leads || shape.ranks)) {
    const me = { ...entry, id: '' } as Entry;
    const { next, before } = pathAround(me, [...others.filter((e) => e.name.trim().toLowerCase() !== entry.name.trim().toLowerCase()), me], shape);
    const typed = shape.leads ? listItems(valueOf(entry, { key: shape.leads, label: '', kind: 'links' }).text ?? '') : [];
    const said = new Set(typed.map((i) => i.name.toLowerCase()));
    const leadsText = [...typed.map((i) => (i.note ? `${i.name}: ${i.note}` : i.name)), ...next.filter((e) => !said.has(e.name.toLowerCase())).map((e) => e.name)].join('\n');
    const leadsField = shownFields(block).find((f) => f.key === shape.leads);
    const leadsLabel = leadsField?.label ?? 'Leads to';
    const fromLabel = (leadsField && backOf(leadsField, block.id)) ?? 'Comes from';
    derived[shape.leads ?? shape.ranks!] = ([[leadsLabel, leadsText], [fromLabel, before.map((e) => e.name).join('\n')]] as const)
      .filter(([, text]) => text).map(([label, text]) => ({ key: `@path:${label}`, label, text }));
  }

  return (
    <PictureOf.Provider value={of}>
    <article className="relative min-w-0">
      {sample && <span className="absolute right-0 top-0 rounded-full bg-card-2 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">Sample</span>}
      <div className="relative flex w-fit">
        <GhostMark k="icon" inline><CardIcon block={block as Block} entry={entry} live={Boolean(onGo && !sample && block.id)}>{(cut) => <EntryPiece size={size} cut={cut} color={portrait} image={entry.icon} frame={entry.iconFrame}>
          {entry.icon ? null : symbol ? <BlockIcon name={symbol} size={Math.round(size * 0.2)} strokeWidth={2.4} /> : initials(entry.name) || <BlockIcon name={block.icon} size={Math.round(size * 0.2)} />}
        </EntryPiece>}</CardIcon></GhostMark>
        {/* The community tier: a big letter on the portrait's corner, when Set up has it on. The sample shows a
            made-up "A" so builders see what the switch does; other previews have no real card, so nothing. */}
        {showsTier(block) && (sample ? <FieldSpot k={fieldPart({ key: TIER, kind: 'tier' })} inline><CommunityTier demo entryId="" size={size} /></FieldSpot> : 'id' in entry && <CommunityTier cardId={cardIdOf(entry)} entryId={String(entry.id)} size={size} />)}
      </div>

      <PictureNote src={entry.icon} under />
      <div className="mt-3 grid gap-1.5">
        {/* The web sits on the right, its foot level with the name, reaching up beside the
            portrait, so the name stays right under the portrait whether there's a web or not. */}
        <div className="relative" style={web ? { paddingRight: Math.round(webSize * 0.85) } : undefined}>
          <h2 className="flex flex-wrap items-baseline gap-x-2 font-display text-[1.7rem] leading-tight">
            <GhostMark k="name" inline><GhostBody inline>{entry.name || 'Name'}</GhostBody></GhostMark>
            {at('beside').map((f) => (
              <GhostMark key={f.key} k={fieldPart(f)} inline>
              <Spoiler f={f} on={spoilers} small>
                <span className="font-sans text-sm font-normal text-muted"><GhostBody inline>{besideText(f, short(valueOf(entry, f)))}</GhostBody></span>
              </Spoiler>
              </GhostMark>
            ))}
          </h2>
          {web && (
            <div className="absolute -bottom-1 right-0">
              <FieldSpot k={fieldPart(web)}>
              <Spoiler f={web} on={spoilers}>
                <Web defs={withNumbers(web)} entry={entry} among={among} color={chartColor} size={webSize} />
              </Spoiler>
              </FieldSpot>
            </div>
          )}
        </div>
        {/* The entry's page on the game's wiki, right under the name, once it's checked (docs/blocks/wiki-links.md). */}
        <WikiLink cardId={sample ? undefined : cardIdOf(entry)} sample={sample} className="-mt-1" />
        {/* In the app only (previews have no onGo): what it's marked as, in one line (docs/blocks/my-play.md). */}
        {onGo && !sample && block.id && 'id' in entry && <PlayLine block={block as Block} entry={entry as Entry} />}
        {(at('tags').length > 0 || entry.routes?.length) ? (
          <div className="flex flex-wrap gap-1.5">
            {at('tags').map((f) => {
              const v = short(valueOf(entry, f));
              if (f.kind === 'yesno' && !/^(y|yes|true)$/i.test(v)) return null;
              // Playable or not: a light green or red pill, whatever the Page's color.
              if (f.kind === 'playable') {
                const yes = v === toggleOptions(f)[0];
                return (
                  <GhostMark key={f.key} k={fieldPart(f)} inline>
                  <Spoiler f={f} on={spoilers} small>
                    <Pill onPick={pickTag && v ? () => pickTag(f.key, v) : undefined} what={v}
                      className={'rounded-full px-2.5 py-0.5 text-xs font-bold ' + (yes ? 'bg-leaf-soft text-leaf' : 'bg-berry-soft text-berry')}><GhostBody inline>{v}</GhostBody></Pill>
                  </Spoiler>
                  </GhostMark>
                );
              }
              const look = f === firstTag ? { background: `color-mix(in srgb, ${color} 14%, var(--card))`, color: wordColor(color) } : { background: 'var(--card-2)' };
              // A tag that holds several: a pill for each, every one of them tappable.
              if (f.kind === 'tag' && tagValues(v).length > 1) return (
                <GhostMark key={f.key} k={fieldPart(f)} inline>
                  <Spoiler f={f} on={spoilers} small><TagPills name={f.named ? f.label : undefined} values={tagValues(v)} style={look} tap={(x) => tap(f, x)} /></Spoiler>
                </GhostMark>
              );
              return (
                <GhostMark key={f.key} k={fieldPart(f)} inline>
                <Spoiler f={f} on={spoilers} small>
                  {/* A yes shows with a tick, so it reads as "yes, this one is" rather than a tag. */}
                  <Pill {...(f.kind === 'tag' ? tap(f, v) : undefined)} what={v}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold"
                    style={look}>
                    {f.kind === 'yesno' ? <><Check size={12} strokeWidth={3} aria-hidden="true" />{f.label}</> : <>{f.kind === 'tag' && f.named && v && <TagName>{f.label}</TagName>}<GhostBody inline>{v}</GhostBody></>}
                  </Pill>
                </Spoiler>
                </GhostMark>
              );
            })}
            {entry.routes?.length ? <GhostMark k="routes" inline><span className="rounded-full bg-card-2 px-2.5 py-0.5 text-xs font-bold text-muted"><GhostBody inline>{entry.routes.map(routeName).join(', ')} only</GhostBody></span></GhostMark> : null}
          </div>
        ) : null}
        {opened?.mates && <TagMates key={`mates:${opened.key}:${opened.value}`} name={entry.name} tag={opened.key} value={opened.value} />}
        {opened && !opened.mates && (
          <TagShows key={`${opened.key}:${opened.value}`} blockId={block.id} tag={opened.key} value={opened.value} route={route} all={all}
            onEveryone={pickTag ? () => pickTag(opened.key, opened.value)
              : mates(opened.key, opened.value).length ? () => setOpenTag({ ...opened, mates: true }) : undefined} />
        )}
        {at('meta').length > 0 && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {at('meta').map((f) => {
              const Icon = f.kind === 'when' ? Clock : MapPin;
              // A place or time pointing at a Block (docs/blocks/entry-links.md): it opens, on its own Page.
              const text = short(valueOf(entry, f));
              const one = pointsAway(f, block.id) ? listItems(text)[0] : undefined;
              const row = one && targets[f.to!]?.rows.find((r) => r.name.toLowerCase() === one.name.toLowerCase());
              return (
                <GhostMark key={f.key} k={fieldPart(f)} inline>
                <Spoiler f={f} on={spoilers} small>
                  <span className="inline-flex items-center gap-1">
                    <Tip text={f.label}><Icon size={14} style={{ color: wordColor(color) }} aria-label={f.label} /></Tip>{' '}
                    <GhostBody inline>{row && one ? <><EntryLink href={row.href} className="font-bold underline decoration-line underline-offset-2 hover:decoration-current">{one.name}</EntryLink>{one.note && <span className="text-muted">{one.note}</span>}</>
                      : <RichText text={text} skip={entry.name} />}</GhostBody>
                  </span>
                </Spoiler>
                </GhostMark>
              );
            })}
          </p>
        )}
      </div>

      {entry.flag && (
        <GhostMark k="flag">
        <p className="mt-3 flex gap-2 rounded-2xl bg-sun-soft px-3 py-2 text-sm">
          <TriangleAlert size={16} className="mt-0.5 shrink-0 text-sun" aria-hidden="true" />
          {entry.flag === 'disputed' ? 'Guides disagree on this one. Check it in your game.' : 'Not confirmed yet.'}
        </p>
        </GhostMark>
      )}

      {at('chart').map((f) => {
        const defs = withNumbers(f);
        // A chart with its numbers switched off still shows its web here, if it isn't the one up top.
        const ownWeb = !f.noWeb && f !== web && defs.length >= 3;
        if (f.noNumbers && !ownWeb) return null;
        return (
          <GhostMark key={f.key} k={fieldPart(f)}>
          <section className="mt-4">
            <div className="flex items-center">
              <h3 className="flex-1 text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(color) }}>{f.label}</h3>
              {fixHref && <Fix href={fixHref(f.key === STATS ? 'stats' : `chart:${f.key}`)} what={f.label} />}
            </div>
            <Spoiler f={f} on={spoilers}>
              {ownWeb && <div className="flex justify-center"><Web defs={defs} entry={entry} among={among} color={chartColor} size={150} /></div>}
              {!f.noNumbers && <StatBoxes defs={defs} entry={entry} among={among} color={chartColor} signed={klass} onOpen={(d) => setHeat({ chart: f, sort: statSort(d.key) })} />}
            </Spoiler>
          </section>
          </GhostMark>
        );
      })}
      {heat && (
        <HeatMap label={heat.chart.label} defs={chartDefs(block, heat.chart)} entry={entry} among={among} block={block} color={color} sort={heat.sort} pinLabel={klass ? 'Selected classes' : block.type === 'items' ? 'Selected items' : 'Selected characters'}
          onSort={(sort) => setHeat({ ...heat, sort })} onClose={() => setHeat(null)} onGo={onGo} />
      )}

      {/* Every switched-on field in order; an item's "Used to make" follows its "Made from"
          spot even when the item itself is made from nothing, and a class's steps follow its exam.
          Other sides from elsewhere that Set up put at the top or after a field sit there. */}
      {fromAway.filter((x) => x.after === '').map(awaySection)}
      {shownFields(block).filter((f) => ['body', 'section'].includes(spotOf(f))).map((f) => {
        const from = derived[f.key] ?? [];
        const own = valueOf(entry, f);
        const v = mirror[f.key] ? { ...own, text: [own.text, mirror[f.key]].filter(Boolean).join('\n') } : own;
        return (
          <Fragment key={f.key}>
            {/* A class's Leads to shows below, with the classes its ranks point to added. */}
            {(hasValue(entry, f) || mirror[f.key]) && !(klass && f.key === shape.leads) && (
              <GhostMark k={fieldPart(f)}>
              <section className="mt-4">
                {spotOf(f) === 'section' && (
                  <div className="flex items-center">
                    <h3 className="flex-1 text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(color) }}>{f.label}</h3>
                    {fixHref && <Fix href={fixHref(`section:${f.key}`)} what={f.label} />}
                  </div>
                )}
                <Spoiler f={f} on={spoilers}>
                  <GhostBody whole={f.kind === 'picture'}><FieldBody f={f} v={v} route={route} routeName={routeName} name={entry.name} block={block} onGo={onGo} color={color} ranks={shape.ranks} /></GhostBody>
                </Spoiler>
              </section>
              </GhostMark>
            )}
            {from.map((d) => (
              <FieldSpot key={d.key} k={fieldPart(f)}>
              <section className="mt-4">
                <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(color) }}>{d.label}</h3>
                <FieldBody f={{ ...d, kind: 'links' }} v={{ text: d.text, byRoute: [] }} route={route} routeName={routeName} name={entry.name} block={block} onGo={onGo} color={color} />
              </section>
              </FieldSpot>
            ))}
            {fromAway.filter((x) => x.after === f.key).map(awaySection)}
          </Fragment>
        );
      })}
      {/* Other sides from links in other Blocks (docs/blocks/entry-links.md): "Items here" on a place, in
          the other Page's color, each opening that entry. */}
      {fromAway.filter((x) => x.after === undefined).map(awaySection)}
      {/* Who shares the most of a tag with this one (Set up's "Cards list who shares the most"). */}
      {fields.filter((f) => f.kind === 'tag' && f.many && f.pairs && (!f.spoiler || spoilers)).map((f) => (
        <FieldSpot key={`${entry.name}:${f.key}`} k={fieldPart(f)}>
        <GoesWith f={f} entry={entry} block={block} route={route} color={portrait} has={has} sample={sample} onGo={onGo}
          className="text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(color) }} />
        </FieldSpot>
      ))}
      {/* Units and classes (src/components/classes): the classes for a unit, or who suits a class, after the
          card's own fields. Nothing without a kin Block, or in samples and previews. */}
      {!sample && <ClassFit entry={entry} blockId={block.id} cast={others.map((e) => e.stats)} color={color} said={route !== 'all'} />}
      {/* Videos (docs/blocks/videos.md): the large card, after everything else. */}
      <Videos cardId={sample ? undefined : cardIdOf(entry)} size="small" name={entry.name} color={color} className="mt-4" />
    </article>
    </PictureOf.Provider>
  );
}

/** A tag's several values, a pill each. In a waiting update that changes them, one pill says what changes. */
function TagPills({ name, values, style, tap }: { /** Said before the first. */ name?: string; values: string[]; style: React.CSSProperties; tap: (v: string) => TagTap | undefined }) {
  const changed = useGhostWords();
  const pill = 'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold';
  if (changed) return <span className={pill} style={style}>{name && <TagName>{name}</TagName>}<GhostBody inline>{values.join(', ')}</GhostBody></span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {name && <span className="text-xs text-muted">{name}:</span>}
      {values.map((x) => <Pill key={x} {...tap(x)} what={x} className={pill} style={style}><GhostBody inline>{x}</GhostBody></Pill>)}
    </span>
  );
}

/** A tag's own name inside its pill, for a value that doesn't explain itself (Set up's "Say its name too"). */
const TagName = ({ children }: { children: string }) => <span className="font-normal opacity-80">{children}:</span>;

/** What tapping a tag does. `open` is there when it opens another Block's entries under the tags: whether it's open now. */
interface TagTap { onPick: () => void; open?: boolean; /** Who the tap shows: people are "everyone", items "everything". */ all?: string; /** It opens the others here, under the tags. */ mates?: boolean }

/** A pill under the name: a button that shows everyone with this tag, or another Block's entries with it, when that's possible. */
function Pill({ onPick, open, all = 'everyone', mates, what, className, style, children }: { onPick?: () => void; open?: boolean; all?: string; mates?: boolean; what: string; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  if (!onPick) return <span className={className} style={style}>{children}</span>;
  const does = open === undefined || mates ? `${open ? 'Hide' : 'Show'} ${all} with ${what}` : open ? `Hide what goes with ${what}` : `Show what goes with ${what}`;
  return (
    <Tip bare text={does}><button type="button" data-tag-pill onClick={onPick} aria-label={does} aria-expanded={open}
      className={className + (open ? ' ring-1 ring-current' : ' hover:ring-1 hover:ring-current')} style={style}>{children}
      {open !== undefined && <ChevronDown size={12} strokeWidth={3} className={'-mr-1 ml-0.5 shrink-0 ' + (open ? 'rotate-180' : '')} aria-hidden="true" />}</button></Tip>
  );
}

/** A spoiler field stays covered until tapped (or until the player turns spoilers on). */
function Spoiler({ f, on, small = false, children }: { f: FieldDef; on: boolean; small?: boolean; children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  if (!f.spoiler || on || shown) return <>{children}</>;
  return (
    <button type="button" onClick={() => setShown(true)} aria-label={`Show ${f.label} (spoiler)`}
      className={'tap spoiler-cover inline-flex items-center gap-1.5 rounded-full font-bold text-muted ring-1 ring-line hover:text-ink '
        + (small ? 'px-2 py-0.5 text-xs' : 'mt-1 w-full justify-center rounded-xl py-2 text-sm')}>
      <EyeOff size={small ? 12 : 14} aria-hidden="true" /> {small ? f.label : `${f.label} is a spoiler. Tap to show`}
    </button>
  );
}

function Fix({ href, what }: { href: string; what: string }) {
  return (
    <Link prefetch={false} data-capture-hide href={href} aria-label={`Fix ${what}`} className="tap grid size-7 shrink-0 place-items-center rounded-full text-muted/70 hover:bg-signal hover:text-ink">
      <Pencil size={13} aria-hidden="true" />
    </Link>
  );
}

/** A field's value under its label, shaped by its kind. Route-specific values come first. */
function FieldBody({ f, v, route, routeName, name, block, onGo, color, ranks }: {
  f: FieldDef; v: FieldValue; route: Route | 'all'; routeName: (r: Route) => string; name: string; block: CardBlock; onGo?: (e: Entry) => void; color: string;
  /** Classes: the field holding skill ranks, shown as chips. */
  ranks?: string;
}) {
  const mine = route !== 'all' ? v.byRoute.find(([r]) => r === route)?.[1] : undefined;
  const others = route === 'all' ? v.byRoute : [];
  // Only other routes have words for this: it says which, instead of a name with nothing under it.
  const keptRoute = useRouteKept();
  const elsewhere = route !== 'all' && !mine && !v.text ? v.byRoute.map(([r]) => ({ name: routeName(r), routes: [r] })) : [];
  // A links field pointing at another Block: its entries, from the server (none in previews: plain names).
  const { targets } = useBlockLinks();
  const found = pointsAway(f, block.id) ? targets[f.to!] : undefined;
  const target = pointsAway(f, block.id) ? { rows: found?.rows ?? [], tint: found?.tint } : undefined;
  if (f.kind === 'picture') {
    const text = mine ?? v.text;
    return text ? <FieldPicture f={f} text={text} name={name} /> : null;
  }
  const body = (text: string) => {
    // Symbols (docs/blocks/items.md): ids from the game's set, as named badges.
    if (f.symbols) return <SymbolList text={text} className="mt-1" />;
    // "Where to get it" with kinds of source: each line's kind with its glyph, then where.
    if (f.kind === 'list' && f.sources?.length) return <SourceLines text={text} kinds={f.sources} className="mt-1" draw={(t) => <RichText text={t} skip={name} />} />;
    // Items: lines without "Name:" that are whole sentences ("Lake Brontes, past the mine.")
    // read as text below, not as chips or bold names.
    const sentences = f.kind === 'list' && block.type === 'items' && listItems(text).every((i) => !i.note) && listItems(text).some((i) => i.name.length > 24);
    // A class's skill ranks as chips ("Swords B").
    if (f.kind === 'list' && block.type === 'classes' && f.key === ranks) {
      return <ul className="mt-1 flex flex-wrap gap-1.5">{listItems(text).map((i) => <li key={i.name} className="rounded-full bg-card-2 px-2.5 py-1 text-sm"><span className="font-bold">{i.name}</span>{i.note && <> {i.note}</>}</li>)}</ul>;
    }
    if (f.kind === 'list' && !sentences) {
      const items = listItems(text);
      // Names alone (likes, gifts) read as chips; "Name: what it does" as rows. A note can name other entries ("Comes with: Log cabin kit"), and each opens.
      if (items.every((i) => !i.note)) return <ul className="mt-1 flex flex-wrap gap-1.5">{items.map((i) => <li key={i.name} className="rounded-full bg-card-2 px-2.5 py-1 text-sm"><RichText text={i.name} skip={name} /></li>)}</ul>;
      return <ul className="mt-1 grid gap-1">{items.map((i) => <li key={i.name} className="text-sm leading-snug"><span className="font-bold">{i.name}</span>{i.note && <span className="text-muted"> <RichText text={i.note} skip={name} /></span>}</li>)}</ul>;
    }
    // Links to another Block (an item's places): pieces in that Page's color, each opening the entry there.
    if (f.kind === 'links' && target) {
      return (
        <LinkRow items={linkItems(text).map((i) => ({ key: i.name, node: <LinkChip name={i.name} note={i.note} row={rowNamed(target, i.name)} color={target.tint ? `var(--${target.tint})` : color} amounts={block.type === 'items'} /> }))} />
      );
    }
    if (f.kind === 'links') {
      return (
        <LinkRow items={linkItems(text).map((i) => {
          const who = block.entries?.find((e) => e.name.toLowerCase() === i.name.toLowerCase());
          // Items: a linked item shows its type's symbol, and a number is how many ("× 3").
          const item = block.type === 'items';
          const symbol = item && who ? symbolFor(who, block) : undefined;
          const note = item ? amountText(i.note) : i.note;
          const inner = (
            <>
              <EntryPiece size={34} color={color} image={who?.icon}>{who?.icon ? null : symbol ? <BlockIcon name={symbol} size={12} strokeWidth={2.4} /> : initials(i.name)}</EntryPiece>
              <span className="grid text-left leading-tight"><span className="text-sm font-bold">{i.name}</span>{note && <span className="text-xs text-muted">{note}</span>}</span>
            </>
          );
          return {
            key: i.name,
            node: who && onGo ? <button type="button" onClick={() => onGo(who)} className="flex items-center gap-2 rounded-xl hover:bg-card-2">{inner}</button>
              : <span className="flex items-center gap-2">{inner}</span>,
          };
        })} />
      );
    }
    const lines = text.split('\n').filter((l) => l.trim());
    if (lines.length > 1) return <ul className="mt-1 grid gap-1">{lines.map((l, i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted/60" /><span><RichText text={l} skip={name} /></span></li>)}</ul>;
    return <p className={f.kind === 'longtext' ? 'mt-1 leading-relaxed' : 'mt-0.5'}><RichText text={text} skip={name} /></p>;
  };
  return (
    <>
      {mine && <div className="mt-1 rounded-xl bg-leaf-soft px-3 py-1.5 text-sm"><span className="font-bold text-leaf">As {routeName(route as Route)}:</span> <RichText text={mine} skip={name} /></div>}
      {others.length > 0 && (
        <dl className="mt-1.5 grid gap-1">
          {others.map(([r, t]) => (
            <div key={r} className="flex gap-3 rounded-xl bg-card-2 px-3 py-1.5 text-sm"><dt className="w-20 shrink-0 font-bold">{routeName(r)}</dt><dd><RichText text={t} skip={name} /></dd></div>
          ))}
        </dl>
      )}
      {keptRoute && <KeptMiss out={elsewhere} filters={[keptRoute]} className="mt-1.5" />}
      {v.text && body(v.text)}
    </>
  );
}

/**
 * An entry's fields, small, for a row opened in place (Items): what the row and `skip` don't say already, in Set up's order and
 * drawn as on the full card, with what links here. Spoilers and long texts wait for the full card.
 */
export function QuickFields({ entry, block, route, routes, color, skip, onGo }: {
  entry: Entry; block: Block; route: Route | 'all'; routes: RouteOption[]; color: string; skip: (string | undefined)[]; onGo: (e: Entry) => void;
}) {
  const routeName = (r: Route) => routes.find((o) => o.key === r)?.label ?? r;
  const pickTag = useContext(TagPick);
  const away = useAway(block, entry.name, route);
  const fields = shownFields(block).filter((f) => !f.spoiler && !f.symbols && f.kind !== 'longtext' && !skip.includes(f.key));
  const sides = otherSides(entry.name, block.entries, fields.filter((f) => f.kind === 'links' && !pointsAway(f, block.id)), block.id);
  const heading = 'text-xs font-bold text-muted';
  const awayAt = (after: string | undefined) => away.filter((x) => x.after === after).map((x) => <AwaySection key={x.inc.key} away={x} className={heading} />);
  const body = (f: FieldDef, v: FieldValue) => <FieldBody f={f} v={v} route={route} routeName={routeName} name={entry.name} block={block} onGo={onGo} color={color} />;
  return (
    <div data-quick className="grid gap-3 empty:hidden [&>section]:mt-0">
      {awayAt('')}
      {shownFields(block).map((f) => {
        const spot = spotOf(f), has = fields.includes(f) && hasValue(entry, f);
        const side = sides.find((s) => s.key === f.key);
        return (
          <FieldSpot key={f.key} k={fieldPart(f)}>
            {has && spot === 'tags' && (
              <section>
                <h4 className={heading}>{f.label}</h4>
                <p className="mt-1 flex flex-wrap gap-1.5">{tagsOf(entry, f.key).map((t) => <Pill key={t} onPick={pickTag ? () => pickTag(f.key, t) : undefined} all="everything" what={t} className="rounded-full bg-card px-2.5 py-1 text-xs font-bold">{t}</Pill>)}</p>
              </section>
            )}
            {has && ['beside', 'meta', 'section'].includes(spot) && <section><h4 className={heading}>{f.label}</h4>{body(f, valueOf(entry, f))}</section>}
            {side && <section><h4 className={heading}>{side.label}</h4>{body({ key: `@side:${f.key}`, label: side.label, kind: 'links' }, { text: linesOf(side.items), byRoute: [] })}</section>}
            {awayAt(f.key)}
          </FieldSpot>
        );
      })}
      {awayAt(undefined)}
    </div>
  );
}

/** How each stat compares, as 0 to 1 against the highest in the Block (or this
 *  character's own highest until a few characters have numbers). */
function scale(defs: StatDef[], entry: EntryContent, among: Entry[]) {
  const few = among.filter((e) => defs.some((d) => typeof e.stats?.[d.key] === 'number')).length < 3;
  const own = Math.max(1, ...defs.map((d) => entry.stats?.[d.key] ?? 0));
  return (d: StatDef) => {
    const v = entry.stats?.[d.key] ?? 0;
    const max = few ? own : Math.max(1, rangeOf(among, d.key)?.max ?? v);
    return Math.max(0, Math.min(1, v / max));
  };
}

/**
 * A web (radar) chart of one chart's stats: one spoke per stat, clockwise from the top in
 * the Block's order, the shape filled in the Page's color, a short label at each spoke.
 */
function Web({ defs, entry, among, color, size, style }: { defs: StatDef[]; entry: EntryContent; among: Entry[]; color: string; size: number; style?: React.CSSProperties }) {
  const at = scale(defs, entry, among);
  const n = defs.length, c = 50, r = 37;
  const point = (i: number, k: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [c + Math.cos(a) * r * k, c + Math.sin(a) * r * k] as const;
  };
  const ring = (k: number) => defs.map((_, i) => point(i, k).join(',')).join(' ');
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={defs.map((d) => `${d.label} ${entry.stats?.[d.key]}`).join(', ')}
      className="shrink-0 overflow-visible" style={style}>
      {[1, 0.66, 0.33].map((k) => <polygon key={k} points={ring(k)} fill={k === 1 ? 'var(--card-2)' : 'none'} stroke="var(--line)" strokeWidth={0.6} />)}
      {defs.map((d, i) => { const [x, y] = point(i, 1); return <line key={d.key} x1={c} y1={c} x2={x} y2={y} stroke="var(--line)" strokeWidth={0.6} />; })}
      <polygon points={defs.map((d, i) => point(i, Math.max(0.04, at(d))).join(',')).join(' ')} fill={color} fillOpacity={0.35} stroke={color} strokeWidth={1.4} strokeLinejoin="round" />
      {defs.map((d, i) => {
        const [x, y] = point(i, 1.2);
        return <text key={d.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={7} fontWeight={700} fill="var(--muted)">{statAbbr(d.label)}</text>;
      })}
    </svg>
  );
}

/**
 * The numbers as small boxes, "STR" over each, colored from gray to the Page's color by how
 * they compare with every other character. Tapping one opens the full heatmap, sorted by it.
 */
function StatBoxes({ defs, entry, among, color, signed = false, onOpen }: { defs: StatDef[]; entry: EntryContent; among: Entry[]; color: string; signed?: boolean; onOpen: (d: StatDef) => void }) {
  if (!defs.length) return null;
  const few = among.filter((e) => defs.some((d) => typeof e.stats?.[d.key] === 'number')).length < 3;
  const me = { ...entry, id: '' } as Entry;
  return (
    <div className="mt-1.5 grid gap-1 [grid-template-columns:repeat(auto-fill,minmax(2.2rem,1fr))]">
      {defs.map((d) => <StatBox key={d.key} d={d} entry={entry} me={me} among={among} few={few} color={color} signed={signed} onOpen={onOpen} />)}
    </div>
  );
}

/** One number. In ghost view, an update's new number beside the old one struck through (Ghost.tsx). */
function StatBox({ d, entry, me, among, few, color, signed, onOpen }: { d: StatDef; entry: EntryContent; me: Entry; among: Entry[]; few: boolean; color: string; signed: boolean; onOpen: (d: StatDef) => void }) {
  const f = statFacts(d, me, among);
  const ghost = useGhostStat(d.key);
  const show = (v?: string) => (signed && v !== undefined ? signedText(Number(v)) : v);
  return (
    <Tip bare text={f && !few ? `${d.label} ${f.value}: ${placeText(f)}. Tap to compare` : `${d.label}. Tap to compare`}>
    <button type="button" onClick={() => onOpen(d)} data-ghost={ghost ? 'changed' : undefined}
      className={'grid gap-0.5 text-center hover:opacity-80' + (ghost ? ' ghost-part' : '')}>
      <span className="text-[10px] font-bold uppercase text-muted">{statAbbr(d.label)}</span>
      <span className="rounded-lg py-1 text-sm font-bold tabular-nums ring-1 ring-line"
        style={{ background: f && !few ? heatFill(f.goodness, color) : 'var(--card-2)' }}>
        {ghost ? <StatDiff change={{ ...ghost, before: show(ghost.before), after: show(ghost.after) }} /> : signed ? signedText(entry.stats?.[d.key]) : entry.stats?.[d.key]}
      </span>
    </button></Tip>
  );
}

/** A modifier as the game writes it: +10, −5, 0. */
const signedText = (v?: number) => (typeof v !== 'number' ? '' : v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/** Every character's numbers for one chart, as a heatmap over the page. Tap a row to open them. */
function HeatMap({ label, defs, entry, among, block, color, sort, pinLabel, onSort, onClose, onGo }: {
  label: string; defs: StatDef[]; entry: EntryContent; among: Entry[]; block: CardBlock; color: string; sort: string; pinLabel: string;
  onSort: (s: string) => void; onClose: () => void; onGo?: (e: Entry) => void;
}) {
  useEffect(() => {
    // Escape closes just the heatmap, not a panel or form underneath.
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [onClose]);
  // Ticked characters stay at the top, in the sort's order, to compare them side by side.
  // The one the heatmap was opened from starts ticked.
  const [pinned, setPinned] = useState(() => new Set([entry.name]));
  const pin = (name: string) => { const next = new Set(pinned); if (next.has(name)) next.delete(name); else next.add(name); setPinned(next); };
  const def = defs.find((d) => sort.startsWith(statSort(d.key)));
  const rows = among.filter((e) => defs.some((d) => typeof e.stats?.[d.key] === 'number'));
  // Items: the rows can be grouped by the Block's grouping tag (a weapon's type).
  const typeKey = block.type === 'items' ? block.filters?.find((k) => new Set(rows.map((e) => e.categories[k]).filter(Boolean)).size > 1) : undefined;
  const groupBy = typeKey ? {
    key: typeKey,
    label: block.fields?.find((f) => f.key === typeKey)?.label ?? typeKey,
    order: groupOrder([...new Set(rows.map((e) => e.categories[typeKey]).filter(Boolean))]),
  } : undefined;
  if (def) rows.sort(byStat(def, sort.endsWith(':worst')));
  else rows.sort((a, b) => a.name.localeCompare(b.name));
  rows.sort((a, b) => Number(pinned.has(b.name)) - Number(pinned.has(a.name)));
  // Drawn over the whole page, and its touches stop here: the card underneath swipes between
  // characters, and a sideways drag across the table must only scroll the table.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <Overlay onClose={onClose} onPointerDown={stop} onPointerMove={stop} onPointerUp={stop} onPointerCancel={stop}>
      <div role="dialog" aria-modal="true" aria-label={`${label}: everyone`} onClick={(e) => e.stopPropagation()}
        className="rise flex max-h-[85vh] w-full max-w-3xl flex-col gap-3 rounded-t-[2rem] bg-card p-4 shadow-soft sm:rounded-[2rem] sm:p-5">
        <div className="flex items-center gap-3">
          <h2 className="min-w-0 flex-1 truncate font-display text-xl">{label}: everyone</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="tap grid size-9 shrink-0 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <StatTable block={{ ...(block as Block), stats: defs }} entries={rows} among={among} sort={sort} onSort={onSort} color={color} mark={entry.name} pinned={pinned} onPin={pin} pinLabel={pinLabel} groupBy={groupBy}
            onOpen={(e) => { onClose(); if (e.name !== entry.name) onGo?.(e); }} />
        </div>
      </div>
    </Overlay>
  );
}
