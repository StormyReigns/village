'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Camera, Download, Lightbulb, MessageCircleQuestion, Star, ThumbsUp } from 'lucide-react';
import { LogoMark, Wordmark } from '@/components/Logo';
import { useGames } from '@/components/GamesProvider';
import { saveFile } from '@/components/ShareButton';
import { browserClient } from '@/lib/supabase/browser';
import { NONE, addUp, builtWords, type LiveCount } from '@/lib/live-credit';
import { notThere, twice } from '@/lib/twice';
import { LoadFailed, useTries } from './LoadFailed';
import type { VillageBadge } from './VillageBadges';

// The top of a profile (docs/rewards.md, "Profiles lead with what they built"): what of theirs is live, overall and per
// game, as a small card that's easy to share, then credit from others while it isn't zero. Counted by the database
// (builder_credit, 20261219300000_builder_credit.sql). Votes cast and active weeks stay out of it.

type GameCredit = LiveCount & { game: string };

/** A villager's credit per game, the most built first (null while loading, or when it failed; empty before the SQL is run). */
export function useBuilderCredit(profileId: string | null | undefined): { rows: GameCredit[] | null; failed: boolean; again: () => void } {
  const { key, again } = useTries(profileId);
  const [got, setGot] = useState<{ key: string; rows: GameCredit[] | null } | null>(null);
  useEffect(() => {
    const db = browserClient();
    if (!db || !profileId) return;
    let live = true;
    twice(() => db.rpc('builder_credit', { g: null, who: profileId })).then(({ data, error }) => {
      if (!live) return;
      if (error && !notThere(error)) { setGot({ key, rows: null }); return; }
      const rows = error ? [] : ((data ?? []) as (LiveCount & { game_id: string })[]).map((r) => ({
        game: r.game_id, entries: r.entries, fixes: r.fixes, confirmed: r.confirmed, answers: r.answers, helpful: r.helpful ?? 0, week: r.week,
      }));
      setGot({ key, rows: rows.sort((a, b) => (b.entries + b.fixes) - (a.entries + a.fixes)) });
    });
    return () => { live = false; };
  }, [profileId, key]);
  const now = profileId && got?.key === key ? got : null;
  return { rows: now?.rows ?? null, failed: Boolean(now && !now.rows), again };
}

/** "Share my builder card": a picture of the card, copied (computers) or saved (phones), made by Copy as image. */
function ShareCard({ card, name }: { card: React.RefObject<HTMLDivElement | null>; name: string }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const canCopy = () => typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write) && !window.matchMedia('(pointer: coarse)').matches;
  const [copyable, setCopyable] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- what this browser can do, known only in the browser
  useEffect(() => setCopyable(canCopy()), []);
  const go = async () => {
    const el = card.current;
    if (!el) return;
    setBusy(true);
    setNote('Making the picture…');
    const made = import('@/components/capture/capture').then(({ captureElement }) => captureElement(el, null, { width: 440 }));
    try {
      if (canCopy()) await navigator.clipboard.write([new ClipboardItem({ 'image/png': made.then((r) => r.blob) })]);
      else saveFile((await made).blob, `${name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'builder'}-village.png`);
      await made;
      setNote(canCopy() ? 'Copied. Paste it in Discord or anywhere' : 'Saved. Share it from your photos');
    } catch (err) {
      console.warn('[builder card]', err);
      setNote(err instanceof DOMException && err.name === 'NotAllowedError' ? 'This browser didn’t allow copying a picture. Try another browser' : 'Couldn’t make the picture. Try again');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type="button" onClick={go} disabled={busy} className="btn-primary inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">
        {copyable ? <Camera size={15} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />} Share my builder card
      </button>
      {note && <span role="status" className="text-sm text-muted">{note}</span>}
    </div>
  );
}

/**
 * The profile's headline: a small builder card (name, title, badges, "12 entries live · 34 fixes live", then per game)
 * and, below it, credit from others ("Confirmed by others: 3", "Answers that became entries: 1"), each hidden while
 * it's zero. Your own profile gets "Share my builder card".
 */
export function BuilderHeadline({ profileId, name, title, stars, badges, founder, you }: {
  profileId: string; name: string; title: string | null; stars: number; badges: VillageBadge[]; founder: boolean; you: boolean;
}) {
  const games = useGames();
  const { rows, failed, again } = useBuilderCredit(profileId);
  const card = useRef<HTMLDivElement>(null);
  const all = rows ? addUp(rows) : NONE;
  const gameOf = (id: string) => games.find((g) => g.id === id);
  // Live means in a game that's here: one that's been taken down isn't counted, named or linked. Credit from others stays.
  const here = (rows ?? []).filter((r) => gameOf(r.game)), perGame = here.filter((r) => r.entries + r.fixes > 0);
  const total = builtWords(here.length ? addUp(here) : NONE);

  return (
    <section aria-label="What they built" data-builder-headline>
      <div ref={card} data-builder-card className="max-w-[26rem] rounded-2xl bg-ink p-4 text-white sm:p-5">
        <div className="flex items-center gap-2">
          <LogoMark height={26} className="h-[26px] w-auto" />
          <Wordmark className="text-base" />
          <span className="ml-auto text-xs font-bold uppercase tracking-wide text-white/60">Builder</span>
        </div>
        <p className="mt-3 truncate font-display text-2xl leading-tight">{name}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {title && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5">
              {title}{stars > 0 && <><Star size={11} className="fill-current" aria-hidden="true" />{stars}</>}
            </span>
          )}
          {badges.filter((b) => b.number).map((b) => (
            <span key={b.key} className="rounded-full bg-signal px-2 py-0.5 text-ink">{b.name} #{b.number}</span>
          ))}
          {founder && <span className="rounded-full bg-signal px-2 py-0.5 text-ink">Founder</span>}
        </p>
        {failed ? <LoadFailed what={you ? 'what you built' : 'what they built'} again={again} className="mt-4 text-white/75" /> : rows === null ? (
          <span className="mt-4 block h-7 w-48 animate-pulse rounded-lg bg-white/10" aria-hidden="true" />
        ) : total ? (
          <>
            <p data-headline className="mt-4 font-display text-xl leading-snug text-signal">{total}</p>
            <ul className="mt-1.5 grid gap-0.5 text-sm text-white/80">
              {perGame.map((r) => (
                <li key={r.game}>{builtWords(r)} in <span className="font-bold text-white">{gameOf(r.game)!.shortTitle}</span></li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-4 text-sm text-white/75">{you ? 'Nothing of yours is in an app yet. Your first fix that goes in shows here.' : 'Nothing of theirs is in an app yet.'}</p>
        )}
      </div>

      {(all.confirmed > 0 || all.answers > 0 || all.helpful > 0) && (
        <p className="mt-3 flex flex-wrap gap-2 text-sm">
          {all.confirmed > 0 && (
            <span data-confirmed className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 font-bold ring-1 ring-line">
              <ThumbsUp size={14} className="text-leaf" aria-hidden="true" /> Confirmed by others: {all.confirmed}
            </span>
          )}
          {all.answers > 0 && (
            <span data-answers className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 font-bold ring-1 ring-line">
              <MessageCircleQuestion size={14} className="text-sky" aria-hidden="true" /> Answers that became entries: {all.answers}
            </span>
          )}
          {all.helpful > 0 && (
            <span data-helpful className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 font-bold ring-1 ring-line">
              <Lightbulb size={14} className="text-sun" aria-hidden="true" /> Helpful answers: {all.helpful}
            </span>
          )}
        </p>
      )}
      {perGame.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold text-muted">
          {perGame.map((r) => <Link key={r.game} href={`/g/${r.game}/credits`} className="hover:text-ink hover:underline">{gameOf(r.game)!.shortTitle} builders ›</Link>)}
        </p>
      )}
      {you && total && <ShareCard card={card} name={name} />}
    </section>
  );
}
