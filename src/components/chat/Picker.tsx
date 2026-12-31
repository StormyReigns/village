'use client';

import { useMemo } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useGame } from '@/components/GamesProvider';
import { BlockIcon } from '@/components/Icon';
import { EntryPiece } from '@/components/EntryPiece';
import { useThing } from '@/components/forum/linked';
import type { ChatCommand, CommandChat } from '@/lib/chat-commands';
import { COMMAND_BUTTONS, type CommandButton } from '@/lib/chat-commands';
import type { ModTag } from '@/lib/mod-tags';
import { refsIn } from '@/lib/refs';
import { blockThing, entryThing, type GameThing, type PickThing } from '@/lib/thing-search';

// What a chat's box shows for "#", "/" and the mods under "@" (docs/chat.md, "Step 8"): a row of each list, and the chips for what's been picked.

/** Its picture in a small piece, or its plain symbol (as in every compact list of many things). */
export function PickIcon({ thing, size }: { thing: Pick<PickThing, 'picture' | 'frame' | 'symbol' | 'tint'>; size: number }) {
  const color = thing.tint ? `var(--${thing.tint})` : 'var(--muted)';
  return (
    <span className="grid shrink-0 place-items-center" style={{ width: size, height: size, color }}>
      {thing.picture ? <EntryPiece size={size} color={color} image={thing.picture} frame={thing.frame} /> : <BlockIcon name={thing.symbol} size={Math.round(size * 0.62)} />}
    </span>
  );
}

export function ThingRow({ thing }: { thing: GameThing }) {
  const game = useGame(thing.game)?.shortTitle ?? thing.game;
  return (
    <>
      <PickIcon thing={thing} size={30} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold leading-tight">{thing.name}</span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-tight text-muted">
          <span className="shrink-0 rounded bg-card-2 px-1 font-bold ring-1 ring-line">{thing.tag}</span><span className="truncate">{thing.of && `${thing.of} · `}{game}</span>
        </span>
      </span>
    </>
  );
}

/** A group of mods to call. */
export function ModTagRow({ tag }: { tag: ModTag }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm">
      <ShieldCheck size={16} className="shrink-0 text-muted" aria-hidden="true" /><span className="shrink-0 font-bold">@{tag.label}</span>
      <span className="min-w-0 truncate text-xs text-muted">{tag.says}</span>
    </span>
  );
}

export function CommandRow({ command, chat }: { command: ChatCommand; chat: CommandChat }) {
  return (
    <span className="flex min-w-0 flex-1 items-baseline gap-2.5 py-1 text-sm">
      <span className="w-20 shrink-0 font-bold">/{command.name}</span>{' '}
      <span className="min-w-0 truncate text-muted">{command.says(chat)}</span>
    </span>
  );
}

/** Something picked with "#", above the words that name it: which one it is (its game too), and a way to take it out. */
export function PickChip({ token, label, onRemove }: { token: string; label: string; onRemove: () => void }) {
  const ref = useMemo(() => refsIn(token)[0] ?? null, [token]);
  const { data: t } = useThing(ref);
  const game = useGame(ref?.game)?.shortTitle ?? '';
  const thing = t?.block ? (t.entry ? entryThing(t.block, t.page?.tint, t.entry, t.key) : blockThing(t.block, t.page?.tint)) : null;
  return (
    <span data-pick-chip className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full bg-card pl-1.5 pr-1 text-xs text-ink ring-1 ring-line">
      <PickIcon thing={thing ?? { symbol: 'MessagesSquare' }} size={22} />
      <span className="min-w-0 truncate"><b>{t?.title ?? label}</b>{game && <span className="text-muted"> · {ref?.key.includes('~') && t?.note ? `${t.note} · ` : ''}{game}</span>}</span>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onRemove} aria-label={`Take out ${label}`}
        className="grid size-6 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
        <X size={13} aria-hidden="true" />
      </button>
    </span>
  );
}

/** The button a shortcut presses, as seen from a chat's box: its own chat's, or the page's. None under a sheet, where a
 *  finger couldn't reach it either. A chat that is the page has its buttons on the header's strip (StripTools.tsx), not on a line of its own. */
function buttonFor(box: Element, { button, where }: (typeof COMMAND_BUTTONS)[number]): HTMLElement | undefined {
  const chat = box.closest('section'), inSheet = !!box.closest('[role="dialog"]'), at = `[data-command="${button}"]`;
  const onStrip = where === 'chat' && !inSheet && !chat?.querySelector('[data-chat-header]') ? document.querySelectorAll<HTMLElement>(`.strip-tools ${at}`) : [];
  const root = where === 'chat' ? chat : inSheet ? null : document;
  // The last one: a chat's latest message is at the bottom.
  return [...(root?.querySelectorAll<HTMLElement>(at) ?? []), ...onStrip].filter((b) => !b.matches(':disabled') && b.getClientRects().length > 0).at(-1);
}
export function buttonsNear(box: Element): CommandChat['buttons'] {
  return Object.fromEntries(COMMAND_BUTTONS.flatMap((b) => { const el = buttonFor(box, b); return el ? [[b.button, { on: el.getAttribute('aria-pressed') === 'true' }]] : []; }));
}
export const press = (box: Element, button: CommandButton) => buttonFor(box, COMMAND_BUTTONS.find((b) => b.button === button)!)?.click();
