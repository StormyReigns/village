'use client';

import { useEffect, useState } from 'react';
import { spoilersOn } from '@/components/usePlayerPrefs';
import { wanted, type Conversation } from '@/lib/chat-search';

/** What the chats had for the words: `more` when there may be others the database didn't send. */
export interface ChatFinds { q: string; list: Conversation[]; more: boolean }

/** After the list's own pause, so only words someone stopped at reach the database. */
const SETTLE_MS = 250;
const code = () => import('./PageChats');

/**
 * A game's conversations that have every word, for Page search's "Whole game" (docs/app-design.md, "Page search"): the same question
 * the forums' search asks, so the same ones may be found. `finds` stays the last answer until the next one is in.
 */
export function useChatFinds(gameId: string, typed: string, on: boolean): { q: string; finds: ChatFinds | null; state: 'waiting' | 'ready' | 'failed'; again: () => void } {
  const q = on ? wanted(typed) : '';
  const [finds, setFinds] = useState<ChatFinds | null>(null);
  const [failed, setFailed] = useState('');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!q) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { askGameChats } = await code();
        const got = await askGameChats(gameId, q, spoilersOn(gameId), stop.signal);
        if (!stop.signal.aborted) { setFinds(got); setFailed(''); }
      } catch { if (!stop.signal.aborted) setFailed(q); }
    }, SETTLE_MS);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [gameId, q, tries]);
  return { q, finds, state: q && failed === q ? 'failed' : finds?.q === q ? 'ready' : 'waiting', again: () => { setFailed(''); setTries((n) => n + 1); } };
}
