'use client';

import Link from 'next/link';
import { AtSign, Award, CircleCheck, CircleHelp, CircleX, Flag, Layers, Leaf, Megaphone, MessageCircle, Users, type LucideIcon } from 'lucide-react';
import { reportSeen } from '@/components/chat/badge';
import { ago, describe, isReport, type Icon, type InboxContext, type InboxItem, type Plain } from '@/lib/inbox';
import { ShareButton } from '@/components/ShareButton';
import { ReportAnswer } from './ReportAnswer';
import { wordColor } from '@/lib/skins';

const ICONS: Record<Icon, { icon: LucideIcon; tint: string }> = {
  question: { icon: CircleHelp, tint: 'sky' },
  mention: { icon: AtSign, tint: 'plum' },
  reply: { icon: MessageCircle, tint: 'plum' },
  shipped: { icon: CircleCheck, tint: 'leaf' },
  declined: { icon: CircleX, tint: 'berry' },
  batch: { icon: Layers, tint: 'teal' },
  community: { icon: Users, tint: 'teal' },
  title: { icon: Award, tint: 'sun' },
  badge: { icon: Leaf, tint: 'leaf' },
  news: { icon: Megaphone, tint: 'slate' },
  report: { icon: Flag, tint: 'report' },
};

/**
 * One inbox item: an icon for its kind, what happened, a line of detail, and when, with a link to
 * where it happened. `fresh` gives it the light yellow of something new. `game` names the game,
 * on the inbox page where items from every game sit together. `actions` sit at the right.
 */
export function InboxRow({ item, ctx, plain, fresh, game, onOpen, actions }: {
  item: InboxItem; ctx: InboxContext; plain: Plain; fresh?: boolean; game?: boolean;
  onOpen?: () => void; actions?: React.ReactNode;
}) {
  const d = describe(item, ctx, plain);
  const { icon: Glyph, tint } = ICONS[d.icon];
  // A report stays red until it's opened or handled.
  const waiting = isReport(item) && !item.readAt;
  const open = () => { if (isReport(item)) reportSeen(item.type === 'concern_new' ? { concern: Number(item.payload.concern) } : { flag: Number(item.payload.flag) }); onOpen?.(); };
  const gameName = game && item.gameId ? ctx.games.get(item.gameId) : undefined;
  return (
    <li data-report={waiting ? '' : undefined} className={'group flex gap-3 rounded-xl px-2.5 py-2.5 ' + (waiting ? 'bg-report-soft ring-1 ring-inset ring-report/40' : fresh ? 'bg-sun-soft' : '')}>
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full" style={{ background: `var(--${tint}-soft)`, color: wordColor(`var(--${tint})`) }}>
        <Glyph size={15} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={'block font-bold leading-snug ' + (waiting ? 'text-report' : '')}>{d.title}</span>
        {d.body && <span className={'mt-0.5 block break-words ' + (item.type === 'report_sent' ? '' : 'line-clamp-3 ') + (d.quote ? 'border-l-2 border-line pl-2 text-ink/80' : '')}>{d.body}</span>}
        {item.type === 'report_sent' && <ReportAnswer flag={Number(item.payload.flag)} answer={item.payload.answer as boolean | undefined} />}
        <span className="mt-1 block text-xs text-muted">
          {ago(item.createdAt)}
          {gameName && <> · {gameName}</>}
          {d.href && <> · <Link href={d.href} onClick={open} className="font-bold text-ink underline">{d.link ?? 'open'}</Link></>}
        </span>
      </span>
      {d.share && <ShareButton path={d.share.path} title={d.share.title} what="entry" tint="leaf" className="mt-0.5" />}
      {actions}
    </li>
  );
}
