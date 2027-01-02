'use client';

import { callStaff } from '@/lib/call-staff';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { ASKED_S } from '@/lib/asked';
import { catchUp, onReturn } from '@/lib/catch-up';
import { signedOut } from '@/components/asked';
import { browserClient } from '@/lib/supabase/browser';
import { avatarOf } from '@/lib/avatar';
import { canModerate, mayDecide, useAccountLooked, useAskAs, type Villager } from '@/components/useVillager';
import { workChanged } from '@/components/work';
import type { EntryContent } from '@/data/pages';
import { appChanged, gamesChanged } from '@/app/actions';
import type { DraftStats } from '@/lib/standouts';
import { withVote, type Votes } from '@/lib/votes';
import { toPoll, type Poll, type PollVote } from '@/lib/polls';
import { allPages, newestRows, reviewDrafts, type Query, type Result } from '@/lib/review-load';
import { optimizedPicture } from '@/components/Piece';
import { setShown } from '@/components/app/shows';
import { isPostThread, type Place } from '@/lib/chat-data';
import { settlePictures } from '@/components/chat/PutAway';
import { REASONS, SERIOUS, holdsMessage, isSerious, type ReportReason } from '@/lib/reports';
import { keep, recall } from '@/lib/chat-kept';
import { MESSAGE, THREAD_MAX } from '@/lib/early-chat';
import { topicKind, type TopicKind } from '@/lib/forum-votes';
import { ownPictures } from '@/lib/forum';
import { readNote } from '@/lib/forum-live';
import { allowance, paced, signalLine, SIGNALS } from '@/lib/live-signals';
import { isSeed } from '@/lib/seed-lines';
import { TypingRoom } from '@/components/chat/typing';

// Everything the Workshop reads and writes: chat, Drafts, votes, views, reports and
// moderator actions, kept live with Supabase Realtime. Row-level security in the
// database decides what's allowed; this file only asks.

export interface Author { id: string; name: string; username: string; avatarUrl?: string | null }

export interface ChatMessage {
  id: number;
  body: string;
  blockKey: string | null;
  draftId: string | null;
  /** The thread it's in (src/lib/threads.ts), or null for a message to everyone. */
  threadKey: string | null;
  /** 'system': written by the database when something happens (a Draft published), not a person. */
  kind: 'chat' | 'system';
  event: ChatEvent | null;
  /** Pictures on the message (screenshots), in the chat-images bucket. */
  attachments: Attachment[];
  /** The message this one answers, quoted above it. */
  replyTo: number | null;
  /** A poll, asking the message's words (src/lib/polls.ts). */
  poll: Poll | null;
  spoiler: boolean;
  /** Only moderators ever see removed messages. */
  removed: boolean;
  /** Hidden until staff decide about its report: only ArchMods and the Admin see it (docs/staff.md, "Serious reports"). */
  held?: boolean;
  createdAt: string;
  /** When its words last changed (20261224000000_own_messages.sql). */
  editedAt: string | null;
  author: Author;
  /** A post's first message: what its topic is for, and its best answer. Undefined where it wasn't read. */
  asked?: { kind: TopicKind; best: number | null };
}

/** A picture on a message: where it is in the chat-images bucket, and its size. */
export interface Attachment { path: string; w: number; h: number }

/** What a system message is about (written by the database, see 20261101120000_chat_reactions_system.sql). */
export interface ChatEvent {
  /** batch_…: a batch of rows pasted from a sheet (20261112000000_draft_batches.sql), which has no
   *  single Draft: its id, and how many rows went out or were set aside. */
  type: 'published' | 'declined' | 'batch_published' | 'batch_declined' | 'withdrawn' | 'replaced'
    /** A moderator put an entry back to an earlier version, or undid a sheet (20270123000000_put_back.sql). */
    | 'put_back' | 'batch_undone'
    /** The forum's own lines (20261225000000_forum_lines.sql, src/lib/forum-lines.ts): never in the Workshop. */
    | 'win' | 'busy' | 'milestone';
  draft: string;
  batch?: string;
  shipped?: number;
  aside?: number;
  /** Who wrote the Draft. */
  author: string;
  /** The revision the Draft started from, to show what changed; null for a new entry. */
  before: number | null;
  /** put_back: the version it made; `before` is the one it took the place of, null if the entry was out of the app. */
  after?: number;
  /** batch_undone: entries put back, taken out, and left as they are because they changed since. */
  back?: number;
  out?: number;
  left?: number;
  isNew?: boolean;
  /** A removal was published: the entry left the app (20261120000000_remove_requests.sql). */
  removed?: boolean;
  /** A moderator brought a removed entry back (20261120120000_bring_back_entries.sql). */
  restored?: boolean;
  reason?: string | null;
  /** A win: what kind of Draft it was, the parts it changed ('icon', 'stats:hp'), and who built it, authors first. */
  action?: string;
  parts?: string[];
  builders?: string[];
  /** A batch's win: its Block and how many entries. A milestone: how many entries the game has. */
  block?: string;
  count?: number;
  /** A busy comment: the message. */
  message?: number;
}

export type DraftAction = 'edit' | 'remove' | 'add_page' | 'add_block' | 'setup' | 'game' | 'remove_block';

export interface LiveDraft extends DraftStats, Votes {
  blockKey: string;
  kind: 'fact' | 'opinion';
  /** 'remove': asks for the entry to leave the app; its source is the reason. 'add_page' and 'add_block'
   *  suggest a new Page (with its first Block) or Block; content holds it (20261122000000, AddBlock.tsx).
   *  'setup' suggests a Block's setup: its fields, a Planner's setup or a map (20261127000000, src/lib/setup-draft.ts).
   *  'game' suggests the game's settings; its blockKey is '@game' (20261204000000, src/lib/game-settings.ts).
   *  'remove_block' asks for a whole Block to leave the app; its source is the reason (20270114000000, DeleteBlock.tsx). */
  action: DraftAction;
  title: string;
  content: EntryContent;
  /** The entry it changes, and the revision it started from. Null for a new entry. */
  cardId: string | null;
  baseRevision: number | null;
  source: string | null;
  theory: boolean;
  status: string;
  declineReason: string | null;
  /** The question it answers (docs/blocks/questions.md), and the reply the asker gets when it ships. */
  questionId: string | null;
  reply: string | null;
  author: Author;
  myVote: 0 | 1 | -1;
  /** A practice vote on your own Draft, kept on this device only (see "see the site as"). */
  practiceVote?: 1 | -1;
}

export interface NewDraft {
  blockKey: string;
  kind: 'fact' | 'opinion';
  title: string;
  content: EntryContent;
  source: string;
  theory: boolean;
  cardId?: string;
  baseRevision?: number;
  /** 'remove' asks for the entry (cardId) to be removed, with the reason as the source; 'add_page' and
   *  'add_block' suggest a new Page or Block. */
  action?: Exclude<DraftAction, 'edit'>;
  /** Answers a question: shipping it closes the question and sends the reply. */
  question?: { id: string; reply: string };
}

export { REASONS, type ReportReason };

/** What's being reported: a chat message, a Draft, a question, a video, a tier list reason or a villager. */
export type Target = { profileId: string } | { messageId: number } | { draftId: string } | { questionId: string } | { videoId: string } | { tierReasonId: string };
export const targetKey = (t: Target) => ('profileId' in t ? `p:${t.profileId}` : 'messageId' in t ? `m:${t.messageId}` : 'draftId' in t ? `d:${t.draftId}` : 'questionId' in t ? `q:${t.questionId}` : 'videoId' in t ? `v:${t.videoId}` : `r:${t.tierReasonId}`);
/** The database column that names a report's target. */
const targetColumn = (t: Target) => ('profileId' in t ? { profile_id: t.profileId } : 'messageId' in t ? { message_id: t.messageId } : 'draftId' in t ? { draft_id: t.draftId } : 'questionId' in t ? { question_id: t.questionId } : 'videoId' in t ? { video_id: t.videoId } : { tier_placement_id: t.tierReasonId });
const targetOf = (r: Row): Target | null => (r.message_id ? { messageId: r.message_id as number } : r.draft_id ? { draftId: r.draft_id as string } : r.question_id ? { questionId: r.question_id as string } : r.video_id ? { videoId: r.video_id as string } : r.tier_placement_id ? { tierReasonId: r.tier_placement_id as string } : null);

/** Open reports about one thing, gathered for the Notice Board. For a moderator who doesn't close them, only the thing itself: no reasons, notes, number or time. */
export interface ReportGroup {
  key: string;
  target: Target;
  reasons: ReportReason[];
  notes: { by: string; note: string }[];
  count: number;
  firstAt: string | null;
  message?: { body: string; author: Author; removed: boolean; held: boolean; spoiler: boolean };
  draft?: { title: string; status: string; blockKey: string };
  question?: { body: string; pageKey: string | null; status: string; spoiler: boolean };
  /** A reported video: YouTube's id, where it starts, and the entry it's on (docs/blocks/videos.md). */
  video?: { youtubeId: string; start: number; status: string; slug: string | null; blockKey: string | null };
  /** A reported tier list reason (docs/blocks/tier-lists.md): its words (null once removed) and the entry it's about. */
  tierReason?: { text: string | null; tier: string; slug: string | null; blockKey: string | null };
}

type Row = Record<string, unknown>;
// Every column (all public): `picture` (supabase/not-run) comes along once there is one, and
// nothing breaks before it is.
const PROFILE = '*';
const MESSAGE_COLUMNS = 'id, body, block_key, linked_draft_id, thread_key, spoiler, removed_at, created_at, author_id';
const DRAFT_COLUMNS = `id, block_key, kind, title, content, card_id, base_revision_id, source, theory, status, decline_reason, created_at, author_id, author:profiles!drafts_author_id_fkey(${PROFILE})`;
const missingColumn = (e: { message?: string } | null) => Boolean(e && /(kind|event|thread_key|attachments|reply_to|poll)\b.*does not exist|does not exist.*(kind|event|attachments|reply_to|poll)/.test(e.message ?? ''));

/** What a report can be about: its column on a report, its table, and what the Notice Board shows of it. */
const THINGS = {
  message: ['message_id', 'chat_messages', `body, spoiler, removed_at, held_at, author_id, author:profiles!chat_messages_author_id_fkey(${PROFILE})`],
  draft: ['draft_id', 'drafts', 'title, status, block_key'],
  question: ['question_id', 'questions', 'body, page_key, status, spoiler'],
  video: ['video_id', 'videos', 'youtube_id, start_seconds, status, card:cards(slug, block_key)'],
  tierReason: ['tier_placement_id', 'tier_placements', 'reason, tier_key, card:cards(slug, block_key)'],
} as const;

/** What's reported in a game and still showing, for its moderators who don't close reports: the things, and nothing about who or why. */
async function reportedHere(db: NonNullable<ReturnType<typeof browserClient>>, gameId: string): Promise<Row[]> {
  const { data } = await db.rpc('reported_here', { g: gameId });
  return (data ?? []) as Row[];
}

/** Those rows with the things themselves, as a report's own row carries them. One that can't be read is left out. */
async function withThings(db: NonNullable<ReturnType<typeof browserClient>>, rows: Row[]): Promise<Row[]> {
  const kinds = await Promise.all(Object.entries(THINGS).map(async ([as, [column, table, columns]]) => {
    const ids = rows.flatMap((r) => (r[column] ? [r[column] as string | number] : []));
    if (!ids.length) return [];
    const { data } = await db.from(table).select(`id, ${columns}`).in('id', ids);
    return ((data ?? []) as unknown as Row[]).map((thing) => ({ [column]: thing.id, [as]: thing }) as Row);
  }));
  return kinds.flat();
}

/** Open reports gathered by what they're about. */
function groupsOf(rows: Row[]): ReportGroup[] {
  const groups = new Map<string, ReportGroup>();
  for (const r of rows) {
    const target = targetOf(r);
    if (!target) continue;
    const key = targetKey(target);
    let g = groups.get(key);
    if (!g) {
      const m = r.message as Row | null, d = r.draft as Row | null, q = r.question as Row | null, v = r.video as Row | null, tr = r.tierReason as Row | null;
      const vc = (Array.isArray(v?.card) ? v?.card[0] : v?.card) as Row | null | undefined;
      const tc = (Array.isArray(tr?.card) ? tr?.card[0] : tr?.card) as Row | null | undefined;
      g = {
        key, target, reasons: [], notes: [], count: 0, firstAt: (r.created_at as string) ?? null,
        message: m ? { body: m.body as string, spoiler: Boolean(m.spoiler), removed: Boolean(m.removed_at), held: Boolean(m.held_at), author: toAuthor(m.author as Row, m.author_id as string) } : undefined,
        draft: d ? { title: d.title as string, status: d.status as string, blockKey: d.block_key as string } : undefined,
        question: q ? { body: q.body as string, pageKey: (q.page_key as string) ?? null, status: q.status as string, spoiler: Boolean(q.spoiler) } : undefined,
        video: v ? { youtubeId: v.youtube_id as string, start: (v.start_seconds as number) ?? 0, status: v.status as string, slug: (vc?.slug as string) ?? null, blockKey: (vc?.block_key as string) ?? null } : undefined,
        tierReason: tr ? { text: (tr.reason as string) ?? null, tier: tr.tier_key as string, slug: (tc?.slug as string) ?? null, blockKey: (tc?.block_key as string) ?? null } : undefined,
      };
      groups.set(key, g);
    }
    if (!r.reason) continue;
    g.count += 1;
    if (!g.reasons.includes(r.reason as ReportReason)) g.reasons.push(r.reason as ReportReason);
    if (r.note) g.notes.push({ by: r.reporter ? toAuthor(r.reporter as Row, '').name : 'A visitor', note: r.note as string });
  }
  return [...groups.values()];
}

export function toAuthor(p: Row | null | undefined, id: string): Author {
  const username = (p?.username as string) ?? 'villager';
  return { id, username, name: (p?.display_name as string) || username, avatarUrl: avatarOf(p) };
}

export function toMessage(r: Row, author: Author): ChatMessage {
  return {
    id: r.id as number, body: r.body as string, blockKey: (r.block_key as string) ?? null,
    draftId: (r.linked_draft_id as string) ?? null, threadKey: (r.thread_key as string) ?? null,
    kind: r.kind === 'system' ? 'system' : 'chat', event: (r.event as ChatEvent | null) ?? null,
    attachments: Array.isArray(r.attachments) ? (r.attachments as Attachment[]) : [], replyTo: (r.reply_to as number) ?? null,
    poll: toPoll(r.poll),
    spoiler: Boolean(r.spoiler), removed: Boolean(r.removed_at), ...(r.held_at ? { held: true } : {}),
    createdAt: r.created_at as string, editedAt: (r.edited_at as string) ?? null, author,
    ...(r.topic ? { asked: { kind: topicKind((r.topic as Row).kind), best: r.answer ? Number((r.answer as Row).message_id) : null } } : {}),
  };
}

/** One thread's talk on its own (a Draft's discussion over the app, a forum post): the keys its messages are stored
 *  under, its Drafts, and the card they're about. `place`: the thread is outside a game, in the site forum or Village
 *  talk (docs/forums.md), so there's no game to read it by. */
export interface ThreadScope { keys: string[]; draftIds: string[]; cardId?: string | null; place?: 'site' | 'talk';
  /** A Block's chat: its setup Drafts belong to it. */
  block?: string | null }
/** The column and value that say where the messages are: a game, or a place outside one. */
const placeColumn = (gameId: string, s: ThreadScope | null): [string, string] => (s?.place ? ['scope', s.place] : ['game_id', gameId]);
/** The messages of one thread, by key or by the Drafts they're linked to (as loadThread reads them). */
const threadOr = (s: ThreadScope) => [...s.keys.map((k) => `thread_key.eq.${k}`), ...(s.draftIds.length ? [`linked_draft_id.in.(${s.draftIds.join(',')})`] : [])].join(',');

/** A chat as it was last seen, shown while the database answers (src/lib/chat-kept.ts). */
interface Seen { messages: ChatMessage[]; drafts: LiveDraft[]; reactions: [number, Reaction[]][]; votes: [number, PollVote[]][] }
const seenName = (gameId: string, s: ThreadScope | null) => `chat:${s ? [s.place ?? gameId, s.keys.join(), s.draftIds.join(), s.cardId ?? '', s.block ?? ''].join('|') : gameId}`;
/** Only what anyone may see, and none of your own votes: the next person here may be someone else. */
const seenOf = (messages: ChatMessage[], drafts: LiveDraft[], reactions: Map<number, Reaction[]>, votes: Map<number, PollVote[]>): Seen => {
  const shown = messages.filter((m) => !m.removed).slice(-300), ids = new Set(shown.map((m) => m.id));
  const mine = <T>(map: Map<number, T[]>) => [...map].filter(([id, l]) => l.length && ids.has(id));
  return { messages: shown, drafts: drafts.filter((d) => d.status !== 'removed').map((d) => ({ ...d, myVote: 0, practiceVote: undefined })), reactions: mine(reactions), votes: mine(votes) };
};

function groupReactions(rows: Row[]): Map<number, Reaction[]> {
  const out = new Map<number, Reaction[]>();
  for (const r of rows) out.set(r.message_id as number, [...(out.get(r.message_id as number) ?? []), { emoji: r.emoji as string, by: r.profile_id as string, name: toAuthor(r.profile as Row, r.profile_id as string).name }]);
  return out;
}
function groupVotes(rows: Row[]): Map<number, PollVote[]> {
  const out = new Map<number, PollVote[]>();
  for (const r of rows) {
    const a = toAuthor(r.profile as Row, r.profile_id as string);
    out.set(r.message_id as number, [...(out.get(r.message_id as number) ?? []), { choice: r.choice as number, by: a.id, name: a.name, avatarUrl: a.avatarUrl }]);
  }
  return out;
}
const REACTIONS = 'message_id, emoji, profile_id, created_at, profile:profiles!chat_reactions_profile_id_fkey(username, display_name)';
const VOTES = `message_id, choice, profile_id, voted_at, profile:profiles!chat_poll_votes_profile_id_fkey(${PROFILE})`;

/** A game's messages with their reactions and poll votes in the same answer (Build 77). */
const WITH_EXTRAS = `${MESSAGE},reactions:chat_reactions(${REACTIONS}),votes:chat_poll_votes(${VOTES})`;
/** Those, by message, in the order they came. */
function extrasOf(rows: Row[]) {
  const all = (of: 'reactions' | 'votes', at: string) => rows.flatMap((m) => (m[of] as Row[] | undefined) ?? []).sort((a, b) => String(a[at]).localeCompare(String(b[at])));
  return { reactions: groupReactions(all('reactions', 'created_at')), votes: groupVotes(all('votes', 'voted_at')) };
}

/**
 * Reads forum posts' chats before they're opened (the ones in a list, or the one under the pointer), all in one go, so a
 * tap has them already. Ones already kept with nothing new in them are left alone.
 */
const warming = new Set<string>();
export async function warmPosts(posts: { thread: string; place: Place; lastAt: string }[]): Promise<void> {
  const db = browserClient();
  if (!db || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const name = (p: { thread: string; place: Place }) => seenName(p.place.scope === 'game' ? p.place.game : '', { keys: [p.thread], draftIds: [], ...(p.place.scope === 'game' ? {} : { place: p.place.scope }) });
  const todo = posts.filter((p) => isPostThread(p.thread) && !warming.has(p.thread) && !((recall<Seen>(name(p))?.messages.at(-1)?.createdAt ?? '') >= p.lastAt));
  if (!todo.length) return;
  todo.forEach((p) => warming.add(p.thread));
  try {
    // Their reactions and poll votes with them (Build 77), put in the order they came.
    const { data, error } = await db.from('chat_messages').select(WITH_EXTRAS).in('thread_key', todo.map((p) => p.thread)).is('removed_at', null).order('id', { ascending: false }).limit(THREAD_MAX);
    if (error) return;
    const rows = ((data ?? []) as unknown as Row[]).reverse();
    if (!rows.length) return;
    const { reactions, votes } = extrasOf(rows);
    for (const p of todo) {
      const messages = rows.filter((m) => m.thread_key === p.thread).map((m) => toMessage(m, toAuthor(m.author as Row, m.author_id as string)));
      // Past the cap the oldest are missing: a post without its first message isn't worth showing.
      if (messages.some((m) => `post:${m.id}` === p.thread)) keep(name(p), seenOf(messages, [], reactions, votes));
    }
  } finally { todo.forEach((p) => warming.delete(p.thread)); }
}

/** Every picture a message put in storage, its poll's too. */
const picturesOf = (m: ChatMessage | undefined, folder: string) => ownPictures([...(m?.attachments.map((a) => a.path) ?? []), ...(m?.poll?.options.flatMap((o) => (o.image ? [o.image.path] : [])) ?? [])], m?.author.id, [folder]);
/** Before 20261224000000_own_messages.sql is run. */
const notReady = (e: { code?: string }) => (e.code === 'PGRST202' ? 'Changing your messages is almost ready: the database needs one more update.' : null);

/** One person's reaction to a message. */
export interface Reaction { emoji: string; by: string; name: string }

function addReaction(map: Map<number, Reaction[]>, messageId: number, r: Reaction) {
  const list = map.get(messageId) ?? [];
  if (list.some((x) => x.by === r.by && x.emoji === r.emoji)) return map;
  return new Map(map).set(messageId, [...list, r]);
}
function dropReaction(map: Map<number, Reaction[]>, messageId: number, by: string, emoji: string) {
  const list = map.get(messageId);
  if (!list) return map;
  return new Map(map).set(messageId, list.filter((x) => !(x.by === by && x.emoji === emoji)));
}

/** Sets one person's vote on a poll (or takes it away with null). */
export function setVote(map: Map<number, PollVote[]>, messageId: number, by: string, v: PollVote | null) {
  const list = (map.get(messageId) ?? []).filter((x) => x.by !== by);
  return new Map(map).set(messageId, v ? [...list, v] : list);
}

/** Writes your vote: `next` the choice you picked, or null to take back the one you had (`before`). What went wrong, in words, or null. */
export async function writeVote(db: NonNullable<ReturnType<typeof browserClient>>, meId: string, messageId: number, next: number | null, before: boolean): Promise<string | null> {
  const { error } = next === null
    ? await db.from('chat_poll_votes').delete().eq('message_id', messageId).eq('profile_id', meId)
    : before
      ? await db.from('chat_poll_votes').update({ choice: next }).eq('message_id', messageId).eq('profile_id', meId)
      : await db.from('chat_poll_votes').insert({ message_id: messageId, profile_id: meId, choice: next });
  if (!error) return null;
  return /chat_poll_votes/.test(error.message) ? 'Polls are almost ready: the database needs one more update.' : plainError(error.message);
}

/** Turns database errors into words a villager can act on. */
export function plainError(message: string): string {
  // A mute says why in the moderator's own words, so it's shown as it is (20261230100000_mutes.sql).
  if (/^You're muted /.test(message)) return message;
  if (/slow down/i.test(message)) return message.replace(/^.*?(Slow down)/i, '$1');
  if (/duplicate key|unique/i.test(message)) return "You've already reported this. A moderator will take a look.";
  if (/row-level security|permission/i.test(message)) return "That wasn't allowed. Try signing in again.";
  if (/fetch|network/i.test(message)) return "Couldn't reach the village. Check your connection and try again.";
  return message;
}

/** Saves a Draft and credits its author: from the Workshop, and from the fix sheet over the app (FixSheet).
 *  Returns an error in plain words, or the new Draft's id. */
export async function sendDraft(gameId: string, meId: string | null | undefined, d: NewDraft): Promise<{ error?: string; id?: string }> {
  const db = browserClient();
  if (!db || !meId) return { error: 'Sign in to send it.' };
  const { data, error } = await db.from('drafts')
    .insert({
      game_id: gameId, block_key: d.blockKey, kind: d.kind, title: d.title, content: d.content, source: d.source || null, theory: d.theory,
      card_id: d.cardId ?? null, base_revision_id: d.baseRevision ?? null, author_id: meId, status: 'open',
      // Only sent when it answers a question, so Drafts work before the Questions SQL is run.
      ...(d.question ? { question_id: d.question.id, reply: d.question.reply.trim() || null } : {}),
      // Likewise only for a removal or a new Page or Block, so ordinary Drafts work before that SQL is run.
      ...(d.action ? { action: d.action } : {}),
    })
    .select('id').single();
  if (error) return { error: plainError(error.message) };
  // The Draft is sent either way: credit comes from its author, and this row only names it. A failure here is
  // never shown as a failed send (that would invite a second copy), but it's reported, not lost.
  const credit = await db.from('draft_credits').insert({ draft_id: data.id, profile_id: meId, role: 'author' });
  if (credit.error && credit.error.code !== '23505') console.warn('Draft credit not saved:', credit.error.message);
  // Your own update shows in your own view of the app from the start ("Show in my app", docs/blocks/ghosts.md).
  if (!d.action) {
    const shown = await setShown(gameId, data.id, true);
    if (shown) console.warn('New update not kept in your view:', shown);
  }
  return { id: data.id };
}

/** Where a chat picture can be seen. */
export function imageUrl(path: string) {
  return browserClient()?.storage.from('chat-images').getPublicUrl(path).data.publicUrl ?? '';
}

/** Shrunk copies of a chat picture for one drawn `px` wide, ordinary and sharp screens (Next's optimizer, as pieces use).
 *  Undefined where there's nothing to gain: a small picture, or a GIF, which has to keep moving. */
export function shrunk(a: Attachment, px: number): string | undefined {
  if (a.w <= 640 || /\.gif$/i.test(a.path)) return undefined;
  const url = imageUrl(a.path);
  const [one, two] = [px, px * 2].map((n) => optimizedPicture(url, n));
  return one && two ? `${one} 1x, ${two} 2x` : undefined;
}

/**
 * Gets a picture ready to send. Photos are always drawn afresh, which also drops what a phone
 * hides inside them (where it was taken), and made smaller (1600 pixels at most): WebP where
 * the browser can make it, else JPEG. Safari (every iPhone) can't make WebP and quietly hands
 * back a much bigger PNG instead, so the result's real type decides. GIFs go as they are, to
 * keep them moving. A photo that can't be redrawn isn't sent.
 */
export async function preparePicture(file: File, max = 1600): Promise<{ blob: Blob; type: string; ext: string; w: number; h: number } | string> {
  if (!file.type.startsWith('image/')) return 'Only pictures can be shared here.';
  const gif = file.type === 'image/gif';
  try {
    const bitmap = await createImageBitmap(file);
    if (gif) return { blob: file, type: file.type, ext: 'gif', w: bitmap.width, h: bitmap.height };
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encode = (as: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, as, 0.85));
    let small = await encode('image/webp');
    if (small?.type !== 'image/webp') small = await encode('image/jpeg');
    if (!small || (small.type !== 'image/jpeg' && small.type !== 'image/webp')) throw new Error('no re-encode');
    return { blob: small, type: small.type, ext: small.type === 'image/webp' ? 'webp' : 'jpg', w: canvas.width, h: canvas.height };
  } catch {
    return gif ? { blob: file, type: file.type, ext: 'gif', w: 0, h: 0 } : "That picture couldn't be read. Try a screenshot or another picture.";
  }
}

/**
 * Puts a picture in one of our public buckets (chat-images, guide-pictures), under game/you/,
 * after preparePicture has redrawn it. Returns where it went, or an error in plain words.
 */
export async function uploadPicture(bucket: 'chat-images' | 'guide-pictures' | 'map-pictures', gameId: string, meId: string, file: File, max?: number): Promise<Attachment | string> {
  const db = browserClient();
  if (!db) return "Couldn't reach the village.";
  const p = await preparePicture(file, max);
  if (typeof p === 'string') return p;
  if (p.blob.size > 5 * 1024 * 1024) return 'That picture is too big (5 MB at most).';
  const path = `${gameId}/${meId}/${crypto.randomUUID()}.${p.ext}`;
  const { error } = await db.storage.from(bucket).upload(path, p.blob, { contentType: p.type, upsert: false });
  if (error) return /bucket/i.test(error.message) ? 'Pictures are almost ready: the database needs one more update.' : plainError(error.message);
  return { path, w: p.w, h: p.h };
}

/** Puts a picture in the chat-images bucket, under folder/you/ (a game's id, or pictureFolder in src/lib/forum.ts),
 *  ready to send. Returns it, or an error in plain words. */
export const uploadChatImage = (folder: string, meId: string, file: File) => uploadPicture('chat-images', folder, meId, file);

/**
 * `want` is a Draft a link asked to open (?draft=…). If it's older than the newest 200 Drafts,
 * it's read on its own so the link still opens it (a profile links to every Draft of yours).
 */
export function useWorkshop(gameId: string, me: Villager | null | undefined, want?: string | null, scope?: ThreadScope | null, reading = true, line = true) {
  // One thread only (a Draft's talk over the app, docs/blocks/ghosts.md): its messages, its Drafts, and the reactions
  // and poll votes on those messages. No moderator reports. Kept as text so a new object each render changes nothing.
  // `reading`: a chat is open, so who reported what shows. A forum's list shows none of that and doesn't ask (Build 77).
  // `line`: kept live for everyone. Without it, signed out, it's only read (docs/database-use.md, "Signed out").
  const scopeKey = scope ? JSON.stringify(scope) : '';
  const scoped: ThreadScope | null = useMemo(() => (scopeKey ? JSON.parse(scopeKey) : null), [scopeKey]);
  /** Messages in the thread, for its reactions and poll votes. */
  const threadIds = useRef<number[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [drafts, setDrafts] = useState<LiveDraft[]>([]);
  const [reports, setReports] = useState<ReportGroup[]>([]);
  const [myReports, setMyReports] = useState<Set<string>>(new Set());
  /** Messages with an open report, for this game's moderators (the database gives nobody else any). */
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  /** Reactions on each message, oldest first. */
  const [reactions, setReactions] = useState<Map<number, Reaction[]>>(new Map());
  /** Votes on each poll, in the order they came. */
  const [pollVotes, setPollVotes] = useState<Map<number, PollVote[]>>(new Map());
  const [state, setState] = useState<'loading' | 'ready' | 'offline'>('loading');
  const authors = useRef(new Map<string, Author>());
  const channel = useRef<RealtimeChannel | null>(null);
  const shownGame = useRef<string | null>(null);
  /** Who's typing, in any chat this line carries (an open chat shows its own). */
  const [typing] = useState(() => new TypingRoom());
  const router = useRouter();
  // As it was last seen, before the first frame is drawn; `state` still says loading until the database has answered.
  const kept = seenName(gameId, scoped);
  /** Where this place's pictures are kept. */
  const folder = scoped?.place ? `_${scoped.place}` : gameId;
  useLayoutEffect(() => {
    const had = recall<Seen>(kept);
    if (!had) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading what this device kept, after hydration
    setMessages((l) => (l.length ? l : had.messages));
    setDrafts((l) => (l.length ? l : had.drafts));
    setReactions((m) => (m.size ? m : new Map(had.reactions)));
    setPollVotes((m) => (m.size ? m : new Map(had.votes)));
  }, [kept]);
  /** Reactions and votes are in too, so what's kept is whole. */
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    if (state !== 'ready' || !whole) return;
    const t = setTimeout(() => keep(kept, seenOf(messages, drafts, reactions, pollVotes)), 300);
    return () => clearTimeout(t);
  }, [kept, state, whole, messages, drafts, reactions, pollVotes]);
  const meId = useAskAs(me) ?? null;
  const mod = canModerate(me, gameId);
  /** Whether they also read and close reports here; a game's starter only sees what was reported (docs/staff.md, "Reports"). */
  const closes = mayDecide(me, gameId);

  // A moderator seeing the site as a villager can vote on their own Drafts. Those
  // votes stay in this browser: the database never lets authors vote for themselves.
  // Practice votes are saved on this device and shown in every view, marked as practice,
  // so switching between "see the site as" choices shows the same numbers. Only the
  // author can make them, so only the author's device ever has any.
  const practicing = Boolean(me?.practice);
  const practiceKey = `village:${gameId}:practice-votes`;
  const [practice, setPractice] = useState<Record<string, 1 | -1>>({});
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage after hydration
      setPractice(JSON.parse(localStorage.getItem(practiceKey) ?? '{}'));
    } catch { /* storage unavailable: no practice votes */ }
  }, [practiceKey]);
  const shownDrafts = useMemo(() => drafts.map((d) => {
    const v = practice[d.id];
    if (!v) return d;
    return { ...d, ups: d.ups + (v === 1 ? 1 : 0), downs: d.downs + (v === -1 ? 1 : 0), myVote: practicing ? v : d.myVote, practiceVote: v };
  }), [drafts, practice, practicing]);

  /** What came along with these messages is how they stand now. */
  const learnExtras = useCallback((rows: Row[]) => {
    const { reactions: r, votes: v } = extrasOf(rows), ids = rows.map((m) => m.id as number);
    const put = <T,>(of: Map<number, T[]>) => (had: Map<number, T[]>) => { const next = new Map(had); for (const id of ids) { const l = of.get(id); if (l) next.set(id, l); else next.delete(id); } return next; };
    setReactions(put(r));
    setPollVotes(put(v));
  }, []);

  const loadMessages = useCallback(async () => {
    const db = browserClient();
    if (!db) return;
    const read = (columns: string) => {
      let q = db.from('chat_messages').select(columns).eq(...placeColumn(gameId, scoped));
      // Forum posts have their own page (docs/forums.md): the Workshop's chat stays the Workshop's.
      q = q.or(scoped ? threadOr(scoped) : 'thread_key.is.null,thread_key.not.like.post:*');
      q = q.order('id', { ascending: false }).limit(scoped ? THREAD_MAX : 300);
      if (!mod) q = q.is('removed_at', null);
      return q;
    };
    const { data, error } = await read(scoped ? MESSAGE : WITH_EXTRAS);
    if (error) throw error;
    if (!scoped) learnExtras((data ?? []) as unknown as Row[]);
    if (scoped) threadIds.current = ((data ?? []) as unknown as Row[]).map((r) => r.id as number);
    const list = ((data ?? []) as unknown as Row[]).reverse().map((r) => {
      const a = toAuthor(r.author as Row, r.author_id as string);
      authors.current.set(a.id, a);
      return toMessage(r, a);
    });
    // Keep older thread messages fetched when a thread was opened (same game only).
    const sameGame = shownGame.current === gameId;
    shownGame.current = gameId;
    setMessages((old) => {
      if (!sameGame) return list;
      const ids = new Set(list.map((m) => m.id));
      const first = list[0]?.id ?? Infinity;
      return [...old.filter((m) => m.id < first && !ids.has(m.id)), ...list];
    });
  }, [gameId, mod, scoped, learnExtras]);

  /**
   * A thread's whole history, beyond the newest 300 messages of the game: messages with its
   * key, and older ones about its Drafts.
   */
  const loadThread = useCallback(async (keys: string[], draftIds: string[]) => {
    const db = browserClient();
    if (!db) return;
    const ors = [
      ...keys.map((k) => `thread_key.eq.${k}`),
      ...(draftIds.length ? [`linked_draft_id.in.(${draftIds.join(',')})`] : []),
    ];
    const read = (columns: string) => {
      let q = db.from('chat_messages').select(columns).eq(...placeColumn(gameId, scoped)).or(ors.join(',')).order('id', { ascending: false }).limit(THREAD_MAX);
      if (!mod) q = q.is('removed_at', null);
      return q;
    };
    const { data, error } = await read(scoped ? MESSAGE : WITH_EXTRAS);
    if (error) return;
    if (!scoped) learnExtras((data ?? []) as unknown as Row[]);
    const found = ((data ?? []) as unknown as Row[]).map((r) => {
      const a = toAuthor(r.author as Row, r.author_id as string);
      authors.current.set(a.id, a);
      return toMessage(r, a);
    });
    setMessages((list) => {
      const ids = new Set(list.map((m) => m.id));
      const more = found.filter((m) => !ids.has(m.id));
      return more.length ? [...list, ...more].sort((a, b) => a.id - b.id) : list;
    });
  }, [gameId, mod, scoped, learnExtras]);

  /** Every Draft's votes, and which way yours went. `mine`: yours aren't known yet (the Drafts themselves bring them). */
  const readTotals = useCallback(async (mine = true) => {
    const db = browserClient()!;
    const [s, v] = await Promise.all([
      // Page by page, or a game with over 1000 Drafts would show some of them without their votes.
      allPages<Row>((from, to) => db.from('draft_scores').select('draft_id, ups, downs, viewers, counted_ups, counted_downs').eq('game_id', gameId).order('draft_id').range(from, to) as unknown as PromiseLike<Result<Row>>),
      meId && mine ? allPages<Row>((from, to) => db.from('draft_votes').select('draft_id, value').eq('voter_id', meId).order('draft_id').range(from, to) as unknown as PromiseLike<Result<Row>>) : Promise.resolve({ data: [] as Row[], error: null }),
    ]);
    const scores = new Map((s.data ?? []).map((r: Row) => [r.draft_id as string, r]));
    const way = new Map((v.data ?? []).map((r: Row) => [r.draft_id as string, r.value as number]));
    return {
      ok: !s.error && !v.error,
      of: (id: string) => {
        const sc = scores.get(id);
        return { ups: Number(sc?.ups ?? 0), downs: Number(sc?.downs ?? 0), viewers: Number(sc?.viewers ?? 0),
          countedUps: Number(sc?.counted_ups ?? 0), countedDowns: Number(sc?.counted_downs ?? 0), myVote: (way.get(id) ?? 0) as 0 | 1 | -1 };
      },
    };
  }, [gameId, meId]);
  /** After a vote, yours or someone's: the totals only. The Drafts themselves are ten times as much, and haven't changed. */
  const loadTotals = useCallback(async () => {
    if (!browserClient()) return;
    const totals = await readTotals();
    if (totals.ok) setDrafts((list) => list.map((d) => ({ ...d, ...totals.of(d.id) })));
  }, [readTotals]);

  const wantRef = useRef<string | null>(want ?? null);
  const loadDrafts = useCallback(async () => {
    const db = browserClient();
    // A forum post has no Drafts.
    if (!db || (scoped && !scoped.cardId && !scoped.block && !scoped.draftIds.length)) return;
    // Rows of a pasted batch show inside their batch's card (useBatches), not one by one here.
    let batches = true;
    // Which way you voted comes with each Draft (Build 77): only ever your own.
    const mineToo = meId ? ', mine:draft_votes(value)' : '', withMine = <Q extends { eq(c: string, v: string): Q }>(q: Q): Q => (meId ? q.eq('mine.voter_id', meId) : q);
    // Every open Draft, whatever its age, and the newest 200 decided ones (review-load.ts).
    const drafts = (columns: string) => reviewDrafts<Row>(() => {
      let q = withMine(db.from('drafts').select(columns + mineToo).eq('game_id', gameId));
      if (scoped) q = q.or([
        ...(scoped.cardId ? [`card_id.eq.${scoped.cardId}`] : []),
        ...(scoped.block ? [`and(block_key.eq.${scoped.block},action.in.(setup,add_block,add_page))`] : []),
        `id.in.(${scoped.draftIds.join(',')})`,
      ].join(','));
      if (batches) q = q.is('batch_id', null);
      return (mod ? q : q.neq('status', 'removed')) as unknown as Query<Row>;
    });
    // Before the Questions SQL is run Drafts have no question_id or reply: read without them.
    // Before the batches SQL is run they have no batch_id either.
    // Before the removals SQL is run they have no action (every Draft is an edit).
    const read = async () => {
      let extra = ', question_id, reply, action';
      let first = await drafts(DRAFT_COLUMNS + extra);
      if (first.error && /\baction\b/.test(first.error.message)) { extra = ', question_id, reply'; first = await drafts(DRAFT_COLUMNS + extra); }
      if (first.error && /batch_id/.test(first.error.message)) { batches = false; first = await drafts(DRAFT_COLUMNS + extra); }
      return first.error && /question_id|reply/.test(first.error.message) ? drafts(DRAFT_COLUMNS) : first;
    };
    const [d, totals] = await Promise.all([read(), readTotals(false)]);
    if (d.error) throw d.error;
    let rows = d.data ?? [];
    const w = wantRef.current;
    if (w && !rows.some((r) => r.id === w)) {
      // A row of a pasted batch shows inside its batch, so it's left out here too.
      const byId = (columns: string) => withMine(db.from('drafts').select(columns + mineToo).eq('id', w).eq('game_id', gameId));
      let one = await byId(DRAFT_COLUMNS + ', question_id, reply, action, batch_id');
      if (one.error) one = await byId(DRAFT_COLUMNS);
      if (!one.error) rows = [...rows, ...((one.data ?? []) as unknown as Row[]).filter((r) => !r.batch_id && (mod || r.status !== 'removed'))];
    }
    setDrafts(rows.map((r: Row) => {
      return {
        id: r.id as string, blockKey: r.block_key as string, kind: r.kind === 'opinion' ? 'opinion' : 'fact',
        action: r.action === 'remove' || r.action === 'add_page' || r.action === 'add_block' || r.action === 'setup' || r.action === 'game' || r.action === 'remove_block' ? r.action : 'edit',
        title: r.title as string, content: ((c: Partial<EntryContent>) => ({ ...c, name: c.name ?? (r.title as string), sections: c.sections ?? [], categories: c.categories ?? {} }))(r.content as Partial<EntryContent>), source: (r.source as string) ?? null,
        cardId: (r.card_id as string) ?? null, baseRevision: (r.base_revision_id as number) ?? null,
        theory: Boolean(r.theory), status: r.status as string, declineReason: (r.decline_reason as string) ?? null,
        questionId: (r.question_id as string) ?? null, reply: (r.reply as string) ?? null,
        createdAt: r.created_at as string, author: toAuthor(r.author as Row, r.author_id as string),
        ...totals.of(r.id as string), myVote: ((r.mine as Row[] | undefined)?.[0]?.value ?? 0) as 0 | 1 | -1,
      };
    }));
  }, [gameId, meId, mod, scoped, readTotals]);

  // A newly linked Draft that isn't loaded yet: load it (once per link).
  const tried = useRef<string | null>(null);
  useEffect(() => {
    wantRef.current = want ?? null;
    if (!want || tried.current === want) return;
    tried.current = want;
    if (state === 'ready' && !drafts.some((d) => d.id === want)) loadDrafts().catch(() => {});
  }, [want, state, drafts, loadDrafts]);

  /** Your own reports (so buttons can say "Reported"), and for moderators, every open one, or what they're about. */
  const loadReports = useCallback(async () => {
    const db = browserClient();
    if (!db || !meId || !mod) setFlagged((s) => (s.size ? new Set() : s));
    if (!db || !meId) { setMyReports(new Set()); setReports([]); return; }
    const here = mod && !closes ? await reportedHere(db, gameId) : null;
    if (here) setFlagged(new Set(here.flatMap((r) => (r.message_id ? [r.message_id as number] : []))));
    else if (mod) {
      db.from('flags').select('message_id').eq('status', 'open').not('message_id', 'is', null).order('id', { ascending: false }).limit(500)
        .then(({ data, error }) => { if (!error) setFlagged(new Set((data ?? []).map((r) => r.message_id as number))); });
    }
    // Questions can be reported once the Questions SQL is run; until then, read without them.
    const mineOf = (cols: string) => db.from('flags').select(cols).eq('reporter_id', meId);
    // Videos can be reported once the Videos SQL is run; until then, read without them.
    // Tier list reasons likewise, once the Tier lists SQL is run.
    let mine = await mineOf('message_id, draft_id, question_id, video_id, tier_placement_id');
    if (mine.error) mine = await mineOf('message_id, draft_id, question_id, video_id');
    if (mine.error) mine = await mineOf('message_id, draft_id, question_id');
    if (mine.error) mine = await mineOf('message_id, draft_id');
    setMyReports(new Set(((mine.data ?? []) as unknown as Row[]).map(targetOf).filter((t): t is Target => Boolean(t)).map(targetKey)));
    if (!mod || scoped) { setReports([]); return; }
    if (here) { setReports(groupsOf(await withThings(db, here))); return; }
    const columns = `id, reason, note, created_at, message_id, draft_id,
        reporter:profiles!flags_reporter_id_fkey(${PROFILE}),
        message:chat_messages!flags_message_id_fkey(${THINGS.message[2]}),
        draft:drafts!flags_draft_id_fkey(${THINGS.draft[2]})`;
    const open = (cols: string) => db.from('flags').select(cols).eq('game_id', gameId).eq('status', 'open').order('created_at');
    const withQuestions = `${columns}, question_id, question:questions!flags_question_id_fkey(${THINGS.question[2]})`;
    const withVideos = `${withQuestions}, video_id, video:videos!flags_video_id_fkey(${THINGS.video[2]})`;
    let { data, error } = await open(`${withVideos}, tier_placement_id, tierReason:tier_placements!flags_tier_placement_id_fkey(${THINGS.tierReason[2]})`);
    if (error) ({ data, error } = await open(withVideos));
    if (error) ({ data, error } = await open(withQuestions));
    if (error) ({ data, error } = await open(columns));
    setReports(groupsOf((data ?? []) as unknown as Row[]));
  }, [gameId, meId, mod, closes, scoped]);

  const readingNow = useRef(reading);
  const reportsNow = useCallback(async () => { if (readingNow.current) await loadReports(); }, [loadReports]);

  // One thread's poll votes and reactions, once its messages are known (a game's come with its messages).
  const loadPollVotes = useCallback(async () => {
    const db = browserClient();
    if (!db) return;
    const { data, error } = await newestRows<Row>(() => db.from('chat_poll_votes').select(VOTES).in('message_id', threadIds.current) as unknown as Query<Row>, 'voted_at', ['message_id', 'profile_id']);
    if (error) return;
    setPollVotes(groupVotes((data ?? []) as Row[]));
  }, []);

  const loadReactions = useCallback(async () => {
    const db = browserClient();
    if (!db) return;
    const { data, error } = await newestRows<Row>(() => db.from('chat_reactions').select(REACTIONS).in('message_id', threadIds.current) as unknown as Query<Row>, 'created_at', ['message_id', 'profile_id', 'emoji']);
    if (error) return;
    setReactions(groupReactions((data ?? []) as Row[]));
  }, []);

  const reloadAll = useCallback(async () => {
    // One thread: its messages first, so only their reactions and poll votes are read.
    await Promise.all([loadMessages(), loadDrafts(), reportsNow()]);
    if (scoped) await Promise.all([loadReactions(), loadPollVotes()]);
  }, [loadMessages, loadDrafts, reportsNow, loadReactions, loadPollVotes, scoped]);

  const authorFor = useCallback(async (id: string): Promise<Author> => {
    const known = authors.current.get(id);
    if (known) return known;
    const { data } = await browserClient()!.from('profiles').select(PROFILE).eq('id', id).maybeSingle();
    const a = toAuthor(data, id);
    authors.current.set(id, a);
    return a;
  }, []);

  const addMessage = useCallback((m: ChatMessage) => {
    setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m].sort((a, b) => a.id - b.id)));
  }, []);

  /**
   * One message by its number, for a link to it that's older than the newest 300. Returns it,
   * or null if it's not in this game or not visible to you (removed). A forum post isn't kept with the Workshop's.
   */
  const loadMessage = useCallback(async (id: number): Promise<ChatMessage | null> => {
    const db = browserClient();
    if (!db) return null;
    const read = (columns: string) => db.from('chat_messages').select(columns).eq('game_id', gameId).eq('id', id).maybeSingle();
    const { data, error } = await read(scoped ? MESSAGE : WITH_EXTRAS);
    if (error || !data) return null;
    const r = data as unknown as Row;
    if (!scoped) learnExtras([r]);
    const m = toMessage(r, toAuthor(r.author as Row, r.author_id as string));
    if (!isPostThread(m.threadKey)) addMessage(m);
    return m;
  }, [gameId, addMessage, scoped, learnExtras]);


  // Reading before this device has said who's signed in meant reading it all twice, half of a chat's bytes (2026-12-27).
  const looked = useAccountLooked();
  // Reports fill in once a chat is open.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- signed out, there are none
  useEffect(() => { readingNow.current = reading; if (looked && reading) loadReports().catch(() => {}); }, [looked, reading, loadReports]);
  /** What was last read, for whom, and when it was last known to be so. */
  const readAt = useRef({ of: '', at: 0 }), readFor = `${kept}|${meId}|${mod}`;
  /** The chat now open and the loads still wanted for it. */
  const opened = useRef<{ kept: string; runs: Set<object> } | null>(null);
  // First load, then stay live.
  useEffect(() => {
    const db = browserClient();
    if (!db) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no database on this copy of the site
      setState('offline');
      return;
    }
    if (!looked) return;
    const onlyRead = !line && signedOut();
    // Back at the list from a chat, which was live: it's all here.
    const known = onlyRead && readAt.current.of === readFor && readAt.current.at > 0;
    // The words are what's waited for; reports, reactions and votes fill in. On a device's first page after signing in, whether
    // you're a moderator is known only once this has begun, and for one it all runs again then, with what only they may see: the first
    // answer still counts, so nobody waits for the second.
    const mine = {};
    if (opened.current?.kept !== kept) opened.current = { kept, runs: new Set() };
    const chat = opened.current;
    chat.runs.add(mine);
    const still = () => opened.current === chat && chat.runs.size > 0;
    const words = known ? Promise.resolve([]) : Promise.all([loadMessages(), loadDrafts()]);
    words.then(() => { if (still()) { setState('ready'); if (!known) readAt.current = { of: readFor, at: Date.now() }; } },
      () => { if (still()) { setState((s) => (s === 'ready' ? s : 'offline')); readAt.current = { of: readFor, at: 0 }; } });
    // One thread: only its messages' reactions and votes, so once those are known.
    words.then(() => (scoped ? Promise.all([loadReactions(), loadPollVotes()]) : null)).then(() => { if (still()) setWhole(true); }, () => {});
    if (onlyRead) return () => { chat.runs.delete(mine); };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = (fn: () => Promise<void>) => () => { clearTimeout(timer); timer = setTimeout(() => { fn().catch(() => {}); }, 300); };
    // A forum post keeps a line of its own, beside the forum's. Outside a game, reactions and votes can't be narrowed
    // to one: ones for other messages are never shown.
    const post = scoped?.keys.find(isPostThread);
    const here = placeColumn(gameId, scoped).join('=eq.');
    const inGame = scoped?.place ? {} : { filter: `game_id=eq.${gameId}` };
    const topic = post ? `chat:${here}:${post}` : `workshop:${gameId}`;
    // What was said while the line was down: all of it again, since what was edited, removed or reacted to is missed too.
    const back = catchUp(() => { reloadAll().then(() => { if (still()) setState('ready'); }, () => {}); });
    const ch = db.channel(topic)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: here }, async ({ new: r }) => {
        if (post ? r.thread_key !== post : isPostThread((r.thread_key as string) ?? null)) return;
        typing.stop(r.author_id as string);
        addMessage(toMessage(r, await authorFor(r.author_id as string)));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: here }, ({ new: r }) => {
        setMessages((list) => (r.removed_at && !mod
          ? list.filter((m) => m.id !== r.id)
          : list.map((m) => (m.id === r.id ? { ...m, body: (r.body as string | undefined) ?? m.body, editedAt: (r.edited_at as string | null | undefined) ?? m.editedAt, spoiler: Boolean(r.spoiler), removed: Boolean(r.removed_at), poll: toPoll(r.poll) ?? m.poll } : m))));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'drafts', ...inGame }, soon(loadDrafts))
      // Votes don't come from the database (they're private, so it could only say your own): others' Workshops say when a
      // total moved (below), and your own vote reads them again itself.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flags', ...inGame }, soon(reportsNow))
      // Reactions arrive and leave one at a time.
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_reactions', ...inGame }, async ({ new: r }) => {
        const a = await authorFor(r.profile_id as string);
        setReactions((map) => addReaction(map, r.message_id as number, { emoji: r.emoji as string, by: a.id, name: a.name }));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_reactions', ...inGame }, ({ old: r }) => {
        setReactions((map) => dropReaction(map, r.message_id as number, r.profile_id as string, r.emoji as string));
      })
      // Poll votes: a new vote, a changed one, or one taken back.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_poll_votes', ...inGame }, async ({ eventType, new: n, old: o }) => {
        if (eventType === 'DELETE') { setPollVotes((map) => setVote(map, o.message_id as number, o.profile_id as string, null)); return; }
        const a = await authorFor(n.profile_id as string);
        setPollVotes((map) => setVote(map, n.message_id as number, a.id, { choice: n.choice as number, by: a.id, name: a.name, avatarUrl: a.avatarUrl }));
      })
      .subscribe(back.heard);
    // What players' browsers tell each other, on a private line of its own: if it can't be joined, all of the above goes on.
    const again = paced(() => { reloadAll().catch(() => {}); }, SIGNALS.refreshMs), totals = paced(() => { loadTotals().catch(() => {}); }, SIGNALS.votesMs);
    const heard = allowance(SIGNALS.typing, SIGNALS.typingMs);
    const signals = db.channel(signalLine(topic), { config: { private: true } })
      .on('broadcast', { event: 'votes' }, totals.call)
      // Villagers can't see a message or Draft once it's removed, so the database can't
      // tell them it changed. Moderators send this nudge to everyone instead.
      .on('broadcast', { event: 'refresh' }, again.call)
      .on('broadcast', { event: 'typing' }, async ({ payload }) => {
        const note = readNote(payload);
        if (!note || note.by === meId || isSeed(note.by) || !heard()) return;
        if (note.stop) typing.stop(note.by); else typing.hear(note, (await authorFor(note.by)).name);
      });
    // Who may join is decided by who's signed in, so that has to be known first. Refused is refused: no trying again.
    let left = false;
    db.realtime.setAuth().catch(() => {}).then(() => {
      if (!left) signals.subscribe((status, err) => { if (status === 'CHANNEL_ERROR' && /unauthorized|permission/i.test(err?.message ?? '')) db.removeChannel(signals); });
    });
    channel.current = signals;
    // Only on a line that's up: otherwise it would go as a web request of its own. A program's browser (our tests on the
    // live site) isn't a person typing.
    typing.connect(navigator.webdriver ? null : (note) => { if (signals.state === 'joined') signals.send({ type: 'broadcast', event: 'typing', payload: note }).catch(() => {}); });

    return () => { if (readAt.current.of === readFor && readAt.current.at) readAt.current.at = Date.now(); chat.runs.delete(mine); clearTimeout(timer); back.stop(); again.stop(); totals.stop(); left = true; channel.current = null; typing.connect(null); db.removeChannel(ch); db.removeChannel(signals); };
  }, [looked, gameId, meId, typing, mod, scoped, kept, reloadAll, loadMessages, loadDrafts, loadTotals, reportsNow, loadReactions, loadPollVotes, authorFor, addMessage, line, readFor]);
  // The list with no line: read again when it's come back to, once a minute at most.
  useEffect(() => {
    if (line || reading || !looked || !signedOut()) return;
    return onReturn(() => readAt.current.of === readFor && Date.now() - readAt.current.at > ASKED_S * 1000, () => {
      Promise.all([loadMessages(), loadDrafts()]).then(() => { readAt.current = { of: readFor, at: Date.now() }; setState('ready'); }, () => {});
    });
  }, [line, reading, looked, readFor, loadMessages, loadDrafts]);

  const nudge = useCallback(() => {
    const line = channel.current;
    if (line?.state === 'joined') line.send({ type: 'broadcast', event: 'refresh', payload: {} }).catch(() => {});
    else line?.httpSend('refresh', {}).catch(() => {});
  }, []);

  /** Posts a chat message. Returns an error in plain words, or null. */
  const send = useCallback(async (body: string, opts: { blockKey?: string | null; draftId?: string | null; threadKey?: string | null; spoiler?: boolean; attachments?: Attachment[]; replyTo?: number | null; poll?: { options: Poll['options']; ends_at: string } | null } = {}) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in to chat.';
    const row: Row = { ...(scoped?.place ? { scope: scoped.place, game_id: null } : { game_id: gameId }), author_id: meId, body, block_key: opts.blockKey ?? null, linked_draft_id: opts.draftId ?? null, spoiler: Boolean(opts.spoiler) };
    if (opts.threadKey) row.thread_key = opts.threadKey;
    if (opts.attachments?.length) row.attachments = opts.attachments;
    if (opts.replyTo) row.reply_to = opts.replyTo;
    if (opts.poll) row.poll = opts.poll;
    const { data, error } = await db.from('chat_messages').insert(row)
      .select(opts.poll ? `${MESSAGE_COLUMNS}, poll` : MESSAGE_COLUMNS).single();
    if (missingColumn(error)) return /poll/.test(error?.message ?? '') ? 'Polls are almost ready: the database needs one more update.' : 'Pictures and replies are almost ready: the database needs one more update.';
    if (error) return plainError(error.message);
    addMessage({ ...toMessage(data as unknown as Row, await authorFor(meId)), attachments: opts.attachments ?? [], replyTo: opts.replyTo ?? null });
    return null;
  }, [gameId, meId, scoped, addMessage, authorFor]);

  /** Saves a Draft and credits its author, then reloads the Drafts. */
  const postDraft = useCallback(async (d: NewDraft): Promise<{ error?: string; id?: string }> => {
    const res = await sendDraft(gameId, meId, d);
    if (res.id) await loadDrafts();
    return res;
  }, [gameId, meId, loadDrafts]);

  /** Sets your vote on a Draft: 1, -1, or 0 to take it back. */
  const vote = useCallback(async (draftId: string, value: 0 | 1 | -1) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in to vote.';
    if (practicing && drafts.some((d) => d.id === draftId && d.author.id === meId)) {
      setPractice((p) => {
        const next = { ...p };
        if (value === 0) delete next[draftId];
        else next[draftId] = value;
        try { localStorage.setItem(practiceKey, JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
      return null;
    }
    setDrafts((list) => list.map((d) => (d.id !== draftId ? d : { ...d, ...withVote(d, d.myVote, value, mod), myVote: value })));
    const { error } = value === 0
      ? await db.from('draft_votes').delete().eq('draft_id', draftId).eq('voter_id', meId)
      : await db.from('draft_votes').upsert({ draft_id: draftId, voter_id: meId, value }, { onConflict: 'draft_id,voter_id' });
    // As with typing: only on a line that's up, and never from our tests.
    const line = channel.current;
    if (!error && line?.state === 'joined' && !navigator.webdriver) line.send({ type: 'broadcast', event: 'votes', payload: {} }).catch(() => {});
    await loadTotals().catch(() => {});
    workChanged();
    return error ? plainError(error.message) : null;
  }, [meId, mod, loadTotals, practicing, drafts, practiceKey]);

  /** Counts you as a viewer of a Draft (once a day). Standouts divides votes by viewers. Returns an error in
   *  plain words, or null. Opening a Draft never waits on it, so a failure is reported, not shown. */
  const view = useCallback(async (draftId: string): Promise<string | null> => {
    const db = browserClient();
    if (!db || !meId) return null;
    // Your own, opened: its replies and doubts are read, here and on the hammer (src/components/work.ts).
    if (drafts.some((d) => d.id === draftId && d.author.id === meId)) {
      await db.from('inbox').update({ read_at: new Date().toISOString() }).eq('profile_id', meId).eq('type', 'draft_activity').is('read_at', null).eq('payload->>draft', draftId);
      workChanged();
    }
    const { error } = await db.from('draft_views').upsert({ draft_id: draftId, viewer_key: meId }, { onConflict: 'draft_id,viewer_key,day', ignoreDuplicates: true });
    if (!error) return null;
    console.warn('Draft view not counted:', error.message);
    return plainError(error.message);
  }, [meId, drafts]);

  /** Adds your reaction to a message, or takes it back if it's already there. */
  const react = useCallback(async (messageId: number, emoji: string) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in to react.';
    const mine = (reactions.get(messageId) ?? []).some((r) => r.by === meId && r.emoji === emoji);
    const a = await authorFor(meId);
    setReactions((map) => (mine ? dropReaction(map, messageId, meId, emoji) : addReaction(map, messageId, { emoji, by: meId, name: a.name })));
    const { error } = mine
      ? await db.from('chat_reactions').delete().eq('message_id', messageId).eq('profile_id', meId).eq('emoji', emoji)
      : await db.from('chat_reactions').insert({ message_id: messageId, profile_id: meId, emoji });
    if (!error) return null;
    // Put it back as it was.
    setReactions((map) => (mine ? addReaction(map, messageId, { emoji, by: meId, name: a.name }) : dropReaction(map, messageId, meId, emoji)));
    return /chat_reactions/.test(error.message) ? 'Reactions are almost ready: the database needs one more update.' : plainError(error.message);
  }, [meId, reactions, authorFor]);

  /**
   * Votes in a poll: picks a choice, moves your vote to another, or takes it back when you pick
   * the one you already have. Shows at once, and goes back if the database says no.
   */
  const votePoll = useCallback(async (messageId: number, choice: number) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in to vote.';
    const before = (pollVotes.get(messageId) ?? []).find((v) => v.by === meId) ?? null;
    const a = await authorFor(meId);
    const next = before?.choice === choice ? null : { choice, by: meId, name: a.name, avatarUrl: a.avatarUrl };
    setPollVotes((map) => setVote(map, messageId, meId, next));
    const wrong = await writeVote(db, meId, messageId, next ? choice : null, Boolean(before));
    if (wrong) setPollVotes((map) => setVote(map, messageId, meId, before));
    return wrong;
  }, [meId, pollVotes, authorFor]);

  /** Ends a poll now (the asker, or a moderator). */
  const closePoll = useCallback(async (messageId: number) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.rpc('close_poll', { mid: messageId });
    if (error) return plainError(error.message);
    const now = new Date().toISOString();
    setMessages((list) => list.map((m) => (m.id === messageId && m.poll ? { ...m, poll: { ...m.poll, endsAt: now } } : m)));
    return null;
  }, [meId]);

  /** Reports a message or Draft to the moderators. */
  const report = useCallback(async (t: Target, reason: ReportReason, note: string) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in to report.';
    const { error } = await db.from('flags').insert({
      ...targetColumn(t),
      reason, note: note.trim() || null, reporter_id: meId,
    });
    if (error) return plainError(error.message);
    callStaff(reason);
    setMyReports((s) => new Set(s).add(targetKey(t)));
    // Hidden now: others reading the chat are told to read again. Whoever reported it keeps it in view till their thank-you goes.
    if ('messageId' in t && holdsMessage(reason)) { settlePictures(t.messageId); nudge(); setTimeout(() => { reloadAll().catch(() => {}); }, 6000); }
    return null;
  }, [meId, nudge, reloadAll]);

  // ----------------------------------------------------------- moderator actions
  // Each returns an error in plain words, or null. The database refuses them for
  // anyone who isn't a moderator of this game.

  /** Closes the open reports about something: 'resolved' when acted on, 'dismissed' when not. A serious one only when it was there to be
   *  read, and never with `everyday`: otherwise it stays open for the ArchMods and the Admin. */
  const closeReports = useCallback(async (t: Target, status: 'resolved' | 'dismissed', everyday = false) => {
    const db = browserClient();
    if (!db || !meId || !closes) return;
    const q = db.from('flags').update({ status, handled_by: meId, handled_at: new Date().toISOString() }).eq('status', 'open');
    const known = reports.some((r) => targetKey(r.target) === targetKey(t) && r.reasons.some(isSerious)) || ('messageId' in t && messages.some((m) => m.id === t.messageId && m.held));
    if (everyday || !known) q.not('reason', 'in', `(${SERIOUS.map((r) => r.key).join(',')})`);
    await ('messageId' in t ? q.eq('message_id', t.messageId) : 'draftId' in t ? q.eq('draft_id', t.draftId) : 'questionId' in t ? q.eq('question_id', t.questionId) : 'videoId' in t ? q.eq('video_id', t.videoId) : 'tierReasonId' in t ? q.eq('tier_placement_id', t.tierReasonId) : q.eq('profile_id', t.profileId));
    // A message that waited is decided now: its pictures come back with it, or stay put away.
    if ('messageId' in t) settlePictures(t.messageId);
  }, [meId, closes, reports, messages]);

  const finish = useCallback(async (error: { message: string } | null) => {
    if (error) return plainError(error.message);
    nudge();
    await reloadAll().catch(() => {});
    return null;
  }, [nudge, reloadAll]);

  const removeMessage = useCallback(async (id: number, remove: boolean) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.from('chat_messages')
      .update(remove ? { removed_at: new Date().toISOString(), removed_by: meId } : { removed_at: null, removed_by: null }).eq('id', id);
    if (!error && remove) {
      await closeReports({ messageId: id }, 'resolved');
      // The pictures bucket is public, so a removed message's pictures are deleted too, or
      // they'd stay reachable by their address. (Restoring the message can't bring them back.)
      // One that waited for staff has its pictures put away already, and they stay there.
      const m = messages.find((x) => x.id === id), paths = m?.held ? [] : picturesOf(m, folder);
      if (paths.length) await db.storage.from('chat-images').remove(paths);
    }
    if (!error && !remove) settlePictures(id);
    return finish(error);
  }, [meId, folder, closeReports, finish, messages]);

  /** Changes the words of your own message. Returns an error in plain words, or null. */
  const editMessage = useCallback(async (id: number, body: string) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.rpc('edit_message', { mid: id, words: body });
    if (error) return notReady(error) ?? plainError(error.message);
    setMessages((list) => list.map((m) => (m.id === id && m.body !== body.trim() ? { ...m, body: body.trim(), editedAt: new Date().toISOString() } : m)));
    return null;
  }, [meId]);

  /** Takes your own message away, and its pictures, as a moderator's removal does. */
  const removeOwnMessage = useCallback(async (id: number) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.rpc('remove_message', { mid: id });
    if (error) return notReady(error) ?? plainError(error.message);
    const paths = picturesOf(messages.find((m) => m.id === id), folder);
    if (paths.length) await db.storage.from('chat-images').remove(paths);
    setMessages((list) => list.filter((m) => m.id !== id));
    return finish(null);
  }, [meId, folder, messages, finish]);

  /** For moderators: what a message said before each edit, oldest first; or an error in plain words. */
  const earlierWords = useCallback(async (id: number): Promise<{ body: string; at: string }[] | string> => {
    const { data, error } = await browserClient()?.from('chat_message_edits').select('body, replaced_at').eq('message_id', id).order('id') ?? { data: null, error: { message: 'network' } };
    return error ? plainError(error.message) : ((data ?? []) as Row[]).map((r) => ({ body: r.body as string, at: r.replaced_at as string }));
  }, []);

  const markSpoiler = useCallback(async (id: number, spoiler: boolean) => {
    const db = browserClient();
    if (!db) return 'Sign in first.';
    const { error } = await db.from('chat_messages').update({ spoiler }).eq('id', id);
    if (!error && spoiler) await closeReports({ messageId: id }, 'resolved', true);
    return finish(error);
  }, [closeReports, finish]);

  /**
   * Publishes a Draft into the app: it becomes the entry's new Stable revision (or a new
   * entry), then the app's pages refresh. A fix merges onto what's in the app now; `force` publishes
   * one that clashes anyway, its own values winning for the clashing parts (20261219000000_merge_fixes.sql).
   */
  const publish = useCallback(async (draftId: string, force = false) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.rpc('ship_draft', force ? { draft: draftId, force: true } : { draft: draftId });
    if (error) return plainError(error.message);
    await appChanged(gameId);
    // A game's settings change the games list too (its name, cover, routes), so the front page shows them.
    if (drafts.find((d) => d.id === draftId)?.action === 'game') await gamesChanged(gameId);
    router.refresh();
    return finish(null);
  }, [meId, gameId, router, finish, drafts]);

  /** Brings back what a removal took out of the app: an entry, as its newest version (20261120120000), or a Block (20270114000000). */
  const restore = useCallback(async (draftId: string) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.rpc(drafts.find((d) => d.id === draftId)?.action === 'remove_block' ? 'restore_block' : 'restore_entry', { draft: draftId });
    if (error) return plainError(error.message);
    await appChanged(gameId);
    router.refresh();
    return finish(null);
  }, [meId, gameId, router, finish, drafts]);

  /** Decline (with a reason), remove, or reopen a Draft. */
  const decide = useCallback(async (draftId: string, status: 'declined' | 'removed' | 'open', reason?: string) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const reopen = status === 'open';
    const { error } = await db.from('drafts').update({
      status,
      decided_by: reopen ? null : meId,
      decided_at: reopen ? null : new Date().toISOString(),
      decline_reason: status === 'declined' ? reason?.trim() || null : null,
    }).eq('id', draftId);
    if (!error && !reopen) await closeReports({ draftId }, 'resolved');
    return finish(error);
  }, [meId, closeReports, finish]);

  /** Removes a reported question, from the Notice Board. */
  const removeQuestion = useCallback(async (questionId: string) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.from('questions').update({ status: 'removed' }).eq('id', questionId);
    if (!error) await closeReports({ questionId }, 'resolved');
    return finish(error);
  }, [meId, closeReports, finish]);

  /** Takes a reported video down, from the Notice Board. The database closes its reports. */
  const removeVideo = useCallback(async (videoId: string) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.rpc('remove_video', { v: videoId });
    return finish(error);
  }, [meId, finish]);

  /** Takes a reported tier list reason down (the placement stays). The database closes its reports. */
  const removeTierReason = useCallback(async (id: string) => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in first.';
    const { error } = await db.rpc('remove_tier_reason', { p: id });
    return finish(error);
  }, [meId, finish]);

  const dismissReports = useCallback(async (t: Target) => {
    await closeReports(t, 'dismissed');
    return finish(null);
  }, [closeReports, finish]);

  return {
    state, messages, reactions, pollVotes, typing, drafts: shownDrafts, reports, myReports, flagged, mod, closes,
    send, loadThread, loadMessage, react, editMessage, removeOwnMessage, votePoll, closePoll, postDraft, vote, view, report, loadDrafts,
    moderate: { removeMessage, markSpoiler, earlierWords, publish, restore, decide, dismissReports, removeQuestion, removeVideo, removeTierReason },
  };
}

export type WorkshopData = ReturnType<typeof useWorkshop>;

/** What a thread's panel uses of the Workshop's data, so a thread can open on its own over the app
 *  (docs/ghost-drafts-map.md, answer 5). The whole Workshop's data fits it as it is. */
export type ThreadData = Pick<WorkshopData, 'state' | 'send' | 'loadThread' | 'react' | 'editMessage' | 'removeOwnMessage' | 'reactions' | 'pollVotes' | 'votePoll' | 'closePoll' | 'myReports' | 'flagged' | 'report' | 'vote' | 'mod' | 'typing'>
  & { moderate: Pick<WorkshopData['moderate'], 'removeMessage' | 'markSpoiler' | 'earlierWords'> };
