'use client';

import { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { Piece } from '@/components/Piece';
import { Tip } from '@/components/Tip';
import { browserClient } from '@/lib/supabase/browser';
import { twice } from '@/lib/twice';
import { useTries } from './LoadFailed';

// Village badges (docs/rewards.md): ones the database gives for a moment in the village's life, beside
// the badge each game gives. Founding Builder is the first: the first 100 villagers whose work reached
// an app, numbered in that order. Later ones (Launch Crew, expansion week) are rows in the badges
// table and show here without new code.

export interface VillageBadge { key: string; name: string; note: string; number: number | null; of: number | null; at: string }

/** A villager's village badges, oldest first. Empty before the rewards SQL is run. */
export function useVillageBadges(profileId: string | null | undefined) {
  const { key, again } = useTries(profileId);
  const [badges, setBadges] = useState<VillageBadge[]>([]);
  const [lost, setLost] = useState<string | null>(null);
  useEffect(() => {
    const db = browserClient();
    if (!db || !profileId) return;
    let live = true;
    twice(() => db.from('badge_awards').select('badge_key, number, awarded_at, badge:badges(name, note, max_awards)')
      .eq('profile_id', profileId).order('awarded_at'))
      .then(({ data, error }) => {
        if (!live) return;
        if (error) { setLost(key); return; }
        type Row = { badge_key: string; number: number | null; awarded_at: string; badge: { name: string; note: string; max_awards: number | null } | null };
        setBadges(((data ?? []) as unknown as Row[]).flatMap((r) => {
          const b = Array.isArray(r.badge) ? r.badge[0] : r.badge;
          return b ? [{ key: r.badge_key, name: b.name, note: b.note, number: r.number, of: b.max_awards, at: r.awarded_at }] : [];
        }));
      });
    return () => { live = false; };
  }, [profileId, key]);
  return { badges: profileId ? badges : [], failed: lost === key, again };
}

/** Numbered badges as chips beside the title: "Founding Builder #12". */
export function BadgeChips({ badges }: { badges: VillageBadge[] }) {
  return (
    <>
      {badges.filter((b) => b.number).map((b) => (
        <Tip key={b.key} text={`${b.note}${b.of ? ` Number ${b.number} of ${b.of}.` : ''}`}>
          <span tabIndex={0} className="rounded-full bg-ink px-2.5 py-1 text-xs font-bold text-signal">{b.name} #{b.number}</span>
        </Tip>
      ))}
    </>
  );
}

/** Each village badge as a tile, in the same grid as the game badges. */
export function VillageBadgeTiles({ badges }: { badges: VillageBadge[] }) {
  if (!badges.length) return null;
  return (
    <ul className="grid gap-4 pt-2 sm:grid-cols-2">
      {badges.map((b) => (
        <li key={b.key}>
          <Tip text={b.note}>
            <span tabIndex={0} className="flex w-full items-center gap-3 rounded-2xl bg-card-2 p-3 ring-1 ring-line">
              <Piece size={60} color="var(--ink)">
                {b.number ? <span className="text-signal">{b.number}</span> : <Award size={16} strokeWidth={2.4} className="text-signal" aria-hidden="true" />}
              </Piece>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{b.name}</span>
                <span className="block text-xs text-muted">
                  {b.number ? `#${b.number}${b.of ? ` of ${b.of}` : ''} · ` : ''}
                  {new Date(b.at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                </span>
              </span>
            </span>
          </Tip>
        </li>
      ))}
    </ul>
  );
}
