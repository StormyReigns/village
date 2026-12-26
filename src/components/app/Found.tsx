'use client';

import type { ReactNode } from 'react';
import type { Entry, Page, Route } from '@/data/pages';
import { AskFromSearch } from '@/components/questions/Questions';
import { KeptMiss } from '@/components/Kept';
import { hitHref, opensInPage, type findIn, type Hit } from '@/lib/app-search';
import { routeFilter } from '@/lib/kept';
import { EntryIcon } from './EntryIcon';
import type { RouteOption } from './EntryPanel';

/** A link to what was found: `inPage` goes to its Page, the rest open as a card. */
export type FoundLink = (href: string, inPage: boolean, className: string, children: ReactNode) => ReactNode;

/**
 * What a search across the app found (src/lib/app-search.ts), as list items: on the game's home and in the Home button's
 * search. An entry from another route says so ("Flame Lord: Leda only"); a list that fills up says what's past its end;
 * with nothing found it offers names like it, and the people who'd know. `all`: everything searched.
 */
export function Found({ gameId, pages, all, query, found, route, routes, noun, onAll, link }: {
  gameId: string; pages: Page[]; all: Hit[]; query: string; found: NonNullable<ReturnType<typeof findIn>>;
  route: Route | 'all'; routes: RouteOption[]; noun: string; onAll: () => void; link: FoundLink;
}) {
  const { hits, cut, near, spoilers } = found;
  const kept = routeFilter(route, routes, noun, onAll);
  const example = all.find(({ b, e }) => b.type === 'collection' && !e.spoiler)?.e.name;
  /** "Flame Lord: Leda only" for an entry that isn't on every route and not on yours. */
  const routeNote = (e: Entry) => {
    if (!e.routes?.length || e.routes.length >= routes.length || (route !== 'all' && e.routes.includes(route))) return null;
    const names = e.routes.map((k) => routes.find((r) => r.key === k)?.label ?? k);
    return `${noun}: ${names.join(', ')} only`;
  };
  return (
    <>
      {hits.length === 0 && (
        <li className="grid gap-1 px-3 py-2 text-sm text-muted">
          <span>Nothing found for “{query.trim()}”.{example && <> Try just a name, like <span className="font-bold text-ink">{example}</span>.</>}</span>
          {/* Not in the app: ask the people who know, with what they typed already filled in. */}
          <AskFromSearch gameId={gameId} pages={pages.map((p) => ({ id: p.id, title: p.title, short: p.short, tint: p.tint }))} query={query}
            links={all.filter((h) => !h.e.spoiler).map((h) => ({ name: h.e.name, href: hitHref(gameId, h) }))} />
          {near.length > 0 && <span className="text-xs font-bold uppercase tracking-wide">Did you mean</span>}
        </li>
      )}
      {kept && cut.length > 0 && <li><KeptMiss out={cut} filters={[kept]} className="" /></li>}
      {(hits.length ? hits : near).map((h) => {
        const note = routeNote(h.e);
        return (
          <li key={`${h.b.id}.${h.e.id}`}>
            {link(hitHref(gameId, h), opensInPage(h.b), FOUND_ROW, (
              <>
                <EntryIcon entry={h.e} block={h.b} size="sm" />
                <span className="min-w-0">
                  <span className="block font-bold leading-tight">{h.e.name}</span>
                  <span className="block text-sm text-muted">{h.p.title === h.b.title ? h.p.title : `${h.p.title} · ${h.b.title}`}</span>
                  {note && <span className="block text-xs font-bold text-muted">{note}</span>}
                </span>
              </>
            ))}
          </li>
        );
      })}
      {spoilers > 0 && (
        <li className="px-3 py-2 text-xs text-muted">
          {spoilers === 1 ? 'A spoiler also matches.' : `${spoilers} spoilers also match.`} Turn on spoilers on its Page to see {spoilers === 1 ? 'it' : 'them'}.
        </li>
      )}
    </>
  );
}

export const FOUND_ROW = 'flex items-center gap-3 rounded-2xl px-2 py-1.5 hover:bg-card-2';
