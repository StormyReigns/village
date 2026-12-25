'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Plus } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { Tip } from '@/components/Tip';
import { findReactions, QUICK, reactionFile, topReactions } from '@/lib/reactions';
import type { Place } from '@/lib/chat-data';

// How reactions look and which ones are offered first (docs/chat.md). A reaction is stored as its emoji; it's drawn from
// one set of pictures (Twemoji, public/reactions), so it's the same on an iPhone and a computer.

const DRAWN = new Set([...QUICK, ...findReactions('')]);

/** A reaction's picture, as tall as the words beside it. One the site doesn't offer has no picture: the emoji itself. */
export function Emoji({ emoji, className = 'size-[1em]' }: { emoji: string; className?: string }) {
  if (!DRAWN.has(emoji)) return <span className="leading-none">{emoji}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- a tiny drawing of our own, nothing to shrink
  return <img src={`/reactions/${reactionFile(emoji)}.svg`} alt={emoji} draggable={false} loading="lazy" className={'inline-block shrink-0 align-[-0.125em] ' + className} />;
}

// A forum's quick picks, read once as its chat opens and kept a while, so the row never changes under a finger.
const KEEP = 10 * 60_000;
const picks = new Map<string, { at: number; list: string[] }>();
const heard = new Set<() => void>();
const nameOf = (p: Place) => (p.scope === 'game' ? `game:${p.game}` : p.scope);

/** Reads which reactions a forum uses most: all of a game's chats, or the site forum's, or Village talk's. */
async function readPicks(place: Place) {
  const db = browserClient(), name = nameOf(place), had = picks.get(name);
  if (!db || (had && Date.now() - had.at < KEEP)) return;
  picks.set(name, { at: Date.now(), list: had?.list ?? QUICK });
  const q = place.scope === 'game'
    ? db.from('chat_reactions').select('emoji').eq('game_id', place.game)
    : db.from('chat_reactions').select('emoji, message:chat_messages!inner(scope)').eq('message.scope', place.scope);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(1000);
  if (error) { picks.delete(name); return; }
  picks.set(name, { at: Date.now(), list: topReactions(((data ?? []) as { emoji: string }[]).map((r) => r.emoji)) });
  heard.forEach((f) => f());
}
/** Reads a forum's quick picks, and their pictures, ahead of the first menu. */
export function useWarmPicks(place: Place, on: boolean) {
  const scope = place.scope, game = place.scope === 'game' ? place.game : '';
  useEffect(() => { if (on) {
      const place: Place = scope === 'game' ? { scope, game } : { scope };
      readPicks(place).catch(() => {}).finally(() => {
        for (const e of picks.get(nameOf(place))?.list ?? QUICK) if (DRAWN.has(e)) new Image().src = `/reactions/${reactionFile(e)}.svg`;
      });
    }
  }, [scope, game, on]);
}
export const usePicks = (place: Place) => useSyncExternalStore(
  (f) => { heard.add(f); return () => { heard.delete(f); }; }, () => picks.get(nameOf(place))?.list ?? QUICK, () => QUICK);

const pickClass = 'grid shrink-0 pointer-coarse:h-11 place-items-center rounded-full hover:bg-card-2 aria-pressed:bg-card-2 aria-pressed:ring-1 aria-pressed:ring-ink/50 ';

/** Picking a reaction: the forum's six most used, and "+" for every one, with a search ("heart", "yes"). */
export function ReactionRow({ place, mine, onPick }: { place: Place; /** The ones you've already given. */ mine: string[]; onPick: (emoji: string) => void }) {
  const quick = usePicks(place);
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const found = [...new Set(findReactions(query))];
  return (
    <div role="group" aria-label="React" data-reaction-row className="grid w-[18.5rem] pointer-coarse:w-[19.25rem] max-w-[calc(100vw-2rem)] gap-1">
      <div className="flex items-center justify-between">
        {quick.map((e) => (
          <button key={e} type="button" onClick={() => onPick(e)} aria-label={`React with ${e}`} aria-pressed={mine.includes(e)} className={pickClass + 'size-10 pointer-coarse:w-11 max-[21.5rem]:w-10'}>
            <Emoji emoji={e} className="size-6" />
          </button>
        ))}
        <Tip text="Every reaction">
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} aria-label="Every reaction"
            className="tap grid size-10 shrink-0 place-items-center rounded-full bg-card-2 text-muted hover:text-ink">
            <Plus size={18} className={'transition-transform motion-reduce:transition-none ' + (all ? 'rotate-45' : '')} aria-hidden="true" />
          </button>
        </Tip>
      </div>
      {all && (
        <div className="grid gap-1 border-t border-line pt-1">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: heart, yes, fire" aria-label="Search reactions"
            className="rounded-full bg-card-2 px-3 py-1.5 text-base outline-none ring-1 ring-line placeholder:text-muted focus:ring-2 focus:ring-sky sm:text-sm" />
          <div className="grid max-h-44 grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] pointer-coarse:grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-0.5 overflow-y-auto overscroll-contain">
            {found.map((e) => (
              <button key={e} type="button" onClick={() => onPick(e)} aria-label={`React with ${e}`} aria-pressed={mine.includes(e)} className={pickClass + 'size-10'}>
                <Emoji emoji={e} className="size-6" />
              </button>
            ))}
            {found.length === 0 && <p className="col-span-full px-2 py-1 text-xs text-muted">No match. Try another word.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
