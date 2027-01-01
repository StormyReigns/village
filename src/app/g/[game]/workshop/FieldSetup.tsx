'use client';

import { BuilderName } from '@/components/BuilderName';
import type { CreditPerson } from '@/lib/builder-credit';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import { AlignLeft, ArrowDown, ArrowUp, ChartColumn, ChevronDown, CircleCheck, Clock, Eye, EyeOff, FileText, GripVertical, Hash, Hourglass, ImageIcon, Info, Link2, List, ListOrdered, ListPlus, MapPin, Plus, Rows3, Sparkles, Star, Tag, ToggleRight, Trash2, Type, Users, X } from 'lucide-react';
import type { Block, FieldDef, FieldKind, Page, StatDef } from '@/data/pages';
import type { RouteOption } from '@/components/app/EntryPanel';
import { CharacterCard } from '@/components/app/CharacterCard';
import { GuideCard } from '@/components/app/Guides';
import { Piece } from '@/components/Piece';
import { Tip } from '@/components/Tip';
import { useWide } from './split';
import { EditorShell } from './EditorShell';
import { FieldSpot, FieldSpots } from '@/components/app/FieldSpot';
import { fieldPart } from '@/lib/changes';
import { findField } from './find-field';
import { browserClient } from '@/lib/supabase/browser';
import { deviceDraft } from '@/lib/device-draft';
import { appChanged } from '@/app/actions';
import { DESCRIPTION, TIER, besideText, choicesOf, hasPictures, toggleOptions, STATS, chartDefs, fieldsOf, hasFieldSetup, hasValue, withCommon, johnDoe, kindLabel, kindsFor, shownFields, spotOf, statKeyFor, valueOf } from '@/lib/fields';
import { ItemRowSample } from '@/components/app/Items';
import { BlockIcon } from '@/components/Icon';
import { useGameSymbols } from '@/components/GameSymbol';
import { categoryView } from '@/lib/items';
import { SOURCE_GLYPHS, SOURCE_PRESETS } from '@/lib/symbol-library';
import { FROM } from '@/lib/fields';
import { classShape } from '@/lib/classes';
import { ChoiceList } from './ChoiceList';
import { tagSymbols } from '@/lib/tag-symbols';
import { SampleMeter } from '@/components/app/CollectBoard';
import { orderField } from '@/lib/collect';
import { useDragSort } from './useDragSort';
import { backOf, bothOf, incomingFields, pointsAway, showableTags, withFromRows } from '@/lib/entry-links';
import { setupContent, type SetupPart } from '@/lib/setup-draft';
import { defaultViewOf, viewsOf, type BlockViewChoice } from '@/lib/block-views';
import { isLong, opensAsList } from '@/lib/cast';
import { WEEKDAYS, hourText, startsOver, type StartsOver } from '@/lib/starts-over';
import { DEADLINE, ROW_MAX, extraFields, groupField, listLook, rowFields } from '@/lib/fields';
import { FieldChips, FieldLines, FieldPictures, LeftChip, fieldText, hasDeadlines } from '@/components/app/ListFields';
import { EntryDetails } from '@/components/app/EntryPanel';
import { SampleRecipe } from '@/components/app/Recipes';
import { isRecipes } from '@/lib/recipes';
import { RecipeSetup } from './RecipeSetup';
import type { NewDraft } from './useWorkshop';
import { tagsOf } from '@/lib/tags';

const input = 'w-full rounded-xl bg-card px-2.5 py-1.5 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-sky';
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');

/**
 * Setting up a Characters or Items Block: which fields its cards have, what they're called,
 * their order, and which are spoilers, with "John Doe" (or a sample item, with its tile)
 * filled in beside it so builders see the card their choices make. Items also choose what
 * goes on the tile. Changing a Block changes it for everyone: moderators save it, and anyone
 * else signed in sends it as a Draft for votes (20261127000000_setup_drafts.sql). Opened from a
 * setup Draft's card, it shows that suggestion with its preview, to look at, not to save.
 */
export function FieldSetup({ gameId, block, blocks = [], routes, canSave, signedIn = false, postDraft, onSubmitted, proposal, onClose, onEditSymbols }: {
  gameId: string; block: Block & { page: Page };
  /** Every Block in the game, for what a links field can point at and what points here. */
  blocks?: (Block & { page: Page })[];
  routes: RouteOption[]; canSave: boolean;
  /** Not a moderator but signed in: "Submit for votes" sends the setup as a Draft. */
  signedIn?: boolean;
  postDraft?: (d: NewDraft) => Promise<{ error?: string; id?: string }>;
  onSubmitted?: (draftId: string) => void;
  /** A setup Draft being looked at: its fields and stats, and who suggested it. */
  proposal?: { setup: SetupPart; author: CreditPerson };
  onClose: () => void;
  /** Opens the game's settings at its symbols (Items: "Edit this game's symbols"). */
  onEditSymbols?: () => void;
}) {
  const incoming = incomingFields(blocks, block.id);
  const router = useRouter();
  // A setup saved as a draft on this device (closing with changes offers it) picks up here.
  // Kept on this device until it's saved or thrown away (device-draft.ts), per Block.
  const kept = deviceDraft<SetupDraft>({ game: gameId, kind: 'setup', block: block.id });
  const [saved] = useState(() => kept.read());
  // The field row opened to its details (name, kind, spoiler, order, and its kind's own settings).
  const [openRow, setOpenRow] = useState<string | null>(null);
  // Common fields added since this Block was set up are offered too, switched off.
  // Other sides shown here from links set up elsewhere get rows too, where builders put them (docs/blocks/entry-links.md).
  const start = () => withFromRows(withCommon(fieldsOf(block), block.type), block.fields, incoming);
  const proposed = proposal?.setup.fields ? { ...block, fields: proposal.setup.fields, stats: proposal.setup.stats ?? undefined } : null;
  const [fields, setFields] = useState<FieldDef[]>(() => proposed
    ? withFromRows(withCommon(fieldsOf(proposed), block.type), proposed.fields, incoming).map((f) => ({ ...f }))
    : saved?.fields ?? start().map((f) => ({ ...f })));
  // Each chart's stat names as typed, by the chart's key.
  const [names, setNames] = useState<Record<string, string>>(() => (!proposed && saved?.names) || Object.fromEntries(fieldsOf(proposed ?? block).filter((f) => f.kind === 'chart')
    .map((f) => [f.key, chartDefs(proposed ?? block, f).map((d) => d.label).join(', ')])));
  const [adding, setAdding] = useState<{ label: string; kind: FieldKind; symbols?: boolean }>({ label: '', kind: 'text' });
  // The field being looked at: a kind picked or a name typed for a new one, or a row opened. It leads the preview, on a sample card of
  // its own, and the preview goes to it (Matt, 2026-12-31: "Anytime I click on a field, I see the sample").
  const [trying, setTrying] = useState<{ /** A field the Block has; none is the one being added. */ field?: string } | null>(null);
  // Items: which way is better for each stat, and which are the headline numbers on every row (three at most),
  // by chart key and stat name. Starts from the Block's own.
  const [statMeta, setStatMeta] = useState<Record<string, Pick<StatDef, 'better' | 'headline'>>>(() => (!proposed && saved?.statMeta) || Object.fromEntries(fieldsOf(proposed ?? block)
    .filter((f) => f.kind === 'chart').flatMap((f) => chartDefs(proposed ?? block, f).map((d) => [`${f.key}|${d.label.toLowerCase()}`, { better: d.better, headline: d.headline }]))));
  // The view the Block opens in ('' while its Builders haven't chosen: the Block picks, as before).
  const [opensIn, setOpensIn] = useState<string>(() => (proposal && proposal.setup.view !== undefined ? proposal.setup.view : saved && !proposal ? saved.view : block.defaultView) ?? '');
  const gameSymbols = useGameSymbols(gameId);
  const [view, setView] = useState<'profile' | 'row'>('profile');
  // The tag whose list of choices is open in its panel, by its place in `fields`.
  const [listing, setListing] = useState<number | null>(null);
  const wide = useWide();
  const [note, setNote] = useState(proposal ? '' : saved ? 'Picked up the setup you saved as a draft.' : '');
  const [busy, setBusy] = useState(false);
  const color = `var(--${block.page.tint})`;
  // Items: tiles, and their own words, kinds and stat suggestions.
  const item = block.type === 'items';
  // Guides: the sample is a guide, shown as players read it.
  const guide = block.type === 'guide';
  // Checklists and Timelines: their own row or card, with the fields set up here added to it.
  const list = listLook(block);
  const check = block.type === 'checklist';
  // Shown as recipes: the board, the row and starting over have no say, so their settings aren't offered.
  const recipe = isRecipes({ type: block.type, fields }), rowed = check && !recipe;
  const [others, setOthers] = useState(false);
  // A tap on a part of the preview finds its field's row here. A recipe's rows are folded away but for its parts: one that's only there is opened first.
  const find = (part: string, e: MouseEvent<HTMLElement>) => {
    const rows = [...e.currentTarget.closest('[data-split]')?.querySelectorAll<HTMLElement>('[data-field-row]') ?? []];
    if (recipe && !others && !rows.some((r) => r.dataset.fieldRow === part) && (part === 'name' || fields.some((f) => fieldPart(f) === part))) flushSync(() => setOthers(true));
    findField(part, e);
  };
  const onRow = fields.filter((f) => !f.off && f.tile && f.key !== DEADLINE && f.key !== DESCRIPTION).length;
  const kinds = kindsFor(block.type);

  // Stat names become each chart's columns. Names already in use keep their key, so
  // entries keep their numbers.
  const defsFor = (f: FieldDef): StatDef[] => (names[f.key] ?? '').split(',').map((x) => x.trim()).filter(Boolean).map((label) => {
    const had = chartDefs(block, fieldsOf(block).find((o) => o.key === f.key) ?? f).find((d) => d.label.toLowerCase() === label.toLowerCase());
    const meta = statMeta[`${f.key}|${label.toLowerCase()}`];
    const base = had ? { ...had, label } : { key: statKeyFor(f, slug(label)), label, better: (STAT_PRESETS.find(([n]) => n.toLowerCase() === label.toLowerCase())?.[1] ?? 'high') as StatDef['better'] };
    const { headline: _h, ...rest } = base;
    void _h;
    return { ...rest, better: meta?.better ?? base.better, ...(meta?.headline ? { headline: true } : {}) };
  });
  // The Block's first chart keeps its stats on the Block; any other chart keeps its own.
  const first = fields.find((f) => f.key === STATS);
  const stats = first ? defsFor(first) : block.stats ?? [];
  const drafted = fields.map((f) => (f.kind === 'chart' && f.key !== STATS ? { ...f, stats: defsFor(f) } : f));
  const draft = { ...block, fields: drafted, stats, symbols: tagSymbols({ type: block.type, symbols: block.symbols, fields: drafted }) };
  // One it no longer has (a table once its numbers are gone) isn't kept.
  const views = viewsOf(draft);
  const opens = views.find((v) => v.id === opensIn)?.id ?? null;
  // Items: the sample shows a couple of the game's symbols, and sources with their kinds.
  const sample = (() => {
    const j = johnDoe(draft);
    if (!item) return j;
    return { ...j, sections: j.sections.map((x) => {
      const fd = drafted.find((d) => d.key === x.label);
      if (fd?.symbols) return { ...x, text: gameSymbols.slice(0, 2).map((g) => g.id).join('\n') };
      if (fd?.sources?.length) return { ...x, text: [`${fd.sources[0].name}: Some town market`, ...(fd.sources[1] ? [`${fd.sources[1].name}: Old mine`] : [])].join('\n') };
      return x;
    }) };
  })();
  const looked = trying?.field ? drafted.find((f) => f.key === trying.field) : undefined;
  const tried = trying && (looked || !trying.field) ? { field: looked } : null;
  // A Checklist groups by one field at most: picking one clears the others.
  const groupBy = (i: number, on: boolean) => { setFields(fields.map((f, j) => ({ ...f, group: j === i && on ? true : undefined, board: j === i && on ? f.board : undefined, ticked: j === i && on ? f.ticked : undefined }))); setNote(''); };
  // A Checklist that starts over keeps it on its deadline, switched off: such a list has none (src/lib/starts-over.ts).
  const over = check ? startsOver(draft) : undefined;
  const setOver = (o?: StartsOver) => {
    const was = fieldsOf(block).find((f) => f.key === DEADLINE);
    setFields(fields.map((f) => (f.key === DEADLINE ? { ...f, over: o, off: o ? true : was && !was.over ? was.off : undefined } : f)));
    setNote('');
  };
  // The board counts by one tag at most: picking one clears the others.
  const countBy = (i: number, on: boolean) => { setFields(fields.map((f, j) => ({ ...f, count: j === i && on ? true : undefined }))); setNote(''); };
  // What the Block has now, to tell whether anything would be lost by closing.
  const [baseline, setBaseline] = useState(() => JSON.stringify({ fields: start(), stats: block.stats ?? [], view: defaultViewOf(block) ?? null }));
  // A suggestion being looked at has nothing of yours to lose.
  const dirty = !proposal && JSON.stringify({ fields: drafted, stats, view: opens }) !== baseline;

  const patch = (i: number, p: Partial<FieldDef>) => { setFields(fields.map((f, j) => (j === i ? { ...f, ...p } : f))); setNote(''); };
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= fields.length) return;
    const next = [...fields];
    [next[i], next[j]] = [next[j], next[i]];
    setFields(next);
  };
  // Or drag a field by the grip at its left (useDragSort.ts, as Blocks are arranged on a Page). Rows show
  // in the dragged order while dragging; each keeps its place in `fields` for its own buttons.
  const sort = useDragSort(fields.map((f) => f.key), (keys) => setFields(keys.map((k) => fields.find((f) => f.key === k)!)));
  const rows = sort.ids.flatMap((k) => { const i = fields.findIndex((f) => f.key === k); return i < 0 ? [] : [{ f: fields[i], i }]; });
  const grip = (f: FieldDef) => (
    <button type="button" aria-label={`Move ${f.label}: drag, or use the up and down arrow keys`} {...sort.handle(f.key)}
      className="-ml-1.5 grid size-6 shrink-0 place-items-center rounded-full text-muted/70 hover:bg-card-2 hover:text-ink">
      <GripVertical size={15} aria-hidden="true" />
    </button>
  );
  const lifted = (f: FieldDef) => (sort.dragging === f.key ? ' relative z-10 bg-card shadow-soft ring-2 ring-ink' : '');
  // A field can go once no character has anything in it; until then it can be switched off.
  const used = (f: FieldDef) => block.entries.some((e) => hasValue(e, f));
  const add = () => {
    const label = adding.label.trim();
    if (!label) { setNote('Give the new field a name.'); return; }
    if (fields.some((f) => f.label.toLowerCase() === label.toLowerCase() || f.key.toLowerCase() === label.toLowerCase())) { setNote(`There's already a field called ${label}.`); return; }
    setFields([...fields, { key: label, label, kind: adding.kind, ...(adding.kind === 'playable' ? { options: toggleOptions({ label }) } : {}), ...(adding.symbols ? { symbols: true } : {}) }]);
    if (adding.kind === 'chart') setNames({ ...names, [label]: '' });
    setAdding({ label: '', kind: 'text' });
    // Back to the whole card, which now has the new field.
    setTrying(null);
    setNote('');
  };

  const save = async () => {
    if (fields.some((f) => !f.label.trim())) { setNote('Every field needs a name.'); return; }
    const db = browserClient();
    if (!db) { setNote('Sign in first.'); return; }
    setBusy(true);
    const { error } = await db.from('game_blocks').update({ fields: drafted.map((f) => ({ ...f, label: f.label.trim() })), stats: stats.length ? stats : null, ...(opens !== (block.defaultView ?? null) ? { default_view: opens } : {}) })
      .eq('game_id', gameId).eq('block_key', block.id);
    if (!error) {
      setBaseline(JSON.stringify({ fields: drafted, stats, view: opens }));
      kept.clear();
      await appChanged(gameId);
      router.refresh();
    }
    setBusy(false);
    setNote(error ? `Couldn't save: ${error.message}` : 'Saved. The app shows the new setup now.');
  };

  // Not a moderator: the setup goes to the Workshop as a Draft, with the setup it started from, so a
  // moderator never publishes it over a newer one.
  const submit = async () => {
    if (fields.some((f) => !f.label.trim())) { setNote('Every field needs a name.'); return; }
    if (!dirty) { setNote('Change something first: this is the setup the app has now.'); return; }
    if (!postDraft) return;
    setBusy(true);
    const content = setupContent(block, { fields: drafted.map((f) => ({ ...f, label: f.label.trim() })), stats: stats.length ? stats : null, ...(opens !== (block.defaultView ?? null) ? { view: opens } : {}) });
    const res = await postDraft({ blockKey: block.id, kind: 'opinion', title: content.name, content: content as never, source: '', theory: false, action: 'setup' });
    setBusy(false);
    if (res.error || !res.id) { setNote(/action_check/.test(res.error ?? '') ? 'Suggesting setups is almost ready: the database needs one more update.' : res.error ?? "Couldn't send it. Try again in a moment."); return; }
    kept.clear();
    onSubmitted?.(res.id);
  };

  return (
    <FieldSpots.Provider value={find}>
    <EditorShell
      label={`Set up ${block.title}`}
      title={<><span className="max-sm:sr-only">Set up </span>{block.title}</>}
      block={block}
      titleExtra={
        <Tip explain text="Every field is optional. Switch them on or off, rename them, put them in order, or add your own. Empty ones don't show on a card.">
          <button type="button" aria-label="How setting up works" className="grid size-7 place-items-center rounded-full text-muted hover:bg-card hover:text-ink">
            <Info size={17} aria-hidden="true" />
          </button>
        </Tip>
      }
      actions={proposal ? undefined : canSave ? (
        <button type="button" onClick={save} disabled={busy} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">{busy ? 'Saving…' : <>Save<span className="max-sm:sr-only"> setup</span></>}</button>
      ) : signedIn && postDraft ? (
        <button type="button" onClick={submit} disabled={busy} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">
          {busy ? 'Sending…' : 'Send'}
        </button>
      ) : undefined}
      note={note ? <p role="status" className={/^(Saved|Picked)/.test(note) ? 'text-leaf' : 'text-berry'}>{note}</p>
        : proposal ? <p className="text-muted">A suggestion by <BuilderName person={proposal.author} className="text-ink" />, with its preview. Vote on it in Drafts.</p> : undefined}
      onClose={onClose}
      dirty={dirty}
      onSaveDraft={() => { kept.save({ fields, names, statMeta, view: opensIn }); onClose(); }}
      onDiscard={() => { kept.clear(); onClose(); }}
      draftHint="Keep for later keeps this setup on this device, ready the next time you open Set up. Discard throws the changes away."
      tint={block.page.tint}
      sheetExtra={item || guide || list ? undefined :
        <div role="group" aria-label="Preview as" className="flex rounded-full bg-card p-0.5 text-xs font-bold ring-1 ring-line">
          {([['profile', 'Profile'], ['row', 'List row']] as const).map(([v, label]) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
              className={'rounded-full px-3 py-1 ' + (view === v ? 'bg-signal text-ink' : 'text-muted hover:text-ink')}>{label}</button>
          ))}
        </div>
      }
      editor={
        <>
        {views.length > 1 && <ViewSetup views={views} value={opens} auto={autoView(draft)} onPick={(v) => { setOpensIn(v ?? ''); setNote(''); }} />}
        {check && <RecipeSetup fields={fields} onChange={(next) => { setFields(next); setNote(''); }}
          sideName={(f) => incoming.find((y) => `${FROM}${y.key}` === f.key)?.label ?? f.label} />}
        {recipe && (
          <button type="button" onClick={() => { setOthers(!others); setTrying(null); }} aria-expanded={others} className="tap mb-3 inline-flex items-center gap-1.5 justify-self-start rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
            {others ? 'Fewer settings' : 'All fields: names, groups, order, your own'} <ChevronDown size={14} className={others ? 'rotate-180' : ''} aria-hidden="true" />
          </button>
        )}
        {rowed && <OverSetup over={over} dated={hasDeadlines({ ...block, fields: undefined }, DEADLINE)} onChange={setOver} />}
        {(!recipe || others) && <><ul className="grid rounded-2xl bg-card ring-1 ring-line">
          <li data-field-row="name" className="flex scroll-mt-12 items-center gap-2 rounded-t-2xl bg-card-2 px-3 py-2 text-sm">
            <span className="w-[62px] shrink-0" /><span className="font-bold">Name</span><span className="ml-auto text-xs text-muted">{recipe ? 'Every one has one, under its picture' : check ? 'Everything on the list has one: the bold line by its tick box' : block.type === 'timeline' ? 'Every part has one: the title of its card ("Part I: The mine" puts Part I above it)' : item ? 'Every item has one: on its row or in its grid, and the title of its full view' : block.type === 'classes' ? 'Every class has one: under its piece on the ladder, and the title of its card' : guide ? 'Every guide has one: its title in the list and at the top' : 'Every character has one: the big title on their card'}</span>
          </li>
          {rows.map(({ f, i }) => f.key.startsWith(FROM) ? (
            // An other side from a links field elsewhere: on or off, and where it sits; named over there.
            <li key={f.key} ref={sort.itemRef(f.key)} data-field-row={fieldPart(f)} className={'grid scroll-mt-12 gap-2 border-t border-line px-3 py-2 last:rounded-b-2xl ' + (f.off ? 'bg-card-2/60' : '') + lifted(f)}>
              <div className="flex items-center gap-2">
              {grip(f)}
              <button type="button" role="switch" aria-checked={!f.off} aria-label={`Show ${f.label}`} onClick={() => patch(i, { off: !f.off || undefined })}
                className={'relative h-5 w-9 shrink-0 rounded-full transition ' + (f.off ? 'bg-line' : 'bg-ink')}>
                <span className={'absolute top-0.5 size-4 rounded-full bg-card transition-all ' + (f.off ? 'left-0.5' : 'left-[1.15rem]')} />
              </button>
              {(() => {
                const x = incoming.find((y) => `${FROM}${y.key}` === f.key);
                return (
                  <span className={'grid min-w-0 flex-1 px-2.5 leading-tight' + (f.off ? ' text-muted' : '')}>
                    <span className="truncate text-sm font-bold">{x?.label ?? f.label}</span>
                    <span className="truncate text-xs text-muted">Worked out from {x ? `${x.where}'s ${x.field}` : 'another Block'}. Named in its Set up</span>
                  </span>
                );
              })()}
              <span className="hidden w-28 shrink-0 items-center justify-center gap-1 rounded-md bg-card-2 px-1 py-0.5 text-[11px] font-bold sm:flex"><Link2 size={11} aria-hidden="true" /> Other side</span>
              {item && <span className="size-8 shrink-0" />}
              <span className="size-8 shrink-0" />
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${f.label} up`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30"><ArrowUp size={15} aria-hidden="true" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label={`Move ${f.label} down`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30"><ArrowDown size={15} aria-hidden="true" /></button>
              <span className="size-8 shrink-0" />
              </div>
              {rowed && !f.off && incoming.find((y) => `${FROM}${y.key}` === f.key)?.ticks && (
                <LeftSetup f={f} onChange={(p, only) => { setFields(fields.map((x, j) => (j === i ? { ...x, ...p } : only ? { ...x, left: undefined, leftChip: undefined } : x))); setNote(''); }} />
              )}
            </li>
          ) : (
            <li key={f.key} ref={sort.itemRef(f.key)} data-field-row={fieldPart(f)} className={'grid scroll-mt-12 gap-2 border-t border-line px-3 py-2 last:rounded-b-2xl ' + (f.off ? 'bg-card-2/60' : '') + lifted(f)}>
              {/* Just the name, a show switch and drag (CLAUDE.md, "Workshop simplicity"); the rest opens on a tap. */}
              <div className="flex items-center gap-2">
                {grip(f)}
                <button type="button" role="switch" aria-checked={!f.off} aria-label={`Show ${f.label}`} disabled={Boolean(f.over)} onClick={() => patch(i, { off: !f.off || undefined })}
                  className={'relative h-5 w-9 shrink-0 rounded-full transition disabled:opacity-50 ' + (f.off ? 'bg-line' : 'bg-ink')}>
                  <span className={'absolute top-0.5 size-4 rounded-full bg-card transition-all ' + (f.off ? 'left-0.5' : 'left-[1.15rem]')} />
                </button>
                <button type="button" onClick={() => { const open = openRow !== f.key; setOpenRow(open ? f.key : null); setTrying(open ? { field: f.key } : null); }} aria-expanded={openRow === f.key}
                  className={'flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-card-2' + (f.off ? ' text-muted' : '')}>
                  <span className="min-w-0 flex-1 truncate text-sm font-bold">{f.label}</span>
                  {f.spoiler && <EyeOff size={14} className="shrink-0 text-berry" aria-label="Spoiler" />}
                  <ChevronDown size={15} className={'shrink-0 text-muted transition ' + (openRow === f.key ? 'rotate-180' : '')} aria-hidden="true" />
                </button>
              </div>
              {f.over && <p className="pl-[3.75rem] text-xs text-muted">A list that starts over has no deadlines.</p>}
              {/* An Items Block without Stats shows its items without columns (Build 5): say what turning them on gives. */}
              {item && f.key === STATS && f.off && <p className="pl-[3.75rem] text-xs text-muted">Turn on Stats to get columns you can sort and compare.</p>}
              {openRow === f.key && (
                <div className="grid gap-2 rounded-xl bg-card-2/50 p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input value={f.label} onChange={(e) => patch(i, { label: e.target.value })} aria-label="Field name" className={input + ' min-w-40 flex-1 font-bold'} />
                <span className="shrink-0 truncate rounded-md bg-card px-1.5 py-0.5 text-center text-[11px] font-bold">{f.symbols ? 'Symbols' : f.kind === 'links' && pointsAway(f, block.id) ? 'Links' : kindLabel(f.kind, block.type)}</span>
                {/* Checklists: whether it shows on each row too (two at most), beside the deadline. */}
                {rowed && (f.key === DEADLINE || f.key === DESCRIPTION || f.kind === 'longtext' || f.kind === 'picture' ? <Tip bare text={f.key === DEADLINE ? 'The deadline is always on the row' : 'Too big for the row: shown when it\'s tapped'}><span className="size-8 shrink-0" /></Tip> : (
                  <Tip bare text={f.tile ? 'On each row, and when it\'s tapped' : onRow >= ROW_MAX ? `The row is full (${ROW_MAX} things). Take one off to put this on` : 'Shown when tapped. Tap to put it on each row too'}><button type="button" onClick={() => patch(i, { tile: !f.tile || undefined })} aria-pressed={Boolean(f.tile)} aria-label={`${f.label} on each row`}
                    disabled={!f.tile && onRow >= ROW_MAX}
                    className={'grid size-8 shrink-0 place-items-center rounded-full disabled:opacity-30 ' + (f.tile && !f.off ? 'bg-signal text-ink' : 'text-muted/60 hover:text-ink')}>
                    <Rows3 size={15} aria-hidden="true" />
                  </button></Tip>
                ))}
                {f.kind === 'tier' ? <span className={'size-8 shrink-0' + (item ? ' sm:w-16' : '')} /> : <Tip bare text={f.spoiler ? 'Spoiler: hidden until tapped' : 'Not a spoiler'}><button type="button" onClick={() => patch(i, { spoiler: !f.spoiler || undefined })} aria-pressed={Boolean(f.spoiler)} aria-label={`${f.label} is a spoiler`}
                  className={'grid size-8 shrink-0 place-items-center rounded-full ' + (f.spoiler ? 'text-berry' : 'text-muted/60 hover:text-ink')}>
                  {f.spoiler ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                </button></Tip>}
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${f.label} up`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30"><ArrowUp size={15} aria-hidden="true" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label={`Move ${f.label} down`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30"><ArrowDown size={15} aria-hidden="true" /></button>
                {f.key !== DESCRIPTION && f.key !== STATS && f.kind !== 'tier' && !(check && f.key === DEADLINE) && !used(f) && (
                  <button type="button" onClick={() => setFields(fields.filter((_, j) => j !== i))} aria-label={`Remove ${f.label}`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-berry"><Trash2 size={15} aria-hidden="true" /></button>
                )}
                  </div>
              {f.kind === 'chart' && !f.off && (
                <div className="grid gap-1 text-xs">
                  <div className="flex items-center gap-2">
                    <label htmlFor={`stats-${block.id}-${slug(f.key)}`} className="flex-1 font-bold text-muted">Stat names, in order, separated by commas</label>
                    <StatSuggestions current={names[f.key] ?? ''} onPick={(v) => setNames({ ...names, [f.key]: v })} item={item} />
                  </div>
                  <input id={`stats-${block.id}-${slug(f.key)}`} value={names[f.key] ?? ''} onChange={(e) => setNames({ ...names, [f.key]: e.target.value })}
                    placeholder={item ? 'Might, Hit, Weight, Crit' : 'HP, Str, Mag, Dex, Spd, Lck, Def, Res'} className={input} />
                  {item && (() => {
                    // Items (docs/blocks/items.md): presets to add with one tap, which way is better, and the headline
                    // numbers every row shows (three at most; none starred means the first three).
                    const defs = defsFor(f);
                    const stars = defs.filter((d) => d.headline).length;
                    const meta = (d: StatDef, p: Partial<Pick<StatDef, 'better' | 'headline'>>) => { setStatMeta({ ...statMeta, [`${f.key}|${d.label.toLowerCase()}`]: { better: p.better ?? d.better, headline: 'headline' in p ? p.headline : d.headline } }); setNote(''); };
                    const have = defs.map((d) => d.label.toLowerCase());
                    return (
                      <>
                        <div className="flex flex-wrap gap-1">
                          {STAT_PRESETS.filter(([n]) => !have.includes(n.toLowerCase())).map(([n]) => (
                            <button key={n} type="button" onClick={() => setNames({ ...names, [f.key]: [...defs.map((d) => d.label), n].join(', ') })}
                              className="rounded-full bg-card px-2.5 py-0.5 font-bold ring-1 ring-line hover:ring-ink">+ {n}</button>
                          ))}
                        </div>
                        {defs.length > 0 && (
                          <ul className="grid rounded-xl bg-card ring-1 ring-line">
                            {defs.map((d) => (
                              <li key={d.key} className="flex items-center gap-2 border-t border-line px-2.5 py-1 first:border-t-0">
                                <span className="min-w-0 flex-1 truncate text-sm font-bold">{d.label}</span>
                                <button type="button" onClick={() => meta(d, { better: d.better === 'high' ? 'low' : 'high' })}
                                  className="rounded-md bg-card-2 px-2 py-0.5 font-bold text-muted hover:text-ink">{d.better === 'high' ? 'Higher is better' : 'Lower is better'}</button>
                                <Tip bare text={d.headline ? 'On every row. Tap to take it off' : stars >= 3 ? 'Three are on every row already: take a star off one first' : 'Put it on every row'}>
                                  <button type="button" aria-pressed={Boolean(d.headline)} aria-label={`${d.label} on every row`} disabled={!d.headline && stars >= 3}
                                    onClick={() => meta(d, { headline: !d.headline || undefined })}
                                    className={'grid size-8 place-items-center rounded-full disabled:opacity-30 ' + (d.headline ? 'text-ink' : 'text-muted/60 hover:text-ink')}>
                                    <Star size={16} aria-hidden="true" fill={d.headline ? 'var(--signal)' : 'none'} />
                                  </button>
                                </Tip>
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className="text-muted">{stars ? `${stars} of 3 on every row.` : 'No stars yet: the first three show on every row.'} Lower is better for things like Weight.</p>
                      </>
                    );
                  })()}
                  {/* Both are on unless switched off; with both off the chart only shows in the form. */}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={!f.noWeb} onChange={(e) => patch(i, { noWeb: !e.target.checked || undefined })} className="size-3.5 accent-[var(--color-ink)]" />
                      {/* Only the first chart with a web gets the spot by the name; the rest sit in their own section. */}
                      {f === fields.find((c) => c.kind === 'chart' && !c.off && (c === f || !c.noWeb)) ? 'Web chart, beside the name' : 'Web chart, in its own section'}
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={!f.noNumbers} onChange={(e) => patch(i, { noNumbers: !e.target.checked || undefined })} className="size-3.5 accent-[var(--color-ink)]" />
                      Number boxes, colored against everyone
                    </label>
                  </div>
                </div>
              )}
              {hasPictures(f) && !f.off && <PictureSetup f={f} onPick={(full) => patch(i, { full: full || undefined })} />}
              {/* Checklists: group the list by a place or tag when nothing in it has a deadline. */}
              {check && (f.kind === 'place' || f.kind === 'tag') && !f.off && (
                <div className="grid gap-1.5 text-xs text-muted">
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={Boolean(f.group)} onChange={(e) => groupBy(i, e.target.checked)} className="size-3.5 accent-[var(--color-ink)]" />
                    Group the list by {f.label}{over || recipe ? '' : ' when nothing on it has a deadline'}
                  </label>
                  {f.group && !recipe && orderField(draft) && <p>Each group goes by {orderField(draft)!.label}, the number on its rows, smallest first.</p>}
                  {/* Grouped: a long list shows as a board of tiles, one per choice (docs/blocks/checklist.md, the board). */}
                  {f.group && !over && !recipe && (
                    <label className="flex flex-wrap items-center gap-1.5">
                      Show it as a board of {f.label} tiles
                      <select value={f.board ?? ''} onChange={(e) => patch(i, { board: (e.target.value || undefined) as FieldDef['board'] })}
                        className="rounded-full bg-card px-2 py-0.5 font-bold text-ink ring-1 ring-line">
                        <option value="">when it&apos;s long (over 40)</option>
                        <option value="always">always</option>
                        <option value="never">never</option>
                      </select>
                    </label>
                  )}
                  {f.group && !over && !recipe && f.board !== 'never' && (
                    <label className="flex flex-wrap items-center gap-1.5">
                      The board calls what&apos;s ticked
                      <input value={f.ticked ?? ''} onChange={(e) => patch(i, { ticked: e.target.value || undefined })} placeholder="found" maxLength={20} aria-label="Word for a ticked thing"
                        className={input + ' w-28 py-0.5'} />
                      <span>(12 of 40 {f.ticked?.trim() || 'found'})</span>
                    </label>
                  )}
                  {/* Counting by the field the tiles group by would only repeat the tiles. */}
                  {f.kind === 'tag' && !f.group && !recipe && (
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={Boolean(f.count)} onChange={(e) => countBy(i, e.target.checked)} className="size-3.5 accent-[var(--color-ink)]" />
                      Count by {f.label} at the top of the board: a meter for each choice{f.count ? '. Rewards and sets go in its list' : ''}
                    </label>
                  )}
                  {f.kind === 'tag' && !f.group && !recipe && (
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={Boolean(f.filter)} onChange={(e) => patch(i, { filter: e.target.checked || undefined })} className="size-3.5 accent-[var(--color-ink)]" />
                      Players can filter the board by {f.label}{f.filter ? ': a chip for each choice. In its list, a choice can count as others (Either age as Child and Adult)' : ''}
                    </label>
                  )}
                </div>
              )}
              {(f.kind === 'list' || f.kind === 'links' || f.kind === 'place' || f.kind === 'when') && !f.off && !guide && (!list || check) && !f.symbols && !f.sources?.length && (
                <LinkSetup f={f} block={block} blocks={blocks} onChange={(p) => patch(i, p)} />
              )}
              {/* Symbols: picked from the game's set, never typed (docs/blocks/items.md). */}
              {f.symbols && !f.off && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="min-w-[12rem] flex-1 text-muted">Items pick from this game&apos;s {gameSymbols.length} symbols{gameSymbols.length ? `: ${gameSymbols.slice(0, 6).map((x) => x.name).join(', ')}${gameSymbols.length > 6 ? '…' : ''}` : '. It has none yet'}.</span>
                  {onEditSymbols && (
                    <button type="button" onClick={() => { if (dirty) kept.save({ fields, names, statMeta, view: opensIn }); onEditSymbols(); }} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-3 py-1 font-bold ring-1 ring-line hover:ring-ink">
                      <Sparkles size={13} aria-hidden="true" /> Edit this game&apos;s symbols
                    </button>
                  )}
                </div>
              )}
              {/* Items: lines that start with a kind of source ("Shop: Dagsion Armorer"), each with its glyph. */}
              {item && f.kind === 'list' && !f.symbols && !f.off && (
                <SourceSetup f={f} onChange={(p) => patch(i, p)} />
              )}
              {/* Items: how each category shows, Auto unless a builder pins it. */}
              {item && f.kind === 'tag' && !f.off && f.key === (block.filters?.[0] ?? fields.find((x) => x.kind === 'tag' && !x.off)?.key) && (
                <CategoryViews f={f} block={draft} onChange={(views) => patch(i, { views })} />
              )}
              {f.kind === 'tag' && !f.off && (() => {
                // A tag's list of choices, made in its own panel (ChoiceList.tsx).
                const list = choicesOf(f);
                const bands = block.type === 'classes' && classShape({ ...draft, entries: block.entries }).band === f.key;
                return (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="min-w-0 flex-1 text-muted">
                      {list.length
                        ? <><span className="font-bold text-ink">{bands ? 'Bands' : 'Choices'}:</span> {list.map((c) => c.name).join(' · ')}</>
                        : bands ? 'The ladder\'s bands. Make a list to put them in order and say what each takes.' : 'Anyone can type anything. Make a list and builders pick from it.'}
                    </span>
                    <button type="button" onClick={() => setListing(i)} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-3 py-1 font-bold ring-1 ring-line hover:ring-ink">
                      <ListPlus size={13} aria-hidden="true" /> {list.length ? 'Edit list' : 'Make a list'}
                    </button>
                  </div>
                );
              })()}
              {/* Not where each entry sits in one place: an Items category or rank, a Classes band. */}
              {f.kind === 'tag' && !f.off && !list && (f.many || !(
                (item && (/rank/i.test(f.key) || f.key === (block.filters?.[0] ?? fields.find((x) => x.kind === 'tag' && !x.off)?.key)))
                || (block.type === 'classes' && classShape({ ...draft, entries: block.entries }).band === f.key))) && (
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  <input type="checkbox" checked={Boolean(f.many)} onChange={(e) => patch(i, { many: e.target.checked || undefined })} className="size-3.5 accent-[var(--color-ink)]" />
                  Can have more than one
                </label>
              )}
              {f.kind === 'tag' && !f.off && !list && !guide && (
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  <input type="checkbox" checked={Boolean(f.named)} onChange={(e) => patch(i, { named: e.target.checked || undefined })} className="size-3.5 accent-[var(--color-ink)]" />
                  Say its name too, like “{f.label}: …”
                </label>
              )}
              {f.kind === 'tag' && !f.off && !list && !guide && <TagSetup f={f} block={block} blocks={blocks} onChange={(p) => patch(i, p)} />}
              {f.kind === 'tag' && f.many && !f.off && !list && !guide && <PairSetup f={f} fields={fields} onChange={(p) => patch(i, p)} />}
              {f.kind === 'playable' && !f.off && (
                <div className="grid gap-1 text-xs">
                  <span className="font-bold text-muted">The two choices</span>
                  <div className="flex gap-2">
                    {toggleOptions(f).map((o, k) => (
                      <input key={k} value={o} aria-label={k === 0 ? 'First choice (green)' : 'Second choice (red)'}
                        onChange={(e) => { const next = [...toggleOptions(f)] as [string, string]; next[k] = e.target.value; patch(i, { options: next }); }}
                        className={input + ' min-w-0 flex-1 ' + (k === 0 ? 'text-leaf' : 'text-berry')} />
                    ))}
                  </div>
                </div>
              )}
                </div>
              )}
            </li>
          ))}
        </ul>

        <div className="grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-line">
          <p className="flex items-center gap-1.5 text-sm font-bold"><Plus size={15} aria-hidden="true" /> Add your own field</p>
          {/* Pick how it looks first, by a symbol and a plain line each, and see it on a sample card right away; then
              name it (Matt, 2026-12-15: "hard to understand what the field is or what it looks like before I start"). */}
          <p id="kind-label" className="text-xs font-bold uppercase tracking-wide text-muted">How should it look?</p>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-labelledby="kind-label">
            {[...kinds.map((k) => ({ kind: k.kind, label: k.label, symbols: false })), ...(item ? [{ kind: 'list' as FieldKind, label: 'Symbols', symbols: true }] : [])].map((k) => {
              const on = k.symbols ? Boolean(adding.symbols) : adding.kind === k.kind && !adding.symbols;
              const Icon = k.symbols ? Sparkles : KIND_ICONS[k.kind] ?? Type;
              return (
                <button key={k.symbols ? 'symbols' : k.kind} type="button" role="radio" aria-checked={on}
                  onClick={() => { setAdding({ ...adding, kind: k.kind, symbols: k.symbols || undefined }); setTrying({}); }}
                  className={'flex items-start gap-2 rounded-xl px-2.5 py-2 text-left ring-1 ' + (on ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-ink')}>
                  <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold leading-tight">{k.label}</span>
                    <span className={'block text-xs leading-snug ' + (on ? 'text-paper/75' : 'text-muted')}>{k.symbols ? "Picked from the game's symbols" : KIND_SHORT[k.kind]}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {!trying && <p className="text-xs text-muted">Tap one to see it on a sample card.</p>}
          <p className="text-xs text-muted">{adding.symbols ? "Symbols from this game's set, like Fire or Effective vs cavalry: picked, never typed" : kinds.find((k) => k.kind === adding.kind)?.hint}.</p>
          <div className="flex flex-wrap gap-2">
            <input value={adding.label} onChange={(e) => { setAdding({ ...adding, label: e.target.value }); setTrying({}); }} onKeyDown={(e) => { if (e.key === 'Enter') add(); }}
              placeholder={`Its name, e.g. ${(item ? ITEM_EXAMPLE_NAMES[adding.kind] : guide ? GUIDE_EXAMPLE_NAMES[adding.kind] : undefined) ?? EXAMPLE_NAMES[adding.kind]}`}
              aria-label="New field name" className={input + ' min-w-40 flex-1'} />
            <button type="button" onClick={add} className="rounded-full bg-ink px-4 py-1.5 text-sm font-bold text-paper">Add</button>
          </div>
        </div></>}

          {!canSave && !proposal && (
            <p className="text-sm text-muted">{signedIn
              ? "A Block's setup changes it for everyone. Send yours for votes, and a moderator puts it in the app."
              : "A Block's setup changes it for everyone. Try things here and see the preview; sign in to send yours for votes."}</p>
          )}
          {listing !== null && fields[listing] && (() => {
            const f = fields[listing];
            const counts = new Map<string, number>();
            for (const e of block.entries) {
              if (!e.header) for (const v of tagsOf(e, f.key)) counts.set(v, (counts.get(v) ?? 0) + 1);
            }
            return (
              <ChoiceList label={f.label} choices={f.choices} used={[...counts]}
                bands={block.type === 'classes' && classShape({ ...draft, entries: block.entries }).band === f.key}
                counted={check && Boolean(f.count)}
                filtering={check && Boolean(f.filter)}
                symbols={item && f.kind === 'tag' && !f.many}
                onClose={() => setListing(null)}
                onDone={(choices) => { patch(listing, { choices: choices.length ? choices : undefined }); setListing(null); }} />
            );
          })()}
        </>
      }
      previewShows={tried ? tried.field ? `field ${tried.field.key}` : `new ${adding.symbols ? 'symbols' : adding.kind}` : undefined}
      previewLead={tried && (
        <div className="mb-3 grid gap-3">
          <KindExample {...(tried.field ? { label: tried.field.label, kind: tried.field.kind, field: tried.field, sample } : adding)} block={{ ...block, stats }} routes={routes} color={color} />
          {!wide && <button type="button" onClick={() => setTrying(null)} className="justify-self-start rounded-full bg-card px-3 py-1 text-xs font-bold ring-1 ring-line">Show the whole card</button>}
        </div>
      )}
      preview={tried && !wide ? null : list ? (
        // A Checklist row or a Timeline card as the app draws it, then what tapping it shows.
        <div className="grid gap-3">
          <div className="rounded-2xl bg-card p-3 ring-1 ring-line">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{recipe ? 'In the grid' : check ? 'On the list' : 'In order'}</p>
            {recipe ? <SampleRecipe entry={sample} block={draft} color={color} /> : check ? <SampleChecklistRow sample={sample} draft={draft} color={color} /> : <SampleTimelineCard sample={sample} draft={draft} color={color} />}
          </div>
          {check && (
            <div className="rounded-2xl bg-card p-3 ring-1 ring-line md:p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Tapped</p>
              <EntryDetails entry={sample} block={draft} route="all" routes={routes} color={color} />
            </div>
          )}
        </div>
      ) : guide ? (
        <div className="rounded-2xl bg-card p-3 ring-1 ring-line md:p-4">
          <GuideCard entry={sample} block={draft} route="all" routes={routes} color={color} sample />
        </div>
      ) : item ? (
        // Items: the row as it reads in a detailed section (opened, so every part shows), then the full view.
        <div className="grid gap-3">
          <div className="rounded-2xl bg-card p-3 ring-1 ring-line">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">Row</p>
            <ItemRowSample e={{ ...sample, id: 'sample' }} block={{ ...draft, id: 'sample', entries: [] } as Block} color={color} />
          </div>
          <div className="rounded-2xl bg-card p-3 ring-1 ring-line md:p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Full view</p>
            <CharacterCard entry={sample} block={draft} route="all" routes={routes} color={color} sample size={wide ? 96 : 64} />
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-card p-3 ring-1 ring-line md:p-4">
          {view === 'profile' ? (
            <CharacterCard entry={sample} block={draft} route="all" routes={routes} color={color} sample size={wide ? 120 : 76} />
          ) : (
            <SampleRow draft={draft} />
          )}
        </div>
      )}
      aside={
        <p className="text-xs text-muted">Made-up values, so you can see each field&apos;s place. Spoiler fields show covered, the way players first see them.{item && ' The grid button on a field puts it on the tile too.'}</p>
      }
    />
    </FieldSpots.Provider>
  );
}

/** What a Block opens as while its Builders haven't chosen, in the words of its views. */
const autoView = (block: Block) => (block.type === 'characters' ? (isLong(block) ? 'Grid, since there are so many' : opensAsList(block) ? 'List, since there are many' : 'Profiles, List past 12, or Grid past 60') : block.type === 'classes' ? 'Ladder' : 'List');

/** How big a field's pictures show (docs/blocks/pictures.md). */
function PictureSetup({ f, onPick }: { f: FieldDef; onPick: (full: boolean) => void }) {
  return (
    <div className="grid gap-1 text-xs">
      <div role="radiogroup" aria-label={f.kind === 'picture' ? `How big ${f.label} shows` : `How big the pictures in ${f.label} show`} className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 font-bold text-muted">{f.kind === 'picture' ? 'Shows as' : 'Its pictures show as'}</span>
        {([[false, 'Thumbnail'], [true, 'Full width']] as const).map(([full, label]) => (
          <button key={label} type="button" role="radio" aria-checked={Boolean(f.full) === full} onClick={() => onPick(full)}
            className={'rounded-full px-3 py-1 text-sm font-bold ring-1 pointer-coarse:min-h-11 ' + (Boolean(f.full) === full ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-ink')}>{label}</button>
        ))}
      </div>
      <p className="text-muted">{f.full ? 'As wide as the card, whole.' : 'Small, in its place.'} A tap opens it over the screen either way.</p>
    </div>
  );
}

/** The view the Block opens in on every visit (src/lib/block-views.ts). Auto leaves it to the Block. */
function ViewSetup({ views, value, auto, onPick }: { views: BlockViewChoice[]; value: string | null; auto: string; onPick: (v: string | null) => void }) {
  return (
    <div role="radiogroup" aria-label="Default view" className="mb-3 grid gap-1.5 rounded-2xl bg-card px-3 py-2.5 ring-1 ring-line">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-sm font-bold">Default view</span>
        {[{ id: null, label: 'Auto' }, ...views].map((v) => (
          <button key={v.id ?? ''} type="button" role="radio" aria-checked={value === v.id} onClick={() => onPick(v.id)}
            className={'tap rounded-full px-3 py-1 text-sm font-bold ring-1 ' + (value === v.id ? 'bg-signal text-ink ring-signal' : 'bg-card ring-line hover:ring-ink')}>{v.label}</button>
        ))}
      </div>
      <p className="text-xs text-muted">{value ? 'It opens this way on every visit. Players can still switch.' : `Now: ${auto}.`}</p>
    </div>
  );
}

/** Whether a Checklist starts over, when, and by whose clock (docs/blocks/checklist.md, "A list that starts over"). */
function OverSetup({ over, dated, onChange }: { over?: StartsOver; dated: boolean; onChange: (o?: StartsOver) => void }) {
  const pick = 'min-h-9 rounded-full bg-card px-2.5 py-1 font-bold text-ink ring-1 ring-line disabled:opacity-50';
  const from = { every: 'day' as const, at: 0, ...over };
  return (
    <div className="mb-3 grid gap-1.5 rounded-2xl bg-card px-3 py-2.5 text-sm ring-1 ring-line">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 font-bold">Starts over
          <select aria-label="Starts over" value={over?.every ?? ''} disabled={dated && !over} className={pick}
            onChange={(e) => onChange(e.target.value === 'day' ? { ...from, every: 'day', day: undefined } : e.target.value === 'week' ? { ...from, every: 'week', day: from.day ?? 1 } : undefined)}>
            <option value="">never</option><option value="day">every day</option><option value="week">every week</option>
          </select>
        </label>
        {over && <>
          {over.every === 'week' && (
            <select aria-label="On which day" value={over.day} onChange={(e) => onChange({ ...over, day: Number(e.target.value) })} className={pick}>
              {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          )}
          <select aria-label="At what time" value={over.at} onChange={(e) => onChange({ ...over, at: Number(e.target.value) })} className={pick}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourText(h)}</option>)}
          </select>
          <select aria-label="By whose clock" value={over.utc ? 'utc' : ''} onChange={(e) => onChange({ ...over, utc: e.target.value ? true : undefined })} className={pick}>
            <option value="">by the player&apos;s clock</option><option value="utc">UTC, for everyone at once</option>
          </select>
        </>}
      </div>
      <p className="text-xs text-muted">{dated && !over ? 'Something on this list has a deadline, so it can’t start over.'
        : over ? `Every box is empty again at that time. ${over.utc ? 'For online games that reset for everyone at the same moment.' : 'For games that go by the console’s own clock.'}`
          : 'For daily or weekly things: every box empties by itself.'}</p>
    </div>
  );
}

/** A Checklist's sample row, as the app draws it: the tick box, the name, the deadline and the row's fields. */
function SampleChecklistRow({ sample, draft, color }: { sample: ReturnType<typeof johnDoe>; draft: Block; color: string }) {
  const deadline = fieldsOf(draft).find((f) => f.key === DEADLINE && !f.off);
  const when = deadline ? fieldText(sample, deadline) : '';
  const by = groupField(draft);
  const counted = draft.fields?.find((f) => f.key.startsWith(FROM) && !f.off && f.left);
  return (
    <div className="grid gap-2">
      <SampleMeter block={draft} color={color} soft="bg-card" />
      {by && <FieldSpot k={fieldPart(by)}><p className="px-1 text-sm"><span className="font-bold">{fieldText(sample, by) || by.label}</span> <span className="text-muted">1 of 3 left{startsOver(draft) ? '' : ' (when nothing has a deadline)'}</span></p></FieldSpot>}
      <div className="flex items-start gap-3 rounded-2xl bg-card-2 p-3 ring-1 ring-line">
        <Piece size={44} color={color} outline />
        <div className="min-w-0 flex-1">
          <FieldSpot k="name" inline><span className="block font-bold leading-tight">{sample.name}</span></FieldSpot>
          {when && deadline && (
            <FieldSpot k={fieldPart(deadline)} inline><span className="mt-1 inline-flex items-start gap-1 rounded-lg bg-card px-2 py-0.5 text-sm ring-1 ring-line">
              <Hourglass size={13} className="mt-1 shrink-0" style={{ color }} aria-hidden="true" /> <span>{when}</span>
            </span></FieldSpot>
          )}
          <div className="flex flex-wrap gap-x-1.5"><FieldChips entry={sample} fields={rowFields(draft)} tint={color} /></div>
          {counted?.left?.trim() && <FieldSpot k={fieldPart(counted)} inline><LeftChip text={`1 of 2 ${counted.left.trim()}`} /></FieldSpot>}
        </div>
      </div>
    </div>
  );
}

/** A Timeline's sample card, as the app draws it: its place in the order, the title, the fields, the description. */
function SampleTimelineCard({ sample, draft, color }: { sample: ReturnType<typeof johnDoe>; draft: Block; color: string }) {
  const [part, title] = sample.name.includes(': ') ? sample.name.split(/: (.*)/) : ['', sample.name];
  const about = fieldsOf(draft).find((f) => f.key === DESCRIPTION && !f.off);
  return (
    <div className="relative pl-12">
      <span className="absolute left-0 top-3"><Piece size={44} color={color}>{sample.order}</Piece></span>
      <article className="rounded-2xl bg-card-2 p-4 ring-1 ring-line">
        {part && <p className="text-xs font-bold uppercase tracking-wide" style={{ color }}>{part}</p>}
        <FieldSpot k="name"><h3 className="font-display text-xl leading-tight">{title}</h3></FieldSpot>
        <FieldLines entry={sample} fields={extraFields(draft)} />
        {about && sample.description && <FieldSpot k={fieldPart(about)}><p className="mt-1.5 leading-relaxed">{sample.description}</p></FieldSpot>}
        <FieldPictures entry={sample} fields={extraFields(draft)} title={draft.title} />
      </article>
    </div>
  );
}

/** Block types whose entries a links field can point at. A Timeline too (2026-12-19), so a Time of arrival can
 *  point at the Story's chapters. */
const LINKABLE = new Set(['characters', 'items', 'classes', 'collection', 'checklist', 'guide', 'timeline']);

/**
 * Under a list or links field: what its names point at (nothing, this Block, or another Block in the
 * game), and what the other side is called on the cards it names (docs/blocks/entry-links.md). The
 * lines stay "Name: note" either way, so switching keeps every entry's value. A place (Location) can
 * point at another Block too: then its one name, under the card's name with a pin, opens that entry.
 */
function LinkSetup({ f, block, blocks, onChange }: { f: FieldDef; block: Block & { page: Page }; blocks: (Block & { page: Page })[]; onChange: (p: Partial<FieldDef>) => void }) {
  // A place or a time (Time of arrival) names one entry, under the card's name.
  const place = f.kind === 'place' || f.kind === 'when';
  const at = f.kind === 'list' || (place && !f.to) ? '' : !f.to || f.to === block.id ? '@self' : f.to;
  const others = blocks.filter((b) => b.id !== block.id && LINKABLE.has(b.type));
  const target = at === '@self' ? block : others.find((b) => b.id === at);
  const name = (b: Block & { page: Page }) => (b.page.title === b.title ? b.title : `${b.page.title} · ${b.title}`);
  const pick = (v: string) => onChange(place ? { to: v || undefined } : v === '' ? { kind: 'list', to: undefined } : v === '@self' ? { kind: 'links', to: undefined } : { kind: 'links', to: v, both: undefined });
  const both = at === '@self' && bothOf(f, block.id);
  const fallback = backOf({ ...f, back: undefined, both: false }, block.id);
  return (
    <div className="grid gap-1.5 text-xs">
      <label className="flex flex-wrap items-center gap-2">
        <span className="font-bold text-muted">{place ? 'The name points at' : 'Names point at'}</span>
        <select value={at} onChange={(e) => pick(e.target.value)} className={input + ' w-auto min-w-0 flex-1 py-1'}>
          <option value="">{place ? 'Nothing: just words' : 'Nothing: a plain list'}</option>
          {!place && <option value="@self">This Block ({block.title})</option>}
          {others.map((b) => <option key={b.id} value={b.id}>{name(b)}</option>)}
        </select>
      </label>
      {at === '@self' && (
        <label className="flex items-center gap-1.5 text-muted">
          <input type="checkbox" checked={both} onChange={(e) => onChange({ both: e.target.checked })} className="size-3.5 accent-[var(--color-ink)]" />
          Both ways, under this name (Alice lists Bob, so Bob shows Alice too)
        </label>
      )}
      {target && !both && (
        <label className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-muted">On {at === '@self' ? 'the cards it names' : `${target.title} cards`}, called</span>
          <input value={f.back ?? ''} onChange={(e) => onChange({ back: e.target.value || undefined })} placeholder={fallback ?? 'Not shown'}
            aria-label={`What ${f.label} is called on the other side`} className={input + ' w-auto min-w-32 flex-1 py-1'} />
        </label>
      )}
    </div>
  );
}

/** Under a tag: another Block whose entries with the same value a tap on it shows too (docs/blocks/entry-links.md,
 *  "Tags that connect"). Not there until another Block has a tag. */
function TagSetup({ f, block, blocks, onChange }: { f: FieldDef; block: Block & { page: Page }; blocks: (Block & { page: Page })[]; onChange: (p: Partial<FieldDef>) => void }) {
  const picks = blocks.filter((b) => b.id !== block.id && hasFieldSetup(b)).flatMap((b) => showableTags(b).map((t) => ({ block: b.id, tag: t.key, name: `${b.title}, by ${t.label}` })));
  if (!picks.length) return null;
  const at = picks.findIndex((p) => p.block === f.shows?.block && p.tag === f.shows.tag);
  return (
    <label className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-bold text-muted">Tapping one also shows</span>
      <select value={at} onChange={(e) => { const p = picks[Number(e.target.value)]; onChange({ shows: p ? { block: p.block, tag: p.tag } : undefined }); }} className={input + ' w-auto min-w-0 flex-1 py-1'}>
        <option value={-1}>Nothing more</option>
        {picks.map((p, i) => <option key={`${p.block}.${p.tag}`} value={i}>{p.name}</option>)}
      </select>
    </label>
  );
}

/** Under a tag that holds several: a list on every card of who shares the most of them (docs/blocks/entry-links.md, "Goes well with"). */
function PairSetup({ f, fields, onChange }: { f: FieldDef; fields: FieldDef[]; onChange: (p: Partial<FieldDef>) => void }) {
  const tags = fields.filter((x) => x.kind === 'tag' && !x.off && x.key !== f.key);
  const p = f.pairs;
  return (
    <div className="grid gap-1.5 text-xs text-muted">
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={Boolean(p)} onChange={(e) => onChange({ pairs: e.target.checked ? { label: 'Goes well with' } : undefined })} className="size-3.5 accent-[var(--color-ink)]" />
        Cards list who shares the most of these
      </label>
      {p && (
        <>
          <label className="flex flex-wrap items-center gap-2 pl-5">
            <span className="font-bold">Called</span>
            <input value={p.label} onChange={(e) => onChange({ pairs: { ...p, label: e.target.value } })} onBlur={() => { if (!p.label.trim()) onChange({ pairs: { ...p, label: 'Goes well with' } }); }}
              maxLength={40} aria-label="Name of the list" className={input + ' w-auto min-w-32 flex-1 py-1'} />
          </label>
          {tags.length > 0 && (
            <label className="flex flex-wrap items-center gap-2 pl-5">
              <span className="font-bold">Only with the same</span>
              <select value={p.same ?? ''} onChange={(e) => onChange({ pairs: { ...p, same: e.target.value || undefined } })} className={input + ' w-auto min-w-0 flex-1 py-1'}>
                <option value="">Anything: everyone counts</option>
                {tags.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
          )}
          <label className="flex flex-wrap items-center gap-2 pl-5">
            <span className="font-bold">Players can tick</span>
            <select value={p.most ?? ''} onChange={(e) => onChange({ pairs: { ...p, most: Number(e.target.value) || undefined } })} className={input + ' w-auto min-w-0 flex-1 py-1'}>
              <option value="">None: just the list</option>
              {[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>A group of up to {n}, to see what suits them all</option>)}
            </select>
          </label>
        </>
      )}
    </div>
  );
}

/** Under an other side on a Checklist: count who's left of it on each row, in the Builder's words (docs/blocks/checklist.md). */
function LeftSetup({ f, onChange }: { f: FieldDef; /** `only`: this is the one counted, so any other stops. */ onChange: (p: Partial<FieldDef>, only?: boolean) => void }) {
  return (
    <div className="grid gap-1.5 pl-2 text-xs text-muted">
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={f.left !== undefined} onChange={(e) => onChange(e.target.checked ? { left: 'to find' } : { left: undefined, leftChip: undefined }, e.target.checked)} className="size-3.5 accent-[var(--color-ink)]" />
        Count on each row how many of these the player hasn&apos;t ticked yet
      </label>
      {f.left !== undefined && (
        <>
          <label className="flex flex-wrap items-center gap-1.5">
            In these words: 1 of 2
            <input value={f.left} onChange={(e) => onChange({ left: e.target.value })} placeholder="to find" maxLength={24} aria-label="Words for who's left" className={input + ' w-32 py-0.5'} />
          </label>
          <label className="flex flex-wrap items-center gap-1.5">
            The filter for them is called
            <input value={f.leftChip ?? ''} onChange={(e) => onChange({ leftChip: e.target.value || undefined })} placeholder={`Still some ${f.left.trim() || 'to find'}`} maxLength={40} aria-label="Name of the filter" className={input + ' w-48 py-0.5'} />
          </label>
        </>
      )}
    </div>
  );
}

/** A setup kept on this device until it's saved or thrown away. */
type SetupDraft = { view?: string; fields: FieldDef[]; names: Record<string, string>; statMeta?: Record<string, Pick<StatDef, 'better' | 'headline'>> };

/** Stat sets common in fantasy and adventure games, to start from instead of typing. */
const STAT_SETS: { name: string; stats: string }[] = [
  { name: 'Tactics RPG', stats: 'HP, Str, Mag, Dex, Spd, Lck, Def, Res' },
  { name: 'Classic RPG', stats: 'HP, MP, Atk, Def, Mag, Spd' },
  { name: 'Tabletop', stats: 'Str, Dex, Con, Int, Wis, Cha' },
  { name: 'Action RPG', stats: 'Vigor, Mind, Endurance, Strength, Dexterity, Intelligence, Faith' },
  { name: 'Monster battler', stats: 'HP, Atk, Def, Sp. Atk, Sp. Def, Speed' },
];
const ONE_STATS = ['HP', 'MP', 'Atk', 'Def', 'Mag', 'Res', 'Spd', 'Lck', 'Move'];

/** Items' stat presets (Matt, 2026-12-13), with which way is better. */
const STAT_PRESETS: [string, 'high' | 'low'][] = [['Might', 'high'], ['Weight', 'low'], ['Hit', 'high'], ['Crit', 'high'], ['Range', 'high'], ['Uses', 'high'], ['Worth', 'high']];

/** A list field's kinds of source (Shop, Dungeon, Drop, Craft to start, and the game's own), each with a glyph. */
function SourceSetup({ f, onChange }: { f: FieldDef; onChange: (p: Partial<FieldDef>) => void }) {
  const kinds = f.sources ?? [];
  const [name, setName] = useState('');
  const [glyph, setGlyph] = useState(SOURCE_GLYPHS[0]);
  const on = kinds.length > 0;
  const add = () => {
    const n = name.trim();
    if (!n || kinds.some((k) => k.name.toLowerCase() === n.toLowerCase())) return;
    onChange({ sources: [...kinds, { name: n.slice(0, 40), symbol: glyph }] });
    setName('');
  };
  return (
    <div className="grid gap-1.5 text-xs">
      <label className="flex items-center gap-1.5 text-muted">
        <input type="checkbox" checked={on} onChange={(e) => onChange({ sources: e.target.checked ? SOURCE_PRESETS : undefined })} className="size-3.5 accent-[var(--color-ink)]" />
        Each line starts with a kind of source, like &quot;Shop: Dagsion Armorer&quot;: a badge on rows, and a filter
      </label>
      {on && (
        <>
          <div className="flex flex-wrap gap-1">
            {kinds.map((k) => (
              <span key={k.name} className="inline-flex items-center gap-1 rounded-full bg-card py-0.5 pl-2 pr-0.5 font-bold ring-1 ring-line">
                {k.symbol && <BlockIcon name={k.symbol} size={12} />}{k.name}
                <button type="button" onClick={() => onChange({ sources: kinds.filter((x) => x !== k) })} aria-label={`Remove ${k.name}`} className="grid size-5 place-items-center rounded-full text-muted hover:text-berry"><X size={11} aria-hidden="true" /></button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <select value={glyph} onChange={(e) => setGlyph(e.target.value)} aria-label="Its symbol" className="rounded-full bg-card px-2 py-1 ring-1 ring-line">
              {SOURCE_GLYPHS.map((g) => <option key={g} value={g}>{g.replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}
            </select>
            <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="Add a kind, e.g. Trade" aria-label="New kind of source" className={input + ' w-40'} />
            <button type="button" onClick={add} className="rounded-full bg-ink px-3 py-1 font-bold text-paper">Add</button>
          </div>
        </>
      )}
    </div>
  );
}

/** How each category (the values of the Block's first tag) shows: Auto, or pinned to simple or detailed. */
function CategoryViews({ f, block, onChange }: { f: FieldDef; block: Block; onChange: (views: FieldDef['views']) => void }) {
  const values = [...new Set(block.entries.map((e) => e.categories[f.key]).filter(Boolean))];
  if (!values.length) return null;
  const defs = (block.fields ?? []).filter((x) => x.kind === 'chart' && !x.off).flatMap((x) => chartDefs(block, x));
  const views = f.views ?? {};
  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-bold text-muted">How each {f.label.toLowerCase()} shows: {Object.keys(views).length ? `${Object.keys(views).length} pinned` : 'all Auto'}</summary>
      <ul className="mt-1 grid rounded-xl bg-card ring-1 ring-line">
        {values.map((v) => {
          const auto = categoryView(block.entries.filter((e) => e.categories[f.key] === v), defs);
          return (
            <li key={v} className="flex items-center gap-2 border-t border-line px-2.5 py-1 first:border-t-0">
              <span className="min-w-0 flex-1 truncate font-bold">{v}</span>
              <select value={views[v] ?? ''} aria-label={`How ${v} shows`} onChange={(e) => {
                const next = { ...views };
                if (e.target.value) next[v] = e.target.value as 'simple' | 'detailed'; else delete next[v];
                onChange(Object.keys(next).length ? next : undefined);
              }} className="rounded-full bg-card-2 px-2 py-0.5 ring-1 ring-line">
                <option value="">Auto: {auto === 'detailed' ? 'a list with numbers' : 'a grid'}</option>
                <option value="simple">A grid of icon and name</option>
                <option value="detailed">A list with numbers</option>
              </select>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-muted">Auto shows a list with numbers when any of its items has one, else a grid.</p>
    </details>
  );
}

/** The same for items: weapons, armor and the like. */
const ITEM_STAT_SETS: { name: string; stats: string }[] = [
  { name: 'Tactics weapon', stats: 'Might, Hit, Weight, Crit' },
  { name: 'Action weapon', stats: 'Attack, Weight, Durability' },
  { name: 'Armor', stats: 'Defense, Magic defense, Weight' },
  { name: 'Classic RPG gear', stats: 'Atk, Def, Mag, Spd' },
];
const ITEM_ONE_STATS = ['Might', 'Hit', 'Crit', 'Weight', 'Range', 'Attack', 'Defense', 'Uses'];

/**
 * A small menu beside the stat names: pick a whole set, or add one stat at a time. It
 * floats over the setup, so it takes no room until it's opened.
 */
function StatSuggestions({ current, onPick, item = false }: { current: string; onPick: (stats: string) => void; item?: boolean }) {
  const sets = item ? ITEM_STAT_SETS : STAT_SETS, ones = item ? ITEM_ONE_STATS : ONE_STATS;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    // Escape closes just this menu, not the whole setup (caught before the setup's own listener).
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc, true); };
  }, [open]);
  const have = current.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const pick = (stats: string) => { onPick(stats); setOpen(false); };
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex items-center gap-0.5 rounded-full px-2 py-0.5 font-bold text-ink ring-1 ring-line hover:ring-ink">
        Suggestions <ChevronDown size={13} aria-hidden="true" className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-(--z-pop) mt-1 grid w-72 gap-1 rounded-2xl bg-card p-2 shadow-soft ring-1 ring-line">
          {sets.map((set) => (
            <button key={set.name} type="button" onClick={() => pick(set.stats)} className="grid rounded-xl px-2 py-1.5 text-left hover:bg-card-2">
              <span className="font-bold">{set.name}</span>
              <span className="truncate text-muted">{set.stats}</span>
            </button>
          ))}
          <p className="mt-1 border-t border-line px-2 pt-2 font-bold text-muted">Or add one</p>
          <div className="flex flex-wrap gap-1 px-1 pb-1">
            {ones.filter((s) => !have.includes(s.toLowerCase())).map((s) => (
              <button key={s} type="button" onClick={() => onPick(have.length ? `${current.trim().replace(/,\s*$/, '')}, ${s}` : s)}
                className="rounded-full bg-card-2 px-2.5 py-1 font-bold ring-1 ring-line hover:ring-ink">+ {s}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** A likely name for each kind, until the builder types one. */
/** Each kind's symbol in "Add your own field". */
const KIND_ICONS: Partial<Record<FieldKind, typeof Type>> = {
  text: Type, number: Hash, tag: Tag, place: MapPin, when: Clock, list: List, links: Users, longtext: AlignLeft,
  yesno: CircleCheck, playable: ToggleRight, chart: ChartColumn, steps: ListOrdered, writeup: FileText, picture: ImageIcon,
};

/** Each kind in a few words, under its name in "Add your own field": what a player sees. */
const KIND_SHORT: Partial<Record<FieldKind, string>> = {
  text: 'A few words beside the name', number: 'A number beside the name', tag: 'A pill players can filter by',
  place: 'Under the name, with a pin', when: 'A chapter or time, with a clock', list: 'One thing per line',
  links: 'Taps through to others here', longtext: 'A few sentences', yesno: "A pill when it's yes",
  playable: 'One of two, like Playable or NPC', chart: 'Numbers as a chart', steps: 'Numbered steps', writeup: 'A short article',
  picture: 'A map, a screenshot: small or wide',
};

const EXAMPLE_NAMES: Record<FieldKind, string> = {
  text: 'Voice actor', number: 'Level', tag: 'Weapon', place: 'Hometown', when: 'Joins', chart: 'Growths',
  list: 'Skills', links: 'Family', longtext: 'Backstory', yesno: 'Recruitable', playable: 'Playable or NPC', steps: 'Steps', writeup: 'Write-up', tier: 'Community tier', picture: 'Map',
};

/** Likely names in a Guides Block, where they differ. */
const GUIDE_EXAMPLE_NAMES: Partial<Record<FieldKind, string>> = {
  text: 'Time needed', number: 'Suggested level', tag: 'Difficulty', place: 'Where', when: 'When', list: 'What you get', links: 'See also',
  longtext: 'Why it works', yesno: 'Missable', playable: 'Normal or Hard', steps: 'Steps', writeup: 'Strategy',
};
const GUIDE_EXAMPLE_VALUES: Partial<Record<FieldKind, string>> = {
  list: 'Silver Sword\n500 gold\nA new recruit',
  links: 'Recruit a unit\nChange class',
  steps: 'Talk to the guard at the gate\nGo up the east stairs\n||The key is behind the altar||',
  writeup: 'Fabio is a mage first, so lean into it.\n## Early game\nTake Sage as soon as you can.\n\nHis magic grows fastest there.\n## Late game\n[spoiler]\nArchsage opens after chapter 12.',
};
const GUIDE_EXAMPLE_NOTES: Partial<Record<FieldKind, string>> = {
  steps: 'Numbered steps, one per line. In the form, any step can be a spoiler (covered until tapped) or have a picture.',
  writeup: 'A short article in sections, each with a heading, paragraphs and a picture. Any section can be a spoiler. A guide uses Steps or a Write-up: the writer picks.',
  list: 'Each line is its own item, in a list with its own heading.',
  links: 'Other guides, one per line.',
};

/** Kinds that hold several things get several in their example, so it's clear they can. */
const EXAMPLE_VALUES: Partial<Record<FieldKind, string>> = {
  list: 'Fire Wall: Blocks a lane for two turns.\nQuick Step: Moves again after acting.\nSecond Wind: Heals a little when hurt.',
  links: 'Jane Doe: Sister\nOld Tom: Mentor\nThe Baron: Rival',
};

/** Likely names, values and notes in an Items Block, where they differ. */
const ITEM_EXAMPLE_NAMES: Partial<Record<FieldKind, string>> = {
  text: 'Element', number: 'Weight', tag: 'Element', place: 'Found in', when: 'Available from', chart: 'Stats', list: 'Effects', links: 'Ingredients', longtext: 'Lore', yesno: 'Missable',
  playable: 'Weapon or magic',
};
const ITEM_EXAMPLE_VALUES: Partial<Record<FieldKind, string>> = {
  list: 'Burn: Hurts a little each turn.\nBright: Lights dark rooms.',
  links: 'Iron Ore: 3\nOak Log: 1\nFire Gem: 1',
};
const ITEM_EXAMPLE_NOTES: Partial<Record<FieldKind, string>> = {
  text: 'A few words, small beside the name. The grid button puts it on the tile too.',
  number: 'A number, small beside the name, like a price or a weight.',
  tag: 'A pill under the name. Players can also group and filter items by it.',
  chart: 'Numbers like Might or Weight, as boxes colored against every other item. On the tile, the first four show small.',
  links: 'Other items from this Block. A number after the name is how many. Players tap one to open it.',
};

/** One line under the example on how that kind behaves. */
const EXAMPLE_NOTES: Record<FieldKind, string> = {
  tier: "A big letter on the portrait: the tier the community gives them in the Page's tier list.",
  text: 'A few words, small beside the name, like Age.',
  number: 'A number, small beside the name, like a level.',
  tag: 'A pill under the name. Players can also filter the list by it.',
  place: 'Under the name, with a pin.',
  when: 'Under the name, with a clock: a chapter, a date or a time.',
  chart: "A web chart and number boxes colored against everyone else. Tap a box to see everyone's numbers.",
  list: 'Each line is its own item. "Name: what it does" puts the name in bold.',
  links: "Other characters from this Block. Players tap one to open that character's profile.",
  longtext: 'A few sentences under its own heading.',
  yesno: "A pill with a tick when the answer is yes. When it's no, nothing shows.",
  playable: 'One of two choices, a green or red pill under the name. Name it "X or Y" and those become the choices.',
  steps: 'Numbered steps, one per line.',
  writeup: 'A short article: sections with a heading, paragraphs and a picture.',
  picture: 'A picture under its own heading, always whole. Small to start with: once it\'s added, open its row to show it as wide as the card. A tap opens it over the screen.',
};

/**
 * One field on its own on a small John Doe card (a Checklist's row or a Timeline's card there): how it looks and where it sits. The one
 * being added, with the name typed so far, or with `field` one the Block has, as it's set up now, with its values from `sample`.
 */
function KindExample({ label, kind, block, field, sample, routes, color }: { label: string; kind: FieldKind; block: Block; field?: FieldDef; sample?: ReturnType<typeof johnDoe>; routes: RouteOption[]; color: string }) {
  const item = block.type === 'items';
  const guide = block.type === 'guide';
  const name = label.trim() || (item ? ITEM_EXAMPLE_NAMES[kind] : guide ? GUIDE_EXAMPLE_NAMES[kind] : undefined) || EXAMPLE_NAMES[kind];
  const sampleStats = kind === 'chart' ? (item ? ['Might', 'Hit', 'Weight', 'Crit'] : ['HP', 'Str', 'Mag', 'Spd', 'Def']).map((l) => ({ key: `${name}.${l.toLowerCase()}`, label: l, better: 'high' as const })) : undefined;
  const draft = { title: block.title, icon: block.icon, type: block.type, stats: block.stats, fields: [field ? { ...field, off: undefined, group: undefined } : { key: name, label: name, kind, stats: sampleStats, ...(item && kind === 'chart' ? { noWeb: true } : {}) }, ...(field?.key === TIER ? [] : [{ key: TIER, label: 'Community tier', kind: 'tier' as const, off: true }])] };
  const entry = johnDoe(draft);
  const more = (item ? ITEM_EXAMPLE_VALUES[kind] : guide ? GUIDE_EXAMPLE_VALUES[kind] : undefined) ?? EXAMPLE_VALUES[kind];
  // A field that's switched off isn't in the Block's sample: it keeps the made-up value it has here.
  const there = field && sample?.sections.filter((s) => s.label === field.key);
  if (there?.length) entry.sections = there;
  else if (!field && more) entry.sections = entry.sections.map((s) => ({ ...s, text: more }));
  const list = listLook(block), onRow = field && !isRecipes(block) && (field.key === DEADLINE || field.tile);
  return (
    <div data-field-example>
      <div className="grid gap-2 rounded-2xl border border-dashed border-line p-3">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">Example: {field ? field.label : kindLabel(kind, block.type)}</p>
        <div className="rounded-xl bg-card p-3 ring-1 ring-line">
          {list && block.type !== 'checklist' ? <SampleTimelineCard sample={entry} draft={{ ...block, ...draft }} color={color} />
            : list && onRow ? <SampleChecklistRow sample={entry} draft={{ ...block, ...draft }} color={color} />
            : list ? <EntryDetails entry={entry} block={draft} route="all" routes={routes} color={color} />
            : guide ? <GuideCard entry={entry} block={draft} route="all" routes={routes} color={color} sample />
            : <CharacterCard entry={entry} block={draft} route="all" routes={routes} color={color} sample size={56} />}
        </div>
        <p className="text-xs text-muted">{field?.off ? 'Switched off: this is how it looks once it\'s on.' : (item ? ITEM_EXAMPLE_NOTES[kind] : guide ? GUIDE_EXAMPLE_NOTES[kind] : undefined) ?? EXAMPLE_NOTES[kind]}</p>
      </div>
    </div>
  );
}

/** John Doe as a List row: name, the field beside it, a tag and a place under it, the time on the right. */
function SampleRow({ draft }: { draft: Pick<Block, 'fields' | 'stats'> }) {
  const e = johnDoe(draft);
  const fields = shownFields(draft).filter((f) => !f.spoiler);
  const first = (spot: string, kind?: FieldKind) => fields.filter((f) => spotOf(f) === spot && (!kind || f.kind === kind)).map((f) => ({ f, text: valueOf(e, f).text })).find((x) => x.text);
  const sub = [first('tags', 'tag'), first('meta', 'place')].filter((x) => x !== undefined), when = first('meta', 'when');
  const besideField = fields.find((f) => spotOf(f) === 'beside');
  return (
    <div className="flex items-center gap-3">
      <Piece size={46} color="#b8bcc8">JD</Piece>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2"><FieldSpot k="name" inline><span className="font-bold">{e.name}</span></FieldSpot>{besideField && first('beside') && <FieldSpot k={fieldPart(first('beside')!.f)} inline><span className="text-xs text-muted">{besideText(besideField, first('beside')!.text!)}</span></FieldSpot>}</span>
        {sub.length > 0 && <span className="block truncate text-sm text-muted">{sub.map(({ f, text }, i) => <FieldSpot key={f.key} k={fieldPart(f)} inline>{i > 0 && ' · '}{text}</FieldSpot>)}</span>}
      </span>
      {when && <FieldSpot k={fieldPart(when.f)} inline><span className="shrink-0 text-xs font-bold">{when.text}</span></FieldSpot>}
    </div>
  );
}
