// Your inbox (docs/inbox.md): news written for you by the database. Each item is a type plus a
// payload; this file says what each type means in words, which group it filters under, and where
// tapping it goes. The bell (src/components/Inbox.tsx) and the inbox page (/inbox) both use it.

import { answerHref, type AnswerPlace } from './questions.ts';
import { messagePath } from './links.ts';
import { messageHref, reasonLabel, reportHref } from './reports.ts';
import { ROLE, TENURE } from './ranks.ts';

export interface InboxItem {
  id: number; gameId: string | null; type: string; payload: Record<string, unknown>; readAt: string | null; createdAt: string;
}

type Row = Record<string, unknown>;
export const INBOX_COLUMNS = 'id, game_id, type, payload, read_at, created_at';
export const toInboxItem = (r: Row): InboxItem => ({
  id: r.id as number, gameId: (r.game_id as string) ?? null, type: r.type as string,
  payload: (r.payload as Record<string, unknown>) ?? {}, readAt: (r.read_at as string) ?? null, createdAt: r.created_at as string,
});

/**
 * Tags and replies in any chat (chat_mentions, Build 29) as news, without a row in the inbox table: their ids are the
 * message's, below zero, so they never meet an inbox item's. Seeing one here (up to `seen`, kept on this device) quiets
 * the bell; the chat itself stays unread, and on the bubble's number, until it's opened.
 */
export function mentionItem(r: Row, seen: number): InboxItem {
  const id = Number(r.message_id), at = r.created_at as string;
  return {
    id: -id, gameId: (r.game_id as string) ?? null, type: r.why === 'reply' ? 'chat_reply' : 'mention', payload: { message: id, ...(r.why === 'mods' ? { mods: true } : {}) },
    readAt: (r.read_at as string) ?? (id <= seen ? at : null), createdAt: at,
  };
}
/** What waits for staff: reports, and concerns about rights (docs/staff.md). */
export const REPORTS = ['report_new', 'concern_new'];
/** A player's report, for staff: read once it's opened or handled, never by only looking at the list (docs/staff.md). */
export const isReport = (x: Pick<InboxItem, 'type'>) => REPORTS.includes(x.type);
export const isMention = (x: Pick<InboxItem, 'id'>) => x.id < 0;

/** The filters on the inbox page, in order. Each item belongs to one. */
export const GROUPS = [
  { key: 'reports', label: 'Reports' },
  { key: 'talk', label: 'Mentions and replies' },
  { key: 'drafts', label: 'Your suggestions' },
  { key: 'questions', label: 'Questions' },
  { key: 'titles', label: 'Titles and badges' },
] as const;
export type Group = (typeof GROUPS)[number]['key'] | 'other';

export function groupOf(type: string): Group {
  if (type === 'report_new' || type === 'report_sent' || type === 'ban_review' || type === 'concern_new') return 'reports';
  if (type === 'mention' || type === 'chat_reply' || type === 'draft_activity') return 'talk';
  if (type.startsWith('draft_') || type.startsWith('batch_')) return 'drafts';
  if (type.startsWith('question_')) return 'questions';
  if (type === 'title_up' || type === 'badge_up' || type === 'badge_new') return 'titles';
  return 'other';
}

/** The icon each item shows (names from lucide-react, picked in the component). */
export type Icon = 'question' | 'mention' | 'reply' | 'shipped' | 'declined' | 'batch' | 'community' | 'title' | 'badge' | 'news' | 'report';

/** What's read from elsewhere to describe items: the words of questions and messages, and names. */
export interface InboxContext {
  questions: Map<string, { body: string; spoiler: boolean; reply: string | null }>;
  messages: Map<number, { body: string; spoiler: boolean }>;
  people: Map<string, string>;
  games: Map<string, string>;
}

export interface Described {
  icon: Icon; title: string; body?: string; href?: string; link?: string; quote?: boolean;
  /** Something of yours worth sharing (a fix that went live): its share address, which shows a card with your name on it. */
  share?: { path: string; title: string };
}

/** The share address of an entry an item points at (its Page, Block and slug), or undefined. */
export function sharePathOf(gameId: string | null, p: Record<string, unknown>): string | undefined {
  if (!gameId || typeof p.page !== 'string' || typeof p.block !== 'string' || typeof p.slug !== 'string') return undefined;
  return `/g/${gameId}/${p.page}/${p.block}.${p.slug}`;
}

const n = (v: unknown) => Number(v ?? 0) || 0;
const s = (v: unknown) => (v == null ? undefined : String(v));
const plural = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** A message's words as plain text, mentions and references turned into names. */
export type Plain = (body: string) => string;

/** What one inbox item says, and where tapping it goes. */
export function describe(item: InboxItem, ctx: InboxContext, plain: Plain): Described {
  const p = item.payload;
  const g = item.gameId;
  // Outside a game it's the site forum or Village talk, which finds the message's chat itself (docs/forums.md).
  const workshop = g ? `/g/${g}/workshop` : '/forum';
  const draftLink = p.draft && g ? `${workshop}?draft=${s(p.draft)}` : workshop;
  const who = (id: unknown) => (id ? ctx.people.get(String(id)) : undefined) ?? 'Someone';
  const msg = (id: unknown) => (id == null ? undefined : ctx.messages.get(n(id)));

  switch (item.type) {
    case 'report_new': {
      const m = msg(p.message);
      return {
        icon: 'report', title: `${p.urgent ? 'Urgent report' : p.profile ? 'A villager was reported' : 'Reported'}: ${reasonLabel(p.reason, Boolean(p.profile))}`, body: !m ? undefined : m.spoiler ? 'Spoiler · open it to read' : plain(m.body), quote: Boolean(m && !m.spoiler),
        href: reportHref({ game_id: g, message_id: p.message == null ? null : n(p.message), draft_id: s(p.draft) ?? null }), link: 'open it',
      };
    }
    case 'question_answered': {
      const href = g ? answerHref(g, p as AnswerPlace) ?? undefined : undefined;
      // The question's words come from the question itself, so a removed one isn't shown.
      const q = ctx.questions.get(String(p.question));
      return {
        icon: 'question',
        title: !q ? 'Your question was answered' : q.spoiler ? 'Your spoiler question was answered' : `“${q.body}”`,
        body: q?.reply ?? s(p.reply), href, link: p.entry ? `see ${String(p.entry)}` : 'see the answer',
      };
    }
    case 'chat_reply':
    case 'mention': {
      const m = msg(p.message);
      const href = p.message == null ? workshop : g ? messagePath(g, n(p.message)) : `/forum?msg=${n(p.message)}`;
      return {
        icon: item.type === 'chat_reply' ? 'reply' : 'mention', title: `${who(p.by)} ${p.mods ? 'called the mods' : item.type === 'chat_reply' ? 'replied to you' : 'mentioned you'}`,
        // A removed message isn't readable any more, so it isn't shown.
        body: !m ? undefined : m.spoiler || p.spoiler ? 'Spoiler · open it to read' : plain(m.body), quote: Boolean(m && !m.spoiler),
        href, link: 'reply',
      };
    }
    case 'draft_activity': {
      const replies = n(p.replies), doubts = n(p.doubts);
      const parts = [replies && plural(replies, 'reply', 'replies'), doubts && plural(doubts, '“Looks wrong”', '“Looks wrong”s')].filter(Boolean);
      const m = replies ? msg(p.message) : undefined;
      return {
        icon: 'reply', title: `${parts.join(' and ') || 'Activity'} on ${s(p.title) ?? 'your suggestion'}`,
        body: m ? `${who(p.by)}: ${m.spoiler ? 'Spoiler' : plain(m.body)}` : doubts && !replies ? 'Someone thinks part of it may be wrong. A source or a fix can settle it.' : undefined,
        href: draftLink, link: 'see the suggestion',
      };
    }
    case 'draft_published': {
      const app = g && p.page ? answerHref(g, p as AnswerPlace) ?? undefined : undefined;
      if (p.removed) return { icon: 'shipped', title: `Your request was approved: ${s(p.title)}`, body: 'It’s out of the app now.', href: draftLink, link: 'see the suggestion' };
      // A fix that went live is worth sharing: its share card carries the builder's name (docs/rewards.md).
      const share = sharePathOf(g, p);
      return {
        icon: 'shipped',
        title: !p.entry ? `${s(p.title)} is in the app` : p.fresh ? `${s(p.entry)} is in the app` : `Your fix to ${s(p.entry)} is live`,
        body: `Approved by ${who(p.by)}. That’s a harvest.${share ? ' Share it: your name is on it.' : ''}`,
        href: app ?? draftLink, link: app ? `see ${s(p.entry) ?? 'it'}` : 'see the suggestion',
        ...(share ? { share: { path: share, title: s(p.entry) ?? s(p.title) ?? 'it' } } : {}),
      };
    }
    case 'draft_declined':
      return { icon: 'declined', title: `${s(p.title)} wasn’t published`, body: s(p.reason) ? `“${s(p.reason)}”` : `Declined by ${who(p.by)}.`, href: draftLink, link: 'see the suggestion' };
    case 'title_up': {
      const title = `${s(p.tenure) ?? 'New'} ${s(p.role) ?? 'Villager'}`;
      if (p.part === 'star') return { icon: 'title', title: `A Keeper star: ${n(p.stars)} now`, body: `${n(p.harvests)} changes of yours are in the app.`, href: '/me', link: 'your profile' };
      const ladder = p.part === 'tenure' ? TENURE : ROLE;
      const note = ladder.find((x) => x.name === p.step)?.note;
      return {
        icon: 'title', title: p.part === 'tenure' ? `You’re ${s(p.step)} now` : `You’re a${/^[AEIOU]/.test(s(p.step) ?? '') ? 'n' : ''} ${s(p.step)} now`,
        body: `Your title is ${title}.${note ? ` ${note}` : ''}`, href: '/me', link: 'your profile',
      };
    }
    case 'badge_up': {
      const game = (g && ctx.games.get(g)) ?? 'A game';
      const leaves = n(p.leaves);
      return {
        icon: 'badge', title: leaves <= 1 ? `Your ${game} badge has its color` : `Your ${game} badge has ${leaves} leaves`,
        body: `${plural(n(p.harvests), 'change')} of yours in this game’s app.`, href: '/me', link: 'your badges',
      };
    }
  }
  if (item.type === 'badge_new') {
    // A village badge (docs/rewards.md). Founding Builder is numbered: the first 100 builders.
    const num = n(p.number), of = n(p.of);
    return {
      icon: 'badge',
      title: num ? `You’re ${s(p.name) ?? 'a badge holder'} #${num}` : `A new badge: ${s(p.name) ?? 'a village badge'}`,
      body: p.badge === 'founding-builder' ? `One of the first ${of || 100} villagers whose work reached a game’s app. It’s on your profile for good.` : 'It’s on your profile now.',
      href: '/me', link: 'your badges',
    };
  }
  if (item.type === 'picture_removed') {
    return { icon: 'news', title: 'A moderator took down your profile picture', body: s(p.reason) ? `“${s(p.reason)}”` : undefined, href: '/me', link: 'choose another' };
  }
  // Who's banned and why, for the ArchMods; the review itself is in the Staff Room.
  if (item.type === 'ban_review') return { icon: 'report', title: s(p.title) ?? 'A ban to review', body: s(p.body), href: '/staff', link: 'review it' };
  if (item.type === 'concern_new') return { icon: 'report', title: s(p.title) ?? 'A concern to look at', body: s(p.body), href: '/staff', link: 'look at it' };
  // To whoever added the picture: which one, and that nothing is deleted. Never who raised it.
  if (item.type === 'concern_blurred' || item.type === 'concern_decided') {
    return { icon: 'news', title: s(p.title) ?? 'About a picture you added', body: s(p.body), href: p.message == null ? undefined : messageHref(g, n(p.message)), link: 'open it' };
  }
  // Your own message, while staff look at it and once they've decided (docs/staff.md, "Serious reports"). Never who reported it.
  if (item.type === 'message_held') return { icon: 'news', title: s(p.title) ?? 'About one of your messages', body: s(p.body), href: p.back ? messageHref(g, n(p.message)) : undefined, link: 'open it' };
  if (item.type === 'name_reset') return { icon: 'news', title: s(p.title) ?? 'The Village Staff reset your name', body: s(p.body), href: '/me', link: 'your profile' };
  if (item.type === 'mod_added') return { icon: 'title', title: s(p.title) ?? 'You’re a mod now', body: s(p.body), href: '/staff', link: 'the Staff Room' };
  const icon: Icon = item.type.startsWith('batch_') ? 'batch' : item.type.startsWith('community_') ? 'community' : 'news';
  return { icon, title: s(p.title) ?? 'News from the village', body: s(p.body), href: s(p.href) };
}

/** "just now", "5m", "3h", or a date. Only ever runs in the browser. */
export function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
