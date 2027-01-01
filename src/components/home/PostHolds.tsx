'use client';

import { lazy, Suspense, useState } from 'react';
import Link from 'next/link';
import { PostFlow } from '@/app/g/[game]/workshop/chat/PostFlow';
import type { PollLive } from '@/app/g/[game]/workshop/chat/Poll';
import { VideoCard } from '@/app/g/[game]/workshop/chat/VideoCard';
import { setVote, writeVote, type ChatMessage } from '@/app/g/[game]/workshop/useWorkshop';
import { ThingCard } from '@/components/forum/LinkCards';
import { useVillager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';
import type { PollVote } from '@/lib/polls';
import type { Inside } from './useFeedPosts';

// What a post holds, on the front page (Build 90, docs/home.md, "What a post holds"): the real thing, drawn by the chat's own components at a
// smaller size (.feed-holds in globals.css), never a second look. Each has its height from the first draw, whatever loads after.

/** The poll's card brings the chat's code, so it's fetched only where there's a poll; its height is known without it. */
const PollCard = lazy(() => import('@/app/g/[game]/workshop/chat/Poll').then((m) => ({ default: m.PollCard })));
/** Its choices' rows, the pictures over them, and the line under them (px). */
const pollHeight = (choices: number, pictures: boolean) => (pictures ? 96 + 76 : choices * 44 + (choices - 1) * 2) + 44;

export function PostHolds({ inside, title, href }: { inside: Inside; title: string; href: string }) {
  const { post: m, hold } = inside;
  if (!m || !hold) return null;
  // A poll too tall to show its pictures says where they are.
  const rest = inside.rest ?? (m.poll && m.poll.options.length > 2 && m.poll.options.some((o) => o.image) ? 'See the pictures' : null);
  return (
    // Over the card's own link; a tap beside a thing's own buttons still opens the chat.
    <div data-holds={hold.kind} className="feed-holds relative mt-2">
      {hold.kind === 'poll' ? <FeedPoll m={m} votes={inside.votes} title={title} />
        : hold.kind === 'card' ? <ThingCard at={hold.ref} chat={hold.chat} known={inside.thing} url={hold.said.startsWith('<') ? href : hold.said} />
          : hold.kind === 'video' && hold.url ? <VideoCard url={hold.url} id={hold.video.id} start={hold.video.start || undefined} />
            : <PostFlow m={m} blocks={[hold.kind === 'video' ? { video: hold.video } : { picture: hold.at }]} words={() => null} />}
      {rest && <Link href={href} data-holds-rest className="tap mt-1 inline-flex h-6 items-center text-xs font-bold text-muted hover:text-ink hover:underline">{rest}</Link>}
    </div>
  );
}

function FeedPoll({ m, votes: came, title }: { m: ChatMessage; votes: PollVote[]; title: string }) {
  const me = useVillager();
  const [votes, setVotes] = useState({ came, all: new Map([[m.id, came]]) }), [ended, setEnded] = useState<string | null>(null);
  // Read again: what the database says now.
  if (votes.came !== came) setVotes({ came, all: new Map([[m.id, came]]) });
  const change = (v: PollVote | null, by: string) => setVotes((h) => ({ ...h, all: setVote(h.all, m.id, by, v) }));
  const live: PollLive = {
    pollVotes: votes.all, mod: false,
    votePoll: async (id, choice) => {
      const db = browserClient();
      if (!db || !me) return 'Sign in to vote.';
      const before = votes.all.get(id)?.find((v) => v.by === me.id) ?? null, next = before?.choice === choice ? null : choice;
      change(next === null ? null : { choice, by: me.id, name: me.displayName || me.username, avatarUrl: me.avatarUrl }, me.id);
      const wrong = await writeVote(db, me.id, id, next, Boolean(before));
      if (wrong) change(before, me.id);
      return wrong;
    },
    closePoll: async (id) => {
      const { error } = await browserClient()?.rpc('close_poll', { mid: id }) ?? { error: { message: '' } };
      if (error) return 'Couldn’t end it. Try again.';
      setEnded(new Date().toISOString());
      return null;
    },
  };
  // Three or four with pictures are as tall as a screen: here they're their names, with the pictures in the chat.
  const poll = m.poll!, pictures = poll.options.some((o) => o.image), whole = poll.options.length === 2, height = pollHeight(poll.options.length, pictures && whole);
  const shown: ChatMessage = { ...m, body: '', poll: { endsAt: ended ?? poll.endsAt, options: whole ? poll.options : poll.options.map(({ label }) => ({ label })) } };
  return (
    <div style={{ minHeight: height }}>
      <Suspense fallback={<div role="status" aria-label="Loading a poll" className="shimmer w-full max-w-md rounded-2xl" style={{ height }} />}>
        <PollCard m={shown} me={me} live={live} titled={title} />
      </Suspense>
    </div>
  );
}
