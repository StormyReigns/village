# Links between Blocks (shared by every Block)

**Status:** Live (2026-11-12): slices 1 to 3, links across Blocks and Pages, places, renames, placement · **Chat:**
`Village · Links between Blocks` · **Mockup:** none yet · **Code:** `src/lib/entry-links.ts` (plain
and tested: what a links field points at, what its other side is called, the other side worked
out, `blockLinks` for links across Pages), `src/data/pages/types.ts` (`FieldDef.to`, `back`,
`both`), `src/components/app/EntryLinks.tsx` (the provider and the linked piece),
`src/components/app/CharacterCard.tsx` (draws both sides), `src/app/g/[game]/workshop/FieldSetup.tsx`
(`LinkSetup`, other-side rows), `CharacterInputs.tsx` (`NotBuilt`), `EntryForm.tsx` (rename fixes) · **Database:** none (a Block's fields are already stored as jsonb, and links are
text lines on entries).

Not a Block of its own: the one way any Block's entries point at entries in another Block, or in
the same one. Written up here with the Blocks because every Block uses it.

## What it's for

Matt (2026-11-12): "I may want to add Locations to items or characters, and characters and items
to the Locations details. How do we make this plug'n'play and repeatable?"

Before this, every link was built on its own: Relationships and Made from could only point inside
their own Block; Items worked out "Used to make" with their own code; Classes worked out "Comes
from" with other code; a character's Location, an item's "Where to get it" and a class's "Who can
take it" were plain text you couldn't tap. Adding Places would have been a fifth one-off.

### The moments (from the intuitive-design steps)

| | Following a link: "where is that?" (primary) | Typing an entry: "it's found in…" | Setting up: "items should name their places" |
|---|---|---|---|
| **Who** | Any player | A contributor writing or fixing an entry | A builder in Set up |
| **Trigger** | A card names a place, a person or an item they care about | Adding an item and its sources | A new Block (Places) arrives, or the game links things in a way Village doesn't yet show |
| **State** | Curious or in a hurry, game paused | Focused, often copying from notes or a wiki | Thoughtful, has time |
| **What they know** | The name on the card | The names, roughly spelled | Which Blocks the game has |
| **Done looks like** | One tap, and they're on that entry's card, even on another Page | Typed it once; both cards show it | One choice, and both Blocks know about it |
| **Time** | A tap | Seconds per line | Under a minute |

Real-world signal (general knowledge, and the World spec's notes): a wiki's foes and items for a
place sit on other pages you have to cross-check; the same fact is typed on two pages and drifts
apart; links lead to "page not found".

What this means for the design:
- **Typed once, shown on both sides.** Nobody types the same fact twice, so it can't drift.
- **One look everywhere.** A link is a small piece in the other Page's color, its name beside it,
  the note in gray, tappable. A worked-out other side looks exactly the same.
- **Plug'n'play.** A builder makes one choice ("links to Places, the other side is called Items
  here") and both Blocks pick it up. No code per pair of Blocks.
- **No dead ends.** A name that matches nothing stays plain text in the app; in the Workshop it
  shows as "not built yet" (the split outline) with a way to add it.

## How it works

### For builders (Set up)

Under every list, links or place field of a Characters, Items, Classes or Checklist Block (not Guides yet), one line:
**Names point at**: "Nothing: a plain list", "This Block", or any other Block in the game with
entries (shown as "Page · Block"). Switching keeps every entry's value, since a list and a links
field are both "Name: note" lines. When it points somewhere, a second line names the **other
side**, as it reads on the cards it names: "On Places cards, called: Items here". Left empty, there's
no other side (except the defaults for Made from, Upgrades to and Leads to). A field pointing at its
own Block can instead show **both ways, under this name** (on by default for Relationships). A place
field (a character's Location) offers "Nothing: just words" or another Block: then its one name, under
the card's name with the pin, opens that entry; it can name an other side too ("People here"). A time
field (Time of arrival) does the same with its clock (2026-12-19), and a Timeline can be the Block it points
at, so a unit's Time of arrival can name a Story chapter. In the entry form, a place or time that points at a
Block is picked from chips of that Block's entries, the ones this Block already names first, filtered as you type.

The Block it points at gets a row for it in its own Set up, among its fields ("Items here · Worked out
from Items' Where to get it. Named in its Set up"), with an on/off switch and up and down arrows, so
its builders choose where it sits on their cards or hide it. Until they move it, it shows after the
card's own fields. The row is kept in that Block's fields as `@from:<block>.<field key>`, which
`fieldsOf` leaves out, so nothing else mistakes it for a field. (A map Collection has no Set up yet,
so Places can't place theirs.)

### For contributors (typing an entry)

The same "Name: note" lines as every links field today ("Nemea Cavern: in a chest", "Iron Ore: 3").
Names are suggested from the Block it points at, and the boxes say "Name" and "A note" rather than
"Which item" or "Who". A name that's in no entry there yet gets the split outline, "Not in Places
yet", and **Add it**, which opens the Workshop in a new tab with that entry started and the name
filled in, so the form being written stays as it is.

**Renames.** Fixing an entry's name shows who links to the old one ("2 entries link to Old Mine:
Fire Gem, Ice Gem") with a ticked box: "Also suggest changing their links to Deep Mine, each as a
small Draft of its own". Drafts are one entry each, so the fixes go along as their own Drafts (up to
10; more is a job for a batch), voted on like any change, notes kept.

### For players (a card)

Linked entries show as small pieces in their Page's color with the note beside them; a tap opens
that entry, on its own Page if need be. A name that matches no entry there (or a spoiler one) shows
as a piece with initials that doesn't open. A list longer than 8 shows the first 8 and "See all 40".
A place link is the name itself, underlined, beside the pin. An other side from the same Block sits right after the
field it comes from ("Used to make" under "Made from"). An other side from another Block sits after
the card's own fields, before the class match and Videos (proposed 2026-11-12). On a map's places
(World), typed links come first in the place's "What's here", above the names found in text.

## Rules

1. **Typed once, shown on both sides.** Type it where the fact is usually written down: items name
   their places, foes name where they are, classes name who can take them. If both sides do type
   it, nobody sees a name twice.
2. **Both ways the same** (Relationships): instead of an other side, a field inside its own Block
   can show both ways under one heading (Alice lists Bob, so Bob's card shows Alice too). The
   mirrored name comes without its note, since "Sister" said from Alice's side is wrong on Bob's.
3. **One or many.** A single link sits under the name with a pin (a character's Location, a foe's
   Where); several are a list of pieces.
4. **Spoilers and routes carry over.** Spoiler entries never show on the other side, nor open from a
   link; an other side follows the player's route. Links typed on a card always show, since its
   writer put them there.
5. **Linked by name, inside the Block it points at.** Two Blocks can share a name (a town and a
   character) without mixing up. A name matches whatever its case. Renaming an entry offers to send
   fixes for the lines that point at it.
6. **Worked-out matches are not links.** "Classes for Ash" and "Who suits it"
   (`src/lib/class-fit.ts`) come from shared numbers, not from anyone typing a link. They stay their
   own feature; later they can use "Who can take it" to leave out classes a unit can't take.

- **Checklists show their other side too** (2026-12-26), where Set up put it, and can count which of those the player hasn't ticked yet
  (docs/blocks/checklist.md, "Count who's left"). Every card draws an other side with the one `AwaySection` (`EntryLinks.tsx`).

- **"(any)"** (2026-12-27): "Tall grass (any)" links to Tall grass, both ways, unless an entry is called that itself. "Table (any)" with no
  entry "Table" stays plain words. Rows, cards and other sides all ask `namedBy` / `rowNamed` (`src/lib/entry-links.ts`).
- **How many, on the name** (2026-12-26): "Lantern ×2" links to Lantern and shows "× 2", as "Lantern: 2" does on an item. Every reader of a
  links field goes through `linkItems` (`src/lib/fields.ts`). Only the × sign counts, so "Mega Man X4" stays whole.

- **Names in a list's notes** (2026-12-27): a plain list written "Name: note" links the entries its note names, as any other text does ("Comes with: Log
  cabin kit" opens the kit), on the card and in an item's opened row, with a kind of source too ("Shop · behind the Windmill"). The name before the colon
  stays bold and plain. A table's cells don't link.
- **A time isn't where a name ends** (2026-12-27): a line splits at its first colon that isn't between digits, so "Opens at 5:00" is one name
  (`colonAt`, `src/lib/fields.ts`; renames use the same rule). Tests: `e2e/list-notes.spec.ts`, `entry-links.test.ts`.

## Tags that connect (2026-12-26)

A tag can show another Block's entries with the same value: a Pokémon's favorite "Spooky stuff", and the items that count as it. In Set up, a
tag's row has **Tapping one also shows**: another Block, by one of its tags (Characters, Items and Classes; there once another Block has a tag).

- **On the card** such a tag has a small arrow. A tap opens those entries right under the tags, each opening on top; again closes it. "Show
  everyone with Spooky stuff", what a tag's tap did before, is one more tap there. A value nothing goes with works as before.
- **One way each**: the other Block's tag is set the same way if it should show these back.
- Values match by name, whatever the case. Spoiler entries and spoiler tags never show, and the player's route is followed, saying what it leaves out.
- **Kept as** `shows: { block, tag }` on the tag (no database change). `blockLinks` works it out on the server (`tagged`), only for values the
  Page's entries have. Code: `TagShows` in `EntryLinks.tsx`. Tests: `entry-links.test.ts`, `e2e/tag-shows.spec.ts`.
- Why under the tags and not a sheet: the card may already be on top of another, and closing an item brings you back to the open list.

**A tag that says its name** (2026-12-27): for a value that doesn't explain itself, a tag's row in Set up has **Say its name too**: the card's
pill, and a plain Items row, say "Needs help from: Burn", not "Burn". Off by default. Kept as `named` on the tag (no database change).
Tests: `setup-draft.test.ts`, `e2e/meals.spec.ts`.

## Goes well with (2026-12-27)

A card can list the entries of its own Block that share the most of a tag: a Pokémon's "Good housemates", by favorites. Nobody types it in.
In Set up, a tag that can have more than one has **Cards list who shares the most of these**, with a name for the list and **Only with the same**
(another tag: the same Ideal habitat). Characters, Items and Classes.

- **On the card**, after its own fields: four, each with what they share ("Electronics, Glass stuff and 2 more"), then "See all". Tapping one opens it.
- **Order**: ones the player has ticked (Recruited, Got it) first, with a check, then the most shared. Sharing one thing counts only while fewer
  than four share more. Spoiler entries never show, and the player's route is followed, saying what it leaves out.
- **Kept as** `pairs: { label, same? }` on the tag (no database change). Worked out on the card: `src/lib/pairs.ts`, drawn by `GoesWith.tsx`.
  Tests: `pairs.test.ts`, `e2e/goes-with.spec.ts`.

**Putting them together** (2026-12-27). In Set up, **Players can tick** a group of up to 2 to 8, the card's own entry included (none: just the list).
Then each row has a tick box, and under the list:
- who's together, and what they all share;
- with the tag's **Tapping one also shows** set, what suits every one of them there ("Items for all 4 · 21"), each with what it counts as. An item can
  suit each for a different reason, so a group with nothing in common still gets an answer. While fewer than eight suit everyone, the next best
  follows, saying whom it suits.
- **Order**: suits the most of them, then counts as more of what they have. The app says what matches, never how much a game's own score goes up.
- In the full list, "See what suits them" sits right under the row just ticked. The group is kept until the site is reloaded, so looking at one
  of them and coming back doesn't lose it.
- **Taps** from the card: one per housemate, then one to open an item (5 for a full house of 4 with the one you're on).
- **Kept as** `most` in `pairs`. Code: `suitsGroup` and `allShare` in `src/lib/pairs.ts`, `Together` in `GoesWith.tsx`.

## A second Items Block made from the first (2026-12-27)

Dishes made from items need nothing special: a Dishes Block (Items) whose "Made from" points at the Items Block, with "Cooked into" as its other
side, and a second links field inside its own Block ("Uses a dish", other side "Goes into"). An ingredient's card then shows "Used to make" from
its own Block and "Cooked into" from the other, amounts and all ("× 2"). A name that isn't an entry ("Any ingredient") stays words. Tests: `e2e/meals.spec.ts`.

## Today's links, on the one pattern

| Field | Block | Points at | Other side |
|---|---|---|---|
| Relationships | Characters | itself | both ways, under its own name |
| Made from | Items | itself | Used to make |
| Upgrades to | Items | itself | Upgrades from |
| Leads to | Classes | itself | Comes from (plus the path worked out from skill ranks, `src/lib/classes.ts`) |
| Where to get it | Items | a plain list until a builder points it at Places | Items here |
| Where | Foes | Places (World spec) | Foes here |
| Location | Characters | just words until a builder points it at Places (one link with a pin) | People here |
| Who can take it | Classes | short text; a builder can add a links field pointing at Characters | Classes |

Blocks set up before this keep working: a links field with no `to` points at its own Block, and
the other sides above have defaults by key, so Made from still shows Used to make without anyone
touching Set up. Fortune's Weave's "Where to get it" holds sentences ("Valhalla Mine hunting
grounds."), not place names, so pointing it at Places only pays once its lines are written as
names ("Valhalla Mine: hunting grounds").

## Slices

1. **One way to link** (2026-11-12, 219b0ca): `FieldDef.to` and `FieldDef.back`; one helper that
   works out every other side (`otherSides` in `src/lib/entry-links.ts`); the card draws both sides
   the same way. Items' Used to make and Upgrades from, and Classes' Comes from, moved onto it. No
   visible change.
2. **Across Blocks** (2026-11-12): in Set up, a list or links field picks the Block it points at and
   names its other side; the Block it points at lists it. `blockLinks` works out on the server what
   each Page's cards need (the entries their links point at, and other sides from elsewhere, with
   each entry's address, picture and Page color), handed down by `LinksProvider`. The entry form
   suggests names from the Block a field points at. Relationships both ways. A map's places get
   typed links in "What's here".
3. **Polish** (2026-11-12): a place field can point at a Block (one link with a pin); "not built
   yet" outlines and Add it in the entry form; renames offer link fixes as their own Drafts; lists
   past 8 get "See all"; other sides get rows in the Set up of the Block they show on, to move or
   hide.

**Later:** other sides on Collections other than maps (Foes, until World makes them a fields Block);
Places' own Set up rows once Places is a fields Block; Guides' "Names point at".

## Decisions

- 2026-11-12: One field kind, Links, points at any Block (or its own), with an optional name for
  the other side. Why: every link so far was one-off code, and Places would have added more.
- 2026-11-12: Links stay "Name: note" text lines, matched by name inside the Block they point at.
  Why: they're typed, pasted from spreadsheets and edited as Drafts like everything else; no new
  tables, no database change.
- 2026-11-12: The stat match between units and classes stays separate. Why: it's worked out from
  numbers, not typed, and only makes sense for some games.
- 2026-11-12: An other side from another Block shows after the card's own fields, before the class
  match and Videos. Why: proposed to Matt, who went ahead with slice 2 on it; the card's own facts
  come first.
- 2026-11-12: An other side is placed by a row in the fields of the Block it shows on, keyed
  `@from:`, which `fieldsOf` leaves out. Why: builders place it like any field, and no new column
  (no database change); filtering in one place keeps the entry form, samples and spreadsheets from
  seeing it.
- 2026-11-12: A rename sends link fixes as separate Drafts, not one. Why: a Draft is one entry; each
  fix is voted on and can be rolled back on its own.
- 2026-11-12: Add it opens a new tab. Why: the Workshop has one form at a time, and switching would
  risk the one being written.
- 2026-11-12: A mirrored Relationships name drops its note. Why: notes describe the link from the
  writer's side.

## Open questions

- Whether a link can point at a Block in another game (a series' shared characters). Not for now.
