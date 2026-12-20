'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { ScrollRow } from '@/components/ScrollRow';
import { marketDayWords, thankedPeople, thanksToShow, type MarketDayThanks } from '@/lib/credits';

/**
 * "This week" at the top of a game's Builders page (docs/rewards.md): the builders thanked on the Market Day just past
 * (market_day_builders, kept each Monday). Worked out in the browser so the page still prerenders; hidden once that
 * Market Day is over a week old, or in a quiet week.
 */
export function ThisWeek({ days }: { days: MarketDayThanks[] }) {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const d = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- today's date, read in the browser
    setToday(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }, []);
  const shown = today ? thanksToShow(days, today, 8) : null;
  if (!shown) return null;
  const people = thankedPeople(shown.builders);
  return (
    <section aria-labelledby="this-week" className="surface rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="this-week" className="font-display text-xl">This week</h2>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-muted">
          <CalendarDays size={13} aria-hidden="true" /> Market Day, {marketDayWords(shown.day)}
        </span>
      </div>
      <ScrollRow label="This week's builders" className="mt-3 flex gap-3 pb-1">
        {people.map((p) => {
          const inner = (
            <>
              <Avatar name={p.name} url={p.avatar} size={44} />
              <span className="mt-1 block max-w-24 truncate text-sm font-bold">{p.name}</span>
              <span className="block text-xs text-muted">{p.changes} in the app</span>
            </>
          );
          return p.username
            ? <Link key={p.id} href={`/u/${p.username}`} className="flex w-24 shrink-0 flex-col items-center rounded-xl px-1 py-1.5 text-center hover:bg-card-2">{inner}</Link>
            : <span key={p.id} className="flex w-24 shrink-0 flex-col items-center px-1 py-1.5 text-center">{inner}</span>;
        })}
      </ScrollRow>
    </section>
  );
}
