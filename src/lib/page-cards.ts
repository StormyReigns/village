import type { Tint } from '@/data/pages';
import type { Game } from '@/data/games';
import { pageMeta } from './page-meta.ts';

// The pages with no picture of their own (Build 74): what each says, for its link's words and for the card drawn for it
// (src/app/og/page-card/[...what]/route.tsx), so the two always agree.

export interface PageCard { title: string; line: string; tint: Tint }

export const SITE_CARDS = {
  forums: { title: 'Forums', line: 'Your chats, what is busy right now, and the forum of every game on Village.', tint: 'leaf' },
  forum: { title: 'Village forum', line: 'Talk about every game on Village: your games, what is rising, and the square.', tint: 'leaf' },
  talk: { title: 'Village talk', line: 'Ideas, bugs and feedback for Village itself.', tint: 'teal' },
  builders: { title: 'Builders', line: 'The players who build Village’s game apps, and what of theirs is live.', tint: 'plum' },
  start: { title: 'Start a game', line: "Start a companion app for a game that isn't in Village yet. Its Workshop opens right away.", tint: 'sun' },
  concern: { title: 'Report a concern', line: 'For anyone whose work, art or personal details show on Village. No account needed.', tint: 'slate' },
} satisfies Record<string, PageCard>;
export type SiteCard = keyof typeof SITE_CARDS;
/** A site page's title, line and picture, at its own address. */
export const siteMeta = (which: SiteCard) => pageMeta({ title: SITE_CARDS[which].title, line: SITE_CARDS[which].line, at: `/${which}`, picture: pageCard(which) });

type Named = Pick<Game, 'shortTitle' | 'hue'>;
export const GAME_CARDS = {
  forum: (g: Named): PageCard => ({ title: 'Forum', line: `Ask for help, share builds and talk story with other ${g.shortTitle} players.`, tint: g.hue }),
  credits: (g: Named): PageCard => ({ title: 'Builders', line: `The players who built the ${g.shortTitle} app on Village, and the creators whose videos are in it.`, tint: g.hue }),
};
export type GameCard = keyof typeof GAME_CARDS;

/** A name as it is in the database; anything else in the address is nobody's. */
export const USERNAME = /^[a-z0-9_]{3,24}$/;
export const profileCard = (username: string): PageCard => ({ title: `@${username}`, line: 'What they’ve built on Village, their title and their badges.', tint: 'plum' });

/** Where a card's picture is. */
export const pageCard = (...what: (string | number)[]) => ({ url: `/og/page-card/${what.map((w) => encodeURIComponent(w)).join('/')}` });
