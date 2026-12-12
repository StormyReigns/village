'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { Tip } from '@/components/Tip';
import { marketDayWords, thankedPeople, thanksToShow, type MarketDayThanks as Thanks } from '@/lib/credits';

const SHOWN = 8;

/**
 * Market Day thanks on the village square (docs/rewards.md): the players whose changes reached the apps
 * the week of the last Market Day, where their friends can see it. The database keeps each week's list
 * on Monday (the same one it posts to each game's Discord). Which week shows is worked out here, in the
 * browser, so the page can still be prerendered: the newest, unless it's over three weeks old.
 */
export function MarketDayThanks({ days }: { days: Thanks[] }) {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const d = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- today's date, read in the browser
    setToday(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }, []);
  const shown = today ? thanksToShow(days, today) : null;
  if (!shown) return null;
  const people = thankedPeople(shown.builders);
  const changes = people.reduce((n, p) => n + p.changes, 0);

  return (
    <section className="mt-14" aria-labelledby="market-day-thanks">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="max-w-2xl">
          <h2 id="market-day-thanks" className="font-display text-2xl leading-tight sm:text-3xl">Market Day thanks</h2>
          <p className="mt-1.5 text-muted">
            The players whose changes reached the apps on the last Market Day: {changes} {changes === 1 ? 'change' : 'changes'} from {people.length} {people.length === 1 ? 'builder' : 'builders'}. Thank you.
          </p>
        </div>
        <p className="inline-flex items-center gap-1.5 rounded-full bg-sun-soft px-3 py-1 text-sm font-bold text-sun">
          <CalendarDays size={14} aria-hidden="true" /> {marketDayWords(shown.day)}
        </p>
      </div>
      <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {people.slice(0, SHOWN).map((p) => {
          const inner = (
            <>
              <Avatar name={p.name} url={p.avatar} size={44} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-bold">{p.name}</span>
                  {p.founding && (
                    <Tip text={`Founding Builder #${p.founding}: one of the first 100 villagers whose work reached an app`} tint="sun">
                      <span className="shrink-0 rounded-full bg-ink px-1.5 py-0.5 text-[11px] font-bold leading-none text-signal">#{p.founding}</span>
                    </Tip>
                  )}
                </span>
                <span className="block truncate text-sm text-muted">
                  {p.changes} {p.changes === 1 ? 'change' : 'changes'} · {p.games.join(', ')}
                </span>
              </span>
            </>
          );
          return (
            <li key={p.id}>
              {p.username
                ? <Link href={`/u/${p.username}`} className="surface lift flex items-center gap-3 rounded-2xl p-3">{inner}</Link>
                : <span className="surface flex items-center gap-3 rounded-2xl p-3">{inner}</span>}
            </li>
          );
        })}
      </ul>
      {people.length > SHOWN && <p className="mt-3 text-sm text-muted">and {people.length - SHOWN} more builders</p>}
    </section>
  );
}
