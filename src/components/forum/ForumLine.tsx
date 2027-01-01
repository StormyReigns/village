'use client';

import { Fragment, useEffect, useState } from 'react';
import { Flame, Sparkles, Trophy } from 'lucide-react';
import { Cheer } from '@/components/cheer/Cheer';
import { BuilderName } from '@/components/BuilderName';
import { Tip } from '@/components/Tip';
import type { Villager } from '@/components/useVillager';
import { blockThread } from '@/lib/threads';
import { busyLine, milestoneLine, thanks, whatWentLive } from '@/lib/forum-lines';
import type { ChatMessage, ThreadData } from '@/app/g/[game]/workshop/useWorkshop';
import { ReactButton, Reactions } from '@/app/g/[game]/workshop/chat/Chat';
import { ago, fullTime } from '@/app/g/[game]/workshop/chat/bits';
import { chatHref, MessageCard, ThingCard } from './LinkCards';
import { findMessage, findPeople, findThing, useMessage, usePeopleNamed, useThing } from './linked';

// The Village's own lines in a game's forum (Build 32, docs/forums.md, "System lines"): a comment getting attention, or
// something that went live and who built it. Smaller than anyone's message and centered, with the live card of what it's
// about. They can be reacted to, not replied to. One whose message or entry is gone doesn't show at all, not even for a moment (`useLines`).

interface LineProps { gameId: string; gameName: string; m: ChatMessage; me: Villager | null | undefined; live: ThreadData }

/** A win's update has a key of its own, which finds what it became: the entry, or the Block it set up. */
const winKey = (ev: { draft?: string | null; block?: string | null }) => (ev.draft ? `draft:${ev.draft}` as const : blockThread(ev.block!));

/** Whether what a line is about is still there. Its names are looked up too, so its words are whole from the first draw. */
async function stands(gameId: string, { event: ev }: ChatMessage): Promise<boolean> {
  if (ev?.type === 'milestone') return Boolean(ev.count);
  if (ev?.type === 'busy' && ev.message) return Boolean(await findMessage(ev.message));
  if (ev?.type !== 'win' || !(ev.draft || ev.block)) return false;
  return Boolean((await Promise.all([findThing({ game: gameId, key: winKey(ev) }), findPeople(ev.builders ?? []).catch(() => [])]))[0]);
}

/** The longest a list waits to hear about its lines. After that it's drawn without them, and they join it once they're known. */
const WAIT_MS = 1200;

/** The lines that can be drawn: what they're about is known to be there. `ready`: the list needn't wait for them (any more). `all`: they have loaded, and the list shows them. */
export function useLines(gameId: string, lines: ChatMessage[], all: boolean): { lines: ChatMessage[]; ready: boolean } {
  const [known, setKnown] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [drawn, setDrawn] = useState(false);
  const ids = lines.map((m) => m.id).join();
  useEffect(() => {
    let gone = false;
    Promise.all(lines.map(async (m) => [m.id, await stands(gameId, m).catch(() => false)] as const)).then((found) => {
      if (gone) return;
      setKnown((was) => new Map([...was, ...found]));
      if (all) setDrawn(true);
    });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the numbers say which lines
  }, [gameId, ids, all]);
  useEffect(() => {
    if (!all) return;
    const t = setTimeout(() => setDrawn(true), WAIT_MS);
    return () => clearTimeout(t);
  }, [all]);
  return { lines: lines.filter((m) => known.get(m.id)), ready: drawn || (all && !lines.length) };
}

export function ForumLine(p: LineProps) {
  const ev = p.m.event;
  if (ev?.type === 'busy' && ev.message) return <Busy {...p} message={ev.message} />;
  if (ev?.type === 'milestone' && ev.count) return <Row {...p} icon={<Trophy size={15} />}>{milestoneLine(ev.count, p.gameName)}</Row>;
  if (ev?.type === 'win' && (ev.draft || ev.block)) return <Win {...p} />;
  return null;
}

function Row({ m, me, live, icon, card, children }: LineProps & { icon: React.ReactNode; card?: React.ReactNode; children: React.ReactNode }) {
  return (
    <li data-forum-line={m.event?.type} className="forum-line grid grid-cols-1 justify-items-center px-3 py-2 text-center text-[13px] leading-snug text-muted">
      <span className="forum-line-mark flex w-full items-center justify-center gap-2" aria-hidden="true">{icon}</span>
      <p className="mt-1 max-w-md [overflow-wrap:anywhere]">{children}</p>
      {card && <div className="flex w-full justify-center">{card}</div>}
      <div className="flex min-h-7 items-center gap-1 text-xs">
        <Tip bare text={fullTime(m.createdAt)}><time dateTime={m.createdAt}>{ago(m.createdAt)}</time></Tip>
        {me && <ReactButton m={m} me={me} live={live} />}
      </div>
      <Reactions m={m} me={me} live={live} centered />
    </li>
  );
}

function Busy({ message, ...p }: LineProps & { message: number }) {
  const { state, data } = useMessage(message);
  if (state === 'gone' || state === 'offline') return null;
  return (
    <Row {...p} icon={<Flame size={15} />} card={<MessageCard id={message} url={data?.href ?? ''} />}>
      {data ? <b className="text-ink">{busyLine(data)}</b> : p.m.body}
    </Row>
  );
}

function Win(p: LineProps) {
  const ev = p.m.event!;
  const key = winKey(ev);
  const { state, data } = useThing({ game: p.gameId, key });
  const builders = usePeopleNamed(ev.builders ?? []).data ?? [];
  if (state === 'gone' || state === 'offline') return null;
  const what = !data ? null : ev.draft ? whatWentLive(data.entry?.spoiler ? 'A spoiler entry' : data.title, ev, data.block) : `${ev.count} entries in ${data.title}`;
  const words = thanks(builders.length);
  return (
    <Row {...p} icon={<Sparkles size={15} />} card={<ThingCard at={{ game: p.gameId, key }} url={chatHref(p.gameId, key)} />}>
      {/* Yours: a little confetti, once. */}
      <Cheer win={data && p.me && ev.builders?.includes(p.me.id) ? `line:${p.m.id}` : null} me={p.me}><b className="text-ink">{what ? `${what} went live` : p.m.body.replace(/\.$/, '')}</b></Cheer>
      {builders.length > 0 && <>, {words.before.map((w, i) => <Fragment key={builders[i].id}>{w}<BuilderName person={builders[i]} marks={false} className="text-ink" /></Fragment>)}{words.after}</>}
    </Row>
  );
}
