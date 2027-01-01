# Block: Checklist

**Status:** Live, first version; Set up added 2026-11-21; the board for long collections built 2026-12-01 ·
**Chat:** none yet (started from the Builder-readiness chat) · **Code:** `Checklist` in
`src/components/app/Blocks.tsx`, `src/components/app/ListFields.tsx`, `CHECKLIST_FIELDS` / `rowFields` /
`groupField` in `src/lib/fields.ts`, `src/lib/deadline.ts`; the board: `src/components/app/CollectBoard.tsx` and
`src/lib/collect.ts` (tested) · **Mockup:** the "Collect Block: board mockup" canvas
(https://claude.ai/artifact/YREKMASh8Mm9iN3R5FsMjn) · the recipe look (Build 83, 2026-12-31): `src/components/app/Recipes.tsx`, `src/lib/recipes.ts` (tested)

## What it's for

Things to tick off: Last chances (things you can miss forever, each with a deadline) and Collectibles (Gold
Skulltulas, Pieces of Heart). The player picks it up mid-game, a little anxious, about to leave a place or end
a chapter: "did I miss anything here?" Done is seeing what's left here, ticking it, and going back to playing,
in under 30 seconds.

## What a player sees

- A ring with how many are done, then one row per thing: a tick box (a piece: split outline until ticked,
  then solid with the snap), the name, the deadline with an hourglass, and up to two fields from Set up as
  small chips (a place with a pin, a time with a clock, a tag as a pill, anything else "Name: value").
- With deadlines: in deadline order, the first one marked "Next up" (`src/lib/deadline.ts`). Choose-one last
  chances list each option and who in your party it helps.
- With no deadlines and a group field set: grouped by it, in the field's own order of choices, each group
  saying "1 of 3 left".
- Ticked ones go to "Done". Tapping a row, anywhere but its tick box or a link in it, opens every field; an arrow at its right says so (2026-12-27: only the name did, and nothing showed it).

With every route showing, the ones whose deadline differs by route are one line at the list's end, "9 more once you pick your Flame Lord", with
the picker in it (Build 63b, 2026-12-30). Picking there is the same as the filter at the top. The ring still counts them.

## Recipes (Build 83, 2026-12-31)

For entries that each need some things and give something: a habitat, a dish, a craft, a build. From Matt on Pokopia's Habitats: "I want to
quickly find the name/num of the habitat I'm looking for and then immediately see an image example and/or list of items required ... Right now I
have a bunch of numbers, dots and lists, multiple clicks to get what I need." He picked 1B, 2A and 3A of the pictures.

- **A grid of tiles**, two across on a phone. Each says it all without opening: the picture with the number on its corner (the entry's piece when
  it has no picture), the name, what it needs (up to 4, then "+2 more") and what it gives (up to 3). How to make it is on the card only.
- **Each small piece is the real entry**: a tap opens its card, a hold offers what holding that entry on its own Page does: "I have it", "In my party", "Use with…" (docs/blocks/my-play.md). A thing that isn't an entry is plain words.
- **"You have 3 of 4"** shows once something it needs is marked; with nothing marked, nothing is said. A mark says "I have it", never how many. So
  when every kind is marked it's "You have it all" only if no amount is asked for, else "You have some of each". It goes once the recipe is ticked.
- **The tick** is on the picture's corner (28 px drawn, 44 px to tap) and on the card, in the Block's own word ("Built"; "Made" unless Set up says).
- **Groups** are chips under the header that jump, and a line that stays as you scroll ("No. 1 to 49 · 2 built"). No folding.
- **By number**, inside each group or down the whole list.
- **The search** finds "12", "#12" and "No. 12" first, and each find says what it needs and gives. A whole-game search from another Page shows
  the name only: what it reads there has no fields.
- **The card**: picture as wide as the card, number, name and tick; then what it needs, how, what it gives, and the rest. An empty part says "Add it".
- **Routes**: what it gives on other routes is counted ("+2 on other routes"), never left out unsaid.

| "What does #12 need?" on 275 habitats | Before | Now |
|---|---|---|
| By scrolling | 1 tap to open its group, then find the row | 0 |
| By search | 2 taps (the search, the find) | 1 (the search: the find says it) |
| The picture | none | 0 small, 1 large |
| How to build it | none | 1 |
| Number 151 | open group 4, then find it | 1 chip |

**What went, on this look only**: the counters, dots, folding groups, "Next up", the totals line, field labels on rows, and both filters
("With what I have", "Brings someone new") with their chips and "You haven't marked anything yet". Hearts, Skulltulas and every other board keep theirs.

### Setting it up

At the top of a Checklist's Set up, **Each entry looks like**: "A line to tick" or "A recipe". Picking a recipe fills in which field is the number, the picture, what it
needs, how to make it and what it gives (it can be an other side, like Who comes); each can be changed, or made new. The board, row, filter and
starting-over settings aren't offered then. No entry and no tick changes, either way. An existing list changes over in 4 taps: Builder tools, Set up, A recipe, Save setup.

| Kept as (in the Block's `fields`) | On |
|---|---|
| `recipes: true` | the description field |
| `part: 'number' \| 'picture' \| 'needs' \| 'how' \| 'gives'` | the field that is that part |
| `ticked: 'built'` | the description field (else the group field's) |

**Add Block** offers "Recipes" to moderators: a Checklist with these fields already made. A suggested new Block carries no fields
(`ship_structure`), so for anyone else it says to send a Checklist and pick "A recipe" in its Set up. Offering it to everyone needs that function to save `fields`: a database change, not written.

**Long lists**: a tile off the screen isn't laid out or painted (`.recipe-tile`), pictures load as they come near, one tick redraws one tile, and all the
pieces share one listener. Measured with 275 tiles without pictures on the slowed phone (`scripts/perf-items-scroll.mjs`, 2026-12-31): about 8 dropped frames a second, as on the Items Page, no task over 76 ms (Items 117), nothing shifts.

## The board (long collections)

From filling Ocarina's Collect Page (2026-12-01): 160 collectibles as one grouped list read as a long, dull wall,
and the remake's own map already says which areas still hide something. What players come for is "which one am I
missing here, and how do I get it?", "what opens up now?" and the pleasure of filling a set. Matt's four feelings
for it: easy to find and add to (it guides you); progress you feel with every tick; victory when something is
complete, and when scrolling past what's done; and one Block that works for any game.

A Checklist becomes a **board** when it's grouped (a tag or place in Set up), nothing has a deadline, and it holds
more than 40 entries (Set up can say always or never). Searching still shows plain rows.

Redone 2026-12-02 (Matt: the first board's meters "look really bad", it was clumsy to get around, and it took a
minute to see how to raise a meter). Built from the "Redo" prototype on the mockup canvas. The rule: the counters
are the way in, and you tick right on the board.

- **Counters**, one row like the game's own pause screen: one per choice of the field it's **counted by**, each a
  piece with the choice's symbol (Set up picks it; else initials), its count and its name ("13 / 100 Gold
  Skulltula"). **Tap a counter** and the board shows only that kind: the areas that have it, and how many are left
  in each. Tap again for everything. With more than five kinds, the row scrolls sideways.
- **The picked kind's track**: its **rewards along the way** as stops (a solid piece once reached, the split
  outline before, the reward named under each), filling toward the next ("7 more and you get an Echo Gem"); or
  its **set** as slots filling in parts ("every 4 make a Heart": hearts filling a quarter at a time); or, for a
  small total (12 or fewer), one piece per thing. With no counter picked, one line instead: "78 of 160 found ·
  4 of 30 areas done. Tap a counter to see where the rest are."
- **Next up**: one line with an "Open" button that opens that area's drawer and scrolls to it. Of the areas you've
  started, the one closest to finished; before you've started any, the first in the list ("Start here").
- **An opened entry goes by the list** (2026-12-26): in a grouped, numbered list, its "3 of 275" and arrows go group by group, then by number,
  on the Page and when opened from another card (`listOrder`, `src/lib/collect.ts`).
- **Inside a group, by number** (2026-12-26): a grouped list with a number on its rows (Set up) lists each group by it, smallest first, any
  without one last. Otherwise the order entries were published in, which for a pasted sheet is shuffled. (`orderField`, `byNumber`)
- **Areas** as one list of rows (not tiles): the name, a small dot per entry (filled when found, an outline when
  not) and "3 left". A finished area's row turns solid in the Page color ("Complete", or "All found" for the
  picked kind), so scrolling past what's done reads as a shelf of solid rows.
- **An area opens as a drawer under its row**, so the list never jumps: what's left as the usual rows (tick box,
  name, fields; tap the name for every field), then what's found, solid and plain, never crossed out.
- **Every tick says what it did**: the piece snaps, its counter bumps, and a bar at the bottom shows the kind's
  count and the next reward or set. The last one in an area turns its row solid, and the bar says "Zora River
  complete!".

**On a phone** (2026-12-30) the top is for the first area, in the top third of the screen: the counters are one slim row (the plain symbol beside
the count, the name under it), then one row that swipes holds Next up and the filters. The total ("78 of 160 found") and "Sign in to keep your
ticks" are under the list; the total stays on top when there are no counters. A computer keeps the layout above.

Set up (all optional, kept in the Block's fields, so no database change):

| Where | Option | Kept as |
|---|---|---|
| The group field | Show as a board: when over 40 (default), always, never | `board` on the field: `'always'` or `'never'` |
| A tag (one at most) | Count by it at the top: a meter for each choice | `count: true` on the field |
| Each choice of that tag | Rewards along the way (at how many, what you get) | `rewards: [{ at, what }]` on the choice |
| Each choice of that tag | Every N make a ... (4 make a Heart) | `every` and `makes` on the choice |
| Each choice of that tag | Symbol on its counter (from the Block symbols, now with Heart, HeartPlus and Ghost) | `symbol` on the choice |

### Show what I can get (slice 2, 2026-12-01)

The board's second job: "what can I grab right now, as I am?" Under the counters:

- **Filters on a tag** the Builder picks ("Players can filter by it"): a switch named after the tag, "Who and when:
  Any | Child | Adult" (since the redo; it was a loose row of chips). The counted tag gets none: its counters pick it. A choice can **count as** others: in Ocarina, "Either age" counts as Child and as Adult, and
  "Adult, at night" as Adult, so picking Adult shows all of them. Only choices that count as nothing else get a chip,
  so a combined tag like Who and when shows just [Child] [Adult]. Entries with no value always show.
- **With what I have**: when a list field's names point at an Items Block (Set up's "Names point at", now on
  Checklists too), the items a player marked "Got it" count as had; the chip keeps only what needs nothing they
  lack. Names that aren't items (a Cucco) don't count against it. A how-many on the name is read too ("Lantern ×2", 2026-12-26).
- With any chip on, each tile says "3 now", Next up picks among what you can get, and an area splits into **You can
  get now** and **Not yet**, each with why ("Needs Hookshot", "As a child").
- **While one is on** (Build 47, 2026-12-25) a chip at the top names it and clears it ("Who and when: Child ×"). They last while you're on
  the Page (not between visits, since 2026-12-12), and hold in a search too: what they leave out is said, with Show all
  ("Also 16 as Adult: …", "Also 3 that need something you don't have: …"). Found ones always show. Code: `collectFilters.ts`.
- The item side: an item named in "You need" shows "Needed for" on its card (the links field's other side), so the
  Hookshot lists the 20 collectibles it opens up.

Set up adds: on a tag, "Players can filter by it" (`filter: true`); in its list, "Also counts as" per choice
(`also: [names]` on the choice); on a list field, "Names point at" (it becomes a links field with `to`).

### Count who's left (2026-12-26)

Asked for by Pokopia's Habitats: "which one should I build next?" It works wherever another Block's entries link to a Checklist's
(a links field there with `to` this Block, docs/blocks/entry-links.md) and can be ticked: Recruited, Got it, or a Checklist's own ticks.

- **What links here** shows on the opened entry, under its Set up name ("Who comes"), each a piece that opens its own card. The ones the
  player has already carry a small check.
- **Each row counts them**: "1 of 2 to meet", then "None left to meet". Until the player has ticked any of them it only says how many there
  are ("Who comes: 2"). Entries on other routes, and spoilers, aren't counted.
- **A filter** keeps what still has some left ("Brings someone new"). It's one more kept filter: a chip clears it, and a search says what
  it leaves out. An area's row then says "3 match".
- **The board's word for a tick** is "found" unless Set up gives another ("38 of 275 built").

Set up, all in the Block's fields (no database change):

| Where | Option | Kept as |
|---|---|---|
| The other side's row | Count on each row how many the player hasn't ticked, and in which words | `left: 'to meet'` on the `@from:` row |
| The same row | What the filter is called (else "Still some to meet") | `leftChip` |
| The group field | What the board calls a ticked thing | `ticked: 'built'` |

Code: `leftLink`, `leftFor`, `leftText` and `tickWord` in `collect.ts`, `tickPrefix` in `entry-links.ts`. Tests: `collect.test.ts`,
`e2e/links-here.spec.ts`.

## A list that starts over (2026-12-27)

For things a game gives out again every day or week: daily quests, a weekly boss, a shop's new stock. Asked for by Pokopia ("what do I do each
day?", `docs/drafts/pokopia-daily.md`); any game can use it.

- **Every box is empty again at the set time**, by itself: while the page is open, and when the player comes back to it. No streaks, and
  nothing says a day was missed.
- **The top says** "5 still to do today" and "Starts over at 5:00 AM" (weekly: "Starts over Friday at 5:00 AM"), always on the player's own clock.
- **Start over now**, with Undo, shows once something is ticked: for players who move their console's clock forward.
- **The game's home** has a line for it under "Coming up" once the player has ticked something on it, ever: "Today · 3 of 8 done · Starts over
  at 5:00 AM". One tap to the list, then one per thing.
- It has no deadlines, no "Next up" and is never a board; it can be grouped. The Planner's run leaves it out, and what links to its entries
  isn't counted ("who's left").

**Set up**, at the top: "Starts over never / every day / every week", the hour, the weekday, and whose clock: the player's (games that go by
the console's clock) or UTC for everyone at once (online games). A list with a deadline on it can't start over. Kept on the deadline field as
`over: { every: 'day' | 'week', at: 0–23, day?: 0–6, utc?: true }`, so no database change.

**Ticks** carry their day in the mark (`today.get-your-stamp@2026-12-27`), on the device and in the account. Older days' marks are deleted once
today has a tick; the day before stays, for another device that is still on it. Code: `src/lib/starts-over.ts`, `usePeriod.ts`. Tests:
`starts-over.test.ts`, `e2e/starts-over.spec.ts`.

## The home's "Last chance"

"Coming up" on a game's home names the first unticked thing that can really be missed: it has a deadline on the player's route, in any words, and
not one that comes back every week (`canMiss`, `src/lib/deadline.ts`). Until 2026-12-27 it took the first unticked entry of any Checklist, so
Pokopia said "Last chance · Sandy digging spot".

## Fields

Nothing is set up by default, and then it's exactly as before. Set up offers (`CHECKLIST_FIELDS`):

| Field | Key | Kind | On by default | Where it shows |
|-------|-----|------|---------------|----------------|
| Deadline | `Before` | when | yes | the hourglass on the row; sorting and "Next up" |
| Where | `Where` | place | no (on the row once switched on) | a chip; can group the list |
| How to get it | `How to get it` | long text | no | when tapped |
| Reward | `Reward` | list | no | when tapped, or a chip |
| Description | the entry's description | long text | yes | when tapped |

Builders add their own: short text, number, tag, place, when, list, long text, yes or no. The deadline keeps
the key every Last chance already uses, so renaming it keeps its sorting.

## Builders

Set up opens on the Workbench with a sample ("Silver token") as a row, plus what tapping it shows. The rows
button on a field puts it on each row (two at most). A place or tag field has "Group the list by … when
nothing on it has a deadline" (one at most). Moderators save; anyone else signed in sends it as a setup Draft
(docs/workshop.md). Once set up, adding or fixing an entry asks for each field by name.

## Decisions

- 2026-11-21: Set up added, from Matt's Ocarina early-Builder review. Two fields on the row, the rest on tap;
  a list with no deadlines groups by a place or tag; starters Deadline, Where, How to get it, Reward (Matt
  picked all four suggestions). Why: Collectibles have no deadlines, only places, and "the ones in this
  dungeon" is the question. Rows stay quick to scan.
- 2026-12-01: the board for long collections (Matt: "a very long, kinda dull list"; his four feelings above). Tiles
  per group, meters per kind with rewards and sets, Next up, an area view, and a progress bar after each tick. It
  works for any game: the Builder names what to group by, what to count and what each kind rewards. Filters and
  links to Items come next. Mockup: the canvas named at the top.
- 2026-12-02: the board redone from a clickable prototype (Matt: the meters looked bad, it was clumsy to navigate,
  and it wasn't clear how to raise a meter). Counters you tap replace the stack of bars; each kind's rewards or set
  show on a track only when picked; areas are rows that open as drawers you tick inside; one switch per filter tag
  replaces the chips. Counters get a symbol per choice in Set up.

- 2026-12-26: who's left, what links here, and the board's own word for a tick (Matt approved `docs/drafts/pokopia-habitats.md`). Why: a
  Checklist entry another Block points at showed nothing of it, and "what brings me something new?" needs both Blocks at once.

- 2026-12-27: a list can start over by itself (Matt: "Build both"), and only things with a deadline are a last chance.

- 2026-12-31: a recipe look for things that need some things and give something (Matt: 1B, 2A, 3A). It's a choice in Set up, not a new Block, so a list can
  change over with its entries and ticks. The two filters weren't understood ("I imagine nobody will use it"), so a tile says what you have instead.

## Open questions

- Grouped lists that aren't a board have no "Next up". The board's is the area closest to finished; should the
  player's current place win instead (from the map, or a pick)?

## Later

- "Not for me" on a row of a list that starts over, for players who aren't that far yet.
- Counts per place on the World map ("3 Skulltulas left here").
