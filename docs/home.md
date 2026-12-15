# The village square (the front page)

**Status:** Redesigned 2026-12-11 · **Code:** `src/app/page.tsx`, `src/components/home/` (`Square.tsx`: the sections;
`Continue.tsx` and `RememberGame.tsx`: "Back to …"; `AllGames.tsx`), `src/components/GameBrowser.tsx` (the search),
`src/lib/home.ts` (what each section picks from the apps; tested in `home.test.ts`), `src/lib/home-data.ts` (the latest
published Drafts and videos, cached) · No SQL: everything it reads was already public.

## Why

Matt, 2026-12-11, the goal: helpful players' knowledge is scattered (Reddit answers, tier lists, guides); Village pulls
those people into one place to build each game a real, polished app (not a wiki). Contributing should be easy and feel
recognized; Village goes where players already are (Discord, creators' videos); it starts with Fortune's Weave and
games like it, and hopes for every kind of game, each app with its own look. "Ultimately I want everyone to feel
valued, welcome, and comfortable navigating and getting what they need."

The old front page was the banner, a search, two big placeholder tiles and "Start a game". It never said what a Village
app is, showed nothing inside one, and showed nobody who builds them.

## The moments

| | First visit (primary) | Back to my game | Looking something up | A helper | A creator |
|---|---|---|---|---|---|
| **Trigger** | A link from Reddit, Discord or a friend, or the logo after a shared entry | Opened the site or the phone app | A name in the game | Answers questions or makes tier lists; heard of Village | Sees their video in Village |
| **State** | Curious, a little skeptical, scanning | Wants back in | Wants the answer | Interested, protective of their effort | Protective of credit and views |
| **Knows** | Their game's name; none of Village's words | Everything | The name as the game shows it | The game deeply; not how Village works | Their channel |
| **Done** | Gets it, opens their game's app (or starts it) | In the app | The entry is open | Knows the steps and that they'll be credited; in a Workshop | Sees their name on it |
| **Time** | 10 to 30 seconds | One tap | Seconds | A minute or two | A glance |

Research (2026-12-11): NN/g's homepage guidance (say what the site is at a glance; a tagline unless the name explains
it; show what's inside); Maxroll (welcome, its creators' faces, search, then games each with two deep links); Letterboxd
(three verbs, one button, then real members' reviews with names); Prydwen and Mobalytics (game picker first, then "how
we help"); Duolingo (plain promise, one button); wiki.gg (editors first). The common complaint about Fandom wikis: ads
and pages that are close to, but not, what you searched for. Community-landing advice: show what's happening, not an
essay.

## Top to bottom

1. **The banner**, unchanged: logo, Market Day, your account, the one line on the sky. Nothing else goes over the
   players on the hill. The wordmark here and in the footer is drawn whole, without the slice (`slice={false}`; Matt,
   2026-12-12: the band read as a line crossing the name out). The top bar on other screens still has it.
2. **The search**, half over the banner's edge: "Find a game, or anything in one". **Finding your game comes first**
   (Matt, 2026-12-12: "finding the game you're after should be the easiest thing in the world"). A game is found by its
   title, short title, each part of its title ("Fire Emblem", "Fortune's Weave"), its **aliases** ("oot", "zelda", "fe";
   `aliases` on the game, from the database once 20261212100000_game_aliases.sql is run, until then from
   `src/data/games.ts`) and the initials of those ("fw", "loz"), so a game with no aliases still answers to them. A game
   that matches is always the first result, with its picture (rules in `src/lib/game-search.ts`, tested). Searches of
   **3 letters or fewer** only show entries whose name, or a word of it, starts with what was typed ("oot" is no longer
   Hover Boots and Iron Boots); longer ones match loosely as before. Under the box, one row: **Back to <game>** (yellow,
   the last game this device opened; `village:recent-games`, written by the game app's layout) and, while the box is
   empty, **Try** chips with the other games' names, each opening that game's app. The row keeps its height so nothing
   jumps when "Back to" fills in.
3. **Pick your game**: a **gem** per game (the five most popular), then **Your game next?** as an empty gem in the
   split outline ("not built yet"), its name in the middle like the others. Gems replaced the cards on 2026-12-13 (Matt; mockup: the "Game gems" canvas,
   https://claude.ai/artifact/7TwG9MAHm6zywA95iGgs2N). `GameGem` (`src/components/home/GameGem.tsx`, styles under
   "Game gems" in globals.css): an **emerald cut** in the game's color (its hue in its shade; Matt, 2026-12-14): a
   square with clipped corners, two stepped rings of facets around a flat table, one SVG so it stays crisp small. Each
   facet is its own shade, lit from the top left (lighter there, darker bottom right), with hairlines where facets meet
   and one sharp white highlight on the upper-left facets. The table has a soft glow inside. The game's **short name is
   set into the stone** (white, edged dark above and light below, a faint glow in the game's color, on a darker hollow
   so it reads over any picture). Inside the table, like a crystal ball, the app's **real pictures** drift up like
   wisps (Matt, 2026-12-15: wispy and fading, not blooming): a blurred ghost gathers from below, the picture clears for
   a moment above or below the name with feathered edges, then thins out upward as its ghost rises ahead, about 7 s
   each, two at a time half a life apart, each next one a random picture at a random spot and tilt. They're tinted by the gem's color
   with the glass's sheen over them, and clipped to the table. A game with no pictures shows three sparkles in its color
   (never letters like "BP"). The pool (`gemPeeksOf` in `src/lib/home.ts`, tested) is the app's pictures from every
   Block, one Page at a time. Under the stone, on the page, two soft shapes (gradients, no filter): a small dark contact
   shadow and a wider glow in the gem's color, like light through glass. A small star twinkles at the highlight, and
   hovering with a mouse lifts, tilts and shines it.
   How it's built, so it stays smooth and whole: the table is clipped with `clip-path` on a box that never moves
   (rounded `overflow: hidden` let a moving picture's square corner slip past in iPhone Safari, fixed 2026-12-14); motion
   is transform and opacity only (the blur is a still, pre-blurred copy that fades out as the sharp one fades in; each
   picture's ghost moves on its own, a little ahead); gems off screen pause; with reduced motion one picture stands
   still. The stone is 80% of its column, centered, and rests on its **stand** (Matt, 2026-12-15): a white label
   edged in the gem's color, starting under the stone's lower part so its shadow and glow fall on it, which ties the
   details to their gem without boxing the stone in. On the stand, in ink: the full name and what the Start form asked
   (**Played on, Kind, Out, Look**; on a phone each fact's name sits above it). "Your game next?" stands on one in the
   split outline. The stand's fill stays white and the names ink on purpose, so neighboring gems' colors (Fortune's
   Weave's red beside Ocarina of Time's green) don't add up to a festive look. The whole tile opens the app; the Workshop is reached from the
   app and from "Know a game? Help build its app" below. Two to a row on a phone, four on a computer. Six games or more
   add **All games** (A–Z or genre) under the grid. A game's cover picture (`GamePicture`) still shows in the search
   results and All games.
4. **Just built**: the newest entries to reach every app, by day, each with "by <name>" linking to their profile. Hidden
   until something is published.
   Then **Market Day thanks** (docs/rewards.md, 2026-12-12): the builders of the last Market Day across every game, with
   their changes, games and Founding Builder numbers, linking to their profiles. Hidden until the weekly job has kept a
   week, and when the newest is over three weeks old.
5. **Answers, not wiki pages**: one card per kind of Block (the Workshop's list in `src/lib/block-types.ts`), headed by
   the player's question it answers, with the fullest real Block of that kind and its first pieces. It names that
   Block's Page with the Page's count and opens the Page, exactly like the Page's link on the game card (`pageCount`,
   one count for both: Fortune's Weave Items once read 372 on its card, the Items and Weapons Blocks together, and 224
   here, the Items Block alone). Tier lists and Planners hold no entries, so they name their Block and show no count.
   Two to a row on a phone, four on a computer. Kinds no game has yet are left out.
6. **Know a game? Help build its app.** (on ink): three steps whose pieces fill in (outline, outline, solid), a yellow
   button into each game's Workshop, How it works, and **Credit where it's due**: your name on what you build (with the
   newest real one), **Founding Builder, numbered #1 to #100** with the numbers left (the recruiting line; hidden until
   the rewards SQL is run), the title ladder from `src/lib/ranks.ts`, a badge per game.
7. **Goes where players already are**: the newest videos on entries with the creator's name across the top (from
   YouTube, never from whoever added it; "Videos from N creators so far"), each opening the entry it's on; and three
   lines on Discord (Share cards, posts when an app gets better, servers listed on a game's app).
8. **Every kind of game, each in its own look**: a tiny Block in each genre shade (`src/lib/shades.ts`) with the games
   using it, then "Your game isn't here yet? Start it".
9. **Footer**: the logo, "Made by players, for players", CC BY-SA, the fan-project line.

## Rules

- **Nothing made up.** Every name, count, credit and video comes from the apps and the village's records. A section that
  needs community content shows only once there is some.
- **Nothing names a game in code.** What shows is picked by rule (the builders' Page order, pictures first), so it works
  for any game.
- **Spoilers stay off** the front page, in the search, the tiles, Just built and the videos.

## Checked

2026-12-11, local dev server against the live database: computer (1366 px) and phone (375 px), every section with real
data, "Dead Hand" from Try filling the search with results, "Back to Fortune's Weave" after opening the game, no sideways
scroll on the phone, no console errors.

2026-12-12, the search pass: "oot", "zelda", "fe" and "fire emblem" each put the right game first ("oot" and "fe" show
nothing else), "iro" still finds the Iron items, Items reads 372 on both cards, the wordmark is whole, computer and phone
signed out.
