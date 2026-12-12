import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowUpRight, Hammer, Play, Users } from 'lucide-react';
import { findGame, getGames } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { sharePath } from '@/data/pages/links';
import { foundingNumbers, gameCreditRows, gameVideos } from '@/lib/credits-data';
import { creatorsOf, gameBuilders, type FeaturedVideo } from '@/lib/credits';
import { thumbUrl } from '@/lib/videos';
import { Avatar } from '@/components/Avatar';
import { Tip } from '@/components/Tip';
import { CreatorNote, CreatorNotesProvider } from '@/components/credits/CreatorNotes';

// A game app's credits (docs/rewards.md): the creators whose videos it features, each with an anchor
// they can link to (/g/<game>/credits#creator-<handle>), and every player whose changes reached it.
// Creators link back here, which brings their audience; moderators send each a thank-you note.
// Everything comes from the village's records and from YouTube itself, never typed by whoever added it.

// Every game's credits are made ahead of time, like its app's Pages.
export async function generateStaticParams() {
  return (await getGames()).map((g) => ({ game: g.id }));
}

export async function generateMetadata({ params }: PageProps<'/g/[game]/credits'>): Promise<Metadata> {
  const { game: id } = await params;
  const game = await findGame(id);
  if (!game) return { title: 'Not found' };
  const title = `Credits · ${game.shortTitle}`;
  const description = `The players who built the ${game.shortTitle} app on Village, and the creators whose videos are in it.`;
  return { title, description, openGraph: { title, description, siteName: 'Village' } };
}

export default function CreditsPage({ params }: PageProps<'/g/[game]/credits'>) {
  return (
    <Suspense fallback={<div className="mt-3 h-96 animate-pulse rounded-2xl bg-card" />}>
      <Credits params={params} />
    </Suspense>
  );
}

async function Credits({ params }: { params: PageProps<'/g/[game]/credits'>['params'] }) {
  const { game: id } = await params;
  const game = await findGame(id);
  if (!game) notFound();
  const [pages, rows, founding, videos] = await Promise.all([getApp(id), gameCreditRows(id), foundingNumbers([id]), gameVideos(id)]);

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
  const builders = gameBuilders(rows, new Map(founding));
  const changes = builders.reduce((n, b) => n + b.changes, 0);

  return (
    <div className="mt-3 grid gap-6 lg:mt-0">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{game.shortTitle}</p>
        <h1 className="font-display text-3xl leading-tight sm:text-4xl">Credits</h1>
        <p className="mt-1.5 max-w-2xl text-muted">
          This app is built by players, with help from the creators whose videos explain the game best. Thank you, all of you.
        </p>
      </header>

      <section className="surface rounded-2xl p-5 sm:p-6" aria-labelledby="creators">
        <h2 id="creators" className="flex items-center gap-2 font-display text-2xl"><Play size={20} className="text-berry" aria-hidden="true" /> Creators</h2>
        {creators.length ? (
          <>
            <p className="mt-1 text-sm text-muted">
              {creators.length === 1 ? 'One creator’s videos are' : `Videos from ${creators.length} creators are`} featured on entries in this app, credited as YouTube credits them.
              Each plays on YouTube, so every view is theirs.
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
            No videos yet. Know a great video about something in {game.shortTitle}? Add it from that entry, and its creator is credited here.
          </p>
        )}
      </section>

      <section className="surface rounded-2xl p-5 sm:p-6" aria-labelledby="builders">
        <h2 id="builders" className="flex items-center gap-2 font-display text-2xl"><Users size={20} className="text-leaf" aria-hidden="true" /> Builders</h2>
        {builders.length ? (
          <>
            <p className="mt-1 text-sm text-muted">
              {builders.length === 1 ? 'One player has' : `${builders.length} players have`} put {changes} {changes === 1 ? 'change' : 'changes'} into this app, most first.
            </p>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {builders.map((b) => {
                const inner = (
                  <>
                    <Avatar name={b.name} url={b.avatar} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-bold">{b.name}</span>
                        {b.founding && (
                          <Tip text={`Founding Builder #${b.founding}: one of the first 100 villagers whose work reached an app`} tint="sun">
                            <span className="shrink-0 rounded-full bg-ink px-1.5 py-0.5 text-[11px] font-bold leading-none text-signal">#{b.founding}</span>
                          </Tip>
                        )}
                      </span>
                      <span className="block text-xs text-muted">{b.changes} {b.changes === 1 ? 'change' : 'changes'}</span>
                    </span>
                  </>
                );
                return (
                  <li key={b.id}>
                    {b.username
                      ? <Link href={`/u/${b.username}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-card-2">{inner}</Link>
                      : <span className="flex items-center gap-3 rounded-xl px-2 py-2">{inner}</span>}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">Nobody’s change has reached this app yet. The first one makes you a Builder, and puts your name here.</p>
        )}
        <Link href={`/g/${id}/workshop`} className="btn-primary mt-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold">
          <Hammer size={15} aria-hidden="true" /> Add your name: help build it
        </Link>
      </section>
    </div>
  );
}
