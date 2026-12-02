# Block: Checklist

**Status:** Live, first version; Set up added 2026-11-21; the board for long collections built 2026-12-01 ·
**Chat:** none yet (started from the Builder-readiness chat) · **Code:** `Checklist` in
`src/components/app/Blocks.tsx`, `src/components/app/ListFields.tsx`, `CHECKLIST_FIELDS` / `rowFields` /
`groupField` in `src/lib/fields.ts`, `src/lib/deadline.ts`; the board: `src/components/app/CollectBoard.tsx` and
`src/lib/collect.ts` (tested) · **Mockup:** the "Collect Block: board mockup" canvas
(https://claude.ai/artifact/YREKMASh8Mm9iN3R5FsMjn)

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
- Ticked ones go to "Done". Tapping a row opens every field.

## The board (long collections)

From filling Ocarina's Collect Page (2026-12-01): 160 collectibles as one grouped list read as a long, dull wall,
and the remake's own map already says which areas still hide something. What players come for is "which one am I
missing here, and how do I get it?", "what opens up now?" and the pleasure of filling a set. Matt's four feelings
for it: easy to find and add to (it guides you); progress you feel with every tick; victory when something is
complete, and when scrolling past what's done; and one Block that works for any game.

A Checklist becomes a **board** when it's grouped (a tag or place in Set up), nothing has a deadline, and it holds
more than 40 entries (Set up can say always or never). Searching still shows plain rows.

- **Meters at the top**, one per choice of the field it's **counted by** (Kind: "Gold Skulltula 47 / 100"),
  instead of one ring. A choice can have **rewards along the way** (10: Adult's Wallet, 20: Echo Gem...), drawn as
  notches on its bar with the next one spelled out ("3 more: Piece of Heart"), and a **set** ("every 4 make a
  Heart"), shown as "5 × Heart · 1 of 4 to the next". A finished kind's meter turns solid.
- **Next up for you**: of the areas you've started, the one closest to finished (fewest left, then the list's
  order); before you've started any, the first area ("Start with Kokiri Forest"), not the smallest. Its first
  things left and a yellow "Show me".
- **Tiles**, one per group, in its list's order: the name, a small square per entry (solid when ticked, the split
  outline when not) and "3 of 5". A complete area turns solid in the Page color with "Complete", so a late save
  reads as a wall of solid tiles.
- **An area** opens in place: its name and count, a piece per entry (solid or split outline), what's left as the
  usual rows (with their fields, so a player who never ticked can still pick out the one the game says is
  missing), then what's found, solid and plain, never crossed out. "All areas" goes back.
- **Every tick says what it did**: the piece snaps, the area fills, and a bar at the bottom shows the kind's count
  and the next reward or set ("2 more and you get a Piece of Heart"). The last one turns the area's header solid:
  "Zora River complete!", with the closest area next.

Set up (all optional, kept in the Block's fields, so no database change):

| Where | Option | Kept as |
|---|---|---|
| The group field | Show as a board: when over 40 (default), always, never | `board` on the field: `'always'` or `'never'` |
| A tag (one at most) | Count by it at the top: a meter for each choice | `count: true` on the field |
| Each choice of that tag | Rewards along the way (at how many, what you get) | `rewards: [{ at, what }]` on the choice |
| Each choice of that tag | Every N make a ... (4 make a Heart) | `every` and `makes` on the choice |

### Show what I can get (slice 2, 2026-12-01)

The board's second job: "what can I grab right now, as I am?" Under the meters, a row of chips:

- **Filters on a tag** the Builder picks ("Players can filter by it"): a chip per choice, one picked at a time (tap
  again for all). A choice can **count as** others: in Ocarina, "Either age" counts as Child and as Adult, and
  "Adult, at night" as Adult, so picking Adult shows all of them. Only choices that count as nothing else get a chip,
  so a combined tag like Who and when shows just [Child] [Adult]. Entries with no value always show.
- **With what I have**: when a list field's names point at an Items Block (Set up's "Names point at", now on
  Checklists too), the items a player marked "Got it" count as had; the chip keeps only what needs nothing they
  lack. Names that aren't items (a Cucco) don't count against it.
- With any chip on, each tile says "3 now", Next up picks among what you can get, and an area splits into **You can
  get now** and **Not yet**, each with why ("Needs Hookshot", "As a child"). Each device remembers its chips.
- The item side: an item named in "You need" shows "Needed for" on its card (the links field's other side), so the
  Hookshot lists the 20 collectibles it opens up.

Set up adds: on a tag, "Players can filter by it" (`filter: true`); in its list, "Also counts as" per choice
(`also: [names]` on the choice); on a list field, "Names point at" (it becomes a links field with `to`).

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

## Open questions

- Grouped lists that aren't a board have no "Next up". The board's is the area closest to finished; should the
  player's current place win instead (from the map, or a pick)?

## Later

- Counts per place on the World map ("3 Skulltulas left here").
