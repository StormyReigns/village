'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Check, Copy, Undo2 } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { useVillager } from '@/components/useVillager';
import { creatorNote, type Creator } from '@/lib/credits';

// A thank-you note to each featured creator (docs/rewards.md). Village can't message a YouTube creator,
// so a moderator copies a ready note (where they're credited, and how to opt out), sends it by a
// YouTube comment, email or DM, and marks it sent so nobody sends two. Only the game's moderators see
// any of this; the notes table is theirs alone.

interface Notes { mod: boolean; sent: Map<string, string>; mark: (channel: string, on: boolean) => Promise<void> }
const NotesContext = createContext<Notes>({ mod: false, sent: new Map(), mark: async () => {} });

export function CreatorNotesProvider({ gameId, children }: { gameId: string; children: React.ReactNode }) {
  const me = useVillager();
  const mod = Boolean(me && (me.modGames.includes(null) || me.modGames.includes(gameId)));
  const [sent, setSent] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    const db = browserClient();
    if (!db || !mod) return;
    let live = true;
    db.from('creator_notes').select('channel, noted_at').eq('game_id', gameId).then(({ data, error }) => {
      if (live && !error) setSent(new Map(((data ?? []) as { channel: string; noted_at: string }[]).map((r) => [r.channel, r.noted_at])));
    });
    return () => { live = false; };
  }, [gameId, mod]);

  const mark = useCallback(async (channel: string, on: boolean) => {
    const db = browserClient();
    if (!db) return;
    if (on) {
      const { error } = await db.from('creator_notes').insert({ game_id: gameId, channel });
      if (!error) setSent((m) => new Map(m).set(channel, new Date().toISOString()));
    } else {
      const { error } = await db.from('creator_notes').delete().eq('game_id', gameId).eq('channel', channel);
      if (!error) setSent((m) => { const n = new Map(m); n.delete(channel); return n; });
    }
  }, [gameId]);

  return <NotesContext.Provider value={{ mod, sent, mark }}>{children}</NotesContext.Provider>;
}

/** For moderators: copy the note for this creator, then mark it sent. Nothing for anyone else. */
export function CreatorNote({ creator, gameId, gameName }: { creator: Creator; gameId: string; gameName: string }) {
  const { mod, sent, mark } = useContext(NotesContext);
  const [copied, setCopied] = useState(false);
  if (!mod || !creator.channelUrl) return null;
  const at = sent.get(creator.channelUrl);

  const copy = async () => {
    const url = `${window.location.origin}/g/${gameId}/credits#${creator.key}`;
    const text = creatorNote({ creator, game: gameName, url });
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { window.prompt('Copy this note:', text); }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-sun-soft px-3 py-2 text-sm">
      <span className="text-xs font-bold uppercase tracking-wide text-sun">Moderators</span>
      {at ? (
        <>
          <span className="inline-flex items-center gap-1 font-bold"><Check size={14} aria-hidden="true" /> Thanked {new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
          <button onClick={() => mark(creator.channelUrl!, false)} className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold text-muted hover:text-ink">
            <Undo2 size={13} aria-hidden="true" /> Not sent after all
          </button>
        </>
      ) : (
        <>
          <button onClick={copy} className="btn-quiet inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold">
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Note copied' : 'Copy a thank-you note'}
          </button>
          {copied && (
            <button onClick={() => mark(creator.channelUrl!, true)} className="btn-primary rounded-full px-3 py-1 font-bold">I sent it</button>
          )}
          {!copied && <span className="text-muted">Send it as a comment on their video, or by email.</span>}
        </>
      )}
    </div>
  );
}
