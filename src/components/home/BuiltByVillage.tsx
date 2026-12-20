import Link from 'next/link';
import { Award, ChevronRight } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { ScrollRow } from '@/components/ScrollRow';
import { foundingLeft, weekTop, weekWords, type LiveBuilder } from '@/lib/live-credit';

/**
 * "Built by the village" on the village square (docs/rewards.md, "Home row"): this week's top builders across games
 * (what of theirs went live in the last 7 days), each opening their profile, and the way to the village-wide Builders
 * page. Under it, while numbers remain, the Founding Builder spots left. Kept small: finding a game comes first.
 */
export function BuiltByVillage({ byGame, spots }: { byGame: Record<string, LiveBuilder[]>; spots: { taken: number; of: number } | null }) {
  const top = weekTop(Object.values(byGame), 6);
  const everyone = new Set(Object.values(byGame).flat().map((b) => b.id)).size;
  const left = foundingLeft(spots);
  return (
    <section className="mt-10" aria-labelledby="built-by-village">
      <div className="surface flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3">
        <Link id="built-by-village" href="/builders" className="inline-flex shrink-0 items-center gap-1 font-display text-lg leading-tight hover:underline">
          Built by the village <ChevronRight size={18} aria-hidden="true" />
        </Link>
        {top.length > 0 ? (
          <div className="min-w-0 flex-1 basis-64">
            <ScrollRow label="This week's top builders" className="flex items-center gap-2 py-0.5">
              {top.map((b) => {
                const inner = (
                  <>
                    <Avatar name={b.name} url={b.avatar} size={28} />
                    <span className="leading-tight">
                      <span className="block max-w-32 truncate text-sm font-bold">{b.name}</span>
                      <span className="block whitespace-nowrap text-xs text-muted">{weekWords(b.week)}</span>
                    </span>
                  </>
                );
                return b.username
                  ? <Link key={b.id} href={`/u/${b.username}`} className="flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 hover:bg-card-2">{inner}</Link>
                  : <span key={b.id} className="flex shrink-0 items-center gap-2 py-1 pl-1 pr-3">{inner}</span>;
              })}
            </ScrollRow>
          </div>
        ) : (
          <p className="text-sm text-muted">{everyone ? `${everyone} ${everyone === 1 ? 'builder' : 'builders'} so far. Nothing new went live this week yet.` : 'Be the first: add something to a game\'s app.'}</p>
        )}
      </div>
      {left && (
        <p className="mt-2 inline-flex items-center gap-1.5 px-1 text-sm text-muted">
          <Award size={14} className="text-sun" aria-hidden="true" /> {left}
        </p>
      )}
    </section>
  );
}
