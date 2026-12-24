// Which front page shows (Build 37, docs/home.md, "The new home"). The old one is `src/app/page.tsx`, the new one
// `src/app/home/new/page.tsx`; both live at "/". To swap them, change HOME_DEFAULT: nothing else. Either can always be
// asked for with /?home=old or /?home=new, and staff can keep one on for their browser (the staff menu's switch, a cookie).
// next.config.ts turns this into rewrites, so both pages stay prerendered.

export type HomeKind = 'old' | 'new';

export const HOME_DEFAULT: HomeKind = 'old';

/** The staff menu's choice, for this browser. */
export const HOME_COOKIE = 'village-home';
const NEW_PAGE = '/home/new';

/** The address of one of the two. */
export const homeHref = (kind: HomeKind, standard: HomeKind = HOME_DEFAULT) => (kind === standard ? '/' : `/?home=${kind}`);

type Match = { type: 'query' | 'cookie'; key: string; value: string };
interface Rewrite { source: string; destination: string; has?: Match[]; missing?: Match[] }

/** "/" is the old page's own address, so only the ways to the new one are rewritten: the address asks for it, or it's the
 *  standard or this browser's choice and the address doesn't ask for the old one. */
export function homeRewrites(standard: HomeKind = HOME_DEFAULT): Rewrite[] {
  const query = (value: HomeKind): Match => ({ type: 'query', key: 'home', value });
  const chose = (value: HomeKind): Match => ({ type: 'cookie', key: HOME_COOKIE, value });
  const to = { source: '/', destination: NEW_PAGE };
  return [
    { ...to, has: [query('new')] },
    standard === 'new' ? { ...to, missing: [query('old'), chose('old')] } : { ...to, has: [chose('new')], missing: [query('old')] },
  ];
}
