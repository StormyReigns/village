'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { catchUp } from '@/lib/catch-up';
import { browserClient } from '@/lib/supabase/browser';
import { plainError } from '@/app/g/[game]/workshop/useWorkshop';
import { useAsVisitor, type Villager } from '@/components/useVillager';
import { splitPost } from '@/lib/forum';
import { asksForWords, asVisitorSees, guess, NO_VOTES, toCount, topicKind, type TopicKind, type VoteCount } from '@/lib/forum-votes';

// An open post's votes and best answer (docs/forums.md, "Votes"). The votes themselves are private, so they come as counts
// from the database, and a browser that votes tells the others reading the post to look again.

/** Counts for these messages, the ones with any. Null if they can't be read. */
export async function readVotes(ids: number[]): Promise<Map<number, VoteCount> | null> {
  const db = browserClient();
  if (!db) return null;
  if (!ids.length) return new Map();
  const { data, error } = await db.rpc('chat_vote_counts', { ids });
  if (error) return null;
  return new Map(((data ?? []) as Record<string, unknown>[]).map((r) => [Number(r.message_id), toCount(r)]));
}

export interface PostVotes {
  thread: string;
  kind: TopicKind;
  /** The post's best answer, or null. */
  best: number | null;
  /** The one you marked best on this visit. */
  marked: number | null;
  /** You asked this. */
  asker: boolean;
  count: (id: number) => VoteCount;
  /** 1: This helped, or Agree; -1: Disagree; null: take it back. An error in plain words, or null. */
  vote: (id: number, to: 1 | -1 | null) => Promise<string | null>;
  mark: (id: number, on: boolean) => Promise<string | null>;
}
export const PostVotesContext = createContext<PostVotes | null>(null);

export function usePostVotes({ thread, known, messages, me }: {
  thread: string; /** Its topic's kind, if the list already had it. */ known?: TopicKind;
  messages: { id: number; body: string; author: { id: string }; asked?: { kind: TopicKind; best: number | null } }[]; me: Villager | null | undefined;
}): PostVotes {
  const root = Number(thread.slice(5));
  const [read, setRead] = useState<TopicKind>(null);
  // Read with the post itself, so nothing under a reply comes in late.
  const own = messages.find((m) => m.id === root), asked = own?.asked, ask = !known && Boolean(own) && !asked;
  const topic = known ?? asked?.kind ?? read;
  const kind = topic === 'opinion' && own && asksForWords(splitPost(own.body).title) ? null : topic;
  const [counts, setCounts] = useState<Map<number, VoteCount>>(new Map());
  const [found, setBest] = useState<number | null>();
  const best = found === undefined ? asked?.best ?? null : found;
  const [marked, setMarked] = useState<number | null>(null);
  const line = useRef<RealtimeChannel | null>(null);
  /** Each read and tap has a number: an answer to an older question never replaces a newer one. */
  const turn = useRef(0);
  const meId = me?.id ?? null, waiting = me === undefined;

  // The list or the post itself says what the topic is for; one kept from before it did asks.
  useEffect(() => {
    if (!ask) return;
    let gone = false;
    browserClient()?.from('chat_messages').select('topic:chat_topics(key,name,kind)').eq('id', root).maybeSingle()
      .then(({ data }) => { if (!gone) setRead(topicKind((data as { topic?: { kind?: unknown } } | null)?.topic?.kind)); });
    return () => { gone = true; };
  }, [ask, root]);

  // The post itself in an opinion topic; its replies in a Help one.
  const ids = useMemo(() => (kind === 'opinion' ? String(root) : kind === 'help' ? messages.filter((m) => m.id !== root).map((m) => m.id).join() : ''), [kind, messages, root]);
  const load = useCallback(async () => {
    const mine = ++turn.current, db = browserClient();
    if (!db || !kind) return;
    const [votes, answer] = await Promise.all([
      readVotes(ids ? ids.split(',').map(Number) : []),
      kind === 'help' ? db.from('chat_answers').select('post_id, message_id').eq('post_id', root) : null,
    ]);
    if (mine !== turn.current) return;
    if (votes) setCounts(votes);
    if (answer && !answer.error) setBest(answer.data?.[0] ? Number(answer.data[0].message_id) : null);
  }, [ids, kind, root]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the first read, again as replies come and once it's known who you are
  useEffect(() => { if (!waiting) load().catch(() => {}); }, [load, waiting, meId]);

  const latest = useRef(load);
  useEffect(() => { latest.current = load; }, [load]);
  useEffect(() => {
    const db = browserClient();
    if (!db || !kind) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // However many say so, one look at a time, at most every three seconds.
    const soon = () => { timer ??= setTimeout(() => { timer = undefined; latest.current().catch(() => {}); }, 3000); };
    const back = catchUp(() => { latest.current().catch(() => {}); });
    const ch = db.channel(`votes:${thread}`).on('broadcast', { event: 'voted' }, soon).subscribe(back.heard);
    line.current = ch;
    return () => { clearTimeout(timer); back.stop(); line.current = null; db.removeChannel(ch); };
  }, [kind, thread]);
  // Our own tests on the live site aren't people voting.
  const tell = () => { if (line.current?.state === 'joined' && !navigator.webdriver) line.current.send({ type: 'broadcast', event: 'voted', payload: {} }).catch(() => {}); };

  const vote = useCallback(async (id: number, to: 1 | -1 | null) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const was = counts.get(id) ?? NO_VOTES, put = (c: VoteCount) => setCounts((m) => new Map(m).set(id, c));
    turn.current++;
    put(guess(was, kind, to));
    const { data, error } = await db.rpc('vote_chat', { p_message: id, p_value: to });
    if (error) { put(was); return plainError(error.message); }
    put(toCount((data as Record<string, unknown>[] | null)?.[0]));
    tell();
    return null;
  }, [counts, kind, meId]);

  const mark = useCallback(async (id: number, on: boolean) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const was = best;
    turn.current++;
    setBest(on ? id : null);
    const { error } = await db.rpc('mark_best_answer', { p_message: id, p_on: on });
    if (error) { setBest(was); return plainError(error.message); }
    setMarked(on ? id : null);
    tell();
    return null;
  }, [best, meId]);

  const visiting = useAsVisitor();
  const asker = Boolean(meId && messages.some((m) => m.id === root && m.author.id === meId));
  return useMemo(() => ({ thread, kind, best, marked, asker, count: (id: number) => { const c = counts.get(id) ?? NO_VOTES; return visiting ? asVisitorSees(c) : c; }, vote, mark }), [thread, kind, best, marked, asker, counts, visiting, vote, mark]);
}
