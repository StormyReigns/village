'use client';

import Link from 'next/link';
import { ago } from '@/app/g/[game]/workshop/chat/bits';
import { BubbleArt } from '@/components/chat/BubbleArt';
import { knownName, lookUp } from '@/components/chat/people';
import { nameRefs, refLabel } from '@/components/forum/linked';
import { around, conversationsIn, FOUND_MOST, markHits, NO_FILTERS, searchArgs, type Conversation, type FoundRow, type Piece } from '@/lib/chat-search';
import { ownHosts, withoutOwnLinks } from '@/lib/links';
import { mentionsIn, plainRefs } from '@/lib/refs';
import { browserClient } from '@/lib/supabase/browser';
import type { ChatFinds } from './page-chats';

/** How long the list waits for the names behind "#" and "@" codes before showing without. */
const NAMES_MS = 500;

export async function askGameChats(gameId: string, q: string, open: boolean, signal: AbortSignal): Promise<ChatFinds> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const { data, error } = await db.rpc('search_chats', searchArgs(q, gameId, { ...NO_FILTERS, only: gameId }, open ? [gameId] : [])).abortSignal(signal);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as FoundRow[], said = rows.map((r) => r.body);
  await Promise.race([Promise.all([nameRefs(said), lookUp(said.flatMap(mentionsIn))]).catch(() => {}), new Promise((r) => setTimeout(r, NAMES_MS))]);
  return { q, list: conversationsIn(rows, q), more: rows.length >= FOUND_MOST };
}

const Marked = ({ pieces }: { pieces: Piece[] }) => pieces.map((p, i) => (p.hit ? <mark key={i} className="rounded-sm bg-signal/40 px-0.5 text-inherit">{p.text}</mark> : p.text));

/** The conversations Page search found, one row each: its title, then the words that matched, or where it is when the title did. */
export default function PageChats({ finds, row }: { finds: ChatFinds; row: string }) {
  const line = (c: Conversation) => {
    const m = c.hit;
    if (c.inTitle || m.spoiler) return [c.topic, m.author.name, ago(m.at)].filter(Boolean).join(' · ');
    return <><span>{m.author.name}: </span><Marked pieces={around(withoutOwnLinks(plainRefs(m.body, refLabel, (id) => knownName(id) ?? 'someone'), ownHosts()), finds.q)} /></>;
  };
  return (
    <ul aria-label="Conversations" className="grid gap-0.5">
      {finds.list.map((c) => (
        <li key={c.key}>
          <Link href={c.hit.href} data-found-chat={c.key} className={row}>
            <span className="forum-bubble grid w-10 shrink-0 place-items-center"><BubbleArt width={32} /></span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 break-words font-bold leading-tight"><Marked pieces={markHits(plainRefs(c.title, refLabel), finds.q)} /></span>
              <span className="line-clamp-1 break-words text-sm text-muted">{line(c)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
