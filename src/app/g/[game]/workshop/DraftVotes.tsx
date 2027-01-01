'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, TriangleAlert, X } from 'lucide-react';
import { SignInSheet } from '@/components/SignInPrompt';
import { Tip } from '@/components/Tip';
import type { Villager } from '@/components/useVillager';
import { COUNTS_WHEN, splitVotes, type Votes } from '@/lib/votes';
import type { LiveDraft } from './useWorkshop';

/** What the vote buttons need to know of an update: the Workshop's own, or one waiting on a card in the app. */
export type VotedOn = Pick<LiveDraft, 'action' | 'kind' | 'myVote' | 'practiceVote'> & Votes & { author: { id: string } };

/**
 * The vote buttons on an update, the same on its Workshop card, on its entry's card and in the chats: "Looks right" / "Looks wrong"
 * for a fact, "Remove it" / "Keep it" for a removal ("Delete it" for a Block), up and down for an opinion or a change to the app's shape (whose
 * totals stay hidden until five votes). Signed out they're the same buttons, and a tap asks to sign in. A moderator reads both numbers instead: the votes that count, and how many don't yet.
 */
export function DraftVotes({ draft, me, mod = false, named = false, next, onVote }: {
  draft: VotedOn; me: Villager | null | undefined; mod?: boolean;
  /** The line above says it's yours already. */
  named?: boolean;
  /** Where signing in comes back to, when that isn't just this address. */
  next?: () => string;
  onVote: (v: 0 | 1 | -1) => void;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  if (me === undefined) return null;
  const cast = me ? onVote : () => setAsking(next?.() ?? window.location.pathname + window.location.search);
  const block = draft.action === 'remove_block', removal = draft.action === 'remove' || block;
  const shape = draft.action !== 'edit' && !removal;
  const total = draft.ups + draft.downs;
  const leaning = total === 0 ? 'no votes yet' : draft.ups >= draft.downs ? 'leaning yes' : 'leaning no';
  const split = mod && <VoteSplit votes={draft} words={removal ? ['remove', 'keep'] : draft.kind === 'fact' && !shape ? ['right', 'wrong'] : ['up', 'down']} />;
  if (me && me.id === draft.author.id && !me.practice) {
    const counted = shape ? `${draft.ups} up · ${draft.downs} down` : `${draft.ups} yes · ${draft.downs} no`;
    return <span className="text-sm text-muted">{!named && 'Your update · '}{split || (total >= 5 ? counted : leaning)}{draft.practiceVote ? ' (includes your practice vote)' : ''}</span>;
  }
  const yes = { on: draft.myVote === 1, onClick: () => cast(draft.myVote === 1 ? 0 : 1) };
  const no = { on: draft.myVote === -1, onClick: () => cast(draft.myVote === -1 ? 0 : -1) };
  const signIn = asking !== null && <SignInSheet next={asking} forWhat="vote on this update" title="Sign in to vote" kept="You come back right here." onClose={() => setAsking(null)} />;
  if (removal) return (
    <>
      <Tip text={block ? "The app doesn't need this Block" : "It shouldn't be an entry in the app"}><VoteButton {...yes} icon={<Check size={15} aria-hidden="true" />}>{block ? 'Delete it' : 'Remove it'}</VoteButton></Tip>
      <Tip text="It belongs in the app"><VoteButton {...no} icon={<X size={15} aria-hidden="true" />}>Keep it</VoteButton></Tip>
      {split}{signIn}
    </>
  );
  if (draft.kind === 'fact' && !shape) return (
    <>
      <Tip text="You've seen this in your own game, and it's right"><VoteButton {...yes} icon={<Check size={15} aria-hidden="true" />}>Looks right</VoteButton></Tip>
      <Tip text="Something here doesn't match your game"><VoteButton {...no} icon={<TriangleAlert size={15} aria-hidden="true" />}>Looks wrong</VoteButton></Tip>
      {split}{signIn}
    </>
  );
  const up = <VoteButton {...yes} icon={<ArrowUp size={15} aria-hidden="true" />} label="Vote up" />;
  const down = <VoteButton {...no} icon={<ArrowDown size={15} aria-hidden="true" />} label="Vote down" />;
  return (
    <>
      {shape ? <Tip text="The app should have this">{up}</Tip> : up}
      {split || <span className="text-sm text-muted">{total >= 5 ? `${draft.ups} up · ${draft.downs} down` : leaning}</span>}
      {shape ? <Tip text="Not needed, or not like this">{down}</Tip> : down}
      {signIn}
    </>
  );
}

/** For moderators: the votes that count and the ones that don't yet, and why when it's hovered or tapped. */
export function VoteSplit({ votes, words }: { votes: Votes; words: [string, string] }) {
  return <Tip text={COUNTS_WHEN}><span className="text-sm text-muted">{splitVotes(votes, ...words)}</span></Tip>;
}

export function VoteButton({ on, onClick, icon, label, children }: { on: boolean; onClick: () => void; icon: React.ReactNode; label?: string; children?: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={label}
      className={'tap inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ' + (on ? 'bg-leaf text-paper ring-leaf' : 'bg-card ring-line hover:ring-leaf')}>
      {icon}{children}
    </button>
  );
}
