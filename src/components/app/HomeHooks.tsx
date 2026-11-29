'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRight, CircleHelp, Hammer, Pencil, Users, X } from 'lucide-react';
import type { Page } from '@/data/pages';
import { browserClient } from '@/lib/supabase/browser';
import { MarketDay } from '@/components/Countdown';
import { useStored } from '@/components/useStored';
import { useVillager } from '@/components/useVillager';
import { useQuestions } from '@/components/questions/useQuestions';
import { ListCommunityRow } from '@/components/communities/Communities';
import { oldestFirst, questionsPage } from '@/lib/questions';

// The game home's last box, and the note for someone arriving from a shared link.

const row = 'flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-card-2';
const dot = 'grid size-9 shrink-0 place-items-center rounded-full bg-card-2 text-muted';

/** One way to help: an icon, what it is, the next step in plain words. */
function Ask({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) {
  return (
    <>
      <span className={dot}>{icon}</span>
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block font-bold">{title}</span>
        <span className="block truncate text-sm text-muted">{sub}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
    </>
  );
}

/** The last few changes that reached the app, newest first. */
function useFound(gameId: string) {
  const [found, setFound] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    const db = browserClient();
    if (!db) return;
    let live = true;
    db.from('drafts').select('id, title')
      .eq('game_id', gameId).eq('status', 'stable').order('decided_at', { ascending: false }).limit(3)
      .then(({ data }) => { if (live) setFound((data ?? []) as { id: string; title: string }[]); });
    return () => { live = false; };
  }, [gameId]);
  return found;
}

/**
 * Every way to help, in one quiet box at the very end (newcomer review, 2026-11-28): open questions, the first
 * community while none is listed, and fixing a mistake, with what other players added lately. It used to be four
 * separate asks down the page (open questions, "New in the village" with Market Day, an empty Communities card,
 * "Fix it"), which read to a newcomer as "this place isn't finished". Market Day shows only to someone signed in.
 */
export function HelpBuild({ gameId, shortTitle, pages }: { gameId: string; shortTitle: string; pages: Page[] }) {
  const me = useVillager();
  const questions = useQuestions(gameId, me?.id);
  const found = useFound(gameId);
  const open = questions.state === 'ready' ? oldestFirst(questions.questions.filter((q) => q.status === 'open')) : [];
  const example = open.find((q) => !q.spoiler);
  const listPage = questionsPage(pages)?.id;
  return (
    <section aria-labelledby="help-build" className="surface rounded-2xl p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2">
        <h2 id="help-build" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
          <Hammer size={13} aria-hidden="true" /> Help build {shortTitle}
        </h2>
        {me && <span className="ml-auto rounded-full bg-sun-soft px-2 py-0.5 text-xs font-bold text-sun"><MarketDay /></span>}
      </div>
      <p className="mt-1 px-2 text-sm text-muted">
        Made and checked by players.{found.length > 0 && <> New lately: {found.map((f) => f.title).join(', ')}.</>}
      </p>
      <ul className="mt-2 grid grid-cols-1 gap-0.5">
        {open.length > 0 && (
          <li>
            <Link href={listPage ? `/g/${gameId}/${listPage}#questions` : `/g/${gameId}/workshop?tab=questions`} className={row}>
              <Ask icon={<CircleHelp size={17} aria-hidden="true" />} title={`${open.length} open ${open.length === 1 ? 'question' : 'questions'}`}
                sub={example ? `Like “${example.body}”` : 'Know an answer? The asker hears back.'} />
            </Link>
          </li>
        )}
        <ListCommunityRow gameId={gameId} gameName={shortTitle} className={row}>
          <Ask icon={<Users size={17} aria-hidden="true" />} title="Got a Discord or a subreddit?" sub="List it for other players" />
        </ListCommunityRow>
        <li>
          <Link href={`/g/${gameId}/workshop`} className={row}>
            <Ask icon={<Pencil size={16} aria-hidden="true" />} title="Spot something wrong?" sub="Fix it in the Workshop" />
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** For someone who just arrived from a shared link: what this place is. Closes for good. */
export function Welcome({ game }: { game: { id: string; shortTitle: string } }) {
  const [seen, setSeen] = useStored('village:welcome-seen', false);
  const [ready, setReady] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- shown only after reading device storage
  useEffect(() => setReady(true), []);
  if (!ready || seen) return null;
  return (
    <p className="mb-3 flex items-center gap-2 rounded-2xl bg-sky-soft px-3 py-2 text-sm">
      <span className="flex-1">
        This is Village, a fan-made {game.shortTitle} app built by players.{' '}
        <Link href={`/g/${game.id}`} className="font-bold text-sky underline">Look around</Link>
      </span>
      <button onClick={() => setSeen(true)} aria-label="Dismiss" className="grid size-6 shrink-0 place-items-center rounded-full text-muted hover:bg-card"><X size={14} aria-hidden="true" /></button>
    </p>
  );
}
