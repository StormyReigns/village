# Starting a game

**Status:** Slice 1 live (2026-11-21); slice 2 live (Matt ran 20261201000000); slice 3 live (Matt ran 20261203000000); slice 4 live (Matt ran 20261204000000). All four slices live · **Chat:** started from the Builder-readiness chat ·
**Code:** `src/lib/games-data.ts` (`getGames`, `findGame`, cached), `src/lib/game-row.ts` (a row as a game, tested), `src/components/GamesProvider.tsx` (`useGames`, `useGame` in the browser), `src/data/games.ts` (the `Game` type and the starter games, which fill what a row leaves out)

**When the list can't be read** (2027-01-01): each server keeps the last good one and shows it, asking again after a minute. A server that has never had one says "That didn't load" (`src/app/global-error.tsx`). Never a shorter list. A build that can't read it stops, so the site that's up stays.

From Matt's Ocarina early-Builder review, item 1: Builders can't start a game. A game's title, release date,
cover, routes and genre shade live in code. The goal is that Builders can build a game without Matt.

## The moment

A Builder whose game isn't in Village, often right before or at its launch. They know its name, its platform
and roughly its date, but not our words ("routes", "shade"). Done is the game existing with an empty Workshop,
ready for its first Page, in about two minutes. A player who searches for it later should find it, and see
where to help while it's being built.

## Agreed (Matt, 2026-11-21)

- **The Workshop opens straight away; the app launches later.** Starting a game makes it at once, for
  Builders only: its Workshop works, and players don't see it on the front page. The app launches for players
  once **5 people vote for it, or a Village moderator approves it**, whichever comes first.
- **Defaults Matt didn't change** (suggested, open to change):
  - The starter becomes the game's first moderator, for that game only, so its Builders aren't waiting on
    Matt. Village moderators can step in or remove them.
  - The start form asks only the basics: name, short name, platform, release date and genre (which picks the
    color shade). Cover, routes and wiki come later from the game's own Workshop, as setup Drafts.
  - "Don't see your game? Start it" sits on the front page under the games, and in its search when nothing
    matches (with the name already typed).

## What players see

- Before launch the game isn't on the front page or in its search. Its address works: the app home says it's
  being built, shows the "Still being built" progress, and points to the Workshop. Search engines skip it.
- At launch it joins the front page, as prelaunch or live by its release date.

## How it's built (slices)

1. **Games from the database.** The `games` table (from 20261020000000; it has id, title, platform,
   release_date, status, preset and wiki) gains what `games.ts` holds: short title, genre, shade, cover,
   routes (paths), next, popularity, moved pages. A migration fills in Fortune's Weave and Ocarina from
   `games.ts`. The site reads games through one cached loader, like `src/lib/app-data.ts`, refreshed when a
   game changes. No change anyone can see.
   **Built 2026-11-21.** The root layout reads the games (cached for days, tag `games`) and hands them to the
   browser side. Anything a row lacks comes from `games.ts`, so the site is the same before and after the SQL
   runs. Pages now refresh daily, since every page's shell reads the games.
2. **Start a game.** A `start_game` database function: signed in, checks every box (lengths, the genre is one
   of ours, the date), makes the game's address from its name and refuses a near-duplicate, gives one new game
   per person per day, sets the game's status to building (the table's 'draft'), and makes the starter its
   moderator. The front page's "Start it" opens the form; the new game's Workshop opens with "Add your first
   Page".
   **Built 2026-11-21.** `/start` (`src/app/start/StartGame.tsx`): name, what players call it (filled in from the
   part after a colon), platform, date, kind of game, and the closest look (guessed from the kind until picked),
   with its tile as a preview and a warning when the game is already here. "Don't see your game? Start it" sits
   under the front page's games, and "Not here? Start …" in its search when nothing matches. A game being built
   is 'building' in the site: readable by everyone (the read rule changed), off the front page, search, share
   pictures and the app's shortcuts (`listed`), out of search engines, and its app home says it hasn't launched.
   Tests: `supabase/tests/start-game-check.mjs`.
3. **Launch.** "I'd use this" votes on a game being built, from signed-in players other than its starter. At
   5, it launches by itself (a trigger, which must never fail the vote). Only votes that count do
   (docs/staff.md, "Levels"); the card says how many more are waiting. The totals show, never who voted (`launch_votes()`, 20270127000000; `game_vote_count()` is only for the site from before it). Votes
   have the hourly amount in Settings. Village moderators get "Launch now"
   and "Take it down" (spam, duplicates, games we shouldn't host).
   **Built 2026-11-22.** `LaunchCard.tsx` on the app home of a game that hasn't launched: "3 of 5 players would use
   it", five pieces (solid for each vote, split outlines for the rest), "I'd use this" (take it back while it
   waits), "Help build it". Its starter sees "Share its link" instead of a vote. Village moderators see "Launch now"
   and "Take it down", which asks why (docs/staff.md, "Taking a game down": any game, launched or not, and back). The fifth vote launches it (prelaunch
   or live by its date), and `gameLaunchCheck` refreshes the front page. Tests: `supabase/tests/launch-check.mjs`.
4. **Game settings as Drafts.** In the game's Workshop: cover picture, routes and their question, wiki,
   genre, name and date, sent as setup Drafts like a Block's setup, published by the game's moderators.
   **Built 2026-11-22.** "Game settings" in the Workshop header opens `GameSettings.tsx`: name, short name,
   platform, date, kind, look, a cover upload (guide-pictures, shown through `src/lib/cover.ts`), and routes (a
   question and 2 to 8; routes the game has can be renamed, not removed, since entries depend on them). The game's
   moderators save directly; anyone else signed in sends a Draft (action 'game', block '@game'), shown on its card
   with what changes in words and the new cover. `ship_game` checks it all and refuses settings changed since they
   were sent. The wiki keeps its own editor (WikiCheck). Tests: `supabase/tests/game-settings-check.mjs`.
   From 2026-12-26 it also renames the game's Pages (docs/workshop.md, "Renaming a Page").

## Who made it (Build 75, 2026-12-30)

A game can say who made it: one optional line, `games.made_by` ("Intelligent Systems, published by Nintendo"), 120 characters at most.

- **Set** at `/start`, the last box, and in Game settings under the basics. The game's moderators save it; anyone else sends it as a
  Draft, like the other settings ("madeBy" in `ship_game`). `start_game` has a second form that takes the line and calls the first.
- **Shown** as the quiet last line of the game's home and its Builders page (`src/components/app/MadeBy.tsx`), and in the front page's
  foot for the games listed there (the first six that say). All the words are in `src/lib/made-by.ts`.
- **Empty is fine**: "Village is a fan-made companion to Spire, not affiliated with its makers." Never "Unknown".
- **Only what the maker's own page says.** Ocarina of Time's store page names a publisher and no developer, so it says "published by Nintendo".
- **Not filled in by itself**: that needs an outside service, for Matt to decide.
- SQL: `20270117000000_made_by.sql`. Tests: `supabase/tests/made-by-check.mjs`, `src/lib/made-by.test.ts`, `e2e/made-by.spec.ts`.

Later: new games start with no Pages, instead of prebuilt ones like `src/data/pages/ocarina-of-time.ts`.

## Found by search (Build 74, 2026-12-31)

What a search engine, or an app drawing a pasted link's card, reads. Nothing here is drawn on a screen.

- **Words without scripts**: a Page's list has every entry's name as a real link (`EntryAnchor.tsx`); an entry's own page has its name, fields, stats and where to get it
  (`EntryWords.tsx`), taken away once the page runs. A tap still opens the entry over the list, and a hold still opens its menu.
- **A Page that differs by route** (Units, World) is still the browser's to draw, since it waits for the player's route. The server sends its name and its entries' links beside it (`PageIndex`):
  sent half-drawn, half the screen moved when the lists came.
- **One helper** makes a page's title, line, picture and address: `pageMeta()` (`src/lib/page-meta.ts`), or `privateMeta()` for a page nobody should find. A test fails if a page writes its own.
- **One address per thing**: an entry, a guide and a Page each name their own ("canonical"), whatever is after the "?".
- **A game not launched** says "noindex" on every page. **A spoiler entry** is "Spoiler: Units" in titles, lines and its picture, never its name.
- **A made-up game, Page or entry is a 404** to a search engine and to an app drawing a card (`src/proxy.ts`, `src/lib/there.ts`). A page can't say so itself: its frame goes out before it's known what's in it, and a 200 with
  it. So the proxy asks `/api/there` first, from the site's own kept copies. A person's browser is never looked up, so nobody waits for it: they get the same words with a 200. Any trouble asking, or a database that
  can't be read, and the page is sent as ever. A new screen under `/g/<game>/` is added to `there.ts` (its test says so).
- **`/robots.txt`** keeps crawlers out of what isn't for reading. The apps that draw cards get their own rule, since the pictures are under `/og`.
- **`/sitemap.xml`** lists homes, Pages, guides, forums and Builders, not every entry: see docs/database-use.md, "Pages Vercel saves".
- **Tests:** `e2e/link-previews.spec.ts`, `src/lib/page-meta.test.ts`, and "a row that is a link" in `e2e/my-play.spec.ts`.

## Open questions

- What a launch vote is called on the button ("I'd use this", "Launch it").
- Whether a game that's never launched is ever cleared away (say, after 90 days with nothing in it).
