# The game app's feel (app-wide)

**Status:** Slice 1 (the home) built 2026-11-22; slice 1b (newcomers) 2026-11-28 · **Chat:** `Village · App design` · **Code:** `AppHome` in
`src/components/app/PageView.tsx`, `src/components/app/HomeNext.tsx`

How every game's app feels to a player, across Blocks: the home, the top of each Page, and how routes are
shown. Each Block's own view stays with that Block's chat and spec; this file covers what they share.

## Why

Matt, 2026-11-22, on Fortune's Weave: "I like the content but I don't like the feel. Everything looks the
same and I'm just scrolling through lists; it doesn't feel intuitive regarding what I'm doing." It felt
wrong while scrolling down the Party Page. On a phone (375 px) the home ended in a stack of identical Page
cards (a table of contents), and every Page stacked eight rows of controls before its first entry (the
first unit about halfway down, the first item about 60% down).

## The moments (from the intuitive-design steps)

Matt picked **looking something up** as the moment to design around first (2026-11-22).

| | Looking something up (primary) | Game paused, what now? | Planning |
|---|---|---|---|
| **Trigger** | A name on screen (a unit, a weapon, a class, a quest), or "where do I get X?" | Back in town, a new chapter, a level up | Sitting down before a session or a new route |
| **State** | Curious, wants back to the game | Wants to get on with playing | Relaxed |
| **What they know** | The name as the game shows it, maybe misspelled or partial | Their route, roughly their party | Units they like |
| **Surroundings** | Game paused, phone by the TV | Same | Sofa or a computer |
| **Done looks like** | The card answers it | Knows the 1 to 3 things to do now | A plan saved |
| **Time** | 10 to 30 seconds | 10 to 20 seconds | Minutes |

## Rules

- **Builders make everything** (Matt, 2026-11-22: "anything related to the game should be created by
  builders, not on the backend or by moderators"). Nothing in the app's look or behaviour may name a game's
  places, people or terms in code. Everything shown comes from entries, the game's routes and route question,
  and Block setups. Why: Village works for any game only if builders can make all of it.
- **Routes are never filtered silently** (Matt, 2026-11-22). One playthrough can cross every route in turn
  (Fortune's Weave: all four Flame Lords). Wherever a list is filtered by route, the route stays in view and
  the list says what's hidden; search finds everything and labels other routes; empty states say what's on
  other routes. Why: a player who started on Cai thinks information is missing on their second Flame Lord.
  Since Build 47 (2026-12-25) every filter does it the same way: a chip that clears it in one tap, and "Also on 2 other
  routes: … · Show all" (CLAUDE.md, "Remembered filters"). Show all sets the route to All, so the chip and the list never disagree.
- **Answer first, browse second.** The first thing on a screen answers the moment; the full list is one tap
  further.

## Slice 1: the home, built around search (Matt: "Yes, build slice 1", 2026-11-22)

Top to bottom on a phone:
1. **One big search**, the first thing under the top bar. Results show every route; your route's come first,
   and an entry that isn't on yours says so under its name ("Flame Lord: Leda only", the game's own route noun,
   so it reads right for any game). Tapping a result opens its card on top of the home (the same pop-up links
   use), so Back returns to the search; guides and timeline entries still go to their Page.
   Since 2026-12-26 the same search opens over any Page: swipe up on the Home button (docs/home-button.md, "Search").
2. **Recent**: the last entries you opened, as small chips under the search, opening the same pop-up. A card
   opened in a pop-up (from search or a link inside a card) now counts as opened (`Peek.tsx`).
3. **The route line**: "Flame Lord: Theodora · Change" (the game's own route noun from its route question),
   opening the phone's picker. With none picked it's yellow (act on this): the game's route question, "For your
   deadlines and party. Search always shows every Flame Lord."
4. Launch votes and "Still being built" for games that need them (unchanged).
5. **Next for you**: one card with the next last chance on your route (with Done, the same tick as on its
   Page, and "Done: … · Undo" for a mis-tap) and your party's next steps (from the Planner), at most three, then
   "Your party · 1 more to do". An empty party gets "Plan your party".
6. **Browse everything**: every Page as a small tile (its piece and name), three to a row on a phone. (Dropped
   2026-11-29; see slice 1c.)
7. Open questions, new in Village, communities, the credit line (unchanged, moved down).

The big dark banner with the title and route radio buttons is gone: the top bar already names the game.

**Checked** on a local production build and live (6a022e0, 2026-11-22), phone (375 px): search first, "Dancer"
showing "Flame Lord: Leda only" and opening its card over the home, Back returning to the results, Recent filled
from a pop-up, the yellow route line with none picked, Done and Undo moving the last chance on, three party steps
with "1 more to do", eight Page tiles, no sideways scroll, no console errors. Not checked: a real phone's touch.

## Slice 1b: newcomers (Matt: "Newcomer fixes 1–3", 2026-11-28)

A review of the home as someone just starting the game found it was built only for players already into it. A
first-time player was asked, in yellow, "Which Flame Lord are you playing?" (chosen in chapter 8), with no "not
yet" answer, and "Next for you: Last chance … (Ch 8)" read as already behind. Nothing said what the site was.

1. **The route line is quiet** (white, not yellow) until a route is picked, and the picker's first answer is
   **"Not chosen yet"** (was "All"). Under the question: the builders' **when players choose** line, then "Until
   you pick, you'll see every Flame Lord." Without one: "Pick one for your deadlines and party. Until then…".
   The line is `paths.when` on the game (inside the routes JSON, so no new column or SQL), set in the Workshop's
   game settings ("When players choose", optional, 120 characters), whose preview is now the home's own line.
2. **"New to Fortune's Weave?"** under the search on a first visit: "A guide to the game, made by players. Type
   any name you see in the game into the search above, or start with these:" and the first three guides from the
   game's guide Blocks, in the builders' order (so builders choose what a new player reads first), each opening
   that guide. It shows while fewer than three cards have been opened, no route is picked and nothing is ticked;
   the X hides it for good on that device (`village:<game>:new-here-hidden`).
3. **"Next for you" is "Coming up"**, and it waits while "New to …?" shows.

Also fixed on the way: game settings compared routes as text, and the database hands them back with their keys
reordered, so routes nobody touched counted as changed (`changedSettings` now ignores key order).

**Checked** on a local production build, phone (375 px): the card with three guides, Recruitment opening its guide,
the X hiding it across a reload, "Coming up" then showing, the picker reading "Not chosen yet, Cai, Dietrich,
Theodora, Leda", no console errors. Live (4474853): the same, and after Matt set Fortune's Weave's line in the
Workshop, "You choose in Chapter 8. Until you pick, you'll see every Flame Lord." under the question.

## Slice 1c: the rest of the newcomer review (Matt: "Yes, do 4–6", 2026-11-28)

4. **The Workshop button** in the ink bar is yellow only for someone signed in; a visitor gets a quiet white
   outline (`WorkshopButton` in `src/components/PageLinks.tsx`). Still labelled "Workshop".
5. **One "Help build Fortune's Weave" box** at the very end replaces four separate asks: "Made and checked by
   players. New lately: …" (the last three changes to reach the app, no names), then rows for the open questions
   ("6 open questions · Like "…""), "Got a Discord or a subreddit?" (only while none is listed; opens the listing
   sheet, `ListCommunityRow`) and "Spot something wrong? Fix it in the Workshop". Market Day shows only to someone
   signed in. The Communities card shows only once a community is listed (`hideEmpty`). The old credit line
   ("Started from a fan codex…") named one game's history in code; it's gone.
6. **On a computer** the Page tiles are hidden, since the sidebar lists every Page; they come back while a game is
   being built, for what each Page needs.

**Then no Page tiles at all** (Matt, 2026-11-29: "I'd prefer to just drop them entirely"). They were the old
table-of-contents cards shrunk in slice 1, and on a phone they repeated the bottom bar, which is always on screen.
Gone for games being built too: their "Add the first" / "3 need help" now live only in the Workshop's "In the app"
tab, which the "Still being built" card links to ("Help in the Workshop: it shows what each Page needs").

**Checked** on a local production build: phone (375 px) with the quiet Workshop outline, the box with three rows,
"Got a Discord" opening the listing sheet, no console errors; computer, no tiles beside the sidebar. Not checked:
the yellow button when signed in (no sign-in on the local build).

## Slice 1d: "Just built" (Matt, 2026-11-29: "a creative display for the most recent updates … since people may be
using it as it gets built"; he picked the shelf over notice-board notes and a one-line summary)

A shelf under "Coming up": the last 12 entries that reached the app (published Drafts that made or changed an entry;
removals, Page, Block, setup and game-settings Drafts left out), newest first, as their pieces in the Page color
with the name under each, and a thin date marker between days. Above it: the newest day and its batch in words
("Nov 15 · 7 updated in World"). Tapping a piece opens its card over the home (guides and timeline entries go to their
Page). Spoiler entries stay off unless spoilers are on.

**The snap:** whatever reached the app since this device last looked (`village:<game>:seen-built`) arrives as a split
outline and snaps solid, front first, a quarter second apart, with "12 changes since your last visit". It plays
once: the newest time is remembered as soon as the shelf shows. A first visit has nothing to compare, so nothing
snaps; with reduced motion the pieces are simply solid. (Pieces with a picture snap as their initials or symbol,
then the picture shows: the slice can't be seen under a picture.)

**Scrolling and credit** (Matt, 2026-11-29: "I can't scroll the timeline. would be cool to give credit to the
builder too"): the shelf is a `ScrollRow`, so a mouse wheel moves it sideways and arrows show at the end with more
(it had no scrollbar, so only a phone could swipe it). Each piece says "by <name>" under its name (the Draft's
author), and the newest day's line ends "built by stormyreigns" (two names, then "and N more"), each linked to
their profile.

The "New lately" line left the "Help build" box ("Made and checked by players. Anyone can add what they know.").
Code: `src/components/app/JustBuilt.tsx`, the rules in `src/lib/just-built.ts` (tested). No SQL: published Drafts
were already readable.

**Checked** on a local production build, phone and computer: pieces arriving as outlines and snapping solid from the
front, "12 changes since your last visit", a reload showing them solid with no line, Stoppered Shrine opening its card
over the home, no console errors.

## Later

- **Slice 2: every Page's top.** One search and a route bar that stay at the top while scrolling; builder
  tools (spreadsheet, share, add) behind one "⋯"; the first entry in the top quarter of a phone screen; each
  route-filtered list starts with "Theodora · 8 more on other routes" (one tap to show them, greyed with
  "Flame Lord: Leda only").
- **Each Block's own shape** (class ladder, item shelf, timeline, map) with that Block's chat.
- **The Party Page** (Planner chat): one-line party rows, My run showing only what's due before the next
  chapter.
- **"Starting your next Flame Lord?"** on the home once a route is finished. Needs a signal builders set (which
  checklist entry ends a route), not words read from text.

## Known gaps (builder readiness)

Existing code reads Fortune's Weave's words out of text: deadline sorting assumes Part I is chapters 1 to 12
and Parts II and III follow (`src/lib/deadline.ts`), and My run orders by "Renown" (`src/lib/my-run.ts`). A
builder on another game can't change either. Raised as its own follow-up, 2026-11-22.
