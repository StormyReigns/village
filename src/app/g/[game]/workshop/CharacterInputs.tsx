'use client';

import { Fragment, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, EyeOff, FileText, ImagePlus, List, ListOrdered, MapPinned, Plus, X } from 'lucide-react';
import type { Block, EntryContent, FieldDef } from '@/data/pages';
import { DESCRIPTION, STATS, aboutParts, chartDefs, choicesOf, isCategory, linkItems, listItems, shownFields, toggleOptions } from '@/lib/fields';
import { LIST_NAME, WALK_NAME, isList, isWalkthrough, parseSteps, parseWriteup, pictureIn, pictureMark, stepsText, stepsToWriteup, toWalkthrough, walkthroughToSteps, walkthroughToWriteup, writeupText, writeupToSteps, type PicSize, type Step, type WriteSection } from '@/lib/guides';
import { pictureUrl } from '@/components/app/Pictures';
import { pointsAway } from '@/lib/entry-links';
import { Piece } from '@/components/Piece';
import { ScrollRow } from '@/components/ScrollRow';
import { Tip } from '@/components/Tip';
import { SymbolBadge, useGameSymbols } from '@/components/GameSymbol';
import { sourceLine, symbolIds, type SourceKind } from '@/lib/symbol-library';
import { StatRow } from './StatRow';
import { RefArea } from './RefArea';
import { WalkthroughRows } from './WalkthroughRows';
import { ChipPick, TagsPick, byUse } from './ChipPick';
import { tagValues } from '@/lib/tags';

/** A Block a link field points at, as the form needs it (docs/blocks/entry-links.md). */
export interface LinkTarget { title: string; names: string[]; add: (name: string) => string }

/** Puts a picture in storage: where it went and its size, or an error in plain words. */
type Upload = (file: File) => Promise<{ path: string; w?: number; h?: number } | string>;
const sizeOf = (r: { w?: number; h?: number }): PicSize | undefined => (r.w && r.h ? { w: Math.round(r.w), h: Math.round(r.h) } : undefined);

/**
 * Under a linked name that's in no entry of its Block yet: the split outline ("not built yet") and
 * "Add it", which starts that entry in a new tab so this form stays as it is.
 */
function NotBuilt({ name, target }: { name: string; target: LinkTarget }) {
  const n = name.trim();
  if (n.length < 2 || target.names.some((x) => x.trim().toLowerCase() === n.toLowerCase())) return null;
  return (
    <p className="flex items-center gap-2 pl-1 text-xs text-muted">
      <Piece size={18} outline />
      <span>Not in {target.title || 'that Block'} yet.</span>
      <a href={target.add(n)} target="_blank" rel="noopener" className="font-bold text-ink underline decoration-line underline-offset-2 hover:decoration-current">Add it</a>
    </p>
  );
}

// The same boxes as the rest of the entry form.
/** Common fantasy roles and classes, to start from when a game has none listed yet. */
const COMMON_CLASSES = ['Lord', 'Fighter', 'Knight', 'Cavalier', 'Archer', 'Mage', 'Cleric', 'Healer', 'Thief', 'Mercenary', 'Myrmidon', 'Pegasus Knight', 'Wyvern Rider', 'Monk', 'Dancer', 'Bard'];

const input = 'w-full rounded-2xl bg-card-2 px-3 py-2 ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-sky';

/** What to type, shown faintly in each empty box. */
const PLACEHOLDER: Partial<Record<FieldDef['kind'], string>> = {
  text: 'A word or two', number: 'A number', place: 'e.g. Some town', when: 'e.g. Chapter 3', longtext: 'A few sentences',
};

/** How a guide's body is written. */
type Version = 'steps' | 'list' | 'writeup' | 'walkthrough';

/**
 * A character's fields in the form, in the order the Block's setup puts them on the card,
 * each with an input that suits its kind: tags and short values offer what other
 * characters already use, lists and other characters are one row per item, and yes or no
 * is a choice rather than typing.
 */
export function CharacterInputs({ block, content, set, setField, setStats, show, hl, fid, others, linkTo, classes = [], upload }: {
  block: Block;
  content: EntryContent;
  set: (patch: Partial<EntryContent>) => void;
  setField: (key: string, text: string) => void;
  /** New stat values by key, as typed ('' clears one); several at once from a pasted row. */
  setStats: (vals: Record<string, string>) => void;
  /** Whether a part shows (an app pencil shows just the part being fixed). */
  show: (part: string) => boolean;
  /** Highlight and scroll target for the part being fixed. */
  hl: (part: string) => string;
  fid: (part: string) => string | undefined;
  /** The other characters in this Block, offered when linking one. */
  others: string[];
  /** A Block a link field points at: its title, its names (offered while typing) and where "Add it" starts
   *  a new entry there (docs/blocks/entry-links.md). */
  linkTo?: (blockId: string) => LinkTarget;
  /** Names from the game's own class Blocks, offered for a role or class. */
  classes?: string[];
  /** For a guide's pictures and Picture fields. Missing until the writer is signed in. */
  upload?: Upload;
}) {
  // Values other characters already have, most used first, so the same thing is written the same way.
  const values = (f: FieldDef) => block.entries.map((e) => (isCategory(f) ? e.categories[f.key] : e.sections.find((s) => s.label === f.key)?.text)?.trim());
  const used = (f: FieldDef) => byUse(f.kind === 'tag' ? values(f).flatMap(tagValues) : values(f)).filter((v) => v.length <= 40);

  // Guides: one body, Quick steps, a List (the steps' text, marked) or Write-up, which the writer picks (docs/blocks/guides.md).
  const bodies = block.type === 'guide' ? shownFields(block).filter((f) => f.kind === 'steps' || f.kind === 'writeup') : [];
  const stepsF = bodies.find((f) => f.kind === 'steps'), writeF = bodies.find((f) => f.kind === 'writeup');
  const textOf = (f?: FieldDef) => (f ? content.sections.find((s) => s.label === f.key)?.text.trim() ?? '' : '');
  const choosing = Boolean(stepsF);
  const [version, setVersion] = useState<Version | null>(() =>
    !choosing ? null : textOf(writeF) && !textOf(stepsF) ? 'writeup' : isWalkthrough(textOf(stepsF)) ? 'walkthrough' : isList(textOf(stepsF)) ? 'list' : textOf(stepsF) || !writeF ? 'steps' : null);
  // An old Draft (or a direct edit) can have both filled: then both show, as in the app.
  const hasBoth = choosing && Boolean(textOf(stepsF) && textOf(writeF));
  // Switching moves what's written into the other one and clears the old, so a guide never has both.
  const switchTo = (to: Version) => {
    const into = to === 'writeup' ? writeF : stepsF;
    if (!stepsF || !into || to === version) return;
    const old = textOf(stepsF), walk = version === 'walkthrough';
    const steps = version === 'writeup' ? writeupToSteps(textOf(writeF)) : walk ? stepsText(walkthroughToSteps(old)) : old;
    const moved = to === 'walkthrough' ? (version === 'writeup' ? toWalkthrough(null, parseWriteup(textOf(writeF))) : toWalkthrough(parseSteps(steps)))
      : to === 'writeup' ? (walk ? walkthroughToWriteup(old) : stepsToWriteup(steps)) : stepsText(parseSteps(steps), to === 'list');
    const rest = content.sections.filter((s) => s.label !== stepsF.key && s.label !== writeF?.key);
    set({ sections: moved ? [...rest, { label: into.key, text: moved }] : rest });
    setVersion(to);
  };
  const bodyInput = (f: FieldDef) => {
    const part = `section:${f.key}`;
    const v = content.sections.find((s) => s.label === f.key)?.text ?? '';
    const list = f.kind === 'steps' && version === 'list', walk = f.kind === 'steps' && version === 'walkthrough', label = walk ? WALK_NAME : list ? LIST_NAME : f.label;
    return (
      <div key={f.key} role="group" aria-label={label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
        <span className="text-sm font-bold">{label} <span className="font-normal text-muted">{walk ? '(sections, each with its own steps)' : f.kind === 'steps' ? `(Enter starts the next ${list ? 'line' : 'step'})` : '(a heading, a few paragraphs and a picture per section)'}</span></span>
        <span className="text-xs text-muted">Type # to link to a walkthrough’s step, a guide or anything else in the app.</span>
        {walk ? <WalkthroughRows key="walkthrough" text={v} onChange={(t) => setField(f.key, t)} input={input} upload={upload} />
          : f.kind === 'steps'
          ? <StepRows key={`steps-${version}`} text={v} list={list} onChange={(t) => setField(f.key, t)} label={label} upload={upload} />
          : <WriteupRows key={`writeup-${version}`} text={v} onChange={(t) => setField(f.key, t)} label={f.label} upload={upload} />}
      </div>
    );
  };

  return (
    <>
      {shownFields(block).map((f) => {
        // The community tier comes from the Tier list, not from the entry.
        if (f.kind === 'tier') return null;
        if ((f.kind === 'steps' || f.kind === 'writeup') && choosing && !hasBoth) {
          // The chooser and the chosen body sit where the first of the two is.
          if (f !== bodies[0] || !show(`section:${stepsF!.key}`) && !(writeF && show(`section:${writeF.key}`))) return null;
          const options = [
            { v: 'steps' as const, label: 'Quick steps', Icon: ListOrdered, hint: 'Numbered steps for a simple task, like changing class.' },
            { v: 'list' as const, label: 'List', Icon: List, hint: 'Things to pick from or look up, like which food does what. Nothing to tick.' },
            { v: 'walkthrough' as const, label: WALK_NAME, Icon: MapPinned, hint: 'A long one, like a whole dungeon: sections of steps with pictures and videos. Players can link to any step.' },
            ...(writeF ? [{ v: 'writeup' as const, label: 'Write-up', Icon: FileText, hint: 'Sections and paragraphs, for strategies and explainers, like the best classes for Fabio.' }] : []),
          ];
          if (!version) {
            return (
              <fieldset key="guide-version" className="grid gap-2">
                <legend className="mb-1 text-sm font-bold">How do you want to write it?</legend>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2">
                  {options.map(({ v, label, Icon, hint }) => (
                    <button key={v} type="button" onClick={() => setVersion(v)}
                      className="grid gap-1 rounded-2xl bg-card p-3 text-left ring-1 ring-line hover:ring-2 hover:ring-ink">
                      <span className="flex items-center gap-2 font-bold"><Icon size={16} aria-hidden="true" /> {label}</span>
                      <span className="text-sm text-muted">{hint}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            );
          }
          return (
            <div key="guide-version" className="grid gap-2">
              <div role="radiogroup" aria-label="Written as" className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-bold">Written as</span>
                <span className="flex flex-wrap rounded-2xl bg-card p-0.5 font-bold ring-1 ring-line">
                  {options.map(({ v, label }) => (
                    <Tip key={v} bare text={version === v ? undefined : version === 'walkthrough' ? `Switch to ${label}. The words and pictures come along; videos in steps and links to steps don’t` : `Switch to ${label}. Everything written so far comes along`}><button type="button" role="radio" aria-checked={version === v} onClick={() => switchTo(v)}
                      className={'rounded-full px-3 py-1 ' + (version === v ? 'bg-ink text-paper' : 'text-muted hover:text-ink')}>{label}</button></Tip>
                  ))}
                </span>
              </div>
              {bodyInput(version === 'writeup' ? writeF! : stepsF!)}
            </div>
          );
        }
        if (f.kind === 'writeup') return show(`section:${f.key}`) ? bodyInput(f) : null;
        if (f.kind === 'chart') {
          // Every chart (Base stats, Growths...) gets its own grid of numbers.
          const defs = chartDefs(block, f);
          const part = f.key === STATS ? 'stats' : `chart:${f.key}`;
          if (!defs.length || !show(part)) return null;
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label} <span className="font-normal text-muted">(as the game shows them)</span></span>
              <StatRow defs={defs} values={content.stats} onChange={setStats} />
            </div>
          );
        }
        if (f.key === DESCRIPTION) {
          if (!show('description')) return null;
          return (
            <label key={f.key} id={fid('description')} className={'grid gap-1' + hl('description')}>
              <span className="text-sm font-bold">{f.label}</span>
              <textarea value={content.description ?? ''} onChange={(e) => set({ description: e.target.value })} rows={3} placeholder={block.type === 'items' ? 'A line or two about it' : block.type === 'classes' ? 'What the class is good at, in a line or two' : block.type === 'guide' ? 'What would you tell a friend, in two lines?' : 'Who they are, in a few lines'} className={input} />
            </label>
          );
        }
        const part = isCategory(f) ? `cat:${f.key}` : `section:${f.key}`;
        if (!show(part)) return null;
        const v = isCategory(f) ? content.categories[f.key] ?? '' : content.sections.find((s) => s.label === f.key)?.text ?? '';
        const put = (t: string) => (isCategory(f) ? set({ categories: { ...content.categories, [f.key]: t } }) : setField(f.key, t));

        if (f.kind === 'steps') {
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label} <span className="font-normal text-muted">(Enter starts the next step)</span></span>
              <StepRows text={v} list={isList(v)} onChange={put} label={f.label} upload={upload} />
            </div>
          );
        }
        if (f.kind === 'picture') {
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label}</span>
              <PictureBox text={v} onChange={put} label={f.label} upload={upload} />
            </div>
          );
        }
        // Symbols (docs/blocks/items.md): picked from the game's set, never typed.
        if (f.kind === 'list' && f.symbols) {
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label} <span className="font-normal text-muted">(tap the ones it has)</span></span>
              <SymbolPicker text={v} onChange={put} />
            </div>
          );
        }
        // "Where to get it" with kinds of source: a kind, then where ("Shop" · "Dagsion Armorer").
        if (f.kind === 'list' && f.sources?.length) {
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label}</span>
              <SourceRows text={v} onChange={put} kinds={f.sources} label={f.label} />
            </div>
          );
        }
        if (f.kind === 'list' || f.kind === 'links') {
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label}</span>
              <Rows text={v} onChange={put} links={f.kind === 'links'} item={block.type === 'items'} single={block.type === 'guide' && f.kind === 'list'} away={pointsAway(f, block.id)} target={f.kind === 'links' && linkTo ? (pointsAway(f, block.id) ? linkTo(f.to!) : { ...linkTo(block.id), names: others }) : undefined}
                names={f.kind === 'links' && pointsAway(f, block.id) && linkTo ? linkTo(f.to!).names : others} label={f.label} />
            </div>
          );
        }
        if (f.kind === 'playable') {
          const [yes, no] = toggleOptions(f);
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'flex items-center gap-3' + hl(part)}>
              <span className="flex-1 text-sm font-bold">{f.label}</span>
              <div className="flex rounded-full bg-card p-0.5 text-sm font-bold ring-1 ring-line">
                {[yes, no, ''].map((o) => (
                  <button key={o || 'unset'} type="button" onClick={() => put(o)} aria-pressed={v === o}
                    className={'rounded-full px-3 py-1 ' + (v === o ? (o === yes ? 'bg-leaf text-paper' : o === no ? 'bg-berry text-paper' : 'bg-ink text-paper') : 'text-muted hover:text-ink')}>{o || 'Not sure'}</button>
                ))}
              </div>
            </div>
          );
        }
        if (f.kind === 'yesno') {
          const now = /^(y|yes|true)$/i.test(v) ? 'Yes' : /^(n|no|false)$/i.test(v) ? 'No' : '';
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'flex items-center gap-3' + hl(part)}>
              <span className="flex-1 text-sm font-bold">{f.label}</span>
              <div className="flex rounded-full bg-card-2 p-0.5 text-sm font-bold ring-1 ring-line">
                {(['Yes', 'No', ''] as const).map((o) => (
                  <button key={o || 'unset'} type="button" onClick={() => put(o)} aria-pressed={now === o}
                    className={'rounded-full px-3 py-1 ' + (now === o ? 'bg-ink text-paper' : 'text-muted hover:text-ink')}>{o || 'Not sure'}</button>
                ))}
              </div>
            </div>
          );
        }
        // A tag that holds several ("Can have more than one"): tap every one it has, from its list or what others use.
        if (f.kind === 'tag' && (f.many || tagValues(v).length > 1)) {
          const list = choicesOf(f);
          return (
            <div key={f.key} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label} <span className="font-normal text-muted">(tap every one it has)</span></span>
              <TagsPick value={v} choices={list} options={list.length ? list.map((c) => c.name) : used(f)} onChange={put} label={f.label} />
            </div>
          );
        }
        // A tag with a list of choices (set up in Set up): pick one, so every entry uses the same
        // words. A value from before the list stays as a choice of its own, so nothing is lost.
        const choices = f.kind === 'tag' ? choicesOf(f) : [];
        if (choices.length) {
          const listed = choices.some((c) => c.name.toLowerCase() === v.trim().toLowerCase());
          const picked = choices.find((c) => c.name.toLowerCase() === v.trim().toLowerCase());
          return (
            <div key={f.key} role="radiogroup" aria-label={f.label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label}</span>
              <div className="flex flex-wrap gap-1.5">
                {choices.map((c) => (
                  <Tip key={c.name} bare text={aboutParts(c.about).short || undefined}><button type="button" role="radio" aria-checked={picked === c} onClick={() => put(picked === c ? '' : c.name)}
                    className={'rounded-full px-3 py-1 text-sm font-bold ring-1 ' + (picked === c ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-ink')}>{c.name}</button></Tip>
                ))}
                {v.trim() && !listed && (
                  <Tip bare text="Not on the list. Tap to clear it"><button type="button" role="radio" aria-checked onClick={() => put('')}
                    className="rounded-full border border-dashed border-ink bg-card px-3 py-1 text-sm font-bold text-muted">{v} <span className="font-normal">(not on the list)</span></button></Tip>
                )}
              </div>
              {picked?.about && <span className="text-xs text-muted">{aboutParts(picked.about).short}</span>}
            </div>
          );
        }
        // Suggestions: what other characters use, and for a role or class the game's own classes
        // and common ones too. Typing narrows them to the ones that match.
        const roleish = /\b(role|class|job)\b/i.test(f.label);
        // A place or time pointing at a Block offers that Block's names (docs/blocks/entry-links.md).
        const placeTo = (f.kind === 'place' || f.kind === 'when') && pointsAway(f, block.id) && linkTo ? linkTo(f.to!) : undefined;
        // Picking over typing (Build 4): a tag, a place or a time is chosen from chips, most used first, with a box
        // to type a new one. A place or time pointing at a Block offers that Block's entries, the ones this Block's
        // entries already name first.
        if (f.kind === 'tag' || f.kind === 'place' || f.kind === 'when') {
          const named = (x?: string) => (x ? listItems(x)[0]?.name : undefined);
          const options = placeTo
            ? [...new Set([...byUse(values(f).map(named)).filter((n) => placeTo.names.some((x) => x.toLowerCase() === n.toLowerCase())), ...placeTo.names])]
            : [...new Set([...used(f), ...(roleish ? [...classes, ...COMMON_CLASSES] : [])])];
          return (
            <div key={f.key} role="group" aria-label={f.label} id={fid(part)} className={'grid gap-1.5' + hl(part)}>
              <span className="text-sm font-bold">{f.label}</span>
              <ChipPick value={placeTo ? named(v) ?? '' : v} options={options} onChange={put} label={f.label}
                more={placeTo ? `Find in ${placeTo.title || 'that Block'}` : undefined} />
              {placeTo && <NotBuilt name={named(v) ?? ''} target={placeTo} />}
            </div>
          );
        }
        const pool = f.kind === 'longtext' ? [] : [...new Set([...used(f), ...(roleish ? [...classes, ...COMMON_CLASSES] : [])])];
        const typed = v.trim().toLowerCase();
        const suggestions = pool.filter((s) => s !== v && (!typed || s.toLowerCase().includes(typed)));
        return (
          <label key={f.key} id={fid(part)} className={'grid gap-1' + hl(part)}>
            <span className="text-sm font-bold">{f.label}</span>
            {f.kind === 'longtext' ? (
              <textarea value={v} onChange={(e) => put(e.target.value)} rows={3} placeholder={PLACEHOLDER.longtext} className={input} />
            ) : (
              <input value={v} onChange={(e) => put(e.target.value)} type={f.kind === 'number' ? 'number' : 'text'} inputMode={f.kind === 'number' ? 'decimal' : undefined}
                placeholder={PLACEHOLDER[f.kind]} className={input} />
            )}
            {/* What others already use, one tap away, on one line that scrolls sideways. */}
            {suggestions.length > 0 && (
              <ScrollRow label="Suggestions" className="-mx-1 -my-1 flex gap-1.5 px-1 py-1">
                {suggestions.slice(0, 12).map((s) => (
                  <button key={s} type="button" onClick={() => put(s)} className="shrink-0 rounded-full bg-card px-2.5 py-0.5 text-xs font-bold ring-1 ring-line hover:ring-ink">{s}</button>
                ))}
              </ScrollRow>
            )}
          </label>
        );
      })}
    </>
  );
}

/**
 * A list as one row per item: a name and, if wanted, what it does (or, linking other
 * characters, who and how they know them). Written back as "Name: note" lines, which is
 * how the card reads them.
 */
function Rows({ text, onChange, links, item = false, single = false, away = false, target, names, label }: {
  text: string; onChange: (t: string) => void; links: boolean; item?: boolean;
  /** Links to another Block (an item's places): plain words, not "Which item" or "Who". */
  away?: boolean;
  /** The Block the names point at, to mark a name that's in no entry there yet. */
  target?: LinkTarget;
  /** One box per row, kept as written (a guide's Watch out: whole sentences, not names). */
  single?: boolean;
  names: string[]; label: string;
}) {
  // Items link other items, with how many ("Iron Ore: 3"); characters link people and how they know them.
  const who = links && !away ? (item ? 'Which item' : 'Who') : 'Name';
  const how = away ? 'A note' : links ? (item ? 'How many, or a note' : 'How they know them') : (item ? 'Details' : 'What it does');
  // Rows live here so an empty one (just added) stays until it's filled or removed.
  const [rows, setRows] = useState(() => {
    const items = single ? text.split('\n').map((l) => l.trim()).filter(Boolean).map((name) => ({ name, note: '' })) : links ? linkItems(text) : listItems(text);
    return items.length ? items : [{ name: '', note: '' }];
  });
  const write = (next: { name: string; note: string }[]) => {
    setRows(next);
    onChange(next.filter((r) => r.name.trim() || r.note.trim()).map((r) => (r.note.trim() ? `${r.name.trim()}: ${r.note.trim()}` : r.name.trim())).join('\n'));
  };
  const edit = (i: number, p: Partial<{ name: string; note: string }>) => write(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const listId = `names-${label.replace(/\W+/g, '-')}`;
  return (
    <div className="grid gap-1.5">
      {rows.map((r, i) => (
        <Fragment key={i}>
        <div className="flex gap-1.5">
          <input value={r.name} onChange={(e) => edit(i, { name: e.target.value })} list={links ? listId : undefined}
            placeholder={single ? 'One per row' : who} aria-label={single ? `${label} ${i + 1}` : `${label} ${i + 1}: ${who.toLowerCase()}`} className={input + ' min-w-0 py-1.5 ' + (single ? 'flex-1' : 'flex-[2] font-bold')} />
          {!single && (
            <input value={r.note} onChange={(e) => edit(i, { note: e.target.value })}
              placeholder={how} aria-label={`${label} ${i + 1}: ${how.toLowerCase()}`} className={input + ' min-w-0 flex-[3] py-1.5'} />
          )}
          <button type="button" onClick={() => write(rows.length > 1 ? rows.filter((_, j) => j !== i) : [{ name: '', note: '' }])} aria-label={`Remove ${r.name || 'this one'}`}
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-berry"><X size={15} aria-hidden="true" /></button>
        </div>
        {target && <NotBuilt name={r.name} target={target} />}
        </Fragment>
      ))}
      {links && <datalist id={listId}>{names.map((n) => <option key={n} value={n} />)}</datalist>}
      <button type="button" onClick={() => setRows([...rows, { name: '', note: '' }])}
        className="inline-flex items-center gap-1 justify-self-start rounded-full px-2.5 py-1 text-xs font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
        <Plus size={13} aria-hidden="true" /> Add another
      </button>
    </div>
  );
}

/** The game's symbols as chips to tick: an item keeps the ids of the ones ticked, one per line. */
function SymbolPicker({ text, onChange }: { text: string; onChange: (t: string) => void }) {
  const set = useGameSymbols();
  const on = symbolIds(text, set);
  if (!set.length) return <p className="text-sm text-muted">This game has no symbols yet. Add some in Game settings first.</p>;
  const flip = (id: string) => onChange((on.includes(id) ? on.filter((x) => x !== id) : [...on, id]).join('\n'));
  return (
    <div className="flex flex-wrap gap-1.5">
      {set.map((x) => (
        <button key={x.id} type="button" aria-pressed={on.includes(x.id)} onClick={() => flip(x.id)}
          className={'inline-flex h-8 items-center gap-1.5 rounded-full pl-1 pr-3 text-sm font-bold ring-1 ' + (on.includes(x.id) ? 'bg-ink text-white ring-ink' : 'bg-card ring-line hover:ring-ink')}>
          <SymbolBadge s={x} size={22} tip={false} />{x.name}
        </button>
      ))}
    </div>
  );
}

/** "Where to get it" as rows: the kind of source, then where. A line with no kind is kept as it was. */
function SourceRows({ text, onChange, kinds, label }: { text: string; onChange: (t: string) => void; kinds: SourceKind[]; label: string }) {
  const [rows, setRows] = useState(() => {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const p = sourceLine(l, kinds); return { kind: p.kind?.name ?? '', where: p.text }; });
    return lines.length ? lines : [{ kind: kinds[0]?.name ?? '', where: '' }];
  });
  const write = (next: { kind: string; where: string }[]) => {
    setRows(next);
    onChange(next.filter((r) => r.where.trim()).map((r) => (r.kind ? `${r.kind}: ${r.where.trim()}` : r.where.trim())).join('\n'));
  };
  const edit = (i: number, p: Partial<{ kind: string; where: string }>) => write(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div className="grid gap-1.5">
      {rows.map((r, i) => (
        <div key={i} className="flex gap-1.5">
          <select value={r.kind} onChange={(e) => edit(i, { kind: e.target.value })} aria-label={`${label} ${i + 1}: kind`} className={input + ' w-auto shrink-0 py-1.5 font-bold'}>
            {kinds.map((k) => <option key={k.name} value={k.name}>{k.name}</option>)}
            <option value="">No kind</option>
          </select>
          <input value={r.where} onChange={(e) => edit(i, { where: e.target.value })} placeholder="Where, and how" aria-label={`${label} ${i + 1}: where`} className={input + ' min-w-0 flex-1 py-1.5'} />
          <button type="button" onClick={() => write(rows.length > 1 ? rows.filter((_, j) => j !== i) : [{ kind: kinds[0]?.name ?? '', where: '' }])} aria-label={`Remove ${r.where || 'this one'}`}
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-berry"><X size={15} aria-hidden="true" /></button>
        </div>
      ))}
      <button type="button" onClick={() => setRows([...rows, { kind: kinds[0]?.name ?? '', where: '' }])}
        className="inline-flex items-center gap-1 justify-self-start rounded-full px-2.5 py-1 text-xs font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
        <Plus size={13} aria-hidden="true" /> Add another
      </button>
    </div>
  );
}

/** A Picture field: the picture as it's kept, whole, with Replace and Remove, or a button to add one. */
function PictureBox({ text, onChange, label, upload }: { text: string; onChange: (t: string) => void; label: string; upload?: Upload }) {
  const { picture } = pictureIn(text);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const got = async (f: File | undefined) => {
    if (!f || !upload) return;
    setBusy(true); setNote('');
    const res = await upload(f);
    setBusy(false);
    if (typeof res === 'string') setNote(res); else onChange(pictureMark(res.path, sizeOf(res)));
  };
  return (
    <div className="grid justify-items-start gap-2">
      {picture && (
        // eslint-disable-next-line @next/next/no-img-element -- the writer's own upload, any size
        <img src={pictureUrl(picture)} alt={`Picture for ${label}`} className="max-h-40 w-auto max-w-full rounded-xl object-contain ring-1 ring-line" />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => file.current?.click()} disabled={!upload || busy}
          className="btn-quiet inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold disabled:opacity-50">
          <ImagePlus size={15} aria-hidden="true" /> {busy ? 'Uploading…' : picture ? 'Replace' : 'Upload a picture'}
        </button>
        {picture && !busy && <button type="button" onClick={() => onChange('')} className="rounded-full px-2 py-1.5 text-sm font-bold text-muted hover:text-berry">Remove</button>}
      </div>
      <input ref={file} type="file" accept="image/*" hidden aria-label={`Upload a picture for ${label}`} onChange={(e) => { void got(e.target.files?.[0]); e.target.value = ''; }} />
      <span className={'text-xs ' + (note ? 'text-berry' : 'text-muted')} role={note ? 'alert' : undefined}>
        {note || (upload ? 'Shown whole, never cut. Game art is fine: say where it came from in Source.' : 'You can add a picture once you’re signed in.')}
      </span>
    </div>
  );
}

/**
 * A guide's steps, one row each: the words, then small buttons to move the step up or down,
 * cover it as a spoiler, add or change its picture, and take it out. Enter starts the next
 * step. Written back one line per step (src/lib/guides.ts), which is how the guide reads them.
 */
function StepRows({ text, list, onChange, label, upload }: { text: string; /** Choices or things to look up: no numbers, and called lines. */ list: boolean; onChange: (t: string) => void; label: string; upload?: Upload }) {
  const what = list ? 'line' : 'step';
  const [rows, setRows] = useState<Step[]>(() => {
    const steps = parseSteps(text);
    return steps.length ? steps : [{ text: '', spoiler: false }];
  });
  const [busy, setBusy] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const files = useRef<HTMLInputElement>(null);
  const picking = useRef(0);
  const box = (i: number) => `step-${label.replace(/\W+/g, '-')}-${i}`;
  const write = (next: Step[]) => { setRows(next); onChange(stepsText(next, list)); };
  const edit = (i: number, p: Partial<Step>) => write(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...rows];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    write(next);
  };
  const addAfter = (i: number) => {
    setRows([...rows.slice(0, i + 1), { text: '', spoiler: false }, ...rows.slice(i + 1)]);
    setTimeout(() => document.getElementById(box(i + 1))?.focus(), 0);
  };
  const pick = (i: number) => { picking.current = i; setNote(''); files.current?.click(); };
  const got = async (file: File | undefined) => {
    if (!file || !upload) return;
    const i = picking.current;
    setBusy(i);
    const res = await upload(file);
    setBusy(null);
    if (typeof res === 'string') setNote(res);
    else edit(i, { picture: res.path, size: sizeOf(res) });
  };
  const small = 'grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30';
  return (
    <div className="grid gap-2">
      <ol className="grid gap-2">
        {rows.map((r, i) => (
          <li key={i} className="grid gap-1.5 rounded-2xl bg-card p-2 ring-1 ring-line">
            <div className="flex items-start gap-2">
              <span className="mt-1.5 grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-paper">{list ? '•' : i + 1}</span>
              <RefArea id={box(i)} value={r.text} rows={2} oneLine onEnter={() => addAfter(i)} placeholder={list ? (i === 0 ? 'Spicy, for more visitors: a carrot' : 'And…') : i === 0 ? 'The first thing to do' : 'Then…'}
                aria-label={`${label}: ${what} ${i + 1}`}
                onChange={(t) => edit(i, { text: t })}
                className={input + ' min-w-0 flex-1 resize-y py-1.5' + (r.spoiler ? ' spoiler-cover' : '')} />
            </div>
            {r.picture && (
              <div className="ml-8 flex items-start gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- the writer's own upload, any size */}
                <img src={pictureUrl(r.picture)} alt={`Picture for ${what} ${i + 1}`} className={'max-h-28 w-auto max-w-[70%] rounded-xl object-contain ring-1 ring-line' + (r.spoiler ? ' blur-sm' : '')} />
                <button type="button" onClick={() => edit(i, { picture: undefined })} className="rounded-full px-2 py-1 text-xs font-bold text-muted ring-1 ring-line hover:text-berry">Remove picture</button>
              </div>
            )}
            <div className="ml-8 flex flex-wrap items-center gap-0.5">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${what} ${i + 1} up`} className={small}><ArrowUp size={15} aria-hidden="true" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move ${what} ${i + 1} down`} className={small}><ArrowDown size={15} aria-hidden="true" /></button>
              <button type="button" onClick={() => edit(i, { spoiler: !r.spoiler })} aria-pressed={r.spoiler}
                className={'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ' + (r.spoiler ? 'bg-ink text-paper' : 'text-muted hover:bg-card-2 hover:text-ink')}>
                <EyeOff size={13} aria-hidden="true" /> Spoiler
              </button>
              <Tip bare text={upload ? undefined : 'Sign in to add pictures'}><button type="button" onClick={() => pick(i)} disabled={!upload || busy !== null}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-muted hover:bg-card-2 hover:text-ink disabled:opacity-40">
                <ImagePlus size={13} aria-hidden="true" /> {busy === i ? 'Adding…' : r.picture ? 'Change picture' : upload ? 'Picture' : 'Picture (sign in)'}
              </button></Tip>
              <button type="button" onClick={() => write(rows.length > 1 ? rows.filter((_, j) => j !== i) : [{ text: '', spoiler: false }])} aria-label={`Remove ${what} ${i + 1}`}
                className={small + ' ml-auto hover:text-berry'}><X size={15} aria-hidden="true" /></button>
            </div>
          </li>
        ))}
      </ol>
      <input ref={files} type="file" accept="image/*" hidden onChange={(e) => { void got(e.target.files?.[0]); e.target.value = ''; }} />
      {note && <p role="status" className="text-sm text-berry">{note}</p>}
      <button type="button" onClick={() => addAfter(rows.length - 1)}
        className="inline-flex items-center gap-1 justify-self-start rounded-full px-2.5 py-1 text-xs font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
        <Plus size={13} aria-hidden="true" /> Add a {what}
      </button>
    </div>
  );
}

/**
 * A guide's write-up, one box per section: a heading (optional), the words (a blank line
 * starts a new paragraph), and small buttons to move the section, cover it as a spoiler,
 * add or change its picture, and take it out. Written back as the "Write-up" text
 * (src/lib/guides.ts), which is how the guide reads it.
 */
function WriteupRows({ text, onChange, label, upload }: { text: string; onChange: (t: string) => void; label: string; upload?: Upload }) {
  const blank = (): WriteSection => ({ heading: '', text: '', spoiler: false });
  const [rows, setRows] = useState<WriteSection[]>(() => {
    const sections = parseWriteup(text);
    return sections.length ? sections : [blank()];
  });
  const [busy, setBusy] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const files = useRef<HTMLInputElement>(null);
  const picking = useRef(0);
  const box = (i: number) => `section-${label.replace(/\W+/g, '-')}-${i}`;
  const write = (next: WriteSection[]) => { setRows(next); onChange(writeupText(next)); };
  const edit = (i: number, p: Partial<WriteSection>) => write(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...rows];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    write(next);
  };
  const add = () => {
    setRows([...rows, blank()]);
    setTimeout(() => document.getElementById(box(rows.length))?.focus(), 0);
  };
  const pick = (i: number) => { picking.current = i; setNote(''); files.current?.click(); };
  const got = async (file: File | undefined) => {
    if (!file || !upload) return;
    const i = picking.current;
    setBusy(i);
    const res = await upload(file);
    setBusy(null);
    if (typeof res === 'string') setNote(res);
    else edit(i, { picture: res.path, size: sizeOf(res) });
  };
  const small = 'grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30';
  return (
    <div className="grid gap-2">
      {rows.map((r, i) => (
        <div key={i} className="grid gap-1.5 rounded-2xl bg-card p-2 ring-1 ring-line">
          <input id={box(i)} value={r.heading} onChange={(e) => edit(i, { heading: e.target.value })}
            placeholder={i === 0 ? 'A heading (optional), like Early game' : 'A heading (optional)'} aria-label={`${label}: section ${i + 1} heading`}
            className={input + ' py-1.5 font-display font-bold'} />
          <RefArea value={r.text} onChange={(t) => edit(i, { text: t })} rows={4}
            placeholder={i === 0 ? 'Say it like you would to a friend. A blank line starts a new paragraph.' : 'A paragraph or two'}
            aria-label={`${label}: section ${i + 1} words`} className={input + ' resize-y py-1.5' + (r.spoiler ? ' spoiler-cover' : '')} />
          {r.picture && (
            <div className="flex items-start gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- the writer's own upload, any size */}
              <img src={pictureUrl(r.picture)} alt={`Picture for section ${i + 1}`} className={'max-h-28 w-auto max-w-[70%] rounded-xl object-contain ring-1 ring-line' + (r.spoiler ? ' blur-sm' : '')} />
              <button type="button" onClick={() => edit(i, { picture: undefined })} className="rounded-full px-2 py-1 text-xs font-bold text-muted ring-1 ring-line hover:text-berry">Remove picture</button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-0.5">
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move section ${i + 1} up`} className={small}><ArrowUp size={15} aria-hidden="true" /></button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move section ${i + 1} down`} className={small}><ArrowDown size={15} aria-hidden="true" /></button>
            <button type="button" onClick={() => edit(i, { spoiler: !r.spoiler })} aria-pressed={r.spoiler}
              className={'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ' + (r.spoiler ? 'bg-ink text-paper' : 'text-muted hover:bg-card-2 hover:text-ink')}>
              <EyeOff size={13} aria-hidden="true" /> Spoiler
            </button>
            <Tip bare text={upload ? undefined : 'Sign in to add pictures'}><button type="button" onClick={() => pick(i)} disabled={!upload || busy !== null}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-muted hover:bg-card-2 hover:text-ink disabled:opacity-40">
              <ImagePlus size={13} aria-hidden="true" /> {busy === i ? 'Adding…' : r.picture ? 'Change picture' : upload ? 'Picture' : 'Picture (sign in)'}
            </button></Tip>
            <button type="button" onClick={() => write(rows.length > 1 ? rows.filter((_, j) => j !== i) : [blank()])} aria-label={`Remove section ${i + 1}`}
              className={small + ' ml-auto hover:text-berry'}><X size={15} aria-hidden="true" /></button>
          </div>
        </div>
      ))}
      <input ref={files} type="file" accept="image/*" hidden onChange={(e) => { void got(e.target.files?.[0]); e.target.value = ''; }} />
      {note && <p role="status" className="text-sm text-berry">{note}</p>}
      <button type="button" onClick={add}
        className="inline-flex items-center gap-1 justify-self-start rounded-full px-2.5 py-1 text-xs font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
        <Plus size={13} aria-hidden="true" /> Add a section
      </button>
    </div>
  );
}
