'use client';

import { useState } from 'react';
import { CircleCheck, Lightbulb, ThumbsDown, ThumbsUp } from 'lucide-react';
import { SignInSheet } from '@/components/SignInPrompt';
import { Tip } from '@/components/Tip';
import { useAsVisitor, type Villager } from '@/components/useVillager';
import { VoteButton } from '@/app/g/[game]/workshop/DraftVotes';
import { agreeShare, asVisitorSees, helpedWords, splitWords, type VoteCount } from '@/lib/forum-votes';
import type { PostVotes } from './usePostVotes';

// How votes look in the forums (docs/forums.md, "Votes"): "This helped" under a reply in a Help post, Agree and Disagree
// under an opinion post, and the thin bar and "Answered" in lists.

/** One vote at a time: a tap while the last is on its way does nothing. Signed out, it asks to sign in. */
function useVote(votes: PostVotes, id: number, me: Villager | null | undefined) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [ask, setAsk] = useState(false);
  const mine = votes.count(id).mine;
  const tap = async (side: 1 | -1) => {
    if (me === null) { setAsk(true); return; }
    if (!me || busy) return;
    setBusy(true);
    setError((await votes.vote(id, mine === side ? null : side)) ?? '');
    setBusy(false);
  };
  const rest = (
    <>
      {error && <p role="status" className="basis-full text-xs text-berry">{error}</p>}
      {ask && <SignInSheet next={window.location.pathname + window.location.search} forWhat="vote" onClose={() => setAsk(false)} />}
    </>
  );
  return { mine, tap, rest };
}

/** "This helped", under someone's reply. On your own, only how many it helped. */
export function Helped({ votes, id, own, me }: { votes: PostVotes; id: number; own: boolean; me: Villager | null | undefined }) {
  const { helped } = votes.count(id), { mine, tap, rest } = useVote(votes, id, me);
  if (own) return helped > 0 ? <p data-helped className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-muted"><Lightbulb size={14} aria-hidden="true" /> {helpedWords(helped)}</p> : null;
  return (
    <div data-helped className="mt-0.5 flex flex-wrap items-center">
      <button type="button" onClick={() => tap(1)} aria-pressed={mine === 1} aria-label={helped ? `This helped, ${helped}` : 'This helped'}
        className={'tap -ml-2 inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-bold ' + (mine === 1 ? 'text-ink ring-1 ring-ink/50' : 'text-muted hover:bg-card-2 hover:text-ink')}
        style={mine === 1 ? { background: 'color-mix(in srgb, var(--signal) 30%, var(--card))' } : undefined}>
        <Lightbulb size={14} aria-hidden="true" /> This helped{helped > 0 && <span className="tabular-nums">· {helped}</span>}
      </button>
      {rest}
    </div>
  );
}

/** The thin split bar: agree in green, disagree in gray, no numbers on it. Nothing while the split is hidden. */
export function Split({ count, className = 'w-16' }: { count: VoteCount | null | undefined; className?: string }) {
  const share = agreeShare(count);
  if (share === null) return null;
  return (
    <span role="img" aria-label={splitWords(count!)} data-split={Math.round(share)} className={'flex h-1.5 shrink-0 gap-0.5 overflow-hidden rounded-full ' + className}>
      {share > 0 && <span className="bg-leaf" style={{ width: `${share}%` }} />}
      {share < 100 && <span className="min-w-0 flex-1 bg-ink/30" />}
    </span>
  );
}

/** Agree and Disagree, under the post itself, with the bar beside them once you've voted or enough people have. */
export function Agree({ votes, id, me }: { votes: PostVotes; id: number; me: Villager | null | undefined }) {
  const count = votes.count(id), { mine, tap, rest } = useVote(votes, id, me);
  return (
    <div data-agree role="group" aria-label="What do you think?" className="mb-1 mt-2 flex flex-wrap items-center gap-2">
      <VoteButton on={mine === 1} onClick={() => tap(1)} icon={<ThumbsUp size={15} aria-hidden="true" />}>Agree</VoteButton>
      <VoteButton on={mine === -1} onClick={() => tap(-1)} icon={<ThumbsDown size={15} aria-hidden="true" />}>Disagree</VoteButton>
      {agreeShare(count) !== null && (
        <Tip explain text={splitWords(count)}>
          <button type="button" aria-label={`How it's split: ${splitWords(count)}`} className="grid h-9 items-center px-1"><Split count={count} className="w-20 sm:w-40" /></button>
        </Tip>
      )}
      {rest}
    </div>
  );
}

export function BestTag({ children = 'Best answer' }: { children?: React.ReactNode }) {
  return <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-leaf"><CircleCheck size={14} aria-hidden="true" /> {children}</span>;
}

/** In a list: a Help post that's answered, or how an opinion post is split. */
export function PostState({ post }: { post: { answered?: boolean; votes?: VoteCount } }) {
  const visiting = useAsVisitor();
  if (post.answered) return <BestTag>Answered</BestTag>;
  return <Split count={visiting && post.votes ? asVisitorSees(post.votes) : post.votes} className="w-12" />;
}
