'use client';

import Link from 'next/link';
import { useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Download, Ellipsis, MessageCircle, Share2 } from 'lucide-react';
import { MenuItem, Popover } from '@/app/g/[game]/workshop/chat/Popover';
import { Avatar } from '@/components/Avatar';
import { BuilderName } from '@/components/BuilderName';
import { Tip } from '@/components/Tip';
import type { CreditPerson } from '@/lib/builder-credit';
import { badgeText } from '@/lib/chat-bubble';

// Two small parts of a Block's header (Build 63, docs/app-design.md, "A lighter top"): the "…" that holds Download, Chat and Share
// on a phone, and the stack of builders' faces that opens the Block's credits.

/** Nothing to listen to: the row's places are there as long as the Page is. */
const noChange = () => () => {};

/**
 * A Block's tools in the pinned row of Blocks, on a phone (Build 71): drawn in the Block's own place there, which shows while
 * that Block is the one in view (BlockChips in PageView.tsx). They're still the Block's, so what listens on the Block hears them.
 */
export function InBar({ head, block, children }: { /** The Block's header. */ head: RefObject<HTMLElement | null>; block: string; children: React.ReactNode }) {
  // Found once the page is drawn: the row is above the Block, in the same Page (Next may hold another one, put away).
  const place = useSyncExternalStore(noChange, () => head.current?.closest('.page-field')?.querySelector(`[data-tools-for="${CSS.escape(block)}"]`) ?? null, () => null);
  return place && createPortal(children, place);
}

/** How many faces the stack shows before "+N". */
export const STACK = 3;

/**
 * On a phone, a Block's Download, Chat and Share sit behind this one button, so its name has the row. The three buttons are still
 * in the header, only not drawn (they keep their own sheets and what they know): each row here presses its button. A chat that has
 * messages shows its number on the "…" and on its row, so a busy chat isn't hidden.
 */
export function BlockMore({ host, title, chat, className = '' }: {
  /** The Block's header: where the three buttons are. */
  host: RefObject<HTMLElement | null>; title: string;
  /** Messages in the Block's chat (null: not known yet, or it has no chat). */
  chat: number | null; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [has, setHas] = useState({ download: false, chat: false, share: false });
  const btn = useRef<HTMLButtonElement>(null);
  const tool = (name: keyof typeof has) => host.current?.querySelector<HTMLElement>(`[data-block-tool="${name}"] button`);
  const toggle = () => {
    if (!open) setHas({ download: Boolean(tool('download')), chat: Boolean(tool('chat')), share: Boolean(tool('share')) });
    setOpen(!open);
  };
  const press = (name: keyof typeof has) => { setOpen(false); tool(name)?.click(); };
  const some = Boolean(chat);
  return (
    <span data-capture-hide className={'relative shrink-0 ' + className}>
      <button ref={btn} type="button" onClick={toggle} data-block-more aria-expanded={open} aria-haspopup="dialog"
        aria-label={some ? `More for ${title}: ${chat} in its chat` : `More for ${title}`}
        className={'tap grid size-8 place-items-center rounded-full ring-1 transition ' + (open ? 'text-ink ring-ink' : 'text-muted ring-line hover:text-ink hover:ring-ink')}>
        <Ellipsis size={17} aria-hidden="true" />
      </button>
      {some && <span data-more-count aria-hidden="true" className="pointer-events-none absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--bubble,var(--leaf))] px-1 text-[10px] font-bold leading-none text-ink ring-2 ring-card">{badgeText(chat!)}</span>}
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} label={`More for ${title}`}>
        <div className="grid min-w-48 gap-0.5 text-sm">
          {has.download && <MenuItem onClick={() => press('download')} icon={<Download size={16} aria-hidden="true" />}>Download</MenuItem>}
          {has.share && <MenuItem onClick={() => press('share')} icon={<Share2 size={16} aria-hidden="true" />}>Share</MenuItem>}
          {has.chat && <MenuItem onClick={() => press('chat')} icon={<MessageCircle size={16} aria-hidden="true" />}>{some ? <>Chat <span data-chat-count className="ml-1 rounded-full bg-card-2 px-1.5 py-0.5 text-xs ring-1 ring-line">{badgeText(chat!)}</span></> : 'Start a chat'}</MenuItem>}
        </div>
      </Popover>
    </span>
  );
}

/**
 * Who built this Block, small: up to three faces, then "+N". A tap opens everyone, with their titles and badges; the same line
 * is written out at the Block's foot. When the header runs short of room the faces go first, a whole face at a time (the row
 * wraps and only its first line shows), never the Block's name.
 */
export function BuilderStack({ people, faces, title, creditsHref, className = '' }: {
  people: CreditPerson[];
  /** Pictures by profile id; anyone without one shows their initials. */
  faces: Record<string, string>;
  /** The Block's name. */
  title: string; creditsHref: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  if (!people.length) return null;
  const shown = people.slice(0, STACK), more = people.length - shown.length;
  const face = (p: CreditPerson) => (p.id ? faces[p.id] : undefined);
  return (
    <span data-capture-hide className={'min-w-7 ' + className}>
      <Tip text={`Built by ${people.length === 1 ? people[0].name : `${people.length} builders`}. Tap to see who`} className="flex min-w-0">
        <button ref={btn} type="button" onClick={() => setOpen(!open)} data-builder-stack aria-expanded={open} aria-haspopup="dialog"
          aria-label={`Who built ${title}: ${people.length === 1 ? people[0].name : `${people.length} builders`}`}
          className="tap flex min-w-0 rounded-full">
          {/* The faces are cut in a box of their own: the button's 44px to tap reaches past it. */}
          <span className="flex h-6 min-w-0 flex-wrap items-center overflow-hidden rounded-full pl-1.5">
            {shown.map((p, i) => (
              <span key={p.id ?? `${p.name}-${i}`} data-face className="-ml-1.5 flex h-6 shrink-0 items-center rounded-full ring-2 ring-card"><Avatar name={p.name} url={face(p)} size={22} /></span>
            ))}
            {more > 0 && <span className="ml-1 flex h-6 shrink-0 items-center text-xs font-bold text-muted">+{more}</span>}
          </span>
        </button>
      </Tip>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} align="start" label={`Who built ${title}`}>
        <div data-block-builders className="grid w-64 max-w-[calc(100vw-2rem)] gap-1 p-2 text-sm">
          <p className="px-1 text-xs font-bold uppercase tracking-wide text-muted">Built by</p>
          <ul className="grid max-h-64 gap-1.5 overflow-y-auto">
            {people.map((p, i) => (
              <li key={p.id ?? `${p.name}-${i}`} className="flex items-center gap-2 px-1">
                <Avatar name={p.name} url={face(p)} size={26} /><BuilderName person={p} />
              </li>
            ))}
          </ul>
          <Link href={creditsHref} className="mt-1 inline-flex items-center gap-0.5 border-t border-line px-1 pt-2 text-xs font-bold text-muted hover:text-ink">
            Everyone who built this game <ChevronRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </Popover>
    </span>
  );
}
