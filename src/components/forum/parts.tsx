'use client';

import { useState } from 'react';
import Link from 'next/link';
import { EyeOff, MessageCircle, MessagesSquare, Pin, Plus, SmilePlus } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { BuilderName } from '@/components/BuilderName';
import { ScrollRow } from '@/components/ScrollRow';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Tip } from '@/components/Tip';
import { useVillager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';
import { postChatMessage, type Place } from '@/lib/chat-data';
import { forumHref, joinPost, TITLE_MAX, tidyTitle, isPrompt } from '@/lib/forum';
import { plainRefs } from '@/lib/refs';
import { ownHosts, withoutOwnLinks, type VillagePath } from '@/lib/links';
import { useGame } from '@/components/GamesProvider';
import { ago } from '@/app/g/[game]/workshop/chat/bits';
import { Composer } from '@/app/g/[game]/workshop/chat/Chat';
import { warmPosts } from '@/app/g/[game]/workshop/useWorkshop';
import { ThingCard } from './LinkCards';
import { LiveDot } from './LiveDot';
import { PostState } from './PostVotes';
import { refLabel, useThing } from './linked';
import type { Post, TopicChoice } from './usePosts';

// What the three forums are made of (docs/forums.md): topic chips, a post's card, the new post box and the empty line.

const chip = 'inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-sm font-bold ring-1 ';
const chipOn = 'bg-(--forum-accent,var(--signal)) text-[#15171c] ring-(--forum-accent,var(--signal))', chipOff = 'bg-card text-ink ring-line hover:ring-ink';

/** The topics across the top: links, so Back works and a topic can be shared. */
export function TopicChips({ place, topics, on }: { place: Place; topics: { key: string; name: string }[]; on: string }) {
  return (
    <ScrollRow as="nav" label="Topics" progress={false}>
      <div className="flex w-max gap-1.5 p-0.5 pointer-coarse:py-1.5">
        {[{ key: 'all', name: 'All' }, ...topics].map((t) => (
          <Link key={t.key} href={forumHref(place, { topic: t.key })} scroll={false} aria-current={t.key === on ? 'true' : undefined}
            className={'tap ' + chip + (t.key === on ? chipOn : chipOff)}>{t.name}</Link>
        ))}
      </div>
    </ScrollRow>
  );
}

export const cardStyle = 'surface block rounded-2xl p-3.5 sm:p-4';

/** A post in a list: its title, who started it, and how busy it is. `path` says where it lives (Rising). */
export function PostCard({ post, path }: { post: Post; path?: string }) {
  const warm = () => { warmPosts([post]).catch(() => {}); };
  const words = post.spoiler ? '' : withoutOwnLinks(plainRefs(post.rest, refLabel, () => 'someone'), ownHosts());
  return (
    // About to be opened (the pointer's on it, or a finger): its chat is read now, so it's there on the tap.
    <li data-chat-row={post.thread} onPointerEnter={warm} onPointerDown={warm} onFocus={warm}>
      <Link href={forumHref(post.place, { chat: post.thread })} className={cardStyle + ' hover:ring-1 hover:ring-ink lg:flex lg:items-center lg:gap-6 lg:py-2.5'}>
        <span className="block min-w-0 lg:flex-1">
        {(path || post.topic) && <span className="block truncate text-xs font-bold text-muted">{!path && post.pinned && !isPrompt(post) && <span data-pinned><Pin size={12} className="mr-1 inline -translate-y-px" aria-hidden="true" /><span className="sr-only">Pinned · </span></span>}{path ?? post.topic?.name}</span>}
        <span className="block break-words font-display text-lg leading-tight">{post.title}</span>
        {post.spoiler ? <span className="mt-1 inline-flex items-center gap-1 text-sm text-muted"><EyeOff size={13} aria-hidden="true" /> Spoilers inside</span>
          : words && <span className="mt-0.5 line-clamp-2 break-words text-sm text-muted lg:line-clamp-1">{words}</span>}
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted lg:mt-0 lg:w-72 lg:shrink-0">
          <span className="inline-flex min-w-0 items-center gap-1.5"><Avatar name={post.author.name} url={post.author.avatarUrl} size={18} /><BuilderName person={post.author} link={false} stars={false} /></span>
          <PostState post={post} />
          <Busy replies={post.replies} reactions={post.reactions} />
          <span className="inline-flex min-w-0 items-center gap-1.5"><LiveDot at={post.lastAt} /><span className="truncate">{post.lastBy ? `${post.lastBy}, ` : ''}{ago(post.lastAt)}</span></span>
        </span>
      </Link>
    </li>
  );
}

export function Busy({ replies, reactions = 0, noun = 'reply' }: { replies: number; reactions?: number; noun?: 'reply' | 'message' }) {
  const many = noun === 'reply' ? 'replies' : 'messages';
  return (
    <>
      <span className="inline-flex items-center gap-1"><MessageCircle size={13} aria-hidden="true" /> {replies ? `${replies} ${replies === 1 ? noun : many}` : `No ${many} yet`}</span>
      {reactions > 0 && <span className="inline-flex items-center gap-1"><SmilePlus size={13} aria-hidden="true" /> {reactions}<span className="sr-only"> reactions</span></span>}
    </>
  );
}

/** Nothing here yet: one friendly line and a way to start, never a blank list. */
export function EmptyTopic({ line, children }: { line: string; children: React.ReactNode }) {
  return (
    <div className="surface grid justify-items-center gap-3 rounded-2xl px-4 py-10 text-center">
      <MessagesSquare size={28} className="text-muted" aria-hidden="true" />
      <p className="max-w-sm">{line}</p>
      {children}
    </div>
  );
}
export const mainButton = 'btn-primary tap inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold';

/** Placeholders in the list's shape while it loads. */
export function ListLoading() {
  return <div role="status" aria-label="Loading" className="grid gap-2.5">{[0, 1, 2].map((i) => <div key={i} className="surface shimmer h-24 rounded-2xl" />)}</div>;
}
export function ListOffline() {
  return <p role="status" className="rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">Couldn&apos;t reach the village just now. Refresh the page to try again.</p>;
}

/**
 * A new post, in the page rather than a pop-up, so a stray tap can't lose it: a title, the chat's own message box
 * (pictures, polls, spoilers), and the topic, already picked.
 */
export function NewPost({ place, topics, start, about, title: asked = '', onPosted, onClose }: {
  place: Place; topics: TopicChoice[]; /** The topic to begin on. */ start: string;
  /** Feedback on this Block: its card is in the post already and its title is written, so only the message is typed. */
  about?: VillagePath | null;
  /** Its title, already written ("Ask in the forum", from a search). */
  title?: string;
  onPosted: (thread: string) => void; onClose: () => void;
}) {
  const me = useVillager();
  const [title, setTitle] = useState(tidyTitle(asked));
  const [picked, setPicked] = useState(start);
  const topic = topics.find((t) => t.key === picked) ?? topics[0];
  const thing = useThing(about ?? null), game = useGame(about?.game)?.shortTitle ?? '';
  const on = about && thing.data ? tidyTitle(`Feedback on ${thing.data.title} (${game})`) : null;
  const url = about ? `${typeof window === 'undefined' ? '' : window.location.origin}/g/${about.game}/${about.page}/${about.item}` : '';
  const heading = about ? 'Feedback on this section' : 'New post';
  return (
    <section aria-label={heading} className="surface rise rounded-2xl p-3.5 sm:p-4">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-lg">{heading}</h2>
        <button type="button" onClick={onClose} className="tap ml-auto rounded-full px-3 py-1.5 text-sm font-bold text-muted hover:bg-card-2 hover:text-ink">Cancel</button>
      </div>
      {about && <ThingCard at={about} url={url} link={false} />}
      {me === null ? (
        <div className="grid justify-items-start gap-2 py-2">
          <p className="text-sm text-muted">Anyone can read. Posting needs a name.</p>
          <SignInPrompt forWhat="post here" next={typeof window === 'undefined' ? undefined : window.location.pathname + window.location.search}>Sign in to post</SignInPrompt>
        </div>
      ) : (
        <>
          {!about && <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} aria-label="Title" placeholder="What's it about?"
            className="mt-2 h-11 w-full rounded-lg bg-card px-3 font-bold ring-1 ring-line outline-none placeholder:font-normal placeholder:text-muted focus:ring-2 focus:ring-signal" />}
          <div className="-mx-2">
            <Composer me={me} placeholder={about ? 'What works, what gets in the way, what would you change?' : 'Say more (if you like)'}
              post={about ? { ready: Boolean(on), words: true } : { ready: Boolean(tidyTitle(title)) }}
              onSend={async (body, spoiler, extra) => {
                const db = browserClient();
                if (!db || !me) return 'Sign in to post.';
                if (!topic?.id) return "Couldn't reach the village. Check your connection and try again.";
                const r = await postChatMessage(db, { place, authorId: me.id, body: about ? joinPost(on ?? '', `${body.trim()}\n\n${url}`) : joinPost(title, body), topicId: topic.id, spoiler, attachments: extra.attachments, poll: extra.poll });
                if (!r.ok) return r.error;
                onPosted(r.data.threadKey ?? `post:${r.data.id}`);
                return null;
              }} />
          </div>
          {about ? <p className="text-xs text-muted">Posts in Village talk › {topic?.name}, where Village itself gets built.</p> : <div role="radiogroup" aria-label="Topic" className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-bold text-muted">Post in</span>
            {topics.map((t) => (
              <button key={t.key} type="button" role="radio" aria-checked={t.key === topic?.key} onClick={() => setPicked(t.key)}
                className={'pointer-coarse:min-h-11 ' + chip + (t.key === topic?.key ? chipOn : chipOff)}>{t.name}</button>
            ))}
          </div>}
        </>
      )}
    </section>
  );
}

/** The small round "+" at the right end of a forum's line: a new post, or, for a chat elsewhere, the way there (`href`). */
export function AddButton({ label, onClick, href }: { label: string; onClick?: () => void; href?: string }) {
  const look = 'tap tap-room grid size-8 place-items-center rounded-full bg-(--forum-accent,var(--signal)) text-[#15171c] hover:brightness-105';
  const plus = <Plus size={18} strokeWidth={2.6} aria-hidden="true" />;
  return (
    <Tip text={label} className="shrink-0">
      {href ? <Link href={href} aria-label={label} className={look}>{plus}</Link> : <button type="button" onClick={onClick} aria-label={label} className={look}>{plus}</button>}
    </Tip>
  );
}
/** The way in from an empty topic. */
export function StartOne({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className={mainButton}><Plus size={16} aria-hidden="true" /> Start one</button>;
}
