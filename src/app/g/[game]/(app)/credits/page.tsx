import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowUpRight, Hammer, Play, ShieldCheck, Users } from 'lucide-react';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { sharePath } from '@/data/pages/links';
import { builderRanks, entryCreditPacked, gameBuilderCredit, gameVideos, recentThanks } from '@/lib/credits-data';
import { SoonLink } from '@/components/SoonLink';
import { BuilderName } from '@/components/BuilderName';
import { creatorsOf, type FeaturedVideo } from '@/lib/credits';
import { addUp, buildersOf, builtEntries, builtWords, rowWords, type LiveBuilder } from '@/lib/live-credit';
import type { RankTable } from '@/lib/builder-credit';
import { thumbUrl } from '@/lib/videos';
import { Avatar } from '@/components/Avatar';
import { Tip } from '@/components/Tip';
import { CreatorNote, CreatorNotesProvider } from '@/components/credits/CreatorNotes';
import { ThisWeek } from '@/components/credits/ThisWeek';
import { FoundIt } from '@/components/credits/FoundIt';
import { GAME_CARDS, pageCard } from '@/lib/page-cards';
import { pageMeta } from '@/lib/page-meta';
import { MadeBy } from '@/components/app/MadeBy';

// A game app's Builders page (docs/rewards.md, "Builders page"), at /g/<game>/credits so links already shared keep
// working: this week's Market Day builders, everyone who built the app ranked by what's live of theirs and credit from
// others (live-credit.ts), and the creators whose videos it features, each with an anchor they can link to
// (#creator-<handle>). The game's footer ("Built by N builders") counts the same list. In the game's skin.
// It's also the Home button's secret (a swipe down, docs/home-button.md), so Build 23 made it warm: a header lit like a
// small reward, what each builder built, a closing invitation, and a one-time "You found it" (FoundIt.tsx). Real data
// only: there's no supporters list yet, so none is shown.

// Every game's Builders page is made ahead of time, like its app's Pages.
export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id }));
}

export async function generateMetadata({ params }: PageProps<'/g/[game]/credits'>): Promise<Metadata> {
  const { game: id } = await params;
  const game = await findGame(id);
  if (!game) return { title: 'Not found' };
  const { title, line } = GAME_CARDS.credits(game);
  return pageMeta({ title: `${title} · ${game.shortTitle}`, line, at: `/g/${game.id}/credits`, game, picture: pageCard('g', game.id, 'credits') });
}

export default function BuildersPage({ params }: PageProps<'/g/[game]/credits'>) {
  return (
    <Suspense fallback={<div className="mt-3 h-96 animate-pulse rounded-2xl bg-card" />}>
      <Builders params={params} />
    </Suspense>
  );
}

type Built = { name: string; href: string };

/** One builder: picture, name with title and Founding number, a moderator mark, what's live of theirs, and a few of
 *  the entries they built. */
function BuilderRow({ b, ranks, built }: { b: LiveBuilder; ranks: RankTable; built?: { items: Built[]; more: number } }) {
  const inner = (
    <>
      <Avatar name={b.name} url={b.avatar} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1">
          <BuilderName person={{ id: b.id, name: b.name, username: b.username, rank: ranks[b.id] ?? { changes: 0, ...(b.founding ? { founding: b.founding } : {}), ...(b.founder ? { founder: true } : {}) } }} link={false} founding="full" />
          {b.moderator && (
            <Tip bare text="A moderator: checks and publishes suggestions in this app">
              <span className="inline-flex cursor-help items-center gap-0.5 rounded-full bg-card-2 px-1.5 text-[0.625rem] font-bold leading-4 text-muted ring-1 ring-line">
                <ShieldCheck size={10} aria-hidden="true" /> Moderator
              </span>
            </Tip>
          )}
        </span>
        <span className="block text-xs text-muted">{rowWords(b)}</span>
      </span>
    </>
  );
  return (
    <li className="rounded-xl hover:bg-card-2">
      {b.username
        ? <Link href={`/u/${b.username}`} className="flex items-center gap-3 rounded-xl px-2 pt-2 pb-1.5">{inner}</Link>
        : <span className="flex items-center gap-3 rounded-xl px-2 pt-2 pb-1.5">{inner}</span>}
      {built && built.items.length > 0 && (
        <p className="pb-2 pl-[3.75rem] pr-2 text-xs leading-snug text-muted" data-built>
          Built{' '}
          {built.items.map((e, i) => (
            <span key={e.href + i}>{i > 0 && (i === built.items.length - 1 && !built.more ? ' and ' : ', ')}<Link href={e.href} className="font-bold text-ink hover:underline">{e.name}</Link></span>
          ))}
          {built.more > 0 && ` and ${built.more} more`}
        </p>
      )}
    </li>
  );
}

async function Builders({ params }: { params: PageProps<'/g/[game]/credits'>['params'] }) {
  const { game: id } = await params;
  const game = await findGame(id);
  if (!game) notFound();
  const [pages, builders, videos, thanks, ranks, packed] = await Promise.all([
    getApp(id), gameBuilderCredit(id), gameVideos(id), recentThanks([{ id, shortTitle: game.shortTitle }]),
    getGames().then((gs) => builderRanks(gs.map((g) => g.id))), entryCreditPacked(id),
  ]);

  // Each entry a video is on, by its card. A spoiler is named as one, so the page stays spoiler-free.
  const entries = new Map<string, { name: string; href: string }>();
  for (const p of pages) for (const b of p.blocks) for (const e of b.entries) {
    if (e.ref?.card) entries.set(e.ref.card, { name: e.spoiler ? 'a spoiler' : e.name, href: sharePath(id, p, b, e) });
  }
  // Only videos on entries still in the app.
  const featured: FeaturedVideo[] = videos.flatMap((v) => {
    const entry = entries.get(v.card);
    return entry ? [{ youtubeId: v.youtubeId, title: v.title, channel: v.channel, channelUrl: v.channelUrl, entry }] : [];
  });
  const creators = creatorsOf(featured);
  const total = addUp(builders);
  const all = builtWords(total);
  // What each builder built: every entry still in the app, by its card (spoilers named as one).
  const cards = new Map<string, Built>();
  for (const p of pages) for (const b of p.blocks) for (const e of b.entries) {
    if (e.ref?.card) cards.set(e.ref.card, { name: e.spoiler ? 'a spoiler' : e.name, href: sharePath(id, p, b, e) });
  }
  const built = builtEntries(packed, cards);
  const stats = [
    { n: buildersOf(builders).length, label: buildersOf(builders).length === 1 ? 'builder' : 'builders' },
    { n: total.entries + total.fixes, label: total.entries + total.fixes === 1 ? 'change live' : 'changes live' },
    { n: creators.length, label: creators.length === 1 ? 'creator' : 'creators' },
  ];

  return (
    <div className="mt-3 grid gap-6 lg:mt-0">
      <FoundIt gameTitle={game.shortTitle} />

      {/* The builders' corner: lit warm, like a small reward for finding it (a window, so Fantasy gilds it too). */}
      <section className="builders-corner surface rounded-3xl p-5 sm:p-7" aria-labelledby="builders-title" style={{ "--tint": "var(--sun)" } as React.CSSProperties}>
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
          <span aria-hidden="true" className="found-it-star">✦</span> The builders&apos; corner · {game.shortTitle}
        </p>
        <h1 id="builders-title" className="mt-1 font-display text-3xl leading-tight sm:text-4xl">Builders</h1>
        <p className="mt-1.5 max-w-2xl text-muted">
          {builders.length
            ? `This app is built by players: ${builders.length === 1 ? 'one' : builders.length} so far${all ? ` (${all})` : ''}. Thank you, all of you.`
            : 'This app is built by players. Thank you, all of you.'}
        </p>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          {stats.map((s) => (
            <div key={s.label} className="flex items-baseline gap-1.5">
              <dt className="sr-only">{s.label}</dt>
              <dd className="font-display text-2xl leading-none">{s.n}</dd>
              <span aria-hidden="true" className="text-sm font-bold text-muted">{s.label}</span>
            </div>
          ))}
        </dl>
      </section>

      <ThisWeek days={thanks} />

      <section className="surface rounded-2xl p-5 sm:p-6" aria-labelledby="builders">
        <h2 id="builders" className="flex items-center gap-2 font-display text-2xl"><Users size={20} className="text-leaf" aria-hidden="true" /> Everyone who built it</h2>
        {builders.length ? (
          <>
            <p className="mt-1 text-sm text-muted">What&apos;s in the app now: entries they added and fixes that still show. A yes vote from someone else counts most.</p>
            <ul data-builders={builders.length} className="mt-4 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {builders.map((b) => <BuilderRow key={b.id} b={b} ranks={ranks} built={built.get(b.id)} />)}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">Nothing of anyone&apos;s is in this app yet. The first entry or fix that goes in puts your name here.</p>
        )}
      </section>

      <section className="surface rounded-2xl p-5 sm:p-6" aria-labelledby="creators">
        <h2 id="creators" className="flex items-center gap-2 font-display text-2xl"><Play size={20} className="text-berry" aria-hidden="true" /> Creators</h2>
        {creators.length ? (
          <>
            <p className="mt-1 text-sm text-muted">
              {creators.length === 1 ? 'One creator’s videos are' : `Videos from ${creators.length} creators are`} in this app, credited as YouTube credits them.
              Each plays on YouTube, so every view is theirs. Thank you.
            </p>
            <CreatorNotesProvider gameId={id}>
              <ul className="mt-5 grid gap-4">
                {creators.map((c) => (
                  <li key={c.key} id={c.key} className="scroll-mt-24 rounded-2xl bg-card-2 p-4 ring-1 ring-line target:ring-2 target:ring-signal">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <h3 className="font-display text-xl leading-tight">
                        {c.channelUrl
                          ? <a href={c.channelUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">{c.channel}<ArrowUpRight size={16} aria-hidden="true" /></a>
                          : c.channel}
                      </h3>
                      <span className="text-sm text-muted">{c.videos.length} {c.videos.length === 1 ? 'video' : 'videos'} in the app</span>
                    </div>
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {c.videos.map((v) => (
                        <li key={`${v.youtubeId}-${v.entry?.href}`} className="flex items-center gap-3">
                          <a href={`https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener noreferrer" aria-label={`${v.title}, on YouTube`}
                            className="relative block aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-ink">
                            {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail server, no cookies */}
                            <img src={thumbUrl(v.youtubeId)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                          </a>
                          <span className="min-w-0 text-sm leading-snug">
                            <span className="line-clamp-2 font-bold">{v.title}</span>
                            {v.entry && <span className="block truncate text-muted">on <Link href={v.entry.href} className="font-bold text-ink hover:underline">{v.entry.name}</Link></span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <CreatorNote creator={c} gameId={id} gameName={game.shortTitle} />
                  </li>
                ))}
              </ul>
            </CreatorNotesProvider>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">
            No videos yet. Know a great video about something in {game.shortTitle}? Add it from that entry, and its creator is thanked here.
          </p>
        )}
      </section>

      {/* The invitation: anyone can be on this page. */}
      <section className="builders-corner surface rounded-3xl p-5 sm:p-7" aria-labelledby="join" style={{ "--tint": "var(--sun)" } as React.CSSProperties}>
        <h2 id="join" className="font-display text-2xl">Your name could be here</h2>
        <p className="mt-1.5 max-w-2xl text-muted">
          Notice something missing or wrong while you play {game.shortTitle}? Add it or fix it. Once other players check it, it&apos;s in the
          app, and you&apos;re on this page.
        </p>
        <SoonLink href={`/g/${id}/workshop`} className="btn-primary mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold">
          <Hammer size={15} aria-hidden="true" /> Help build it
        </SoonLink>
      </section>

      <MadeBy game={game} />
    </div>
  );
}
