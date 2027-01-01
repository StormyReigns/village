'use client';

import { entryVersion, withVersion } from '@/lib/share-version';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ClipboardList, GripVertical, MoreHorizontal, Plus, Search, Share2, Table2, X } from 'lucide-react';
import type { Block, Entry } from '@/data/pages';
import { Piece } from '@/components/Piece';
import { EntryPanel } from '@/components/app/EntryPanel';
import { rememberEntry, useOpenEntry } from '@/components/app/entries';
import type { BlockContext } from '@/components/app/blockParts';
import { ResetChip } from '@/components/ViewSelect';
import { useViewSetting } from '@/components/useViewSetting';
import { addMember, isSheets, joinKind, moveMember, moveMemberTo, removeMember, type Roster } from '@/lib/planner';
import { useParty } from './useParty';
import { SampleSheet } from './SampleSheet';
import { Sheets } from './Sheets';
import { loadSource, startSheet } from './useSheets';
import { useVillager } from '@/components/useVillager';
import { useRouter } from 'next/navigation';
import { compares, sheetHref } from '@/lib/player-sheets';
import { ClassSteps } from './ClassSteps';
import { MemberCards, MemberTable, Outside, type Opens } from './PartyCards';
import type { Place } from './PlacePicker';
import { Runs } from './Runs';
import { MyRun } from './MyRun';
import { ThingPiece } from './things';
import { Tip } from '@/components/Tip';
import { KeptMiss } from '@/components/Kept';
import { tagText, hasTag, tagCounts } from '@/lib/tags';

// The sheet an empty place opens, fetched as it's asked for.
const PlacePicker = lazy(() => import('./PlacePicker'));

// The Planner Block (docs/blocks/planner.md): your party for this run, picked from the roster (Units),
// each with the next thing to do for them: recruit, get their gear, reach their next class. Saved on
// this device, and in your account when signed in. Each member's card is drawn from what the player put
// with them, here or anywhere in the app (PartyCards.tsx; Build 78b).

/** A party, or a player's own sheets where the Planner is a Sheets Block (docs/blocks/planner.md, "Sheets"). */
export function Planner({ block, ctx }: { block: Block; ctx: BlockContext }) {
  if (ctx.sampleSheet) return <SampleSheet tint={ctx.tint} />;
  return isSheets(block) ? <Sheets ctx={ctx} /> : <PartyPlan block={block} ctx={ctx} />;
}

function PartyPlan({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const roster = ctx.rosters?.[block.id];
  if (!roster) return <p className="mt-3 text-sm text-muted">Nothing to pick from yet.</p>;
  // With All picked: every run at a glance, and a way into each (Matt, 2026-11-15).
  if (block.byRoute && ctx.routes.length && ctx.route === 'all') return <Runs block={block} roster={roster} ctx={ctx} />;
  return <Party block={block} roster={roster} ctx={ctx} />;
}

function Party({ block, roster, ctx }: { block: Block; roster: Roster; ctx: BlockContext }) {
  const color = `var(--${roster.page.tint})`;
  const party = useParty(ctx.gameId, block, roster, ctx.route, `/g/${ctx.gameId}/${ctx.page.id}`, ctx.spoilers);
  const { plan, setPlan, save, error, signedIn, shared, share, size, rb, onThisRoute, byId, members, stepOf } = party;
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState(false);
  const full = members.length >= size;

  // Share: makes this route's party readable by its link (docs/blocks/planner.md, slice 3), then the
  // phone's share menu, or the link copied on a computer.
  const [shareNote, setShareNote] = useState<string | null>(null);
  const shareParty = async () => {
    if (!signedIn) { setShareNote('Sign in to share your party: its link shows your name.'); return; }
    const r = await share(true);
    if (r.error || !r.id) { setShareNote(r.error ?? 'Couldn’t share it.'); return; }
    const url = `${window.location.origin}/g/${ctx.gameId}/plans/${r.id}`;
    const phone = window.matchMedia('(pointer: coarse)').matches;
    if (phone && navigator.share) {
      try { await navigator.share({ title: `My party · ${ctx.pageTitle}`, url }); } catch { /* closed the share menu */ }
      setShareNote(null);
    } else {
      try { await navigator.clipboard.writeText(url); setShareNote('Link copied. Anyone with it can see this party.'); } catch { setShareNote(url); }
    }
  };

  // Dragging a row by its grip (Reorder mode): the row moves as the finger passes its neighbours'
  // middles. Up and down buttons do the same without dragging.
  const list = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const dragTo = (id: string, y: number) => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('li[data-member]') ?? [])].filter((r) => r.dataset.member !== id);
    const to = rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 < y; }).length;
    const next = moveMemberTo(plan, id, to);
    if (next !== plan) setPlan(next);
  };

  // The unit's card opens over this Page; its address stays the Party Page's (?e=units.goliath).
  const { open, set, close } = useOpenEntry();
  const [openBlock, openId] = open?.split('.') ?? [];
  const opened = openBlock === rb.id ? byId.get(openId) : undefined;
  useEffect(() => {
    if (opened) rememberEntry(ctx.gameId, { href: `${window.location.pathname}?e=${rb.id}.${opened.id}`, name: opened.name, where: `${ctx.pageTitle} · ${block.title}` });
  }, [opened, rb.id, ctx.gameId, ctx.pageTitle, block.title]);

  const saveLine = !signedIn ? 'Kept on this device. Sign in to keep it on every device.'
    : save === 'saving' ? 'Saving…' : save === 'error' ? error ?? 'Couldn’t save to your account.' : save === 'saved' ? 'Saved to your account' : 'Kept on this device';

  const [menu, setMenu] = useState(false);
  const [view, setView, viewMeta] = useViewSetting<'cards' | 'table'>(`${ctx.gameId}:${block.id}:party`, 'cards');
  // What's open over the party: a member's class steps, or the picker for an empty place (`back`: it was opened from the steps).
  const [sheet, setSheet] = useState<{ unit: Entry; place?: Place; back?: boolean } | null>(null);
  const opens: Opens = { unit: (e) => set(`${rb.id}.${e.id}`), steps: (unit) => setSheet({ unit }), place: (unit, place) => setSheet({ unit, place }) };
  // The party as a sheet, where this Page has the player's sheets and the roster is something a sheet can be made of: they've picked
  // who already, so it opens filled in (docs/blocks/planner.md, "Sheets", "Ways in").
  const me = useVillager(), router = useRouter();
  const sheetsAt = ctx.sheetsHome && compares(roster.block) ? ctx.sheetsHome : undefined;
  const cards = members.flatMap((e) => (e.ref?.card ? [e.ref.card] : []));
  const compare = () => {
    if (!me || !sheetsAt) return;
    loadSource(ctx.gameId, roster.block.id);
    router.push(sheetHref(ctx.gameId, sheetsAt, startSheet(ctx.gameId, me.id, roster.block.id, 'My party, side by side', cards)));
  };
  const partyStrip = (hot?: string) => (
    <section aria-label="Your party" className="rounded-2xl bg-card p-3 ring-1 ring-line">
      <div className="flex items-center gap-2">
        <Piece size={34} color="var(--slate)" cut="rest"><ClipboardList size={15} strokeWidth={2.4} aria-hidden="true" /></Piece>
        <h3 className="min-w-0 flex-1">
          <span className="block font-display text-lg leading-tight">Your party</span>
          <span className="block text-xs text-muted">{block.planSetup?.size ? `${members.length} of ${size}` : members.length}</span>
        </h3>
        {editing ? (
          <button onClick={() => setEditing(false)} className="rounded-full bg-ink px-3 py-1.5 text-sm font-bold text-white">Done</button>
        ) : members.length > 0 && (<>
          <button onClick={() => setView(view === 'table' ? 'cards' : 'table')} aria-pressed={view === 'table'} data-party-view
            className={'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold ring-1 ' + (view === 'table' ? 'bg-ink text-white ring-ink' : 'bg-card ring-line hover:ring-ink')}><Table2 size={15} aria-hidden="true" /> Table</button>
          <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Party options" className="grid size-9 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
            <MoreHorizontal size={18} aria-hidden="true" />
          </button>
        </>)}
      </div>
      {menu && !editing && (
        <div className="mt-2 grid gap-0.5 rounded-xl bg-card-2 p-1.5 text-sm">
          <button onClick={() => { setMenu(false); shareParty(); }} className="flex items-center gap-2 rounded-lg px-2 py-2 text-left font-bold hover:bg-card"><Share2 size={15} aria-hidden="true" /> Share this party</button>
          {me && sheetsAt && cards.length > 1 && <button onClick={compare} data-compare-party className="flex items-center gap-2 rounded-lg px-2 py-2 text-left font-bold hover:bg-card"><Table2 size={15} aria-hidden="true" /> Compare side by side</button>}
          {members.length > 0 && <button onClick={() => { setMenu(false); setEditing(true); }} className="flex items-center gap-2 rounded-lg px-2 py-2 text-left font-bold hover:bg-card"><GripVertical size={15} aria-hidden="true" /> Reorder or remove</button>}
          <p className={'px-2 py-1 text-xs ' + (save === 'error' ? 'text-berry' : 'text-muted')} aria-live="polite">{saveLine}</p>
        </div>
      )}
      {(shareNote || shared) && (
        <p className="mt-1 text-sm text-muted" aria-live="polite">
          {shareNote && <span className="break-all">{shareNote} </span>}
          {shared && (
            <>
              <a href={`/g/${ctx.gameId}/plans/${shared}`} className="font-bold text-ink underline underline-offset-2">Its link is shared</a>
              {' · '}<button onClick={async () => { const r = await share(false); setShareNote(r.error ?? 'It’s private again: the link no longer opens it.'); }} className="font-bold underline underline-offset-2 hover:text-ink">Make it private</button>
            </>
          )}
        </p>
      )}
      {save === 'error' && !menu && <p className="mt-1 text-sm text-berry">{saveLine}</p>}

      {members.length === 0 ? (
        <div className="mt-2 flex items-center gap-3">
          <Piece size={48} color="var(--pale)" cut="pale"><Plus size={16} strokeWidth={2.6} aria-hidden="true" /></Piece>
          <p className="min-w-0 flex-1 text-sm text-muted">Pick who you’ll take on this run{size < 100 ? `, up to ${size}` : ''}. Each one shows what to do next.</p>
          <button onClick={() => setPicking(true)} className="btn-primary shrink-0 rounded-full px-4 py-2 text-sm font-bold">Pick units</button>
        </div>
      ) : editing ? (
        <ul ref={list} className="mt-2 divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
          {members.map((e, i) => (
            <li key={e.id} data-member={e.id} className={'flex items-center gap-2 px-2 py-1.5 ' + (dragging === e.id ? 'relative z-10 bg-signal/20' : '')}>
              <Tip bare mouseOnly text="Drag to move"><span aria-hidden="true"
                className="grid h-11 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-card-2 hover:text-ink active:cursor-grabbing"
                onPointerDown={(ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); setDragging(e.id); }}
                onPointerMove={(ev) => { if (dragging === e.id) dragTo(e.id, ev.clientY); }}
                onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}>
                <GripVertical size={18} />
              </span></Tip>
              <ThingPiece entry={e} block={rb} name={e.name} color={color} outline={stepOf(e).kind === 'recruit'} size={36} />
              <span className="min-w-0 flex-1 truncate font-bold">{e.name}</span>
              <button onClick={() => setPlan(moveMember(plan, e.id, -1))} disabled={i === 0} aria-label={`Move ${e.name} up`}
                className="grid size-11 shrink-0 place-items-center rounded-full ring-1 ring-line hover:ring-ink disabled:opacity-30"><ArrowUp size={16} aria-hidden="true" /></button>
              <button onClick={() => setPlan(moveMember(plan, e.id, 1))} disabled={i === members.length - 1} aria-label={`Move ${e.name} down`}
                className="grid size-11 shrink-0 place-items-center rounded-full ring-1 ring-line hover:ring-ink disabled:opacity-30"><ArrowDown size={16} aria-hidden="true" /></button>
              <button onClick={() => setPlan(removeMember(plan, e.id))} aria-label={`Take ${e.name} out of your party`}
                className="grid size-11 shrink-0 place-items-center rounded-full ring-1 ring-line hover:text-berry hover:ring-berry"><X size={16} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          {!viewMeta.isDefault && <ResetChip label="Shown as a table" onReset={viewMeta.reset} className="mt-2" />}
          {view === 'table' ? <><MemberTable party={party} hot={hot} opens={opens} />{!full && <AddUnit left={block.planSetup?.size ? size - members.length : undefined} onAdd={() => setPicking(true)} className="mt-2" />}</>
            : <MemberCards party={party} hot={hot} opens={opens}>{!full && <li><AddUnit left={block.planSetup?.size ? size - members.length : undefined} onAdd={() => setPicking(true)} className="h-full" /></li>}</MemberCards>}
          {full && <p className="mt-2 text-xs text-muted">Your party is full: take someone out to add another.</p>}
        </>
      )}
      {!editing && <Outside party={party} />}
    </section>
  );

  return (
    <div className="mt-2">
      {/* On its own: the party's cards above it would push what's being tapped down with each pick (2026-12-31). */}
      {picking ? (
          <Picker roster={rb} entries={onThisRoute} away={rb.entries.filter((e) => !e.header && !onThisRoute.includes(e))} party={plan.party} size={size} color={color} ctx={ctx}
            onToggle={(id) => setPlan(plan.party.includes(id) ? removeMember(plan, id) : addMember(plan, id, size))} onDone={() => setPicking(false)} />
      ) : (
        <MyRun roster={roster} ctx={ctx} party={party}>{partyStrip}</MyRun>
      )}

      {opened && (
        <EntryPanel entry={opened} block={rb} list={members.includes(opened) ? members : [opened]} route={ctx.route} routes={ctx.routes} gameId={ctx.gameId}
          sharePath={withVersion(`/g/${ctx.gameId}/${roster.page.id}/${rb.id}.${opened.id}`, entryVersion(opened))} color={color}
          onGo={(e) => set(`${rb.id}.${e.id}`, 'replace')} onClose={close} />
      )}
      {sheet && (sheet.place ? (
        <Suspense fallback={null}>
          <PlacePicker party={party} unit={sheet.unit} place={sheet.place} ctx={ctx} onClose={() => setSheet(sheet.back ? { unit: sheet.unit } : null)} />
        </Suspense>
      ) : <ClassSteps party={party} unit={sheet.unit} onPick={(band) => setSheet({ unit: sheet.unit, place: { band }, back: true })} onShowSpoilers={ctx.onShowSpoilers} onClose={() => setSheet(null)} />)}
    </div>
  );
}

/** The way to add someone: a pale gem at the end of the party. */
const AddUnit = ({ left, onAdd, className }: { left?: number; onAdd: () => void; className: string }) => (
  <button onClick={onAdd} className={'flex w-full items-center gap-2.5 rounded-2xl p-2.5 text-left ring-1 ring-line hover:ring-ink ' + className}>
    <Piece size={36} color="var(--pale)" cut="pale"><Plus size={13} strokeWidth={2.6} aria-hidden="true" /></Piece>
    <span className="leading-tight"><b className="block">Add a unit</b>{left !== undefined && <span className="text-xs text-muted">{left} {left === 1 ? 'spot' : 'spots'} left</span>}</span>
  </button>
);

/**
 * The roster as pieces to tap in or out of the party, A to Z, searchable (Matt, 2026-11-15: groups spread
 * it out too much). Each shows its group and class, and when they join if that's not the usual recruiting
 * (review, 2026-11-20): the Flame Lord whose run it is, someone who joins by themselves, someone who only
 * joins in a later Part. Units that can't be planned for (only playable now and then, or nobody knows how)
 * are grayed. Filters: group, class, and how they join.
 */
type JoinFilter = 'all' | 'recruit' | 'auto' | 'later';
const JOIN_FILTERS: { key: JoinFilter; label: string }[] = [
  { key: 'all', label: 'Everyone' }, { key: 'recruit', label: 'You recruit' }, { key: 'auto', label: 'Join automatically' }, { key: 'later', label: 'Join later' },
];

function Picker({ roster, entries, away, party, size, color, ctx, onToggle, onDone }: {
  roster: Block; entries: Entry[]; /** Who only joins on other routes. */ away: Entry[]; party: string[]; size: number; color: string; ctx: BlockContext;
  onToggle: (id: string) => void; onDone: () => void;
}) {
  // Opened from the end of a long party, it starts in view; "Done" goes back to the party's top the same way.
  const top = useRef<HTMLElement>(null);
  useEffect(() => { if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: 'start' }); }, []);
  const [query, setQuery] = useState('');
  const [join, setJoin] = useState<JoinFilter>('all');
  const [group, setGroup] = useState('');
  const [cls, setCls] = useState('');
  const q = query.trim().toLowerCase();
  const groupKey = roster.filters?.[0] ?? 'Group';
  const classKey = (roster.fields ?? []).find((f) => !f.off && f.kind === 'tag' && /class|role/i.test(`${f.key} ${f.label}`))?.key;
  const kinds = useMemo(() => new Map(entries.map((e) => [e.id, joinKind(e, ctx.route)])), [entries, ctx.route]);
  const values = (key?: string) => (key ? tagCounts(entries, key).map(([v]) => v).sort() : []);
  const groups = values(groupKey), classes = values(classKey);
  const fits = (e: Entry) => {
    const k = kinds.get(e.id)!.kind;
    if (join === 'recruit' && k !== 'none') return false;
    if (join === 'auto' && k !== 'auto' && k !== 'lord') return false;
    if (join === 'later' && k !== 'later') return false;
    return (!group || hasTag(e, groupKey, group)) && (!cls || (classKey !== undefined && hasTag(e, classKey, cls)));
  };
  const shown = entries.filter((e) => (ctx.spoilers || !e.spoiler || party.includes(e.id)) && (!q || e.name.toLowerCase().includes(q)) && fits(e));
  const hidden = entries.filter((e) => e.spoiler && !ctx.spoilers && !party.includes(e.id)).length;
  const sorted = [...shown].sort((a, b) => a.name.localeCompare(b.name));
  const full = party.length >= size;
  const missed = !q && sorted.length ? [] : away.filter((e) => (!q || e.name.toLowerCase().includes(q)) && (!group || hasTag(e, groupKey, group)) && (!cls || (classKey !== undefined && hasTag(e, classKey, cls))));
  const select = 'h-9 min-w-0 max-w-[11rem] rounded-full bg-card px-3 text-sm font-bold ring-1 ring-line hover:ring-ink';

  return (
    <section ref={top} aria-label={`Pick from ${roster.title}`} className="scroll-mt-[calc(var(--header-h)+var(--chips-h,0px)+0.5rem)] rounded-2xl bg-card-2 p-3 ring-1 ring-line">
      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-card px-3 py-2 ring-1 ring-line focus-within:ring-2 focus-within:ring-sky">
          <Search size={16} className="text-muted" aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${roster.title.toLowerCase()}`}
            aria-label={`Search ${roster.title}`} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted" />
        </label>
        <button onClick={onDone} className="btn-primary shrink-0 rounded-full px-4 py-2 text-sm font-bold">Done</button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {JOIN_FILTERS.map((f) => (
          <button key={f.key} onClick={() => setJoin(f.key)} aria-pressed={join === f.key}
            className={'h-9 rounded-full px-3 text-sm font-bold ring-1 ' + (join === f.key ? 'bg-ink text-white ring-ink' : 'bg-card ring-line hover:ring-ink')}>{f.label}</button>
        ))}
        {groups.length > 1 && (
          <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label={`Filter by ${groupKey}`} className={select}>
            <option value="">Any {groupKey.toLowerCase()}</option>
            {groups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        )}
        {classes.length > 1 && (
          <select value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Filter by class" className={select}>
            <option value="">Any class</option>
            {classes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
      </div>
      <p className="mt-2 px-1 text-sm text-muted" aria-live="polite">
        {/* One line either way, so the units never shift under it. */}
        {size < 100 ? `${party.length} of ${size} picked` : `${party.length} picked`}{full ? ' · full, tap one to take out' : ' · tap to add or take out'}
      </p>
      {ctx.kept && <KeptMiss out={missed} filters={[ctx.kept]} secret={(e) => Boolean(e.spoiler) && !ctx.spoilers} nothing={sorted.length ? undefined : query.trim()} action="See every run" className="mt-2" />}
      {sorted.length === 0 && !missed.length && <p className="px-1 py-4 text-sm text-muted">Nobody like that on this route.</p>}
      {sorted.length > 0 && (
        <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-x-1 gap-y-2.5">
          {sorted.map((e) => {
            const on = party.includes(e.id);
            const k = kinds.get(e.id)!;
            const off = k.kind === 'unplannable' && !on;
            const sub = [tagText(e.categories[groupKey]), classKey ? tagText(e.categories[classKey]) : undefined].filter(Boolean).join(' · ');
            return (
              <li key={e.id}>
                <Tip bare text={k.label}><button onClick={() => onToggle(e.id)} aria-pressed={on} disabled={!on && full}
                  className={'group grid w-full justify-items-center gap-0.5 rounded-xl p-1 text-center disabled:opacity-40 ' + (off ? 'opacity-50' : '')}>
                  {/* Yellow marks the player's own choice. */}
                  <span className={'relative rounded-xl p-0.5 ' + (on ? 'bg-signal' : 'group-hover:bg-card')}>
                    <ThingPiece entry={e} block={roster} name={e.name} color={color} size={44} />
                    {on && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink text-white"><Check size={12} strokeWidth={3} aria-hidden="true" /></span>}
                  </span>
                  <span className="line-clamp-2 text-xs font-bold leading-tight">{e.name}</span>
                  {sub && <span className="line-clamp-1 text-[11px] leading-tight text-muted">{sub}</span>}
                  {k.label && (
                    <span className={'mt-0.5 rounded-full px-1.5 py-px text-[10px] font-bold leading-tight ' + (k.kind === 'lord' ? 'bg-signal text-ink' : k.kind === 'unplannable' ? 'bg-card text-muted ring-1 ring-line' : 'bg-card text-ink ring-1 ring-line')}>
                      {k.label}
                    </span>
                  )}
                </button></Tip>
              </li>
            );
          })}
        </ul>
      )}
      {hidden > 0 && (
        <p className="mt-3 px-1 text-sm text-muted">{hidden} hidden as spoilers. <button onClick={ctx.onShowSpoilers} className="font-bold underline underline-offset-2">Show them</button></p>
      )}
    </section>
  );
}
