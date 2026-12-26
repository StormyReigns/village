import Link from 'next/link';
import { Hammer } from 'lucide-react';
import { findGame } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { AppNav } from '@/components/app/AppNav';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { LookMenu } from '@/components/LookMenu';
import { WorkshopButton } from '@/components/PageLinks';
import { withCovers } from '@/lib/pictures';
import { entriesOf } from '@/lib/fields';
// The Fantasy skin (docs/skins-fantasy.md): only a game's bar, navigation and Pages wear it, so only they load it.
import '@/app/skins/fantasy.css';

// The bar across the top of a game's app and its navigation, for the app's own layout and its forum's.

/** The parts of a game's app that aren't one of its Pages, by their address. */
const PARTS = { credits: 'Builders', tiers: 'Tier list', plans: 'Plan' };

/** The ink bar: the game's name (back to the app's front page) with the Look menu beside it, the Workshop and your
 *  account. `forum`: the line under it is the forum's own. */
export async function Bar({ params, forum = false }: { params: Promise<{ game: string }>; forum?: boolean }) {
  const { game: id } = await params;
  const game = await findGame(id);
  const at = forum ? null : !game ? {} : { game: { id, name: game.shortTitle }, pages: { ...PARTS, ...Object.fromEntries((await getApp(id)).map((p) => [p.id, p.title])) } };
  return (
    <TopBar compact at={at} actions={
      <>
        {/* Yellow for builders, quiet for visitors (WorkshopButton). */}
        <WorkshopButton gameId={id}>
          {/* On a phone the word is enough: the game's name needs the room. */}
          <Hammer size={16} aria-hidden="true" className="max-sm:hidden" />Workshop
        </WorkshopButton>
        <AccountButton quiet dark />
      </>
    }>
      {game && (
        <>
          <span className="hidden h-6 w-px bg-white/20 sm:block" aria-hidden="true" />
          {/* Two short lines on a phone rather than "Fortu…" (review, 2026-11-20). The chevron beside it opens
              Look, this device's skin for the game (docs/skins.md). */}
          <LookMenu gameId={id}>
            <Link href={`/g/${id}`} className="game-name min-w-0 sm:truncate">{game.shortTitle}</Link>
          </LookMenu>
        </>
      )}
    </TopBar>
  );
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
