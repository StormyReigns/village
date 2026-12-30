import { findGame } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { AppNav } from '@/components/app/AppNav';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { WorkshopButton } from '@/components/PageLinks';
import { gamePlace } from '@/lib/chat-data';
import { withCovers } from '@/lib/pictures';
import { entriesOf } from '@/lib/fields';
// The Fantasy skin (docs/skins-fantasy.md): only a game's bar, navigation and Pages wear it, so only they load it.
import '@/app/skins/fantasy.css';

// The bar across the top of a game's app and its navigation, for the app's own layout and its forum's.

/** The parts of a game's app that aren't one of its Pages, by their address. */
const PARTS = { credits: 'Builders', tiers: 'Tier list', plans: 'Plan' };

/** The header of a game's screens: the path, whose game name opens the list of games and the Look (PageLine.tsx), then the Workshop's
 *  hammer and your account. `forum`: the open list or chat says its own path. */
export async function Bar({ params, forum = false }: { params: Promise<{ game: string }>; forum?: boolean }) {
  const { game: id } = await params;
  const game = await findGame(id);
  const at = !game ? {} : { game: { id, name: game.shortTitle }, look: true, ...(forum ? { forum: gamePlace(id), chats: true } : { pages: { ...PARTS, ...Object.fromEntries((await getApp(id)).map((p) => [p.id, p.title])) } }) };
  return <TopBar tabs at={at} actions={<><WorkshopButton gameId={id} /><AccountButton quiet dark /></>} />;
}

/** `bar`: only the phone's bar along the bottom, no sidebar (the forum). */
export async function Nav({ params, bar = false }: { params: Promise<{ game: string }>; bar?: boolean }) {
  const { game: id } = await params;
  const found = await findGame(id);
  if (!found) return null;
  const [game] = withCovers([found]);
  const pages = (await getApp(id)).map((p) => ({
    id: p.id, title: p.title, short: p.short, icon: p.icon, tint: p.tint,
    // What the Page shows at first: spoilers start hidden there ("12 hidden as spoilers"), so they
    // aren't counted here either (the 2026-12-10 review: Units said 67 here and 55 on the Page).
    count: p.blocks.reduce((n, b) => n + entriesOf(b).filter((e) => !e.spoiler).length, 0),
    // For the Home button's quick actions: Tier lists and Planners are made from other Blocks, nothing is added to them.
    blocks: p.blocks.map((b) => ({ id: b.id, title: b.title, add: b.type !== 'tierlist' && b.type !== 'planner' })),
    byRoute: p.blocks.some((b) => b.byRoute),
  }));
  const routes = game.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [];
  return <AppNav game={{ id: game.id, shortTitle: game.shortTitle, cover: game.cover, routes, routeQuestion: game.paths?.question }} pages={pages} bar={bar} />;
}
