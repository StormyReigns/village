'use client';

import { useId, useState } from 'react';
import { DraftVotes, type VotedOn } from '@/app/g/[game]/workshop/DraftVotes';
import type { Villager } from './useVillager';

/** What the pair under a change asks. */
function asks(d: Pick<VotedOn, 'action' | 'kind'>): string {
  if (d.action === 'remove' || d.action === 'remove_block') return 'Should it leave the app?';
  if (d.action !== 'edit') return 'Should the app have this?';
  return d.kind === 'opinion' ? 'Do you agree?' : 'Does it match your game?';
}

/**
 * The one way to check an update (Build 86, docs/blocks/ghosts.md): the question and the pair, in the box with the words that changed,
 * the same on an entry's card, in a chat and in the forum's list. Nothing opens or closes. After "Looks wrong" it offers one line, which
 * goes in the entry's chat.
 */
export function ChangeCheck({ draft, me, mod = false, who, next, short = false, onVote, onTell, className = '', children }: {
  draft: VotedOn; me: Villager | null | undefined; mod?: boolean;
  /** Whose it is and when, where nothing above the box says so. */
  who?: string;
  /** Where signing in comes back to. */
  next?: () => string;
  /** In a forum's list: the pair alone, on one line whose height is there before anyone knows who's looking. The question is for a screen reader,
   *  and a moderator's count that doesn't fit is left out. */
  short?: boolean;
  /** Saves it. Returns what went wrong in plain words, or null. */
  onVote: (v: 0 | 1 | -1) => Promise<string | null>;
  /** Posts what's in their game to the chat, in the same way. */
  onTell?: (words: string) => Promise<string | null>;
  className?: string; children?: React.ReactNode;
}) {
  const label = useId();
  const [error, setError] = useState('');
  /** Only after a "Looks wrong" said here and now. */
  const [line, setLine] = useState<'none' | 'asked' | 'sent'>('none');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const own = Boolean(me && me.id === draft.author.id && !me.practice);
  const vote = async (v: 0 | 1 | -1) => {
    if (busy) return;
    setBusy(true);
    const e = await onVote(v);
    setBusy(false);
    setError(e ?? '');
    if (!e) setLine(v === -1 && draft.action === 'edit' && draft.kind === 'fact' && onTell ? 'asked' : 'none');
  };
  const tell = async (e: React.FormEvent) => {
    e.preventDefault();
    const said = words.trim();
    if (!said || busy || !onTell) return;
    setBusy(true);
    const wrong = await onTell(`In my game: ${said}`);
    setBusy(false);
    setError(wrong ?? '');
    if (!wrong) { setWords(''); setLine('sent'); }
  };
  return (
    <div data-check-box className={'grid gap-2 font-sans text-sm font-normal normal-case text-ink ' + className}>
      {(who || !own) && <p className={short ? 'sr-only' : undefined}>{who && <span className="text-muted">{who}</span>}{who && !own && ' '}{!own && <b id={label}>{asks(draft)}</b>}</p>}
      <div role={own ? undefined : 'group'} aria-labelledby={own ? undefined : label} className={'flex flex-wrap items-center gap-2' + (short ? ' -m-1.5 h-11 content-start overflow-hidden p-1.5' : '')}><DraftVotes draft={draft} me={me} mod={mod} named={Boolean(who)} next={next} onVote={vote} /></div>
      {line === 'asked' && (
        <form onSubmit={tell} className="grid gap-1.5">
          <label className="grid gap-1 font-bold">
            <span>What’s in your game? <span className="font-normal text-muted">Optional, goes in the chat</span></span>
            <span className="flex gap-2">
              <input value={words} onChange={(e) => setWords(e.target.value)} maxLength={500} enterKeyHint="send"
                className="h-10 min-w-0 flex-1 rounded-xl bg-card px-3 text-base font-normal outline-none ring-1 ring-line focus:ring-2 focus:ring-signal sm:text-sm" />
              <button disabled={!words.trim() || busy} className="h-10 shrink-0 rounded-full bg-ink px-4 text-sm font-bold text-paper disabled:opacity-50">Send</button>
            </span>
          </label>
        </form>
      )}
      {line === 'sent' && <p role="status" className="font-bold text-leaf">Sent. It’s in the chat.</p>}
      {children}
      {error && <p role="alert" className="text-berry">{error}</p>}
    </div>
  );
}
