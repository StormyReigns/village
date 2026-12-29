'use client';

import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, ImagePlus, Maximize2, Plus, Trophy, X } from 'lucide-react';
import type { Villager } from '@/components/useVillager';
import { endsIn, isOpen, LENGTHS, MAX_CHOICES, MAX_LABEL, result, tally, type Poll, type PollVote } from '@/lib/polls';
import { Picture } from './Picture';
import { imageUrl, type ChatMessage, type ThreadData } from '../useWorkshop';
import { clock, useAction } from './bits';
import { ChatLinks, linkTo, MessageText } from './Chat';
import { Lightbox } from './Lightbox';
import { PictureNote } from '@/components/concern/PictureNote';
import { useConcerns } from '@/components/concern/store';
import { Avatar } from '@/components/Avatar';
import { Overlay } from '@/components/Overlay';
import { Piece } from '@/components/Piece';
import { Tip } from '@/components/Tip';
import { useHistorySheet } from '@/components/useHistorySheet';

// Chat polls (docs/chat.md, Matt 2026-11-21): "Design A or Design B?". The card in the chat, and
// the form that opens in the message box.

/**
 * The time now, ticking every half minute so "ends in 3m" counts down, and once more right when
 * the poll ends (also when it's ended early), so it closes on time.
 */
function useNow(endsAt: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const ms = new Date(endsAt).getTime() - Date.now();
    if (ms > 2 ** 31 - 1) return;
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, ms) + 50);
    return () => clearTimeout(t);
  }, [endsAt]);
  return now;
}

/** How far through its time a poll is: a small ring that empties. */
function TimeRing({ from, to, now }: { from: string; to: string; now: number }) {
  const start = new Date(from).getTime(), end = new Date(to).getTime();
  const left = Math.min(1, Math.max(0, (end - now) / Math.max(1, end - start)));
  return (
    <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden="true" className="shrink-0 -rotate-90">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
      <circle cx="8" cy="8" r="6" fill="none" stroke="var(--poll-pick)" strokeWidth="2.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${left * 100} 100`} />
    </svg>
  );
}

/** The first few people who picked a choice, as overlapping faces. */
function Faces({ votes }: { votes: PollVote[] }) {
  if (!votes.length) return null;
  return (
    <span className="poll-faces flex shrink-0 items-center">
      {votes.slice(0, 3).map((v) => <span key={v.by} className="poll-face"><Avatar name={v.name} url={v.avatarUrl} size={18} /></span>)}
      {votes.length > 3 && <span className="ml-1 text-xs font-bold tabular-nums">+{votes.length - 3}</span>}
    </span>
  );
}

/**
 * A poll in the chat (redesigned 2026-12-23): one ink card, its choices the bands of one chart, never a box each. A
 * band's length is its share. One tap votes: the piece beside the choice snaps solid and its band sweeps to yellow;
 * tapping another moves your vote; tapping yours takes it back. Counts show to everyone from the start. With pictures,
 * they sit edge to edge, each over its own band. "4 votes" opens who picked what. Once it ends, the winner's band
 * turns white with a trophy (yellow if it was yours), the rest step back, and nothing takes a tap.
 * `titled`: a forum post's poll, whose question is the title above it; its words are then only words.
 */
export function PollCard({ m, me, live, titled }: { m: ChatMessage; me: Villager | null | undefined; live: ThreadData; titled?: string }) {
  const poll = m.poll!;
  const links = useContext(ChatLinks);
  const now = useNow(poll.endsAt);
  const { run, busy, error } = useAction();
  const [viewing, setViewing] = useState<number | null>(null);
  const [people, setPeople] = useState(false);
  const [sure, setSure] = useState(false);
  // The snap is for a vote just made, not for one that was there when the chat opened.
  const [voted, setVoted] = useState(false);
  const step = useHistorySheet(people, useCallback(() => setPeople(false), []));
  const votes = live.pollVotes.get(m.id) ?? [];
  const open = isOpen(poll, now);
  const { counts, total, leaders } = tally(poll, votes);
  const mine = me ? votes.find((v) => v.by === me.id)?.choice ?? null : null;
  const pictures = poll.options.some((o) => o.image);
  const canVote = open && Boolean(me) && !m.removed;
  const canEnd = open && Boolean(me) && (me?.id === m.author.id || live.mod);
  const { out, mine: concerns } = useConcerns();
  // One under review, or taken down, doesn't open (docs/staff.md, "Concerns").
  const covered = (path: string) => out.has(`chat-images/${path}`) || concerns.some((c) => c.ref === `chat-images/${path}`);
  const shownPictures = poll.options.flatMap((o) => (o.image && !covered(o.image.path) ? [{ url: imageUrl(o.image.path), name: `village-${links?.gameId ?? 'chat'}-${m.id}-${o.label.replace(/[^\w-]+/g, '-').slice(0, 30)}.${o.image.path.split('.').pop()}` }] : []));

  // Tied at the top isn't leading, while it's open.
  const ahead = open && leaders.length > 1 ? [] : leaders;
  const choose = (i: number) => { if (canVote && !busy) { setVoted(true); run(() => live.votePoll(m.id, i)); } };
  const pct = (i: number) => (total ? Math.round((counts[i] / total) * 100) : 0);
  const count = `${total} ${total === 1 ? 'vote' : 'votes'}`;
  const ends = endsIn(poll, now);

  return (
    <div className="mt-1 grid gap-2">
      {titled !== undefined && m.body.trim() && <div className="whitespace-pre-wrap break-words text-[15px] leading-snug"><MessageText body={m.body} /></div>}
      <div role="group" aria-label={titled ? `Poll: ${titled}` : 'Poll'} data-ended={open ? undefined : ''}
        className={'poll w-full ' + (pictures ? 'max-w-xl' : 'max-w-md')}>
        {titled === undefined && (
          <p className="text-balance break-words px-4 pb-3 pt-3.5 font-display text-lg leading-snug"><span className="sr-only">Poll: </span><MessageText body={m.body} /></p>
        )}
        <ul className="poll-bands" data-pictures={pictures ? poll.options.length : undefined}>
          {poll.options.map((o, i) => {
            const picked = mine === i;
            const won = !open && leaders.includes(i);
            const by = votes.filter((v) => v.choice === i);
            const label = `${o.label}: ${counts[i]} ${counts[i] === 1 ? 'vote' : 'votes'}${picked ? ', your vote' : ''}${won ? (leaders.length > 1 ? ', tied first' : ', the winner') : ''}`;
            const words = (over: boolean) => (
              <>
                <span className="poll-mark">
                  {won ? <Piece size={28} color={over ? 'var(--poll-on)' : picked ? 'var(--poll-pick)' : '#fff'} snap={voted}><Trophy size={13} strokeWidth={2.75} style={{ color: over ? 'var(--poll-fill)' : 'var(--poll-bg)' }} /></Piece>
                    : picked ? <Piece size={28} color={over ? 'var(--poll-on)' : 'var(--poll-pick)'} snap={voted}><Check size={14} strokeWidth={4} style={{ color: over ? 'var(--poll-pick)' : 'var(--poll-bg)' }} /></Piece>
                    : canVote ? <Piece size={28} outline ink="#fff"><span /></Piece> : null}
                </span>
                <span className="poll-label">{o.label}</span>
                <Faces votes={by} />
                {total > 0 && <span className="poll-pct" />}
              </>
            );
            return (
              <li key={i} className="poll-choice" data-picked={picked ? '' : undefined} data-won={won ? '' : undefined} data-ahead={ahead.includes(i) ? '' : undefined}>
                {pictures && (
                  <span className="poll-picture">
                    <span aria-hidden="true" className="absolute inset-0 grid place-items-center"><Piece size={52} color="rgb(255 255 255 / 0.14)" /></span>
                    {o.image && (
                      <Picture a={o.image} px={384} alt="" className="absolute inset-0 size-full object-cover not-data-there:invisible" />
                    )}
                    {o.image && <PictureNote src={imageUrl(o.image.path)} />}
                  </span>
                )}
                {/* The button covers the picture too; the band's words are drawn twice, the second time cut to the
                    band, so they change color exactly where its edge is. */}
                <button type="button" onClick={() => choose(i)} disabled={!canVote} aria-pressed={picked} aria-label={label}
                  className="poll-vote" style={{ '--share': pct(i), '--count': pct(i) } as CSSProperties}>
                  <span aria-hidden="true" className="poll-bar">
                    <span className="poll-band">{words(false)}</span>
                    <span className="poll-band poll-fill">{words(true)}</span>
                  </span>
                </button>
                {o.image && !covered(o.image.path) && (
                  <button type="button" onClick={() => setViewing(shownPictures.findIndex((p) => p.url === imageUrl(o.image!.path)))}
                    aria-label={`See the picture for ${o.label} full size`} className="poll-zoom">
                    <span><Maximize2 size={14} aria-hidden="true" /></span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex min-h-11 flex-wrap items-center gap-x-1 px-4 text-[13px] text-white/70">
          {open && <TimeRing from={m.createdAt} to={poll.endsAt} now={now} />}
          {open ? <span className="ml-1">{ends[0].toUpperCase() + ends.slice(1)}</span>
            : <span className="font-bold text-white"><span aria-hidden="true">{total && leaders.length > 1 ? 'Ended in a tie' : 'Ended'}</span><span className="sr-only">{result(poll, votes)}</span></span>}
          <span aria-hidden="true">·</span>
          {total ? (
            <button type="button" onClick={() => { setPeople(true); step.push(); }} aria-haspopup="dialog" aria-label={`${count}: see who voted`}
              className="-mx-1 min-h-11 px-1 font-bold text-white underline decoration-white/35 underline-offset-4 hover:decoration-white">{count}</button>
          ) : <span>No votes{open ? ' yet' : ''}</span>}
          {open && me === null && <span>· Sign in to vote</span>}
          {canEnd && (
            <button type="button" disabled={busy} onBlur={() => setSure(false)}
              onClick={() => { if (!sure) { setSure(true); return; } setSure(false); run(() => live.closePoll(m.id)); }}
              className={'-mr-2 ml-auto min-h-11 px-2 font-bold hover:text-white disabled:opacity-50 ' + (sure ? 'text-(--poll-pick)' : '')}>
              {sure ? 'Tap again to end it' : 'End poll'}
            </button>
          )}
        </div>
      </div>
      {error && <p role="status" className="text-sm text-berry">{error}</p>}
      {people && <WhoVoted poll={poll} votes={votes} me={me?.id} onClose={step.close} />}
      {viewing !== null && viewing >= 0 && (
        <Lightbox start={viewing} by={m.author.name} when={clock(m.createdAt)} onClose={() => setViewing(null)}
          messageLink={links ? linkTo(links, m.id) : location.href} messageId={m.id} pictures={shownPictures} />
      )}
    </div>
  );
}

/** Who picked what, by name: a sheet on phones, a panel in the middle on computers. */
function WhoVoted({ poll, votes, me, onClose }: { poll: Poll; votes: PollVote[]; me?: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); from?.focus({ preventScroll: true }); };
  }, [onClose]);
  return (
    <Overlay plain onClose={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Who voted" onClick={(e) => e.stopPropagation()}
        className="rise max-h-[75dvh] w-full max-w-sm overflow-y-auto rounded-t-3xl bg-card px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 text-ink shadow-soft outline-none sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg">Who voted</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-11 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={18} aria-hidden="true" /></button>
        </div>
        {poll.options.map((o, i) => {
          const by = votes.filter((v) => v.choice === i);
          return (
            <section key={i} className="border-t border-line py-3 first-of-type:border-t-0">
              <h3 className="flex items-baseline justify-between gap-3 text-sm font-bold"><span className="min-w-0 break-words">{o.label}</span><span className="tabular-nums text-muted">{by.length}</span></h3>
              {by.length > 0 && (
                <ul className="mt-2 grid gap-2">
                  {by.map((v) => <li key={v.by} className="flex items-center gap-2.5 text-[15px]"><Avatar name={v.name} url={v.avatarUrl} size={28} /><span className="min-w-0 truncate">{v.by === me ? 'You' : v.name}</span></li>)}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </Overlay>
  );
}

/** A choice being written in the message box: its name, and a picture if one was added. */
export interface DraftChoice { label: string; file?: File; preview?: string }

/**
 * The poll part of the message box: 2 to 4 choices, each with an optional picture, and how long it
 * runs. The question is whatever is typed in the box above.
 */
export function PollForm({ choices, onChoices, hours, onHours, onRemove, hint = 'your question goes above' }: {
  choices: DraftChoice[]; onChoices: (c: DraftChoice[]) => void;
  hours: number; onHours: (h: number) => void; onRemove: () => void;
  /** Where the question goes. */
  hint?: string;

}) {
  const picker = useRef<HTMLInputElement>(null);
  const forChoice = useRef(0);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  // A choice just added gets the cursor as soon as it's on screen.
  const focusAdded = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (focusAdded.current === null) return;
    inputs.current[focusAdded.current]?.focus();
    focusAdded.current = null;
  }, [choices.length]);
  const set = (i: number, c: Partial<DraftChoice>) => onChoices(choices.map((x, j) => (j === i ? { ...x, ...c } : x)));
  const drop = (i: number) => {
    if (choices[i].preview) URL.revokeObjectURL(choices[i].preview!);
    onChoices(choices.filter((_, j) => j !== i));
  };
  const add = () => {
    if (choices.length >= MAX_CHOICES) return;
    focusAdded.current = choices.length;
    onChoices([...choices, { label: '' }]);
  };
  const dropPicture = (i: number) => {
    if (choices[i].preview) URL.revokeObjectURL(choices[i].preview!);
    set(i, { file: undefined, preview: undefined });
  };

  return (
    <div className="poll mx-1.5 mb-1 cursor-default">
      <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file || !file.type.startsWith('image/')) return;
          const i = forChoice.current;
          if (choices[i]?.preview) URL.revokeObjectURL(choices[i].preview!);
          set(i, { file, preview: URL.createObjectURL(file) });
        }} />
      <p className="flex items-center pl-4 pr-1.5 text-[13px] text-white/70">
        <span className="min-w-0 truncate"><b className="text-white">Poll</b> · {hint}</span>
        <button type="button" onClick={onRemove} className="ml-auto min-h-10 shrink-0 whitespace-nowrap px-2.5 font-bold hover:text-white">Remove poll</button>
      </p>
      {/* Drawn like the card it becomes: a choice's piece is an outline until it has a name. */}
      <ol className="grid gap-0.5">
        {choices.map((c, i) => {
          const named = Boolean(c.label.trim());
          return (
            <li key={i} className="flex min-h-12 items-center gap-2.5 bg-white/[0.08] pl-4 pr-1.5 focus-within:bg-white/[0.15]">
              <span aria-hidden="true" className="shrink-0">{named ? <Piece key="on" size={28} color="var(--poll-pick)" snap><span style={{ color: 'var(--poll-bg)' }} className="text-[11px]">{i + 1}</span></Piece> : <Piece key="off" size={28} outline ink="#fff"><span className="text-[11px]">{i + 1}</span></Piece>}</span>
              <input ref={(el) => { inputs.current[i] = el; }} value={c.label} maxLength={MAX_LABEL} onChange={(e) => set(i, { label: e.target.value })}
                onKeyDown={(e) => {
                  // Enter moves to the next choice (adding one if there's room) instead of sending.
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  if (i + 1 < choices.length) inputs.current[i + 1]?.focus();
                  else add();
                }}
                placeholder={i === 0 ? 'First choice' : i === 1 ? 'Second choice' : 'Another choice'} aria-label={`Choice ${i + 1}`}
                className="h-12 min-w-0 flex-1 bg-transparent text-[15px] font-bold text-white outline-none placeholder:font-normal placeholder:text-white/60" />
              {c.preview ? (
                <span className="relative shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview before upload */}
                  <img src={c.preview} alt={`Picture for choice ${i + 1}`} className="h-9 w-12 rounded-md object-cover" />
                  <button type="button" onClick={() => dropPicture(i)} aria-label={`Remove the picture from choice ${i + 1}`}
                    className="absolute -right-2.5 -top-2.5 grid size-7 place-items-center">
                    <span className="grid size-4 place-items-center rounded-full bg-white text-[#15171c]"><X size={10} strokeWidth={3} aria-hidden="true" /></span>
                  </button>
                </span>
              ) : (
                <Tip bare text="Add a picture"><button type="button" onClick={() => { forChoice.current = i; picker.current?.click(); }} aria-label={`Add a picture to choice ${i + 1}`} className="grid size-10 shrink-0 place-items-center text-white/70 hover:text-white">
                  <ImagePlus size={17} aria-hidden="true" />
                </button></Tip>
              )}
              {choices.length > 2 && (
                <button type="button" onClick={() => drop(i)} aria-label={`Remove choice ${i + 1}`}
                  className="-ml-2 grid h-10 w-8 shrink-0 place-items-center text-white/70 hover:text-white">
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-x-2 px-4 py-1">
        {choices.length < MAX_CHOICES && (
          <button type="button" onClick={add} className="-ml-1 inline-flex min-h-10 items-center gap-1.5 px-1 text-[13px] font-bold text-white hover:underline">
            <Plus size={15} aria-hidden="true" /> Add a choice
          </button>
        )}
        <span role="radiogroup" aria-label="How long it runs" className="ml-auto inline-flex items-center text-[13px]">
          <span className="mr-1.5 text-white/70">Ends in</span>
          {LENGTHS.map((l) => (
            <button key={l.hours} type="button" role="radio" aria-checked={hours === l.hours} onClick={() => onHours(l.hours)}
              className={'group/length min-h-10 font-bold ' + (hours === l.hours ? 'text-[#15171c]' : 'text-white/70 hover:text-white')}>
              <span className={'block rounded-md px-2 py-1 ' + (hours === l.hours ? 'bg-(--poll-pick)' : '')}>{l.label}</span>
            </button>
          ))}
        </span>
      </div>
    </div>
  );
}
