# The game app's feel (app-wide)

**Status:** Slice 1 (the home) built 2026-11-22; slice 1b (newcomers) 2026-11-28; slice 2 (every Page's top: Page search, Block chips, a lighter
Block header) Build 63, 2026-12-30 · **Chat:** `Village · App design` · **Code:** `AppHome` and `PageView` in
`src/components/app/PageView.tsx`, `src/components/app/HomeNext.tsx`, `PageSearch.tsx`, `BlockHead.tsx`, `find-entry.ts`, `src/lib/page-search.ts`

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

## Nothing moves once it's drawn (2027-01-01)

A game's home, the forum home, a game's Pages and an entry's own address hold every place from their first draw. **Code:** `src/lib/first-draw.ts` · **Tests:** `first-draw.test.ts`, `e2e/no-jump.spec.ts` (shift under 0.1).

- The page's own HTML is the same for everyone and is a newcomer's: the real "New to …?" and route question, not gray boxes. A small script marks what only this
  device knows (been here, opened something, picked a route; on the forum home, signed in), and the right places show instead.
- **Just built** holds its place in a game with builders, and comes with its builders' titles. If the list can't be read, the place goes.
- **Yours** (the forum home) is as tall while it loads as it was the last time on this device.
  With no chats to show it's one line: the header's bubble, which reads what you follow on every page, leaves word of that on the device.
- **A Page on its way** is `PagePlace`: its color, search, row of Blocks and first Block where they will be. **Items'** sections that aren't drawn yet are as tall as
  their rows make them (docs/blocks/items.md, "Long jumps").
- **A game's forum** in All is drawn once, when its posts and the Workshop's chats are both here, in its final order (`GameForum.tsx`). If one can't be had, the other shows without it.
  It doesn't wait for the game's entries: a chat about one has its name's place till they're in (`ChatWindow`'s `names`).
  The Village's lines are looked up before that, so one whose entry is gone is never drawn (`useLines`, `ForumLine.tsx`); after 1.2 s the list stops waiting for them. That doesn't wait for the game's entries either.
- **Rising** (the Village forum) is as tall as its five cards on a device's first visit, and its kept list after that.
- A part that changes places when it arrives is held here, never left to push. What moved, for a newcomer, someone back and made-up villagers: `node scripts/perf-shift.mjs`.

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

## Slice 2: every Page's top (Build 63, 2026-12-30)

Matt, 2026-12-29: "Replace Block search with Page search. I've missed things that were in another Block on the same page." "I overlook
the filter chips at the top 90% of the time." And the brand and ease-of-use review he agreed with: on a phone a Page had six rows of
controls before the first entry, five icon-only buttons cut the Block's name to "Dungeons...", the credits took two lines under every
Block header, and "Units" showed four times. **Tests:** `e2e/page-search.spec.ts`, `src/lib/page-search.test.ts`. **No SQL.**

### Page search

- **One box per Page**, first thing under the header, in place of every Block's own magnifying glass. `PageSearch` is the one search
  of the game app: the game's home uses the same component, and the Home button's swipe up can take it later (it's given where to
  look, nothing else). The text field is plain.
- **Where it looks** is a dropdown at the box's right end: **This page** (where it starts), any one Block of the Page that has
  entries, or **Whole game**. On the game's home there is only Whole game. A scope is a view setting: back at the default on every visit.
- **On a phone it takes the whole row while it's in use** (2027-01-01): while someone types or reads what was found, the route or spoilers beside it step aside, so
  there are always 120 px or more for the words, down to a 320 px screen. Put away (a tap outside), they're back; if a place is still picked, its name is cut before the words are.
  So a picked route's chip is out of sight during a search, and nothing is hidden unsaid: the results look at every route, and each find names its own. On a computer the chip never leaves (`e2e/kept-filters.spec.ts`).
- **What's found** is grouped by Block, the Block with the best find first, each with its name and count. A find shows its piece
  (picture, symbol or initials), its name, and the field that matched with the words around the match ("Recruit: …in the **harbor**
  at night"); nothing under the name when the name itself is what matched. Four finds a Block when several share the list, twelve
  when it's alone, then "Show all 9 in Items".
- **The whole game has two sides: "In the app" and "Conversations"** (Build 87, 2027-01-01; Matt picked the switch: "I like the split option but I don't
  like how crowded and messy it feels"). One line of two words on top of the results, each with its number; the two never share a list. It always starts
  on In the app. It isn't there on This page or a Block, or before something is typed, so no screen at rest carries more than it did.
  - **What's found**: chats whose title, or any message in them, has every word. One row a chat: its title and the words that matched, or its topic, who and when if the title
    matched. Titles first, then best answers, then the newest. A tap lands on that message. The number counts chats, not messages; "12+" when the database sent its most (30 messages).
  - **Who may find what** is the forums' own search (`search_chats`, docs/forums.md, "Search"), asked for this game only: nothing held, hidden or removed, made-up content for staff only, and spoilers only
    by title unless they're showing. Code: `page-chats.ts`, `PageChats.tsx`, `conversationsIn`.
  - **Nothing in the app, but someone talked about it**: "See the conversations" stands where "Ask the village" was, and asking is under them. So an answer comes before the same question again.
- **A tap** on a find from this Page scrolls to it and rings it in yellow for two seconds (`find-entry.ts`; every Block marks its rows,
  tiles and cards with `data-entry`). One that isn't drawn as the Page stands (filtered out, in a folded group) opens
  the way a tap on it would, and is ringed once it's there. A place on a map is in the row of cards under it: the map comes to the top and the row slides to it (Build 80). In Whole game a find opens where it lives: its own Page, or on the home a
  card over the home, so Back is the search.
- **It looks past every filter**: the route, a Block's chips, Child or Adult, "With what I have". So a filter never hides a find
  (CLAUDE.md, "Remembered filters"): an entry from another route says "Flame Lord: Leda only", and comes after your route's. Spoilers
  are counted, never named, unless spoilers are showing on the Page; what a card keeps covered is never searched (`entryParts`).
- **Nothing found** on the Page or in a Block: "Search the whole game", one tap (from a Block, "Search this page" too), and names
  like what was typed. Nothing in the whole game: "Ask the village", with the words filled in.
- **One question a pause** (150 ms after the last letter). This Page is searched in the browser, from what the Page already holds.
  The whole game is searched in the browser too, from the light copy the Home button's search uses (`/api/find`, asked for once,
  when Whole game is first picked), or from the Pages themselves on the home. Conversations ask the database once, for words someone stopped at (0.4 s after the last
  letter), and only in Whole game.
- **Speed** (`node scripts/perf-page-search.mjs`, a built copy, Pixel 7 screen, CPU 4x slower; from the pause to the list drawn):
  this Page 0.06 s, the whole game 0.11 s the first time from a Page (the copy's fetch included) and 0.07 s after, 0.11 s on the home.
  From the last letter that's 0.23 to 0.34 s, the pause included. The Block's own search it replaces answered in 0.02 s with no pause,
  one filter a letter; the pause is the price of "one question a pause".
- **Taps**: 3 to a conversation from the home (the box, Conversations, the chat) plus typing. 2 to an entry from anywhere on its Page (the box, the find) plus typing; it was 3 from another Block (scroll, that
  Block's glass, the find).

### Block chips that stay in reach

- A Page with **more than one Block** lists them as chips under the search. Sticky chips, not tabs (the default Matt gave: tabs hide
  content, and the long scroll lets you browse). **The row sticks just under the header** while the Page scrolls, on a panel of its own
  once it's pinned (the skin's own).
- **The chip of the Block being read is filled** in the Page's color, and the row slides itself sideways to keep it in view. A tap
  jumps to that Block, landing clear of the header and the row (`--chips-h`; what's pinned inside a Block, an Items section's
  header or a walkthrough's bar, sits under both: `useOffsets`).
- The route and the spoilers switch sit at the row's end; on a Page with one Block, beside the search. **A Page with one Block
  shows no chips.**
- A `ScrollRow` like any other: a sideways drag moves the row and never the page, an up or down drag that starts on it scrolls
  the page (checked with touch on a Pixel 7 profile, and on iPhone's engine).

### Labels on the route and the spoilers (Build 63b, 2026-12-30; on a phone they moved in Build 71, below)

- The route filter says its name on every screen: "Flame Lord: All". The spoiler eye has "Spoilers" beside it.
- On a phone both don't fit at the chips' end, so there the spoilers sit beside the search (not pinned), or, on a Page with one Block and
  routes, in that Block's header. The first entry stayed where it was: 275 px on Units and World, 270 on Last chances.

### A lighter top

- **On a phone the first entry starts in the top third** (281 px of 844): Units at 275 px (it was 452), World's map at 275 (470), Last chances at 270 (408). The same on iPhone's engine;
  4 px lower in the Pixel skin (its taller header). On a computer the first entry is about 34 px lower than before (the search has a
  row there; nothing else moved).
- **The Block's header** is its name, the builders' faces, then its tools. **On a phone Download, Share and Chat are behind one
  "…"**; Add stays its own button. On a computer the three show as before. A chat with messages shows its number on the "…" and on
  the Chat row. The three buttons are still there, only not drawn, so each row does exactly what its button does ("Compare these"
  included).
- **Builders**: up to three faces in the header, then "+N"; a tap opens everyone, with titles and badges, and the way to the game's
  Builders page. The full line ("Built by Juniper · Artisan · Founder and Clover…") is at the Block's foot.
- **The Block's name is never cut**: the faces give way first, a whole face at a time, then the name wraps.
- **A Page with one Block** doesn't say its name twice: the Block's own name is for screen readers only. On a phone the Page's
  title sits in that Block's header; on a Page with several Blocks a phone has no title row (the path just above names the Page,
  and so does the tab below). On a computer the title row is as it was.
- **Inside a Block on a phone** its view switch and order start its row of chips (Characters), one row where there were
  two (a map's order is under it, with its places, from Build 80), and a Checklist's ring sits closer.
- **The questions bar** ("Got a question about Units? Ask") is under the Blocks on a phone until Build 67 makes it a chip; on a
  computer it's beside the title as before.

### Nothing said twice (Build 71, 2026-12-30)

Matt, about a game page on his phone: "the top quarter just feels bloated and distracting instead of pulling the user to the tool", and the
Block tabs "are both critical and overlooked. I've accidentally searched within one Block, not realizing it was in another below it."
Phones only; a computer keeps the layout above. This replaces what "Block chips" and "A lighter top" say about a phone with several Blocks.

- **The row of Blocks is their heading.** Plain names in the heading's weight, the one in view in ink with a line in the Page's color under
  it. It still pins and still scrolls the Page (never tabs that hide). A long name takes two lines before another is pushed off the side.
  How many each holds shows where there's room (not beside the spoilers).
- **The route is beside the search on every phone Page**, as it already was with one Block: next to the names it left no room for the
  second Block's, which is the one that gets missed. The spoilers take its place in the row when a Page has both; with no route they stay beside the search.
- **A filter that's on never scrolls out of sight** (Matt: "I would have a route selected and not realize it"). Once its chip has gone off
  the top, a short one ("Theodora ×") stands in the pinned row until it's back, and clears it in one tap; with more on, "Theodora +1 ×"
  clears them all. It takes the spoilers' place, never a Block's name. A Page with one Block pins nothing, so there a slim row of the
  full chips shows under the header, only then, and nothing moves as it comes and goes. At the default nothing shows. Every `KeptChip`
  does this by itself (`KeptPinsProvider`, `Kept.tsx`): the route, a Checklist's filters, Characters' picks, a tag on Items.
- **The first Block has no header of its own** (its name is still a heading to a screen reader). A later Block keeps its name only, to show
  where the last one ends; a jump lands just past it, so the row and the heading never both say it.
- **The Block's "…" and "+" sit at the row's right end**, for the Block in view, and change with it. Holding a Block's name in the row
  opens the menu that holding its heading does. Each Block draws its own there (`InBar`, `BlockHead.tsx`), so they do what they did.
- **The builders' faces** show only in a header, so not on a phone with several Blocks; the "Built by" line at the foot says it in full.
- **Items**: the section in view is named by its filled chip alone; see `docs/blocks/items.md`. **Classes**: the view and the order start
  the chips' row, as on Characters.
- **The heights of what pins** are in one place, beside `--header-h` in `globals.css`: `--tabs-h`, `--types-h`, `--section-h`.

Where the first entry starts on a 390 by 844 phone (the target is 281):

| Page | Before | Now |
|---|---|---|
| Items (Clean, Pixel, Fantasy) | 320, 324, 320 | 210, 220, 210 |
| Units (Clean, Pixel, Fantasy) | 275, 279, 275 | 233, 243, 233 |
| World | 275 | 233 |
| Classes (Clean, Pixel, Fantasy) | 361 | 276, 280, 276 |
| Last chances (a Checklist) | 270 | 264 |
| Guides | 190 | 184 |
| Ocarina's Items, one Block | 282 | 212 |

A Checklist shown as a board (Ocarina's Hearts and Skulltulas) starts its first area at 263 px since 2026-12-30 (579 before), 277 with five counters:
`docs/blocks/checklist.md`, "On a phone".

**Where the search looks is part of its box** (Matt, 2026-12-30: "keep the whole thing white, do a small partial divide, then the selection with a
subtle chevron"): a short line, the choice in plain words, a small quiet arrow, in every skin. 44 px to tap. What it does is unchanged.

### Long lists, and pictures shown whole (Build 72, 2026-12-30)

- **An entry's picture is whole** wherever a list or a card shows it (`EntryPiece`): on a pale tile of the Page's color, in exactly the box a piece
  takes, so nothing around it moved. Without a picture it's the solid piece. Of a picture's framing (Workshop, "Adjust framing") only the turn counts there; the
  rest is for what still cuts it to the hexagon: share pictures and map pins.
- **A Characters Block past 60 entries opens as a grid of pictures with letters down its side**: `docs/blocks/characters.md`, "A long cast". Nothing was added above
  the first entry (231 px before; 235 now, room for the first letter's mark). Only Characters for now: it's the one Block shown as a plain list of pieces with names that gets this long. Items has its sections, Classes
  its ladder, and a Checklist's rows are for ticking.

## Tap room (2026-12-31)

On a touch screen every control takes a 44 px touch, and none looks bigger for it: `.tap` (globals.css) gives a small button the room around
it, and `e2e/tap-room.spec.ts` measures every control on a game's home, its Pages, an open card, the forums and the Workshop. It also fails when
one control's room lies over the one beside it, which would be worse than a small button. A row that scrolls sideways cuts a room off, so its
chips need 8 px above and below (`py-2` with `-my-1`).

Small on purpose:
- **Names, and words in a line of text** (a builder's name, "Show them", a game word): a room would cover the line above.
- **A card's tags and the chips in a sheet's cells**: rows of them sit 6 px apart, so rooms would overlap.
- **Dropdowns** (32 to 36 px): the phone's own control can't hold a room, and a taller one would show.
- **The pinned row of Blocks**: 40 px, the whole height of the row.
- **The Workshop's view switch**: 44 px tall but 28 wide. Spaced out, it cut the Page's name to "Every…". Words instead of icons would settle it.
- **The bell**: 44 px tall, 36 wide, with the hammer and your picture on either side. **The inbox page's Keep and Clear** (32 px, 2 px apart) and **a video's Report and Pin** aren't done yet.
- **Map pins and the letter rail.**

## With a keyboard (2026-12-31)

- **"Skip to content"** (`SkipLink.tsx`, once, in the root layout) is the first thing Tab reaches on every page and is seen only then. It
  goes past the header and the Pages to the page's `<main>`, so every page has one. Next keeps hidden screens in the page, each with
  its own `<main>`: the link takes the one on show.
- **A sheet holds the keyboard while it's open.** `Overlay` does it for every sheet (`FocusHold.tsx`, `src/lib/focus.ts`): focus moves in (to the
  sheet itself, unless it has a better place), Tab goes round inside it and a video playing in it, Escape closes the one on top and nothing under
  it, and focus goes back to what opened it. So a sheet needs no Escape of its own; one whose Escape does more (an entry's card, in ghost view)
  says `escape={false}` and listens itself.
  - What covers the page without an `Overlay` puts a `FocusHold` in itself: the Workshop's editor and its chat on a phone, a map full screen, the share
    menu on a phone.
  - Opened by touch or a mouse, no ring shows until a key is pressed. Closed by touch, focus doesn't go back into a text box, which would bring the
    keyboard up.
  - A small menu (`Popover.tsx`) isn't a sheet: it opens over one, and Tab past its end closes it.
- **Less motion**: whoever asked their device for it gets no glides. A scroll in code says `behavior: glide()` (`src/lib/motion.ts`), never 'smooth'.

## Later

- **Each route-filtered list** starts with "Theodora · 8 more on other routes" (one tap to show them, greyed with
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

## Hold to mark (Build 73, 2026-12-30)

What can be held is cut like a gem; a hold opens one small menu (My play's rows, and on a card its own rows under them). It replaced the pills at the foot of a
card and the party's marks. Spec: `docs/blocks/my-play.md`.
