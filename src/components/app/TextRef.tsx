'use client';

import type { TextRef } from '@/lib/text-refs';
import { splitStep, textRefsIn } from '@/lib/text-refs';
import type { ThreadKey } from '@/lib/threads';
import { useThing, type Thing } from '@/components/forum/linked';
import { ThingCard } from '@/components/forum/LinkCards';
import { EntryLink } from './Peek';
import { useWalk } from './Walkthrough';
import { wordColor } from '@/lib/skins';

// "#" links inside a guide's words (src/lib/text-refs.ts): the name as it's called now, opening the thing over this screen, and
// for a step of a walkthrough the same live card a chat shows (docs/forums.md, "Links are live cards").

const at = (game: string, key: string) => ({ game, key: key as ThreadKey });
/** Where it opens: an entry over the page you're on, so a guide isn't left (Peek.tsx). */
const hrefOf = (t: Thing) => (t.page && t.block && t.entry && !t.line && !t.href.includes('?e=') ? `/g/${t.game}/${t.page.id}?e=${t.block.id}.${t.entry.id}` : t.href);

/** A step of the guide you're reading only scrolls to it. */
function Open({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const walk = useWalk(), q = new URLSearchParams(href.split('?')[1]), step = q.get('step');
  const here = Boolean(walk?.guide && step && q.get('e') === walk.guide);
  return (
    <span className="contents" onClickCapture={here ? (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); walk!.go(step!); } : undefined}>
      <EntryLink href={href} className={className}>{children}</EntryLink>
    </span>
  );
}

export function TextRefLink({ game, to }: { game: string; to: TextRef }) {
  const { data: t } = useThing(at(game, to.key));
  // Loading, offline or gone: the name it was written with.
  if (!t) return <span className="font-bold">#{to.label}</span>;
  const tint = t.page?.tint;
  return (
    <Open href={hrefOf(t)} className="rounded-md px-1 font-bold hover:underline">
      <span style={tint ? { color: wordColor(`var(--${tint})`) } : undefined}>#{t.entry?.spoiler ? 'a spoiler' : t.title}</span>
    </Open>
  );
}

/** A card for each step these words point at, under them. */
export function TextCards({ game, text }: { game?: string; text: string }) {
  const refs = game ? textRefsIn(text).filter((r, i, all) => splitStep(r.key).step && all.findIndex((x) => x.key === r.key) === i).slice(0, 6) : [];
  return refs.map((r) => <Card key={r.key} game={game!} to={r} />);
}
function Card({ game, to }: { game: string; to: TextRef }) {
  const { data: t } = useThing(at(game, to.key));
  const card = <ThingCard at={at(game, to.key)} url="" link={false} />;
  return t ? <Open href={hrefOf(t)} className="block max-w-sm">{card}</Open> : card;
}
