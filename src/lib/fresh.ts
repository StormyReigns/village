// Unknown addresses save nothing (Build 84, docs/database-use.md, "Pages Vercel saves"). Next keeps what it draws for any address of a route
// it builds ahead, so under /g/ only the games and Pages there as the site was built go to those. Every other address goes to the same page
// drawn for each visit and kept nowhere: one that isn't there says so, and a game or Page made since opens as ever, then is built ahead
// with the next deploy. next.config.ts makes these rules once, as it builds; the address in the bar never changes.

import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config.ts';

/** The last part of an address drawn for each visit: /g/<game>/<page>/- . No entry or Block is named this. */
export const FRESH = '-';

interface Rule { source: string; destination: string }

/** What a game has beside its Pages, each with a fresh twin of its own. */
const SCREENS = ['credits', 'forum', 'forum/chat', 'forums', 'workshop'];
const words = (ids: string[]) => [...new Set(ids)].map((id) => id.replace(/[^\w-]/g, '\\$&')).join('|');
/** One part of an address that isn't any of these. Next's own requests for a page's data keep their way, whatever they're for. */
const not = (ids: string[], name: string) => `:${name}((?!(?:${words(ids)})(?:/|$))(?![^/]*\\.(?:rsc|segments)(?:/|$))[^/]+)`;

/** `files`: what Next makes beside a game's Pages, its share picture. */
export function freshRoutes(games: { id: string; pages: string[] }[], files: string[] = []): Rule[] {
  if (!games.length) return [];
  const other = not(games.map((g) => g.id), 'game');
  return [
    ...SCREENS.map((s) => ({ source: `/g/${other}/${s}`, destination: `/g/:game/${s}/${FRESH}` })),
    { source: `/g/${other}`, destination: `/g/:game/${FRESH}/${FRESH}` },
    { source: `/g/${other}/${not([...SCREENS, ...files], 'page')}`, destination: `/g/:game/:page/${FRESH}` },
    ...games.map((g) => ({ source: `/g/${g.id}/${not([...g.pages, ...SCREENS, ...files], 'page')}`, destination: `/g/${g.id}/:page/${FRESH}` })),
  ];
}

/** Every game and its Pages, asked once as the site is built. None if they can't be had: then it's all as it was before. */
export async function gamesAndPages(): Promise<{ id: string; pages: string[] }[]> {
  if (!supabaseConfigured) return [];
  const read = async () => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/games?select=id,app_pages(page_key)&order=id`, { headers: { apikey: SUPABASE_ANON_KEY } });
    if (!r.ok) throw new Error(`it answered ${r.status}`);
    return (await r.json() as { id: string; app_pages: { page_key: string }[] }[]).map((g) => ({ id: g.id, pages: g.app_pages.map((p) => p.page_key) }));
  };
  return read().catch(read).catch((err) => { console.warn('Which games and Pages there are couldn’t be read, so unknown addresses are kept like any other:', err); return []; });
}
