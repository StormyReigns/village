import Image from 'next/image';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { ArrowRight, Award, Hammer, MessageCircle, Plus, Share2, Megaphone, Play, BadgeCheck, Sparkles } from 'lucide-react';
import type { Game } from '@/data/games';
import type { Shade } from '@/lib/shades';
import { shadeHex, shadeRadius, shadeTint } from '@/lib/shades';
import type { PageLink, Peek, PieceLook, Showcase } from '@/lib/home';
import type { Drop } from '@/lib/just-built';
import type { CreditedVideo } from '@/lib/home-data';
import { thumbUrl } from '@/lib/videos';
import { ROLE } from '@/lib/ranks';
import { coverSrc } from '@/lib/cover';
import { Piece } from '@/components/Piece';
import { BlockIcon } from '@/components/Icon';
import { ScrollRow } from '@/components/ScrollRow';
import { Countdown } from '@/components/Countdown';
import { GameActivity } from '@/components/GameActivity';
import { Tip } from '@/components/Tip';
import { HowItWorksButton } from '@/components/HowItWorks';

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

/** One game's app, as a tile: a glance at what's inside, its Pages, signs of life, and the two ways in. */
export function GameTile({ game, peeks, pages }: { game: Game; peeks: Peek[]; pages: PageLink[] }) {
  const field = shadeTint(game.hue, game.shade);
  const shown = pages.slice(0, 4);
  const more = pages.length - shown.length;
  return (
    <article className="surface lift flex h-full flex-col overflow-hidden rounded-3xl">
      {game.cover ? (
        <Link href={`/g/${game.id}`} aria-label={`Open ${game.shortTitle}`} className="relative block aspect-[16/7]">
          <Image src={coverSrc(game.cover)} alt="" fill sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        </Link>
      ) : (
        // The app at a glance: real entries from its Pages, as pieces with their names under them,
        // on the game's own color (the same three levels as inside the app).
        <div className="px-3 pb-3 pt-5 sm:px-4" style={{ background: field }}>
          {peeks.length ? (
            <ul className="grid grid-cols-4 gap-2" aria-label={`From the ${game.shortTitle} app`}>
              {peeks.map((p) => (
                <li key={p.key} className="min-w-0">
                  <Link href={p.href} className="group flex flex-col items-center gap-1.5 text-center">
                    <span className="transition-transform group-hover:-translate-y-0.5"><PeekPiece look={p} size={52} /></span>
                    <span className="w-full truncate text-xs font-bold text-ink">{p.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid h-[74px] place-items-center"><Piece size={56} color={shadeHex(game.hue, game.shade)}>{game.shortTitle.slice(0, 1)}</Piece></div>
          )}
        </div>
      )}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-2xl leading-tight"><Link href={`/g/${game.id}`} className="hover:underline">{game.shortTitle}</Link></h3>
            <p className="text-sm text-muted">{game.genre} · {game.platform}</p>
          </div>
          <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: field, color: shadeHex(game.hue, game.shade) }}>
            {game.status === 'prelaunch' ? <Countdown date={game.releaseDate} before="Out" after="Out now" /> : 'Live'}
          </span>
        </div>
        {game.next && <p className="mt-2 text-sm">{game.next}</p>}
        {shown.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={`${game.shortTitle} Pages`}>
            {shown.map((p) => (
              <li key={p.id}>
                <Link href={p.href} className="inline-flex items-center gap-1.5 rounded-full bg-card-2 px-2.5 py-1 text-sm font-bold ring-1 ring-transparent hover:ring-line">
                  <span style={{ color: p.color }}><BlockIcon name={p.icon} size={14} strokeWidth={2.4} /></span>
                  {p.title}
                  {p.count > 0 && <span className="font-normal text-muted">{p.count}</span>}
                </Link>
              </li>
            ))}
            {more > 0 && (
              <li><Link href={`/g/${game.id}`} className="inline-flex rounded-full px-2 py-1 text-sm font-bold text-muted hover:text-ink">+{more} more</Link></li>
            )}
          </ul>
        )}
        <GameActivity gameId={game.id} />
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          <Link href={`/g/${game.id}`} className="btn-primary rounded-full px-4 py-2 text-sm font-bold">Open the app</Link>
          <Tip text="The Workshop is where players build and fix this app together. No skills needed, just know the game" tint="leaf">
            <Link href={`/g/${game.id}/workshop`} className="btn-quiet inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold">
              <Hammer size={15} className="text-leaf" aria-hidden="true" /> Help build it
            </Link>
          </Tip>
        </div>
      </div>
    </article>
  );
}

/** A game that isn't here yet: any Builder can start it (docs/games.md). Its piece is the split outline, "not built yet". */
export function StartTile() {
  return (
    <Link href="/start" className="surface lift flex h-full min-h-56 flex-col items-center justify-center gap-3 rounded-3xl p-6 text-center">
      <Piece size={72} outline><Plus size={20} strokeWidth={2.6} aria-hidden="true" /></Piece>
      <span className="font-display text-xl leading-tight">Your game next?</span>
      <span className="max-w-64 text-sm text-muted">Start it. Its Workshop opens right away, and it joins this page once players vote for it.</span>
      <span className="mt-1 inline-flex items-center gap-1 text-sm font-bold">Start a game <ArrowRight size={15} aria-hidden="true" /></span>
    </Link>
  );
}

// ----------------------------------------------------------------------------------- just built

/** Who built something, linked to their profile when they have one. */
function By({ name, username }: { name: string; username?: string }) {
  return username
    ? <Link href={`/u/${username}`} className="font-bold text-ink hover:underline">{name}</Link>
    : <span className="font-bold text-ink">{name}</span>;
}

/**
 * "Just built", across every game: the newest entries to reach the apps, as their pieces, each
 * with its builder's name. Signs of life for a visitor, and credit where everyone can see it.
 */
export function JustBuiltSquare({ drops, peeks }: { drops: Drop[]; peeks: Map<string, { peek: Peek; game: string }> }) {
  if (!drops.length) return null;
  return (
    <section className="mt-14" aria-labelledby="just-built">
      <SectionHead id="just-built" title="Just built">The newest entries to reach the apps, each with the name of the player who built it.</SectionHead>
      <div className="surface mt-5 rounded-3xl px-1 py-4 sm:px-2">
        <ScrollRow label="Just built" className="swipe flex items-start gap-1 px-3 pb-2">
          {drops.map((d, i) => (
            <Fragment key={d.day}>
              {/* A thin marker between days, with the day on it. */}
              <div className={'flex shrink-0 flex-col items-center self-stretch ' + (i ? 'px-2' : 'pr-2')}>
                <span className="whitespace-nowrap rounded-full bg-card-2 px-2 py-0.5 text-xs font-bold text-muted">{d.day}</span>
                <span className="mt-1 w-px flex-1 bg-line" aria-hidden="true" />
              </div>
              {d.items.map((it) => {
                const found = peeks.get(it.key);
                if (!found) return null;
                return (
                  <figure key={it.key} className="w-[112px] shrink-0 text-center">
                    <Link href={found.peek.href} className="group flex flex-col items-center">
                      <span className="transition-transform group-hover:-translate-y-0.5"><PeekPiece look={found.peek} size={60} /></span>
                      <span className="mt-1.5 line-clamp-2 text-sm font-bold leading-tight">{found.peek.name}</span>
                    </Link>
                    <figcaption className="mt-0.5 text-xs leading-snug text-muted">
                      <span className="block truncate">{found.game}</span>
                      <span className="block truncate">by <By {...it.by} /></span>
                    </figcaption>
                  </figure>
                );
              })}
            </Fragment>
          ))}
        </ScrollRow>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------------------ what an app is

/** Every kind of Block, by the player's question it answers, each with a real one to open. */
export function BlockShowcase({ cards }: { cards: Showcase[] }) {
  if (!cards.length) return null;
  return (
    <section className="mt-14" aria-labelledby="showcase">
      <SectionHead id="showcase" title="Answers, not wiki pages">
        Every app is made of Blocks. Each one answers a question players ask, and players fill it in for their game.
      </SectionHead>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <li key={c.type}>
            <Link href={c.href} className="surface lift flex h-full flex-col overflow-hidden rounded-2xl">
              {/* A slice of the real Block: its Page's tint behind its first pieces. */}
              <span className="flex items-center gap-2.5 px-3 py-3.5 sm:gap-3 sm:px-4" style={{ background: c.tint }} aria-hidden="true">
                {c.pieces.length
                  ? c.pieces.map((p) => <PeekPiece key={p.key} look={p} size={40} />)
                  : <Piece size={40} color={c.color}><BlockIcon name={c.icon} size={14} strokeWidth={2.4} /></Piece>}
              </span>
              <span className="flex flex-1 flex-col p-3 sm:p-4">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide" style={{ color: c.color }}>
                  <BlockIcon name={c.icon} size={13} strokeWidth={2.6} /> {c.name}
                </span>
                <span className="mt-1.5 font-display text-base leading-snug sm:text-lg">{c.question}</span>
                <span className="mt-auto pt-3 text-xs text-muted">
                  {c.game} · {c.where}{c.count > 0 && <> · <span className="font-bold text-ink">{c.count}</span></>}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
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
          <h2 id="help-build" className="mt-1 text-balance font-display text-3xl leading-tight sm:text-4xl">Know a game? Help build its app.</h2>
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
                      <span className="block text-muted">{credit.game} · by <span className="font-bold text-ink">{credit.by.name}</span></span>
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
                      <Tip text={r.note} tint="sun"><span tabIndex={0} className={'rounded-full px-2.5 py-1 ' + (i === 1 ? 'bg-signal text-ink' : 'bg-white/10')}>{r.name}</span></Tip>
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

// -------------------------------------------------------------------------- every kind of game

const LOOKS: { shade: Shade; name: string; note: string }[] = [
  { shade: 'fantasy', name: 'Fantasy', note: 'RPGs and adventures' },
  { shade: 'cozy', name: 'Cozy', note: 'Farming and life sims' },
  { shade: 'openworld', name: 'Open world', note: 'Big maps to explore' },
  { shade: 'shooter', name: 'Shooter', note: 'Shooters and tactics' },
  { shade: 'standard', name: 'Standard', note: 'Everything else' },
];

/** The same four Page colors in each look, so the shift is easy to see. */
const SWATCH = ['berry', 'sun', 'teal', 'plum'] as const;

/**
 * Where Village is going: every kind of game, each app in its own look. One small Block per genre
 * shade, in that shade's colors and corners, with the games already using it.
 */
export function EveryKindOfGame({ games }: { games: Game[] }) {
  return (
    <section className="mt-16" aria-labelledby="every-game">
      <SectionHead id="every-game" title="Every kind of game, each in its own look">
        Village starts with fantasy and adventure. Every app gets the same Page colors, and its genre gives them its own shade.
      </SectionHead>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {LOOKS.map((l) => {
          const using = games.filter((g) => (g.shade ?? 'standard') === l.shade);
          const radius = shadeRadius(l.shade);
          return (
            <li key={l.shade} className="flex flex-col overflow-hidden rounded-2xl ring-1 ring-line" style={{ background: shadeTint('sky', l.shade) }}>
              {/* A tiny Block in this look: a white panel with its corners, holding pieces in its colors. */}
              <div className="p-3">
                <div className="flex justify-between gap-1.5 bg-card p-2.5 shadow-sm" style={{ borderRadius: radius }} aria-hidden="true">
                  {SWATCH.map((t) => <Piece key={t} size={26} color={shadeHex(t, l.shade)} />)}
                </div>
              </div>
              <div className="mt-auto bg-card px-3 py-2.5">
                <span className="block font-bold leading-tight">{l.name}</span>
                <span className="block text-xs text-muted">{using.length ? using.map((g) => g.shortTitle).join(', ') : l.note}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted">
        Your game isn&apos;t here yet?
        <Link href="/start" className="btn-quiet inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold text-ink">
          <Plus size={15} aria-hidden="true" /> Start it
        </Link>
      </p>
    </section>
  );
}
