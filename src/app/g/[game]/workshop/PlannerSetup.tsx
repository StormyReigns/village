'use client';

import { BuilderName } from '@/components/BuilderName';
import type { CreditPerson } from '@/lib/builder-credit';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Check, Info, Plus, Trash2, X } from 'lucide-react';
import type { Block, Page } from '@/data/pages';
import { Piece } from '@/components/Piece';
import { BlockIcon } from '@/components/Icon';
import { ThingPiece } from '@/components/planner/things';
import { Tip } from '@/components/Tip';
import { EditorShell } from './EditorShell';
import { browserClient } from '@/lib/supabase/browser';
import { appChanged } from '@/app/actions';
import { DESCRIPTION, isCategory, shownFields } from '@/lib/fields';
import { isTicked, missing, newSlot as slotNamed, PLANS_WITH, tick, type Unticked } from '@/lib/plan-setup';
import { MAX_SLOT, STEP_LABEL, nextStep, tidySetup, type PlanSetup, type PlanSlot } from '@/lib/planner';
import { bandOrder, classShape } from '@/lib/classes';
import { setupContent } from '@/lib/setup-draft';
import type { NewDraft } from './useWorkshop';
import { gemCss } from '@/lib/gem-cut';
import { tagCounts } from '@/lib/tags';
import { wordColor } from '@/lib/skins';

// Set up for a Planner Block (docs/blocks/planner.md, "Set up"; Build 78b), on the Workbench: one list, "What players plan with", a tick
// for each Characters, Classes and Items Block of the game. What a Block needs opens under it once it's ticked: party size and how to get
// a unit under the characters, slots and how many fit under items. The preview is a member's card as the app draws it.
// Moderators save it, as with every setup (game_blocks.plan_setup); anyone else signed in sends it as a
// Draft for votes (20261127000000_setup_drafts.sql). Opened from a setup Draft's card, it shows that one.

type Placed = Block & { page: Page };

const box = 'rounded-xl bg-card px-2.5 py-1.5 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-sky';
const input = 'w-full ' + box;
const Label = ({ children, hint }: { children: React.ReactNode; hint?: string }) => (
  <div className="mb-1.5">
    <h3 className="text-sm font-bold">{children}</h3>
    {hint && <p className="text-xs text-muted">{hint}</p>}
  </div>
);

export function PlannerSetup({ gameId, block, blocks, canSave, signedIn = false, postDraft, onSubmitted, proposal, onClose }: {
  gameId: string; block: Placed; blocks: Placed[]; canSave: boolean;
  /** Not a moderator but signed in: "Submit for votes" sends the setup as a Draft. */
  signedIn?: boolean;
  postDraft?: (d: NewDraft) => Promise<{ error?: string; id?: string }>;
  onSubmitted?: (draftId: string) => void;
  /** A setup Draft being looked at, and who suggested it. */
  proposal?: { plan: PlanSetup; author: CreditPerson };
  onClose: () => void;
}) {
  const router = useRouter();
  const start = useMemo<PlanSetup>(() => block.planSetup ?? { roster: blocks.find((b) => b.type === 'characters')?.id ?? '' }, [block.planSetup, blocks]);
  const [setup, setSetup] = useState<PlanSetup>(proposal?.plan ?? start);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // What unticking took away, so a slip can be undone by ticking again.
  const [was, setWas] = useState<Unticked>({});
  const baseline = JSON.stringify(tidySetup(start));
  const dirty = !proposal && JSON.stringify(tidySetup(setup)) !== baseline;

  const picks = PLANS_WITH.flatMap((type) => blocks.filter((b) => b.type === type)), gone = missing(setup, blocks);
  const flip = (b: Placed) => { const r = tick(setup, b, !isTicked(setup, b), was); setSetup(r.setup); setWas(r.was); };
  const roster = blocks.find((b) => b.id === setup.roster);
  // Fields that can say how to get a unit: anything but tags, charts and links.
  const unlockable = roster ? [...shownFields(roster).filter((f) => !isCategory(f) && !['chart', 'links', 'tier', 'yesno', 'playable', 'picture'].includes(f.kind) && f.key !== DESCRIPTION),
    { key: DESCRIPTION, label: 'Description', kind: 'longtext' as const }] : [];
  const unlock = setup.unlock ?? [];
  const labelOf = (k: string) => unlockable.find((f) => f.key === k)?.label ?? k;
  const slots = setup.slots ?? [];
  const patchSlot = (i: number, p: Partial<PlanSlot>) => setSetup({ ...setup, slots: slots.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  // A row's second line: where it's from, and what's set under it.
  const says = (b: Placed, on: boolean) => {
    if (!on) return b.type === 'characters' ? 'Who the party is made of' : b.type === 'classes' ? 'A class for each tier' : 'What they carry';
    if (b.type === 'characters') return setup.size ? `Up to ${setup.size} in a party` : 'No limit on party size';
    if (b.type === 'classes') return 'A class for each tier, the ones that suit them first';
    return slots.filter((s) => s.from === b.id).map((s) => `${s.label || 'No name yet'}, fits ${s.count ?? 1}`).join(' · ');
  };
  const partySize = (
    <div>
      <Label hint="The most units a party holds, like the game's deploy limit.">Party size</Label>
      <div className="flex items-center gap-3">
        <input type="number" min={1} max={100} value={setup.size ?? ''} disabled={!setup.size} aria-label="Party size"
          onChange={(e) => setSetup({ ...setup, size: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} className={box + ' w-24 disabled:opacity-40'} />
        <label className="inline-flex shrink-0 items-center gap-2 text-sm">
          <input type="checkbox" checked={!setup.size} onChange={(e) => setSetup({ ...setup, size: e.target.checked ? undefined : 6 })} /> No limit
        </label>
      </div>
    </div>
  );
  const howToGet = (
    <div>
      <Label hint="The first sentence of each, in this order, on a unit's line until they're recruited. Their route's own text comes first.">How to get a unit</Label>
      {unlock.length > 0 && (
        <ol className="mb-2 grid gap-1">
          {unlock.map((k, i) => (
            <li key={k} className="flex items-center gap-1 rounded-xl bg-card px-2.5 py-1 text-sm ring-1 ring-line">
              <span className="flex-1 font-bold">{labelOf(k)}</span>
              <button type="button" onClick={() => { const u = [...unlock]; [u[i - 1], u[i]] = [u[i], u[i - 1]]; setSetup({ ...setup, unlock: u }); }} disabled={i === 0} aria-label={`Move ${labelOf(k)} up`} className="grid size-8 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30"><ArrowUp size={15} aria-hidden="true" /></button>
              <button type="button" onClick={() => { const u = [...unlock]; [u[i + 1], u[i]] = [u[i], u[i + 1]]; setSetup({ ...setup, unlock: u }); }} disabled={i === unlock.length - 1} aria-label={`Move ${labelOf(k)} down`} className="grid size-8 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30"><ArrowDown size={15} aria-hidden="true" /></button>
              <button type="button" onClick={() => setSetup({ ...setup, unlock: unlock.filter((x) => x !== k) })} aria-label={`Take ${labelOf(k)} off`} className="grid size-8 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-berry"><X size={15} aria-hidden="true" /></button>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-1.5">
        {unlockable.filter((f) => !unlock.includes(f.key)).map((f) => (
          <button key={f.key} type="button" onClick={() => setSetup({ ...setup, unlock: [...unlock, f.key] })}
            className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-xs font-bold ring-1 ring-line hover:ring-ink"><Plus size={12} aria-hidden="true" /> {f.label}</button>
        ))}
      </div>
      {!unlock.length && <p className="mt-1 text-xs text-muted">None picked: the first field named like &ldquo;recruit&rdquo; or &ldquo;unlock&rdquo;.</p>}
    </div>
  );
  const slotRow = (s: PlanSlot, i: number, b: Placed) => {
    const tags = shownFields(b).filter((f) => f.kind === 'tag'), values = s.tag?.key ? tagCounts(b.entries, s.tag.key).map(([v]) => v) : [];
    return (
      <div key={s.key} data-slot={s.key} className="grid gap-2 rounded-xl bg-card-2 p-2.5">
        <div className="flex items-center gap-2">
          <input value={s.label} maxLength={40} onChange={(e) => patchSlot(i, { label: e.target.value })} aria-label="Slot name" className={input + ' min-w-0 flex-1 font-bold'} />
          <label className="inline-flex shrink-0 items-center gap-2 text-sm">Fits
            <input type="number" min={1} max={MAX_SLOT} value={s.count ?? 1} aria-label={`How many fit in ${s.label}`}
              onChange={(e) => patchSlot(i, { count: Math.max(1, Math.min(MAX_SLOT, Number(e.target.value) || 1)) })} className={box + ' w-16'} />
          </label>
          <Remove name={s.label} onClick={() => setSetup({ ...setup, slots: slots.filter((_, j) => j !== i) })} />
        </div>
        {tags.length > 0 && (
          <div className="grid gap-1.5">
            <select value={s.tag?.key ?? ''} onChange={(e) => patchSlot(i, { tag: e.target.value ? { key: e.target.value, values: [] } : undefined })} aria-label={`Limit ${s.label} by`} className={input}>
              <option value="">Every item in {b.title}</option>
              {tags.map((f) => <option key={f.key} value={f.key}>Only some values of {f.label}</option>)}
            </select>
            {s.tag && (
              <div className="flex flex-wrap gap-1.5">
                {values.map((v) => {
                  const on = s.tag!.values.includes(v);
                  return (
                    <button key={v} type="button" aria-pressed={on} onClick={() => patchSlot(i, { tag: { key: s.tag!.key, values: on ? s.tag!.values.filter((x) => x !== v) : [...s.tag!.values, v] } })}
                      className={'rounded-full px-2.5 py-1 text-xs font-bold ring-1 ' + (on ? 'bg-signal text-ink ring-signal' : 'bg-card ring-line hover:ring-ink')}>{v}</button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const save = async () => {
    if (!setup.roster) { setNote('Tick the characters a party is made of.'); return; }
    if (slots.length > 12) { setNote('A Planner has 12 slots at most.'); return; }
    if (slots.some((s) => !s.label.trim())) { setNote('Every gear slot needs a name.'); return; }
    const db = browserClient();
    if (!db) { setNote('Sign in first.'); return; }
    setBusy(true);
    const value = tidySetup(setup);
    const { error } = await db.from('game_blocks').update({ plan_setup: value }).eq('game_id', gameId).eq('block_key', block.id);
    if (!error) { await appChanged(gameId); router.refresh(); }
    setBusy(false);
    setNote(error ? `Couldn't save: ${error.message}` : 'Saved. The app shows the new setup now.');
  };

  // Not a moderator: the setup goes to the Workshop as a Draft, with the setup it started from.
  const submit = async () => {
    if (!setup.roster) { setNote('Tick the characters a party is made of.'); return; }
    if (slots.length > 12) { setNote('A Planner has 12 slots at most.'); return; }
    if (slots.some((s) => !s.label.trim())) { setNote('Every gear slot needs a name.'); return; }
    if (!dirty) { setNote('Change something first: this is the setup the app has now.'); return; }
    if (!postDraft) return;
    setBusy(true);
    const content = setupContent(block, { plan: tidySetup(setup) });
    const res = await postDraft({ blockKey: block.id, kind: 'opinion', title: content.name, content: content as never, source: '', theory: false, action: 'setup' });
    setBusy(false);
    if (res.error || !res.id) { setNote(/action_check/.test(res.error ?? '') ? 'Suggesting setups is almost ready: the database needs one more update.' : res.error ?? "Couldn't send it. Try again in a moment."); return; }
    onSubmitted?.(res.id);
  };

  return (
    <EditorShell
      label={`Set up ${block.title}`}
      title={<><span className="max-sm:sr-only">Set up </span>{block.title}</>}
      block={block}
      titleExtra={
        <Tip explain text="Players build their own party from these Blocks. Their plans are private; this only sets what they pick from and how many fit.">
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
      note={note ? <p role="status" className={note.startsWith('Saved') ? 'text-leaf' : 'text-berry'}>{note}</p>
        : proposal ? <p className="text-muted">A suggestion by <BuilderName person={proposal.author} className="text-ink" />, with its preview. Vote on it in Drafts.</p>
        : !canSave ? <p className="text-muted">{signedIn ? 'A setup changes it for everyone. Send yours for votes, and a moderator puts it in the app.' : 'Try changes here and see them in the preview. Sign in to send yours for votes.'}</p> : undefined}
      onClose={onClose}
      dirty={dirty}
      onSaveDraft={onClose}
      onDiscard={onClose}
      draftHint="Changes to a Planner's setup aren't kept as a draft yet. Close again to leave without saving."
      tint={block.page.tint}
      editor={
        <section>
          <Label hint="Tick what players can put with a character.">What players plan with</Label>
          <ul className="grid gap-2">
            {picks.map((b) => {
              const on = isTicked(setup, b);
              return (
                <li key={b.id} data-plans-with={b.id} className="rounded-2xl bg-card ring-1 ring-line">
                  <button type="button" role="checkbox" aria-checked={on} aria-label={`${b.title}, on ${b.page.title}`} onClick={() => flip(b)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left">
                    <span aria-hidden="true" className={'grid size-6 shrink-0 place-items-center rounded-md ' + (on ? 'bg-ink text-white' : 'ring-2 ring-line')}>{on && <Check size={15} strokeWidth={3} />}</span>
                    <span aria-hidden="true" className="shrink-0" style={{ color: wordColor(`var(--${b.page.tint})`) }}><BlockIcon name={b.icon} size={20} /></span>
                    <span className="min-w-0 flex-1 leading-tight"><b className="block truncate">{b.title}</b><span className="block truncate text-xs text-muted">{says(b, on)}</span></span>
                  </button>
                  {on && b.type === 'characters' && <div className="grid gap-4 border-t border-line p-3">{partySize}{howToGet}</div>}
                  {on && b.type === 'items' && (
                    <div className="grid gap-2 border-t border-line p-3">
                      {slots.map((s, i) => (s.from === b.id ? slotRow(s, i, b) : null))}
                      <AddSlot onAdd={(label) => setSetup({ ...setup, slots: [...slots, slotNamed(label, b.id, slots, was)] })} />
                    </div>
                  )}
                </li>
              );
            })}
            {!picks.length && <li className="text-sm text-muted">This game has no Characters, Classes or Items Block yet.</li>}
          </ul>
          {(gone.roster || gone.classes || gone.slots.length > 0) && (
            <div className="mt-3 rounded-2xl bg-card p-3 text-sm ring-1 ring-berry">
              <p className="font-bold">No longer in this game</p>
              <ul className="mt-1 grid gap-1">
                {gone.roster && <li className="text-muted">The characters it picked from. Tick others above.</li>}
                {gone.classes && <li className="flex items-center gap-2"><span className="flex-1">Classes</span><Remove name="the missing classes" onClick={() => setSetup({ ...setup, classes: undefined })} /></li>}
                {gone.slots.map((s) => <li key={s.key} className="flex items-center gap-2"><span className="flex-1">{s.label}</span><Remove name={s.label} onClick={() => setSetup({ ...setup, slots: slots.filter((x) => x !== s) })} /></li>)}
              </ul>
            </div>
          )}
        </section>
      }
      preview={<Preview setup={tidySetup(setup)} roster={roster} classes={blocks.find((b) => b.id === setup.classes)} tint={block.page.tint} />}
    />
  );
}

const Remove = ({ name, onClick }: { name: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label={`Remove ${name}`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-berry"><Trash2 size={15} aria-hidden="true" /></button>
);

function AddSlot({ onAdd }: { onAdd: (label: string) => void }) {
  const [name, setName] = useState('');
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onAdd(name.trim()); setName(''); } }}>
      <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Weapon, Accessory…" aria-label="New slot's name" className={input + ' min-w-0 flex-1'} />
      <button type="submit" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink"><Plus size={14} aria-hidden="true" /> Add a slot</button>
    </form>
  );
}

/** The app's look with this setup: three members' cards as they'd read before anything is done, with their empty places. */
function Preview({ setup, roster, classes, tint }: { setup: PlanSetup; roster?: Placed; classes?: Placed; tint: string }) {
  const sample = (roster?.entries ?? []).filter((e) => !e.header && !e.spoiler).slice(0, 3);
  const color = `var(--${roster?.page.tint ?? tint})`, shape = classes ? classShape(classes) : undefined;
  const places = [...(classes && shape?.band && bandOrder(classes.entries, shape.band, shape.choices).length ? ['Class'] : []), ...(setup.slots ?? []).map((s) => s.label)];
  return (
    <div className="grid gap-3 rounded-[1.25rem] p-3" style={{ background: `var(--${tint}-soft)` }}>
      <style href="gem-cut" precedence="default">{gemCss}</style>
      <div className="rounded-[1.25rem] bg-card p-3">
        <p className="font-display text-lg leading-tight">Your party</p>
        <p className="text-xs text-muted">{setup.size ? `${sample.length} of ${setup.size}` : sample.length}</p>
        {sample.length === 0 ? <p className="mt-2 text-sm text-muted">Tick the characters a party is made of to see a sample.</p> : (
          <ul className="mt-2 grid gap-2">
            {sample.map((e) => {
              const step = nextStep(e, { roster: roster!, route: 'all', recruited: false, setup });
              return (
                <li key={e.id} className="rounded-2xl bg-card-2 p-2.5 ring-1 ring-line">
                  <div className="flex items-start gap-2.5">
                    <ThingPiece entry={e} block={roster} name={e.name} color={color} outline={step.kind === 'recruit'} size={48} />
                    <span className="min-w-0 leading-tight">
                      <b className="block">{e.name}</b>
                      {step.text && <span className="mt-1 block text-sm">{STEP_LABEL[step.kind] && <b>{STEP_LABEL[step.kind]}: </b>}<span className="text-muted">{step.text}</span></span>}
                    </span>
                  </div>
                  {places.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap">
                      {places.map((p, i) => (
                        <span key={i} className="grid w-16 justify-items-center gap-1 p-1 text-center">
                          <Piece size={38} color="var(--pale)" cut="pale"><Plus size={14} strokeWidth={2.6} aria-hidden="true" /></Piece>
                          <span className="line-clamp-2 w-full text-[11px] leading-tight text-muted">{p}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
