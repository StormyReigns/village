import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { ArrowRight, Award, Hammer, MessageCircle, Share2, Megaphone, Play, BadgeCheck, Sparkles } from 'lucide-react';
import type { Game } from '@/data/games';
import type { Peek, PieceLook } from '@/lib/home';
import type { ChangeLine } from '@/lib/change-line';
import type { GameSymbol } from '@/lib/symbol-library';
import type { Drop } from '@/lib/just-built';
import type { CreditedVideo } from '@/lib/home-data';
import { thumbUrl } from '@/lib/videos';
import { ROLE } from '@/lib/ranks';
import { Piece } from '@/components/Piece';
import { BlockIcon } from '@/components/Icon';
import { ScrollRow } from '@/components/ScrollRow';
import { Tip } from '@/components/Tip';
import { HowItWorksButton } from '@/components/HowItWorks';
import { BuilderName } from '@/components/BuilderName';

// The village square's sections, top to bottom (src/app/page.tsx). Each one answers one of the
// reasons someone lands here: find my game, see what an app is, see that it's alive and who
// built it, help build it, and find the creators and Discords around it. Sections that need
// community content only show once there is some.

/** A section's heading: what it is in a few words, and one plain sentence under it. */
export function SectionHead({ id, title, children, action }: { id?: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="max-w-2xl">
        <h2 id={id} className="font-display text-2xl leading-tight sm:text-3xl">{title}</h2>
        {children && <p className="mt-1.5 text-muted">{children}</p>}
      </div>
      {action}
    </div>
  );
}

/** An entry's piece: its picture, else its group symbol, else its initials, in its Page's color. */
export function PeekPiece({ look, size }: { look: PieceLook; size: number }) {
  return (
    <Piece size={size} color={look.color} image={look.image}>
      {look.image ? null : look.symbol ? <BlockIcon name={look.symbol} size={Math.round(size * 0.24)} strokeWidth={2.4} /> : look.initials}
    </Piece>
  );
}

// ------------------------------------------------------------------------------------- the games

// The game cards are gems now: src/components/home/GameGem.tsx.

// ----------------------------------------------------------------------------------- just built

/** Who built something, linked to their profile when they have one. */
function By({ name, username }: { name: string; username?: string }) {
  return username
    ? <Link href={`/u/${username}`} className="font-bold text-ink hover:underline">{name}</Link>
    : <span className="font-bold text-ink">{name}</span>;
}

/**
 * "Just built", across every game: the newest entries to reach the apps, one row each, saying what changed (Build 20,
 * src/lib/change-line.ts): "Anna: HP growth 45 to 50, by <builder>". Several fields from one publish are one row; a new
 * picture shows small; a row with nothing more to say keeps the old words ("new" or "updated"). Grouped by day.
 */
export function JustBuiltSquare({ drops, peeks, lines }: {
  drops: Drop[];
  peeks: Map<string, { peek: Peek; game: string }>;
  /** What each published Draft changed, by its id. */
  lines: Map<string, ChangeLine>;
}) {
  if (!drops.length) return null;
  return (
    <section className="mt-14" aria-labelledby="just-built">
      <SectionHead id="just-built" title="Just built">The newest changes to reach the apps, each with the name of the player who built it.</SectionHead>
      <div className="mt-5 grid gap-6">
        {drops.map((d) => (
          <div key={d.day}>
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{d.day}</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {d.items.map((it) => {
                const found = peeks.get(it.key);
                if (!found) return null;
                const line = lines.get(it.draft);
                const look = line?.image ? { ...found.peek, image: line.image } : found.peek;
                return (
                  <li key={it.key} data-built-row className="surface flex items-center gap-3 rounded-2xl p-2.5 pr-3">
                    <Link href={found.peek.href} className="shrink-0 transition-transform hover:-translate-y-0.5" aria-label={`Open ${found.peek.name}`}>
                      <PeekPiece look={look} size={44} />
                    </Link>
                    <p className="min-w-0 flex-1 text-sm leading-snug">
                      <Link href={found.peek.href} className="font-bold text-ink hover:underline">{found.peek.name}</Link>
                      {line
                        ? <>: <span data-change>{line.text}</span>{line.symbols?.length ? <span className="ml-1 inline-flex translate-y-0.5 gap-0.5" aria-hidden="true">{line.symbols.map((sy) => <SymbolDot key={sy.id} s={sy} />)}</span> : null}</>
                        : <span className="text-muted">{it.fresh ? ', new in the app' : ' updated'}</span>}
                      <span className="text-muted">, by </span><By {...it.by} />
                      <span className="block truncate text-xs text-muted">{found.game}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** A symbol it added, small: its glyph in white on its hue (like SymbolBadge, without a tip). */
function SymbolDot({ s }: { s: GameSymbol }) {
  return (
    <span className="inline-grid size-4 place-items-center rounded-[28%] text-white" style={{ background: `var(--${s.color})` }}>
      <BlockIcon name={s.glyph} size={10} strokeWidth={2.6} />
    </span>
  );
}

// -------------------------------------------------------------------------------- help build it

const STEPS = [
  { title: 'Pick the part you know', body: 'One list of characters, one checklist, one guide. Nobody needs to know the whole game.' },
  { title: 'Add it or fix it', body: 'Write it in plain words and see how it will look as you type. Other players check it, and saying where it came from helps.' },
  { title: 'It’s in the app, with your name on it', body: 'Checked changes go out every Sunday on Market Day, and everyone can see who built what.' },
] as const;

/**
 * The pitch to the helpers: the people already answering questions and making tier lists. How easy
 * it is (three steps) and how they're recognized (names, titles, badges). On ink, the frame's
 * color, with the yellow buttons into each game's Workshop.
 */
export function HelpBuild({ games, credit, spots }: {
  games: Game[]; credit?: { peek: Peek; game: string; by: { name: string; username?: string } };
  /** Founding Builder numbers taken so far (docs/rewards.md), or null before there are any to count. */
  spots?: { taken: number; of: number } | null;
}) {
  const left = spots ? Math.max(0, spots.of - spots.taken) : 0;
  return (
    <section className="mt-16 bg-ink text-white" aria-labelledby="help-build">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-signal">The Workshop</p>
          <h2 id="help-build" className="mt-1 scroll-mt-20 text-balance font-display text-3xl leading-tight sm:text-4xl">Know a game? Help build its app.</h2>
          <p className="mt-3 max-w-xl text-white/75">No coding and no wiki markup. If you&apos;ve ever answered a question about a game, you already know how.</p>
          {/* The pieces fill in as a change travels: split outlines until it's in the app. */}
          <ol className="mt-7 grid gap-5">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex items-start gap-4">
                {i < STEPS.length - 1
                  ? <Piece size={48} outline ink="#fff">{i + 1}</Piece>
                  : <Piece size={48} color="var(--signal)"><span className="text-ink">{i + 1}</span></Piece>}
                <span className="pt-1">
                  <span className="block font-bold">{s.title}</span>
                  <span className="block text-sm text-white/70">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            {games.slice(0, 3).map((g) => (
              <Link key={g.id} href={`/g/${g.id}/workshop`} className="btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 font-bold">
                <Hammer size={16} aria-hidden="true" /> {games.length > 1 ? `${g.shortTitle} Workshop` : 'Open the Workshop'}
              </Link>
            ))}
            <HowItWorksButton className="inline-flex !bg-transparent !px-4 !py-2.5 !text-base !text-white !ring-white/30 hover:!ring-white" />
          </div>
        </div>

        <div className="self-start rounded-3xl bg-white/[0.06] p-5 ring-1 ring-white/10 sm:p-6">
          <h3 className="font-display text-xl">Credit where it&apos;s due</h3>
          <ul className="mt-4 grid gap-5">
            <li className="flex gap-3">
              <BadgeCheck size={20} className="mt-0.5 shrink-0 text-signal" aria-hidden="true" />
              <span>
                <span className="block font-bold">Your name on everything you build</span>
                <span className="block text-sm text-white/70">On the entry and every share of it, on the game&apos;s home when it&apos;s new, and on your profile.</span>
                {credit && (
                  // A real one: the newest entry to reach an app, and who built it.
                  <Link href={credit.peek.href} className="mt-3 flex w-fit items-center gap-3 rounded-2xl bg-white p-2.5 pr-4 text-ink">
                    <PeekPiece look={credit.peek} size={40} />
                    <span className="min-w-0 text-sm leading-tight">
                      <span className="block font-bold">{credit.peek.name}</span>
                      <span className="block text-muted">{credit.game} · by <BuilderName person={credit.by} link={false} className="text-ink" /></span>
                    </span>
                  </Link>
                )}
              </span>
            </li>
            {spots && (
              // The recruiting line: the first 100 builders are numbered, for good.
              <li className="flex gap-3">
                <Award size={20} className="mt-0.5 shrink-0 text-signal" aria-hidden="true" />
                <span>
                  <span className="block font-bold">Founding Builder, numbered #1 to #{spots.of}</span>
                  <span className="block text-sm text-white/70">
                    {left > 0
                      ? <>The first {spots.of} players whose work reaches an app get a numbered badge, theirs for good. <span className="font-bold text-signal">{left} {left === 1 ? 'number' : 'numbers'} left.</span></>
                      : <>All {spots.of} numbers are taken. Thank you, founders.</>}
                  </span>
                </span>
              </li>
            )}
            <li className="flex gap-3">
              <Sparkles size={20} className="mt-0.5 shrink-0 text-signal" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block font-bold">A title that grows with you</span>
                <span className="block text-sm text-white/70">Every change that reaches an app counts. Your first one makes you a Builder.</span>
                <span className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-bold">
                  {ROLE.map((r, i) => (
                    <Fragment key={r.name}>
                      {i > 0 && <ArrowRight size={12} className="text-white/40" aria-hidden="true" />}
                      <Tip text={r.note}><span tabIndex={0} className={'rounded-full px-2.5 py-1 ' + (i === 1 ? 'bg-signal text-ink' : 'bg-white/10')}>{r.name}</span></Tip>
                    </Fragment>
                  ))}
                </span>
              </span>
            </li>
            <li className="flex gap-3">
              <Hammer size={20} className="mt-0.5 shrink-0 text-signal" aria-hidden="true" />
              <span>
                <span className="block font-bold">A badge for every game you help</span>
                <span className="block text-sm text-white/70">It fills in as you build more of that game&apos;s app, and shows on your profile.</span>
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------- where players already are

/** The creators' videos on entries, credited, and how the apps reach players' Discords. */
export function WherePlayersAre({ videos, entries }: { videos: CreditedVideo[]; entries: Map<string, { peek: Peek; game: string }> }) {
  const placed = videos.map((v) => ({ v, at: entries.get(v.card) })).filter((x): x is { v: CreditedVideo; at: { peek: Peek; game: string } } => Boolean(x.at));
  const creators = new Set(placed.map((x) => x.v.channel)).size;
  return (
    <section className="mt-16" aria-labelledby="where-players-are">
      <SectionHead id="where-players-are" title="Goes where players already are">
        The best guides are already out there, and players already talk on Discord. Village credits one and shows up in the other.
      </SectionHead>
      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="surface min-w-0 rounded-3xl p-5 sm:p-6">
          <h3 className="flex items-center gap-2 font-display text-xl"><Play size={18} className="text-berry" aria-hidden="true" /> Creators get the credit</h3>
          <p className="mt-1.5 text-sm text-muted">
            When a video shows it best, it goes on the entry it&apos;s about, with the creator&apos;s name across the top. It plays in YouTube&apos;s own player,
            so the views stay theirs.{creators > 1 && <> Videos from <span className="font-bold text-ink">{creators} creators</span> so far.</>}
          </p>
          {placed.length > 0 && (
            <ScrollRow label="Videos from creators" className="swipe -mx-1 mt-4 flex gap-3 px-1 pb-2">
              {placed.map(({ v, at }) => (
                <figure key={v.id} className="w-56 shrink-0">
                  <div className="relative overflow-hidden rounded-xl bg-ink">
                    <Link href={at.peek.href} aria-label={`${v.title}, on ${at.peek.name}`} className="block aspect-video">
                      {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail server, no cookies */}
                      <img src={thumbUrl(v.youtubeId)} alt="" loading="lazy" decoding="async" className="size-full object-cover opacity-90" />
                      <span className="absolute inset-0 grid place-items-center" aria-hidden="true">
                        <span className="grid size-10 place-items-center rounded-full bg-ink/80 text-white"><Play size={16} fill="currentColor" /></span>
                      </span>
                    </Link>
                    {/* The creator is the point: their name across the top, linking to their channel. */}
                    {v.channelUrl ? (
                      <a href={v.channelUrl} target="_blank" rel="noopener noreferrer" className="absolute inset-x-0 top-0 truncate bg-ink/90 px-2.5 py-1 text-xs font-extrabold text-white hover:underline">
                        {v.channel}
                      </a>
                    ) : <span className="absolute inset-x-0 top-0 truncate bg-ink/90 px-2.5 py-1 text-xs font-extrabold text-white">{v.channel}</span>}
                  </div>
                  <figcaption className="mt-2 text-sm leading-tight">
                    <span className="line-clamp-1 font-bold">{v.title}</span>
                    <span className="block truncate text-muted">On {at.peek.name} · {at.game}</span>
                  </figcaption>
                </figure>
              ))}
            </ScrollRow>
          )}
        </div>

        <div className="surface rounded-3xl p-5 sm:p-6">
          <h3 className="flex items-center gap-2 font-display text-xl"><MessageCircle size={18} className="text-indigo" aria-hidden="true" /> Right in your Discord</h3>
          <ul className="mt-4 grid gap-4 text-sm">
            <li className="flex gap-3">
              <Share2 size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
              <span><span className="block font-bold">Share any Block or entry</span><span className="text-muted">Paste the link in a chat and it shows up as a card with the answer on it.</span></span>
            </li>
            <li className="flex gap-3">
              <Megaphone size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
              <span><span className="block font-bold">Hear when the app gets better</span><span className="text-muted">A game&apos;s server can get one tidy post when new things reach its app, with a link back and who to thank.</span></span>
            </li>
            <li className="flex gap-3">
              <MessageCircle size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
              <span><span className="block font-bold">Find the good servers</span><span className="text-muted">Players list their game&apos;s Discords on its app, so others can join the conversation.</span></span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
