'use client';

import { useGameSymbols } from '@/components/GameSymbol';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { cleanFrame } from '@/lib/framing';
import { CircleHelp, Plus, Search, Trash2 } from 'lucide-react';
import type { Block, Entry, EntryContent, Page, Route, Section } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { SignInPrompt } from '@/components/SignInPrompt';
import { ScrollRow } from '@/components/ScrollRow';
import { canModerate, type Villager } from '@/components/useVillager';
import { EntryDetails, EntryIcon, symbolFor, type RouteOption } from '@/components/app/EntryPanel';
import { CharacterCard } from '@/components/app/CharacterCard';
import { GuideCard } from '@/components/app/Guides';
import { textIn } from '@/components/app/entries';
import { rank } from '@/lib/search';
import { entriesOf, fieldForm, fieldsOf, listLook } from '@/lib/fields';
import { browserClient } from '@/lib/supabase/browser';
import { cardParts, filledCount, foldedFields, formPart, usualParts } from '@/lib/completeness';
import { StatRow } from './StatRow';
import { ChipPick, byUse } from './ChipPick';
import { referrers, renameIn } from '@/lib/entry-links';
import { CharacterInputs } from './CharacterInputs';
import { useWide } from './split';
import { EditorShell } from './EditorShell';
import { changesBetween } from '@/lib/changes';
import { ChangeList } from './ChangeList';
import { EarlierVersions } from './EarlierVersions';
import { clearUnsent, hasWriting, listUnsent, readUnsent, saveUnsent, type Unsent } from './unsent';
import { uploadPicture, type NewDraft } from './useWorkshop';
import { PictureInput } from './PictureInput';
import { GuideVideosInput } from './GuideVideosInput';
import { besideSteps, walkVideos, withStepVideos } from '@/lib/guides';
import { GuideRefs } from './RefArea';
import { thingsOn } from '@/lib/thing-search';
import { MapSpotInput } from '@/components/world/MapSpotInput';
import { pinMark } from '@/components/world/PictureMap';
import { cleanPin, mapsOf } from '@/lib/world-map';
import { WikiOpen, WikiPageInput, WikiSourceChip } from '@/components/wiki/WikiTools';
import { glide } from '@/lib/motion';
import { useKeyboard } from '@/components/forum/useKeyboard';

/** "How to recruit", "How to recruit and Description", "A, B and C". */
const listOf = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Where the form opens: a Block to add to, optionally the entry being fixed, and the part of it to
 *  fix ("description", "routes", "section:Where to get it") from an app pencil, or the parts it still
 *  needs from a "Needs ..." prompt ("section:Recruit|description", in the card's order). */
export interface FormStart {
  blockId: string; entryId?: string; field?: string; theory?: boolean;
  /** From a "Needs ..." prompt: what's missing, by name, for "Add How to recruit for Anatolia". */
  need?: string[];
  /** A new entry's name, filled in: from a link's "Add it" (docs/blocks/entry-links.md). */
  name?: string;
  /** From the wiki list's "Which one?" picks: the page to link, filled in (docs/blocks/wiki-links.md). */
  wiki?: string;
  /** Answering a player's question (docs/blocks/questions.md): it closes when this Draft ships. */
  question?: { id: string; body: string };
  /** Offer the Page and Block choice and a search for something already there (no entry point uses it today:
   *  every "+" knows its Block, CLAUDE.md "Workshop simplicity"). */
  pick?: boolean;
}

/** What happened when a Draft was sent, for the Workshop's thank-you note. */
export interface Posted { pageId: string; blockId: string; entryId?: string; draftId?: string; name: string; removal?: boolean }

// Suggested "+" section labels for each Block type, before the Block has its own.
const DEFAULT_LABELS: Record<Block['type'], string[]> = {
  collection: ['Where to find it', 'Tips', 'Wiki link'],
  guide: ['Steps', 'Tip'],
  checklist: ['Before'],
  timeline: [],
  characters: [],
  items: [],
  classes: [],
  tierlist: [],
  planner: [],
};

const DESCRIPTION_LABEL: Record<Block['type'], string> = {
  collection: 'Description',
  guide: 'Intro (optional)',
  checklist: 'How not to miss it',
  timeline: 'What happens (spoiler-light)',
  characters: 'Description',
  items: 'Description',
  classes: 'Description',
  tierlist: 'Description',
  planner: 'Description',
};

// Blocks whose entries are pieces a picture can fill: people, classes, items and the like.
const PICTURES = new Set<Block['type']>(['collection', 'characters', 'items', 'classes']);
// Blocks whose entries link to their page on the game's wiki (docs/blocks/wiki-links.md).
const WIKI = new Set<Block['type']>(['collection', 'characters', 'items', 'classes']);

/** At most this many linking entries get a fix sent with a rename; more is a job for a batch. */
const MAX_LINK_FIXES = 10;

const blank = (): EntryContent => ({ name: '', sections: [], categories: {} });

/** Copies an entry's content so the form can change it freely. */
export function contentOf(e: Entry): EntryContent {
  const copy: Partial<Entry> = JSON.parse(JSON.stringify(e));
  delete copy.id;
  delete copy.ref;
  return { ...copy, name: copy.name ?? '', sections: copy.sections ?? [], categories: copy.categories ?? {} };
}

/** Trims everything and drops what's empty, so Drafts stay tidy. */
function clean(c: EntryContent): EntryContent {
  const t = (s?: string) => s?.trim() || undefined;
  const sections = c.sections.map((s) => ({ label: s.label.trim(), text: s.text.trim() })).filter((s) => s.label && s.text);
  const categories = Object.fromEntries(Object.entries(c.categories).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
  const perRoute = Object.fromEntries(Object.entries(c.perRoute ?? {})
    .map(([r, ss]) => [r, (ss ?? []).map((s) => ({ label: s.label.trim(), text: s.text.trim() })).filter((s) => s.label && s.text)])
    .filter(([, ss]) => (ss as Section[]).length));
  return {
    ...c,
    name: c.name.trim(),
    icon: t(c.icon),
    // How the picture sits in its shape, only with a picture, and none when it's centered.
    iconFrame: t(c.icon) ? cleanFrame(c.iconFrame) : undefined,
    description: t(c.description),
    stat: t(c.stat),
    stats: c.stats && Object.keys(c.stats).length ? c.stats : undefined,
    sections,
    categories,
    perRoute: Object.keys(perRoute).length ? perRoute : undefined,
    routes: c.routes?.length ? c.routes : undefined,
    spoiler: c.spoiler || undefined,
    flag: c.flag || undefined,
    // A place's pin: two numbers kept to the picture, and its map when that isn't the first, or none (docs/blocks/world.md).
    spot: cleanPin(c.spot),
    // Its wiki page when the wiki names it differently, or false for no link (docs/blocks/wiki-links.md).
    wiki: typeof c.wiki === 'string' ? c.wiki.trim() || undefined : c.wiki === false ? false : undefined,
    // A guide's own videos, in order (docs/blocks/videos.md), with the ones in a walkthrough's steps.
    videos: withStepVideos(c.videos, c.sections),
    source: undefined, // the Draft keeps its own source
  };
}

/** The source a fix starts with: most fixes come from someone who just saw it in their own game. */
export const SEEN = 'I saw it in my game';

const input = 'w-full rounded-2xl bg-card-2 px-3 py-2 ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-sky';

/** The card editor's one way to send, beside Cancel. */
const POST = 'btn-primary h-11 min-w-0 flex-1 truncate rounded-full px-4 text-sm font-bold sm:ml-auto sm:flex-none sm:px-6';

type EntryFormProps = {
  gameId: string; pages: Page[]; routes: RouteOption[]; start: FormStart;
  /** Unsent work to start from. Without it, the form picks up what was left unsent for this same entry. */
  restore?: Unsent | null; me: Villager | null | undefined;
  postDraft: (d: NewDraft) => Promise<{ error?: string; id?: string }>; onClose: () => void; onPosted: (p: Posted) => void;
  /** After Discard: what was thrown away, for Undo. */
  onDiscard: (thrown: Unsent | null) => void;
  /** "You have unsent work on X": Resume opens that one. */
  onResume?: (u: Unsent) => void;
  /** The fix sheet over the app (FixSheet): a sheet on its own layer, and a fix starts with "What's wrong?". */
  floating?: boolean;
  /** Where signing in comes back to, when that isn't this page. */
  signInNext?: string;
  /** False while `pages` is only the Page on screen and the rest of the game is still coming (FixSheetForm): a
   *  rename waits for it before sending, so its link fixes reach every Page. */
  linksReady?: boolean;
  /** Edit mode on the card itself (Build 17, docs/blocks/ghosts.md): the form takes the card's place, the card's own
   *  fields open and the rest under "More fields", with a slim bar (`path`, Cancel) and one "Post my update". With
   *  `replacing`, it edits the player's own waiting update and saves over it (own_draft) instead of sending another. */
  card?: { path: string; replacing?: { draftId: string; content: EntryContent } };
};

const noSubscribe = () => () => {};

/** Unsent work lives on the device, so the form is drawn only in the browser (never in a server render that
 *  would then disagree with it). */
export function EntryForm(props: EntryFormProps) {
  const client = useSyncExternalStore(noSubscribe, () => true, () => false);
  return client ? <EntryFormIn {...props} /> : null;
}

function EntryFormIn({ gameId, pages, routes, start, restore: given, me, postDraft, onClose, onPosted, onDiscard: discarded, onResume, floating = false, signInNext, linksReady = true, card }: EntryFormProps) {
  const replacing = card?.replacing;
  // What was written for this same entry and left unsent comes back (not when editing your own waiting update).
  const [restore] = useState(() => given ?? (replacing ? null : readUnsent(gameId, start.blockId, start.entryId)));
  // Unsent work on other entries, for "You have unsent work on X".
  const [unsentList] = useState(() => (onResume ? listUnsent(gameId) : []));
  // The game's symbols, so a Draft's symbols read as names (docs/blocks/items.md).
  const gameSymbols = useGameSymbols();
  // A Planner holds players' plans, not entries, so there's nothing to add to it.
  const blocks = useMemo(() => pages.flatMap((p) => p.blocks.filter((b) => b.type !== 'planner').map((b) => ({ ...b, page: p }))), [pages]);
  const [blockId, setBlockId] = useState(start.blockId);
  const block = blocks.find((b) => b.id === blockId) ?? blocks[0];
  // What "#" links to in a guide's words. Not a spoiler: its name would be in them.
  const isGuide = block?.type === 'guide';
  const refs = useMemo(() => (isGuide ? { game: gameId, things: pages.flatMap((p) => thingsOn(p.tint, p.blocks)), spoilers: false } : null), [isGuide, gameId, pages]);
  const [fixing, setFixing] = useState<Entry | undefined>(() => block?.entries.find((e) => e.id === start.entryId));
  const [content, setContent] = useState<EntryContent>(() => {
    // A walkthrough's step videos are written in its steps, so they aren't in the list of the others.
    const beside = (c: EntryContent): EntryContent => (c.videos ? { ...c, videos: besideSteps(c.videos, c.sections) } : c);
    if (restore) return beside(restore.content);
    const c = replacing ? { ...blank(), ...JSON.parse(JSON.stringify(replacing.content)) as EntryContent } : fixing ? contentOf(fixing) : blank();
    // From an "Add it" invitation or a "Needs ..." prompt: start each missing part, empty, ready to fill in.
    for (const part of (start.field ?? '').split('|')) {
      const label = part.startsWith('section:') ? part.slice(8) : null;
      if (label && !c.sections.some((s) => s.label === label)) c.sections = [...c.sections, { label, text: '' }];
    }
    // From "Share a theory": it's marked as not confirmed yet.
    if (start.theory) c.flag = 'unconfirmed';
    if (start.wiki) c.wiki = start.wiki;
    if (start.name && !fixing) c.name = start.name;
    return c;
  });
  const [source, setSource] = useState(restore ? restore.source : SEEN);
  // The starting source isn't writing of its own: it neither makes a fix worth keeping nor asks before closing.
  const ownSource = source.trim() && source.trim() !== SEEN ? source : '';
  // The question this Draft answers, and the short reply the asker gets when it ships.
  const question = start.question ?? restore?.question;
  const [reply, setReply] = useState(() => restore?.reply ?? (fixing ? `Updated ${fixing.name} for you` : ''));
  // From an app pencil or a "Needs ..." prompt: show just those parts, the rest folded under "Edit other
  // fields" (still in the Draft as they are, and sent with it). The first is focused and scrolled to.
  // The fix sheet starts with "What's wrong?" and the entry's parts as chips; a pick opens just that part, the
  // same way an app pencil does (the Workshop load audit, 2026-12-15).
  const [asking, setAsking] = useState(Boolean(floating && !card && fixing && !start.field && !restore));
  // Something new starts with its name and picture and the fields this Block's entries usually fill (a third
  // of them or more; every field while it has under 5 entries); "More" opens the rest (Build 4, 2026-12-19).
  const brief = !fixing && !restore && !start.question;
  const usual = brief && block ? usualParts(block, fieldForm(block)) : undefined;
  // On the card, a Block laid out by its fields opens the parts its card shows and its Picture fields (the rest under "More fields", by name); any
  // other card shows everything, so its form does too.
  const cardFields = Boolean(card && block && fieldForm(block));
  const [showAll, setShowAll] = useState(card ? !cardFields : asking || brief ? false : !start.field || !fixing);
  const onCard = (() => {
    if (!cardFields || !block) return null;
    // The parts the card shows, and any part of unsent work picked up again, so nothing written hides under the fold.
    const live = [replacing ? replacing.content : fixing, restore?.content].filter((c): c is EntryContent => Boolean(c));
    return new Set(['name', 'icon', 'routes', 'videos', ...cardParts(block, live)]);
  })();
  const [focus, setFocus] = useState(start.field ?? (brief ? 'name' : ''));
  const focusParts = focus.split('|').filter(Boolean);
  const firstPart = focusParts[0];
  const sectionsAt = (parts: string[], c: EntryContent) => parts.filter((p) => p.startsWith('section:')).map((p) => c.sections.findIndex((s) => s.label === p.slice(8))).filter((i) => i >= 0);
  const [focusSections, setFocusSections] = useState(() => sectionsAt(focusParts, content));
  // Counts each time a part is picked, so the form scrolls to it and focuses it again.
  const [picked, setPicked] = useState(0);
  const focusSection = focusSections[0] ?? -1;
  const [renamingRoutes, setRenamingRoutes] = useState(false);
  // A section kept per route (a unit's Recruit for each lord) brings the Routes part along with it.
  const perRoute = (part: string) => part === 'routes'
    && Boolean(block?.entries.some((e) => Object.values(e.perRoute ?? {}).flat().some((s) => focusParts.includes(`section:${s?.label}`))));
  const show = (part: string) => showAll || Boolean(onCard?.has(part)) || (brief && (usual === null || Boolean(usual?.has(part)))) || focusParts.includes(part) || perRoute(part);
  // The part being fixed is highlighted, and is where the form scrolls to.
  const hl = (part: string) => (!showAll && focusParts.includes(part) ? ' rounded-2xl bg-sun-soft/50 p-2.5 ring-2 ring-sun' : '');
  const fid = (part: string) => (!showAll && part === firstPart ? 'fix-focus' : undefined);
  // On the card the page stays where it is when a phone's keyboard opens; this says what's left in view, for the pinned bar.
  useKeyboard('fit', Boolean(card));
  // The card's own pencil, on a phone: past the name and picture, which are rarely what's wrong, to the first thing that might
  // be. Not focused, or the keyboard would cover half the form before a field is picked. Not past a note, either.
  const skipName = Boolean(card) && !start.field && !restore && !replacing && me !== null;
  useEffect(() => {
    if (!skipName || !window.matchMedia('(max-width: 639px)').matches) return;
    const t = setTimeout(() => document.querySelector('[data-card-editor] [data-after-name]')?.nextElementSibling?.scrollIntoView({ block: 'start', behavior: glide() }), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the card turns into the form
  }, []);
  useEffect(() => {
    // Bring the part being fixed (or, coming back from signing in, the submit button) into view.
    if (asking) return;
    const id = restore && !picked ? 'entry-actions' : !showAll ? 'fix-focus' : null;
    if (!id) return;
    const t = setTimeout(() => {
      const el = document.getElementById(id);
      // From a "Needs ..." prompt, its "Add ... for ..." line leads, just under the pinned header (it
      // stays in view on a phone too); otherwise the part being fixed is centered.
      const lead = !restore ? document.getElementById('fix-label') : null;
      const how = glide();
      if (lead) lead.scrollIntoView({ block: 'start', behavior: how });
      else el?.scrollIntoView({ block: 'center', behavior: how });
      if (!restore || picked) el?.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true });
    }, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the form opens, and when a part is picked
  }, [picked]);

  // Keep what's been written on this device, so signing in partway doesn't lose it.
  // A fix only counts once it differs from what's in the app.
  useEffect(() => {
    const worth = fixing
      ? Boolean(ownSource) || JSON.stringify(clean(content)) !== JSON.stringify(clean(contentOf(fixing)))
      : hasWriting(content, ownSource);
    // Kept per entry (unsent.ts): picking another entry in the form leaves this one's work kept, not overwritten.
    // Not while editing your own waiting update: that saves over the update itself.
    if (worth && !replacing) saveUnsent(gameId, { blockId, entryId: fixing?.id, content, source, ...(question ? { question, reply } : {}) });
  }, [gameId, blockId, fixing, content, source, ownSource, question, reply, replacing]);
  /** Throws away what was written for this entry, and hands it over for Undo. */
  const onDiscard = () => {
    const thrown = readUnsent(gameId, blockId, fixing?.id);
    clearUnsent(gameId, blockId, fixing?.id);
    discarded(thrown);
  };
  // Other entries with unsent work (not this one), newest first, on Blocks this game still has.
  const others = unsentList.filter((u) => !(u.blockId === blockId && u.entryId === fixing?.id) && blocks.some((b) => b.id === u.blockId)).slice(0, 3);
  const [find, setFind] = useState('');
  const wide = useWide();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // A rename sends link fixes along unless the writer says no (below).
  const [fixLinks, setFixLinks] = useState(true);
  // Asking for the entry to be removed (20261120000000_remove_requests.sql), with a reason.
  const [removing, setRemoving] = useState(false);
  const [why, setWhy] = useState('');
  const [removeNote, setRemoveNote] = useState('');
  if (!block) return null;
  const page = block.page;
  const set = (patch: Partial<EntryContent>) => { setContent((c) => ({ ...c, ...patch })); setNote(''); };
  const choose = (b: string) => { setBlockId(b); setFixing(undefined); setContent(blank()); setNote(''); };
  const fix = (e: Entry) => { setFixing(e); const c = contentOf(e); setContent({ ...c, videos: besideSteps(c.videos, c.sections) }); setFind(''); setNote(''); };

  // Labels and values this Block already uses, offered as suggestions so they stay consistent.
  const labels = [...new Set([...block.entries.flatMap((e) => e.sections.map((s) => s.label)), ...DEFAULT_LABELS[block.type]])];
  const values = (k: string) => byUse(block.entries.map((e) => e.categories[k]));
  const routeLabel = block.entries.flatMap((e) => Object.values(e.perRoute ?? {}).flat()).map((s) => s.label)[0];
  const showStat = block.type === 'collection' && (block.look === 'rows' || block.statName || block.entries.some((e) => e.stat));
  const byRoute = block.byRoute && routes.length > 0;

  const cleaned = clean(content);
  const inSteps = isGuide ? [...new Set(content.sections.flatMap((s) => walkVideos(s.text).map((v) => v.id)))] : [];
  // A place on a Block with a map picture gets "Where on the map".
  const blockMaps = block.type === 'collection' && block.look === 'map' ? mapsOf(block) : [];
  // Compared with what's live, or with your waiting update when editing it.
  const baseline = replacing ? replacing.content : fixing ? contentOf(fixing) : undefined;
  const changes = baseline ? changesBetween(baseline, cleaned, block, routes, gameSymbols) : [];
  const unchanged = Boolean(baseline) && changes.length === 0;
  /** How many parts change, for "Post my update · 2 changes". */
  const changedParts = new Set(changes.map((c) => c.key)).size;
  // A rename: entries that link to the old name (docs/blocks/entry-links.md). Each gets a small Draft of its
  // own with the link changed, sent along with this one, so nobody's link quietly stops working.
  const renamed = fixing && cleaned.name && cleaned.name.trim().toLowerCase() !== fixing.name.trim().toLowerCase() ? fixing.name : '';
  const linking = (() => {
    if (!renamed || !fixing) return [];
    const byEntry = new Map<string, { block: Block; entry: Entry; keys: string[] }>();
    for (const r of referrers(pages, block.id, renamed, { block: block.id, entry: fixing.id }).filter((x) => x.entry.ref)) {
      const k = `${r.block.id}.${r.entry.id}`;
      byEntry.set(k, { block: r.block, entry: r.entry, keys: [...(byEntry.get(k)?.keys ?? []), r.field.key] });
    }
    return [...byEntry.values()].slice(0, MAX_LINK_FIXES);
  })();

  // A blank box takes that stat away; the numbers keep the Block's own order. Several at once for a pasted row.
  const setStats = (vals: Record<string, string>) => {
    const next = { ...content.stats };
    for (const [key, v] of Object.entries(vals)) {
      if (v.trim() === '' || !Number.isFinite(Number(v))) delete next[key]; else next[key] = Number(v);
    }
    set({ stats: Object.keys(next).length ? next : undefined });
  };
  // Characters and Items (and a Checklist or Timeline once set up): each field is asked for by name; its value is
  // the section (or tag) under the field's key.
  const people = fieldForm(block);
  const fieldKeys = new Set(people ? fieldsOf(block).map((f) => f.key) : []);
  const setField = (key: string, text: string) => set({ sections: content.sections.some((s) => s.label === key)
    ? content.sections.map((s) => (s.label === key ? { ...s, text } : s)) : [...content.sections, { label: key, text }] });
  const setSection = (i: number, patch: Partial<Section>) => set({ sections: content.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  // "What's wrong?": the entry's parts, in the card's order, each opening just that part of the form.
  const parts: { part: string; label: string }[] = [
    { part: 'name', label: 'Name' },
    ...(PICTURES.has(block.type) ? [{ part: 'icon', label: 'Picture' }] : []),
    ...(people
      ? fieldsOf(block).filter((f) => !f.off).map((f) => ({ part: formPart(f), label: f.label }))
      : [
        ...(block.stats?.length ? [{ part: 'stats', label: 'Stats' }] : []),
        { part: 'description', label: DESCRIPTION_LABEL[block.type].replace(/ \(.*\)$/, '') },
        ...(block.filters ?? []).map((k) => ({ part: `cat:${k}`, label: k })),
        ...content.sections.map((s) => ({ part: `section:${s.label}`, label: s.label })),
      ]),
    ...(block.type === 'guide' ? [{ part: 'videos', label: 'Videos' }] : []),
    ...(byRoute ? [{ part: 'routes', label: 'Routes' }] : []),
  ].filter((p, i, all) => p.label && all.findIndex((x) => x.part === p.part) === i);
  // A new entry: how many of the form's parts wait under "More", and how many fields are filled so far.
  const folded = brief ? parts.filter((p) => p.part !== 'name' && p.part !== 'icon' && !show(p.part)).length : 0;
  // On the card, what waits under "More fields", by name, so a field a builder just added is never a mystery.
  const waiting = !cardFields || showAll ? [] : [...foldedFields(block, show),
    ...content.sections.filter((s, i) => !fieldKeys.has(s.label) && !focusSections.includes(i)).map((s) => s.label),
    ...(block.type === 'timeline' && !show('order') ? ['Order'] : []), ...(WIKI.has(block.type) && !show('wiki') ? ['Wiki page'] : [])].filter(Boolean);
  const count = brief ? filledCount(block, Boolean(people), content) : null;
  const pick = (part: string | null) => {
    setAsking(false);
    if (!part) { setShowAll(true); return; }
    const label = part.startsWith('section:') ? part.slice(8) : null;
    const next = label && !content.sections.some((s) => s.label === label) ? { ...content, sections: [...content.sections, { label, text: '' }] } : content;
    if (next !== content) setContent(next);
    setFocus(part);
    setFocusSections(sectionsAt([part], next));
    setPicked((n) => n + 1);
  };
  const currentRouteLabel = Object.values(content.perRoute ?? {}).flat()[0]?.label ?? routeLabel;
  const perRouteText = (r: Route) => content.perRoute?.[r]?.[0]?.text ?? '';
  const setPerRoute = (r: Route, text: string) => {
    const label = Object.values(content.perRoute ?? {}).flat()[0]?.label || routeLabel || 'Note';
    set({ perRoute: { ...content.perRoute, [r]: [{ label, text }] } });
  };
  const setPerRouteLabel = (label: string) =>
    set({ perRoute: Object.fromEntries(routes.map((r) => [r.key, [{ label, text: perRouteText(r.key) }]])) });
  const toggleRoute = (r: Route) => {
    const now = content.routes?.length ? content.routes : routes.map((o) => o.key);
    // Taking an entry off a route hides it for those players, so check first.
    const label = routes.find((o) => o.key === r)?.label ?? r;
    if (now.includes(r) && !window.confirm(`Take "${content.name || 'this entry'}" off ${label}'s route? Players on that route won't see it.`)) return;
    const next = now.includes(r) ? now.filter((x) => x !== r) : [...now, r];
    set({ routes: next.length === routes.length ? undefined : next });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleaned.name) { setNote('Give it a name first.'); document.getElementById('entry-name')?.focus(); return; }
    // Any length from one letter (characters like Mu and Io have two) up to 120.
    if (cleaned.name.length > 120) { setNote('Names can be up to 120 characters.'); return; }
    if (unchanged) { setNote("Nothing has changed yet. Edit a field, then send."); return; }
    if (renamed && !linksReady) return;
    setBusy(true);
    if (replacing) {
      // The same update, with this version (own_draft, 20261220200000): its talk stays, its checks start again.
      const { error } = await browserClient()!.rpc('own_draft', { d: replacing.draftId, what: 'replace', new_content: cleaned });
      setBusy(false);
      if (error) { setNote(/decided/i.test(error.message) ? 'This update has already been decided.' : /slow down|too long|lot of/i.test(error.message) ? error.message : "Couldn't save it. Try again."); return; }
      onPosted({ pageId: page.id, blockId: block.id, entryId: fixing?.id, draftId: replacing.draftId, name: cleaned.name });
      return;
    }
    const res = await postDraft({
      blockKey: block.id, kind: 'fact', title: cleaned.name, content: cleaned, source: source.trim(),
      theory: cleaned.flag === 'unconfirmed', cardId: fixing?.ref?.card, baseRevision: fixing?.ref?.revision,
      ...(question ? { question: { id: question.id, reply: reply.trim() || `${fixing ? 'Updated' : 'Added'} ${cleaned.name} for you` } } : {}),
    });
    setBusy(false);
    if (!res.error && fixLinks && linking.length) {
      const failed: string[] = [];
      for (const { block: b, entry: e, keys } of linking) {
        const c = contentOf(e);
        const swap = (ss: Section[]) => ss.map((x) => (keys.includes(x.label) ? { ...x, text: renameIn(x.text, renamed, cleaned.name) } : x));
        c.sections = swap(c.sections);
        if (c.perRoute) c.perRoute = Object.fromEntries(Object.entries(c.perRoute).map(([r, ss]) => [r, swap(ss as Section[])]));
        const r = await postDraft({ blockKey: b.id, kind: 'fact', title: e.name, content: c, source: `Follows the rename of ${renamed} to ${cleaned.name}`,
          theory: false, cardId: e.ref?.card, baseRevision: e.ref?.revision });
        if (r.error) failed.push(e.name);
      }
      if (failed.length) window.alert(`Your change was sent, but the link fixes for ${failed.join(', ')} weren't. Fix those by hand.`);
    }
    if (res.error) setNote(res.error);
    else { clearUnsent(gameId, block.id, fixing?.id); onPosted({ pageId: page.id, blockId: block.id, entryId: fixing?.id, draftId: res.id, name: cleaned.name }); }
  };

  // A removal is a Draft too: others vote, a moderator decides. Its reason travels as the source.
  const askRemove = async () => {
    if (!fixing?.ref) return;
    if (!why.trim()) { setRemoveNote('Say why it should go, so others can check.'); return; }
    setBusy(true);
    const res = await postDraft({
      blockKey: block.id, kind: 'fact', action: 'remove', title: `Remove ${fixing.name}`.slice(0, 120), content: contentOf(fixing),
      source: why.trim(), theory: false, cardId: fixing.ref.card, baseRevision: fixing.ref.revision,
    });
    setBusy(false);
    if (res.error) setRemoveNote(res.error);
    else { clearUnsent(gameId, block.id, fixing.id); onPosted({ pageId: page.id, blockId: block.id, entryId: fixing.id, draftId: res.id, name: fixing.name, removal: true }); }
  };

  const found = find.trim() ? rank(block.entries, find, textIn(block)).slice(0, 6) : [];

  // Old and new for each field a fix changes.
  const changeBox = fixing ? (
    <div className="rounded-2xl bg-card p-3 ring-1 ring-line">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">What changes</p>
      {changes.length === 0 ? <p className="mt-1 text-sm text-muted">Nothing yet. Edit a field and the change shows here.</p> : <ChangeList changes={changes} />}
    </div>
  ) : null;

  // Notes and the Page and Block choice. For characters they scroll with the form, so on a
  // phone the preview below keeps its room.
  const intro = (
    <>
        {onResume && others.map((u) => {
          const b = blocks.find((x) => x.id === u.blockId)!;
          const what = u.entryId ? b.entries.find((e) => e.id === u.entryId)?.name ?? u.content.name : u.content.name.trim() || `something new in ${b.title}`;
          return (
            <div key={`${u.blockId}.${u.entryId ?? ''}`} role="status" data-unsent-other className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-sun-soft px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">You have unsent work on <span className="font-bold">{what}</span></span>
              <button type="button" onClick={() => onResume(u)} className="btn-primary rounded-full px-3 py-1 text-xs font-bold">Resume</button>
            </div>
          );
        })}
        {question && (
          <div className="mt-2 grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-ink">
            <p className="flex items-start gap-2 text-sm">
              <CircleHelp size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span><span className="font-bold">Answering:</span> {question.body}</span>
            </p>
            <label className="grid gap-1">
              <span className="text-sm font-bold">Reply to the asker</span>
              <input value={reply} maxLength={500} onChange={(e) => setReply(e.target.value)}
                placeholder={`${fixing ? 'Updated' : 'Added'} ${cleaned.name || 'it'} for you`} className={input} />
              <span className="text-xs text-muted">They get it in their inbox when this Draft is published, and the question closes.</span>
            </label>
          </div>
        )}
        {/* From a "Needs ..." prompt: say what's being added, and for whom. */}
        {fixing && !showAll && start.need?.length ? (
          <p id="fix-label" className="mt-2 scroll-mt-24 text-sm font-bold">Add {listOf(start.need)} for {fixing.name}</p>
        ) : null}
        {asking && (
          <div className="mt-2 grid gap-2.5">
            <p className="font-display text-lg">What&apos;s wrong?</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="What's wrong?">
              {parts.map((p) => (
                <button key={p.part} type="button" onClick={() => pick(p.part)}
                  className="rounded-full bg-card px-3.5 py-2 text-sm font-bold ring-1 ring-line hover:ring-2 hover:ring-ink">{p.label}</button>
              ))}
              <button type="button" onClick={() => pick(null)} className="rounded-full px-3.5 py-2 text-sm font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">Something else</button>
            </div>
          </div>
        )}
        {me === null && !restore && (
              <p className="mt-2 rounded-2xl bg-sky-soft px-3 py-2 text-sm">
                Write as much as you like. You&apos;ll sign in when you send it, and nothing you write here is lost.
              </p>
            )}
            {restore && (
              <p role="status" className="mt-2 rounded-2xl bg-leaf-soft px-3 py-2 text-sm text-leaf">Picked up where you left off. Everything you wrote is still here.</p>
            )}
    
            {!fixing && start.pick && (
              <div className="mt-3 grid gap-2">
                <ScrollRow className="-mx-1 -mt-1 flex gap-2 px-1 py-1" role="group" label="Page">
                  {pages.map((p) => (
                    <button key={p.id} type="button" onClick={() => p.blocks[0] && choose(p.blocks[0].id)} aria-pressed={p.id === page.id} disabled={!p.blocks.length}
                      className={'inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ' + (p.id === page.id ? 'bg-leaf text-paper ring-leaf' : 'bg-card ring-line hover:ring-leaf')}>
                      <BlockIcon name={p.icon} size={14} /> {p.title}
                    </button>
                  ))}
                </ScrollRow>
                {page.blocks.length > 1 && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Block">
                    {page.blocks.map((b) => (
                      <button key={b.id} type="button" onClick={() => choose(b.id)} aria-pressed={b.id === block.id}
                        className={'rounded-full px-3 py-1 text-sm font-bold ring-1 ' + (b.id === block.id ? 'bg-ink text-paper ring-ink' : 'bg-card-2 ring-line hover:ring-ink')}>
                        {b.title}
                      </button>
                    ))}
                  </div>
                )}
                {block.entries.length > 0 && (
                  <div className="relative">
                    <label className="flex items-center gap-2 rounded-full bg-card-2 px-3 py-2 text-sm ring-1 ring-line focus-within:ring-2 focus-within:ring-sky">
                      <Search size={15} className="text-muted" aria-hidden="true" />
                      <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Fixing something already in ${block.title}? Find it here`}
                        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted" />
                    </label>
                    {found.length > 0 && (
                      <ul className="surface pop absolute inset-x-0 z-(--z-pop) mt-1 grid gap-0.5 rounded-2xl p-1.5">
                        {found.map((x) => (
                          <li key={x.id}>
                            <button type="button" onClick={() => fix(x)} className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-card-2">
                              <EntryIcon entry={x} block={block} size="sm" /> <span className="font-bold">{x.name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
    </>
  );

  const formEl = (
    <form id="entry-form" onSubmit={submit} className="quiet-fields grid content-start gap-3">
      {count && count.of > 0 && <p className="-mb-1 text-xs text-muted" aria-live="polite">{count.filled} of {count.of} filled</p>}
      {show('name') && (
        <label className="grid gap-1" id={fid('name')}>
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold">Name<span className="text-berry"> *</span></span>
            {WIKI.has(block.type) && <WikiOpen gameId={gameId} name={content.name} fix={content.wiki} />}
          </span>
          <input id="entry-name" value={content.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} className={input} />
        </label>
      )}
      {PICTURES.has(block.type) && (show('name') || show('icon')) && (
        <PictureInput value={content.icon} frame={content.iconFrame} name={content.name} symbol={symbolFor(content, block)} color={`var(--${page.tint})`}
          onChange={(icon) => set({ icon, iconFrame: undefined })} onFrame={(iconFrame) => set({ iconFrame })}
          upload={me ? (file) => uploadPicture('guide-pictures', gameId, me.id, file, 512) : undefined} />
      )}
      <span data-after-name hidden />
      {block.type === 'timeline' && show('order') && (
        <label className="grid gap-1">
          <span className="text-sm font-bold">Order <span className="font-normal text-muted">(where it falls in the story)</span></span>
          <input type="number" value={content.order ?? ''} onChange={(e) => set({ order: e.target.value === '' ? undefined : Number(e.target.value) })} className={input} />
        </label>
      )}
      {showStat && show('stat') && (
        <label className="grid gap-1">
          <span className="text-sm font-bold">{block.statName ?? 'Key fact'} <span className="font-normal text-muted">(shown on the list, short)</span></span>
          <input value={content.stat ?? ''} onChange={(e) => set({ stat: e.target.value })} maxLength={40} placeholder={block.statName === 'Level' ? 'Lv 12' : ''} className={input} />
        </label>
      )}
      {blockMaps.length > 0 && show('spot') && (
        <MapSpotInput maps={blockMaps} value={content.spot} name={content.name} tint={page.tint} onChange={(spot) => set({ spot })}
          mark={content.name ? pinMark({ ...content, id: 'new' }, block) : undefined} />
      )}
      {!people && block.stats?.length && show('stats') ? (
        <div role="group" aria-labelledby="stats-label" id={fid('stats')} className={'grid gap-1.5' + hl('stats')}>
          <span id="stats-label" className="text-sm font-bold">Stats <span className="font-normal text-muted">(numbers, as the game shows them)</span></span>
          <StatRow defs={block.stats} values={content.stats} onChange={setStats} />
        </div>
      ) : null}
      {!people && show('description') && (
        <label id={fid('description')} className={'grid gap-1' + hl('description')}>
          <span className="text-sm font-bold">{DESCRIPTION_LABEL[block.type]}</span>
          <textarea value={content.description ?? ''} onChange={(e) => set({ description: e.target.value })} rows={3} className={input} />
        </label>
      )}
      {/* Filter tags: picked from what this Block already uses, most used first, or typed new (Build 4). */}
      {!people && block.filters?.filter((k) => show(`cat:${k}`)).map((k) => (
        <div key={k} role="group" aria-label={k} className="grid gap-1.5">
          <span className="text-sm font-bold">{k}</span>
          <ChipPick value={content.categories[k] ?? ''} options={values(k)} label={k}
            onChange={(v) => set({ categories: { ...content.categories, [k]: v } })} />
        </div>
      ))}

      {people && (
        <GuideRefs.Provider value={refs}><CharacterInputs key={`${block.id}.${fixing?.id ?? 'new'}`} block={block} content={content} set={set} setField={setField} setStats={setStats}
          // Class names to suggest: any Classes Block's classes (not its tiers' header cards), whatever it's called.
          classes={pages.flatMap((p) => p.blocks).filter((b) => b.id !== block.id && b.type === 'classes').flatMap((b) => entriesOf(b).map((e) => e.name))}
          show={show} hl={hl} fid={fid} others={entriesOf(block).filter((e) => e.id !== fixing?.id).map((e) => e.name)}
          linkTo={(id) => { const b = blocks.find((x) => x.id === id); return { title: b?.title ?? '', names: b ? entriesOf(b).map((e) => e.name) : [], add: (n: string) => `/g/${gameId}/workshop?add=${encodeURIComponent(id)}&name=${encodeURIComponent(n)}` }; }}
          upload={me ? (file) => uploadPicture('guide-pictures', gameId, me.id, file) : undefined} /></GuideRefs.Provider>
      )}

      {block.type === 'guide' && show('videos') && (
        <div id={fid('videos')} className={hl('videos')}>
          <GuideVideosInput value={content.videos} onChange={(videos) => set({ videos })} cardId={fixing?.ref?.card} inputClass={input} inSteps={inSteps} />
        </div>
      )}

      {byRoute && show('routes') && (
        <fieldset id={fid('routes')} className={'grid gap-2 rounded-2xl bg-card-2 p-3 ring-1 ' + (fid('routes') ? 'ring-2 ring-sun' : 'ring-line')}>
          <legend className="px-1 text-sm font-bold">Routes</legend>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm text-muted">Shows on these routes. Tap one to take it off:</span>
            {routes.map((r) => {
              const on = !content.routes?.length || content.routes.includes(r.key);
              return (
                <button key={r.key} type="button" onClick={() => toggleRoute(r.key)} aria-pressed={on}
                  className={'rounded-full px-3 py-1 text-sm font-bold ring-1 ' + (on ? 'bg-berry text-white ring-berry' : 'bg-card ring-line')}>{r.label}</button>
              );
            })}
          </div>
          {/* What differs (like "Recruit") is shared by every entry, so it stays locked unless renamed on purpose. */}
          {currentRouteLabel && !renamingRoutes ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span>Differs by route: <span className="font-bold">{currentRouteLabel}</span></span>
              <button type="button" onClick={() => setRenamingRoutes(true)} className="text-xs font-bold text-muted underline hover:text-ink">Rename</button>
            </p>
          ) : (
            <label className="grid gap-1 text-sm">
              <span className="font-bold">Something that differs by route <span className="font-normal text-muted">(optional)</span></span>
              <input value={currentRouteLabel ?? ''} onChange={(e) => setPerRouteLabel(e.target.value)}
                placeholder="What it is, e.g. Recruit" className={input} />
            </label>
          )}
          {routes.map((r) => (
            <label key={r.key} className="flex items-center gap-2 text-sm">
              <span className="w-20 shrink-0 font-bold">{r.label}</span>
              <input value={perRouteText(r.key)} onChange={(e) => setPerRoute(r.key, e.target.value)} className={input} />
            </label>
          ))}
        </fieldset>
      )}

      <div className="grid gap-2">
        {content.sections.map((s, i) => (fieldKeys.has(s.label) || (!showAll && !focusSections.includes(i)) ? null : (
          <div key={i} id={!showAll && i === focusSection ? 'fix-focus' : undefined}
            className={'grid gap-1.5 rounded-2xl bg-card-2 p-2.5 ring-1 ' + (!showAll && focusSections.includes(i) ? 'ring-2 ring-sun' : 'ring-line')}>
            <div className="flex gap-2">
              <input value={s.label} onChange={(e) => setSection(i, { label: e.target.value })} list="section-labels" placeholder="Label, e.g. Tips"
                aria-label="Section label" className="w-full min-w-0 flex-1 rounded-xl bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line outline-none focus:ring-2 focus:ring-sky" />
              <button type="button" onClick={() => set({ sections: content.sections.filter((_, j) => j !== i) })} aria-label={`Remove ${s.label || 'section'}`}
                className="grid size-8 place-items-center rounded-full text-muted hover:bg-card hover:text-berry"><Trash2 size={15} aria-hidden="true" /></button>
            </div>
            <textarea value={s.text} onChange={(e) => setSection(i, { text: e.target.value })} rows={2} placeholder="One point per line becomes a list"
              aria-label={`${s.label || 'Section'} text`} className="w-full rounded-xl bg-card px-3 py-1.5 ring-1 ring-line outline-none focus:ring-2 focus:ring-sky" />
          </div>
        )))}
        <datalist id="section-labels">{labels.map((l) => <option key={l} value={l} />)}</datalist>
        {showAll ? (people ? null :
          <button type="button" onClick={() => set({ sections: [...content.sections, { label: labels.find((l) => !content.sections.some((s) => s.label === l)) ?? '', text: '' }] })}
            className="inline-flex items-center gap-1.5 justify-self-start rounded-full px-3 py-1.5 text-sm font-bold text-leaf ring-1 ring-line hover:ring-leaf">
            <Plus size={15} aria-hidden="true" /> Add a section
          </button>
        ) : fixing || folded > 0 ? (
          <button type="button" onClick={() => setShowAll(true)}
            className="inline-flex items-center gap-1.5 justify-self-start rounded-2xl px-3 py-1.5 text-left text-sm font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
            {card ? <span>More fields{waiting.length > 0 && <span className="font-normal"> · {waiting.join(', ')}</span>}</span> : fixing ? 'Edit other fields' : <>More <span className="font-normal">· {folded}</span></>}
          </button>
        ) : null}
      </div>

      {WIKI.has(block.type) && show('wiki') && (
        <div id={fid('wiki')} className={hl('wiki')}>
          <WikiPageInput gameId={gameId} name={content.name} value={content.wiki} onChange={(wiki) => set({ wiki })} inputClass={input} />
        </div>
      )}

      <label className="grid gap-1">
        <span className="text-sm font-bold">Where can others check this?</span>
        <input value={source} onChange={(e) => setSource(e.target.value)} onFocus={(e) => { if (source === SEEN) e.target.select(); }}
          placeholder="Where in the game, or a link" className={input} />
      </label>
      {WIKI.has(block.type) && <WikiSourceChip gameId={gameId} name={content.name} fix={content.wiki} source={source} onPick={setSource} />}
      <div className={(showAll ? 'flex' : 'hidden') + ' flex-wrap gap-x-5 gap-y-2 text-sm'}>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={Boolean(content.spoiler)} onChange={(e) => set({ spoiler: e.target.checked })} className="size-4 accent-[var(--color-leaf)]" />
          <span><span className="font-bold">Spoiler.</span> Hidden until a player asks.</span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={content.flag === 'unconfirmed'} onChange={(e) => set({ flag: e.target.checked ? 'unconfirmed' : undefined })} className="size-4 accent-[var(--color-leaf)]" />
          <span><span className="font-bold">A theory.</span> Not confirmed yet.</span>
        </label>
      </div>

      {linking.length > 0 && (
        <label className="flex items-start gap-2 rounded-2xl bg-sun-soft/60 p-3 text-sm ring-1 ring-sun">
          <input type="checkbox" checked={fixLinks} onChange={(e) => setFixLinks(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-leaf)]" />
          <span>
            <span className="font-bold">{linking.length === 1 ? '1 entry links' : `${linking.length} entries link`} to {renamed}</span>: {linking.map((x) => x.entry.name).join(', ')}.
            {' '}Also suggest changing {linking.length === 1 ? 'its link' : 'their links'} to {cleaned.name}, each as a small Draft of its own.
          </span>
        </label>
      )}
      {changeBox}

      {/* Closing keeps what's written for next time; this throws it away (undoable from the Workshop). */}
      {!card && <button type="button" onClick={onDiscard} className="justify-self-start rounded-full px-1 py-1 text-sm font-bold text-muted hover:text-berry">Discard what I wrote</button>}

      {fixing?.ref && me !== undefined && !replacing && (removing ? (
        <div className="grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-berry/50">
          <p className="flex items-center gap-2 font-bold"><Trash2 size={15} className="text-berry" aria-hidden="true" /> Ask to remove {fixing.name}</p>
          <p className="text-sm text-muted">For something that shouldn&apos;t be an entry at all, like a heading or a copy. Others vote, and a moderator decides. Its history is kept, so it can come back.</p>
          <label className="grid gap-1">
            <span className="text-sm font-bold">Why should it go?<span className="text-berry"> *</span></span>
            <input value={why} autoFocus maxLength={300} onChange={(e) => { setWhy(e.target.value); setRemoveNote(''); }}
              // Enter sends this request, not the fix above.
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (me) askRemove(); } }}
              placeholder="It's a heading, not a class" className={input} />
          </label>
          {removeNote && <p role="status" className="text-sm text-berry">{removeNote}</p>}
          <div className="flex flex-wrap gap-2">
            {me === null ? (
              <SignInPrompt forWhat={`ask to remove ${fixing.name}`}>Sign in to send</SignInPrompt>
            ) : (
              <button type="button" onClick={askRemove} disabled={busy || !why.trim()} className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-paper disabled:opacity-50">
                {busy ? 'Sending…' : 'Send removal request'}
              </button>
            )}
            <button type="button" onClick={() => { setRemoving(false); setRemoveNote(''); }} className="rounded-full px-3 py-2 text-sm font-bold text-muted hover:text-ink">Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setRemoving(true)}
          className="inline-flex items-center gap-1.5 justify-self-start rounded-full px-1 py-1 text-sm font-bold text-muted hover:text-berry">
          <Trash2 size={14} aria-hidden="true" /> Shouldn&apos;t be in the app? Ask to remove it
        </button>
      ))}
      {/* For the game's moderators: undoing a bad change without typing the old values in again. */}
      {fixing?.ref && !replacing && canModerate(me, gameId) && <EarlierVersions gameId={gameId} card={fixing.ref.card} block={block} routes={routes} onDone={onClose} />}
    </form>
  );

  const previewCard = (
    <div className="rounded-2xl bg-card p-3 ring-1 ring-line md:p-4">
      {!cleaned.name
        ? <p className="text-sm text-muted">Start with a name, and the entry appears here.</p>
        : block.type === 'guide'
          ? <GuideCard entry={cleaned} block={block} route="all" routes={routes} color={`var(--${page.tint})`} />
        : people && !listLook(block)
          ? <CharacterCard entry={cleaned} block={block} route="all" routes={routes} color={`var(--${page.tint})`} size={wide ? 120 : 76} />
          : <EntryDetails entry={cleaned} block={block} route="all" routes={routes} color={`var(--${page.tint})`} />}
    </div>
  );

  // Anything written that closing would leave behind. It's kept on this device either way,
  // which is what "Save draft" relies on; Discard throws it away.
  const dirty = fixing ? Boolean(ownSource) || !unchanged : hasWriting(content, ownSource);
  const title = fixing ? `Fix: ${fixing.name}` : `New in ${block.title}`;

  if (card) {
    // Cancel keeps nothing: what was written here is thrown away, and the card is back as it was.
    const cancel = () => { if (!replacing) clearUnsent(gameId, block.id, fixing?.id); onClose(); };
    const label = changedParts ? `Post my update · ${changedParts} change${changedParts === 1 ? '' : 's'}` : 'Post my update';
    return (
      <div data-card-editor className="editable workbench grid grid-cols-1 gap-3 rounded-2xl p-3 sm:p-4">
        <div className="text-sm">
          <span className="block min-w-0 truncate">
            <span className="text-muted">{card.path}</span>
            <span className="block truncate font-bold">{replacing ? `Editing your update to ${fixing?.name ?? cleaned.name}` : `Fixing ${fixing?.name ?? cleaned.name}`}</span>
          </span>
        </div>
        {/* Both ways out stay on screen however far down the form goes, above the keyboard too (.card-edit-bar, globals.css). */}
        <div data-edit-bar className="card-edit-bar -mx-3 -mt-3 grid gap-1.5 px-3 py-2 sm:-mx-4 sm:px-4">
          <div className="flex items-center gap-2">
            <button type="button" onClick={cancel} className="h-11 shrink-0 rounded-full bg-card px-4 text-sm font-bold ring-1 ring-line hover:ring-ink">Cancel</button>
            {me === null ? (
              // Signed out it reads the same and greys the same; a tap signs in first, and what's written stays.
              <SignInPrompt next={signInNext} back="?resume=1" forWhat={`post your update to ${fixing?.name ?? 'this entry'}`}
                className={POST + (unchanged ? ' pointer-events-none opacity-50' : '')}>{label}</SignInPrompt>
            ) : (
              <button type="submit" form="entry-form" disabled={busy || me === undefined || unchanged || Boolean(renamed && !linksReady)} className={POST + ' disabled:opacity-50'}>
                {busy ? 'Posting…' : label}
              </button>
            )}
          </div>
          {note && <p role="status" className="text-sm text-berry">{note}</p>}
        </div>
        {intro}
        {formEl}
      </div>
    );
  }

  // Every entry uses the Workshop's shared editor (EditorShell): Submit pinned beside the X,
  // the form on the Workbench, the preview exactly as players see it.
  return (
    <EditorShell
      label={fixing ? `Fix ${fixing.name}` : 'New entry'}
      title={title}
      actions={me === null ? (
        <SignInPrompt back="?resume=1" next={signInNext} forWhat={fixing ? `send your fix to ${fixing.name}` : 'send your suggestion'}>Send</SignInPrompt>
      ) : (
        <button type="submit" form="entry-form" disabled={busy || me === undefined || unchanged || Boolean(renamed && !linksReady)} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">
          {busy ? 'Sending…' : 'Send'}
        </button>
      )}
      note={note && <p role="status" className="text-berry">{note}</p>}
      onClose={onClose}
      dirty={dirty}
      onSaveDraft={onClose}
      onDiscard={onDiscard}
      draftHint="Keep for later keeps what you've written on this device, ready the next time you open this. Discard throws it away (you can still undo that from the Workshop)."
      tint={page.tint}
      editor={<>{intro}{!asking && formEl}</>}
      floating={floating}
      preview={previewCard}
    />
  );

}

export { ChangeList };
