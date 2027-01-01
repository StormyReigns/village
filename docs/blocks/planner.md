# Block 9: Planner

**Status:** Slices 1, 2 and 2b live; slice 3 built (2026-11-14): Set up, and sharing once its SQL is run · **Chat:** `Village · Block: Planner` ·
**Mockup:** in the chat (2026-11-14) · **Code:** `src/lib/planner.ts` (setup, the party, the next-step
line, the roster for the Party Page; tested in `planner.test.ts`), `src/components/planner/` (`Planner.tsx`
the Block and its unit picker, `PartyCards.tsx` the members' cards, table and what's outside the party, `PlacePicker.tsx` and `ClassSteps.tsx` what an
empty place and a class open, `sources.ts` the
Classes ladder as the Planner reads it, `usePlan.ts` saving on the device and to the account), the Blocks it
picks from handed down by the Page route (`plannerRosters`) through `PageView` ·
**Database:** `supabase/migrations/20261115000000_planner.sql` (passed hub review 2026-11-14), then
`seed-app.sql` (adds Fortune's Weave · Party); slice 2: `20261116000000_planner_builds.sql` (passed hub review 2026-11-14; a step's tier must be one of its
class's own tags, so plans hold no player text, ready for sharing later)

A player's own plan for their run: who's in their party, what each of them will become, and what
each one carries. Built from the game's other Blocks (Characters, Classes, Items), so every piece
in a plan is a real entry and opens its card. Fortune's Weave first.

## What it's for

Matt (2026-11-14): players plan parties, character builds and similar setups from the game's
Blocks, and save their own setup: who's in the party, when a character changes class and into
what, and which weapons, items or abilities each one gets. Builders set the rules per game (party
size, what can be equipped where, which Blocks feed it). At its largest, a player sees their party
as a simple list of pieces, each showing where to find or unlock that character, or the player's
plan for them; tapping one opens the character's profile with the player's own gear on it.

Today players do this in a notes app, a spreadsheet or their head, then forget it between
sessions: "who was I going to make a Sniper?", "did I already recruit Goliath?". Village already
knows every unit's recruit steps, every class's exam and every weapon's source, so a plan here can
tell the player their next step instead of just remembering a list.

### The moments (from the intuitive-design steps)

Real-world signal (general knowledge of how tactics-RPG players plan, not a fresh study): players
post "rate my team" and "help me pick my final party" threads, keep build notes in spreadsheets,
and ask "best class for X" when a unit reaches a promotion level. Common trouble: plans live
somewhere else from the facts (recruit steps, exam ranks), missable recruits are missed, and the
plan goes stale mid-run.

| | "What's next for my team?" (primary) | Setting up the run | "What should she become and carry?" | "Rate my team" |
|---|---|---|---|---|
| **Who** | A player mid-run | A player early in a run, or before a new route or Part II | Same player | An engaged player |
| **Trigger** | Starting a play session; back in town (Hightown, the exam hall, a shop) | New recruits are showing up; a new route starts; Part II lets 15 deploy | A unit hit the level for the next tier; a new weapon dropped | Their party feels settled; a Discord or Reddit thread asks |
| **State** | Wants to get on with playing; a glance | Planning, relaxed, game paused | Weighing it up | Proud, wants a reaction |
| **What they know** | Their party, roughly | The names of units they like | The unit, roughly what she's good at | Where they'll post it |
| **Surroundings** | Phone by the TV, controller down | Phone on the sofa, or a computer | Phone by the TV | Phone or computer |
| **Done looks like** | Knows the next thing to do for each unit (recruit, buy, promote) and goes back to the game | Their party is picked and saved | One class step and the gear decided | A good-looking link posted |
| **Time** | 10 to 20 seconds | 2 to 5 minutes | Under a minute | Under 30 seconds |

What this means for the design:
- **The party list is the front door, and each piece says its next step.** One line under each
  name, the first thing still to do, in the order a player meets them: recruit them (where and
  how, for the player's route), then get their gear (where to get it), then their next class
  (exam and level). With nothing left to do, it shows the plan ("Swordmaster · Killing Edge").
- **It reads the ticks the app already has.** "Recruited" on Units and "Got it" on Items are
  already saved per player (`player_marks`). The line moves on by itself as they tick, so the
  plan stays current without being edited.
- **Planned is an outline, done is solid** (the brand's rule). A planned class or weapon is the
  split outline until it's reached or got, then snaps solid.
- **Picking a class or a weapon is one tap from a short list**, led by what Village already
  suggests ("Classes for Ninae", her strengths), with the full ladder or shelf one tap further.
- **One plan per route** on games with routes, since recruits differ by route.

## Cards (Build 78b, 2026-12-31): the Planner drawn from what you put together

Matt's picks of the pictures: 1B, 2A, 3B, 5A. What a player does, sees and ticks today; the sections after this one are how it began.

- **A card for each member**: who they are, the one next thing to do, their class, their gear, and "Also with" for what has no place of its own. Two cards a row on
  a tablet, three on a wide screen.
- **The next thing** is in the order a player meets it: recruit, the first planned item not got, the first class not reached. It's ticked right there, with the same ticks
  as everywhere. With nothing left but tiers to go it says "Next class: pick one"; with nothing planned, "Pick a class or gear".
- **What's next of everything is said once.** A last chance is the box at the top. When it's a member's own step, their line turns yellow and there's no box
  (in the table, their row).
- **An empty place is a pale cut gem.** A tap opens the sheet "Use with…" opens (`PickSheet.tsx`), with only what fits: classes of that tier, the ones that suit them first;
  items, the ones you have first. It closes once the place is full. Taps: 2.
- **The class on a card** is the one they're heading for. A tap opens all their steps, each with a tick for reached and a way to change it. Changing one changes this
  route only: a class put with them for every run stays on the other routes, and is listed under "Also with" here. Taking something apart is different: it goes from every run it was made for, with Undo from a hold. **Any other gem** opens its own
  card; **held**, it's My play, as on its own Page. A full slot is changed that way: hold, "Use with…", the member.
- **Put together anywhere, seen here.** An item or a class put with a member from its own Page takes its place on the card while there's one free
  (`fillBuild` in `src/lib/plan-cards.ts`); with none free it's under "Also with". What's picked here shows on the entries' own Pages too, classes included.
- **Table**: the same party in gems only, so gaps show. One tap there, one back. A gem's name is a hover away with a mouse; a hold has it on top of its menu, a tap on its card. A view setting: cards again on the next visit, a chip while it's on.
- **Under the party, folded**: "Not in your party" (units you put something with) and "Pairs" (an item with a class). Each with its count. Not drawn when there are none.
- **Planned but not there yet is the split outline**, there is solid. The pictures had solid gems; the brand's rule won.

**Taken away**: "Your plan for…" on a unit's card, with its own pickers and its "Reached?" and "Got it?" buttons; the "Next up" box when it's about a member; recruits, classes
and gear in "Your run", which keeps the last chances ("for Goliath"); "To recruit" tags, the "→ Shido" lines, the count of weapons and "Tap a unit for…" on the old tiles; "still to
recruit" in the header; Compare's own button (it's in "…").

**Where it is now**

| What a player used to look for | Now |
|---|---|
| A unit's planned classes, and how to reach each | The class on their card: a tap opens every tier with its exam and what it needs |
| "Reached?" | The tick on their line for the next class, or any tier's tick in their steps |
| Planned gear, and where to get it | The gems on their card; their line says where the next one is, each item's own card says it too |
| "Got it?" | The tick on their line, or hold the item: "I have it" |
| Who's still to recruit, and how | Outlined icon, and their line; the unit's own card has the whole of it |
| What to do next of everything | The yellow line, or the box for a last chance |
| What recruits, classes and gear are left, in one list | One line a card, and the table for gaps. There's no list of every step any more: only each member's next one |

**A shared party** shows each member's classes and gear, with what filled a place on their card. It doesn't show "Also with", units outside the party, or pairs. Saved and shared parties
from before open as they were. To show links that have no place too, sharing would have to save them beside the plan: a new column or a wider `party_plans` check and `share_party_plan`, so SQL.
A party shared before something was put with a member elsewhere shows it once it's shared again.

**Set up**: one list, **"What players plan with"**, with a tick for each Characters, Classes and Items Block (`src/lib/plan-setup.ts`). Party size and "How to get a unit" open under the
characters; under items, its slots: a name, how many fit, and which kinds. It replaces "Party comes from", "Class steps" and each slot's "draws from".
- One Characters and one Classes Block at a time: ticking another takes the first one's place. Unticked by mistake, ticking it again brings everything under it back.
- Ticking an Items Block gives it one slot with its name. **Every ticked Items Block has a slot** (the picture had one without): the database keeps slots only, and a change there
  would be SQL. A slot's key never changes, so renaming keeps everyone's plans.
- **A Block unticked, saved, and ticked again later** gets a slot with a new key. Players' gear finds its place in it by what it is (`tidyPlan`), as far as it fits. Meanwhile it isn't
  shown, and stays on the device through any edit (`keepSpare`), class steps too. The account can't hold it without SQL: a player who changes their party in between has it back only on
  a device that had it.
- What a setup names that the game no longer has is listed, to be taken out.

**Tested**: `plan-cards.test.ts`, `plan-setup.test.ts`, `e2e/planner.spec.ts`, `e2e/my-play.spec.ts`.

## What a player sees

*As it began (2026-11-14). Where it differs, "Cards" above is how it is.*

### The party (the Block's default)

- A header line: "Your party · 6 of 15" (the builders' party size), and the route switcher's
  route ("Theodora's run").
- **The party as rows**, one per member, in the player's order: the piece (the unit's picture,
  group symbol or initials), the name in bold, and the next-step line in the Page color's ink.
  A not-yet-recruited member's piece is the split outline (not built yet); recruited is solid.
- **Add to party**: an outline row at the end ("Add a unit"), opening a picker of the roster (the
  Units Block), searchable, grouped by its first tag (Group), with units only on other routes left
  out. While picking, the picker is all there is: the party isn't drawn above it, where each pick made it taller and moved every face out from under the finger
  (2026-12-31). One line always says "3 of 15 picked · tap to add or take out"; a full party "· full, tap one to take out". Done goes back to the cards.
- Reorder by dragging or by the row's menu (Move up, Move down, Remove), never drag only.
- Empty: "Plan your party" with one line on what it does and a yellow "Pick your first unit".
- Saved as you go: on this device for everyone, and in the account when signed in. Each account's parties are apart on a shared device, and so are signed-out ones (`my-play.md`, "Two accounts, one device").

### A member's plan

Tapping a row opens that unit's profile (the Characters card) with **"Your plan for Ninae"** at
the top, then the usual card below:
- **Class steps**: one slot per band of the Classes ladder (Beginner, Specialty, Advanced...), as
  pieces in a row, each with its exam under it ("Swords B"). An empty slot is an outline with
  "Pick". Picking opens the band's classes with "Classes for Ninae" first. A step can carry a short
  note ("at Lv 20"). A step turns solid when the player marks it done.
- **Gear**: the slots the builders set ("Weapon", "Item"...), each a piece; picking opens that
  slot's shelf (an Items Block, maybe one Type only). A gear piece turns solid when its item is
  "Got it", and its line says where to get it until then.
- **A note** for anything else (one short text).
- Each planned piece opens its own card (on the Classes or Items Page).

### On other Blocks (slice 2 or later)

A unit in your party wears a small mark on Units, and an item you've planned says "With Ninae" on its card, so the plan follows
the player around the app. From 2026-12-30 (Build 73) holding a unit anywhere puts them in or takes them out, and the empty places are pale
cut gems: `docs/blocks/my-play.md`.

## Fields

The Planner has no entries of its own (like a Tier list): it holds the builders' setup and each
player's plans. A plan, per player, per Planner Block, per route:
- **party**: the members in order, each a unit's card id;
- per member: **classes** (one per band: a class card id, a note, done or not), **gear** (per
  slot: item card ids), **note** (short text).

## Builders

A Planner Block holds its setup (`planSetup`, like a Tier list's `tierSetup`):
- **roster**: which Characters Block the party comes from (Units);
- **size**: the party's limit, or none (Fortune's Weave: 15, the Part II deploy limit);
- **classes**: which Classes Block feeds class steps, or none (a game without classes);
- **slots**: the gear slots, each with a name, the Items Block it draws from, optionally only some
  values of a tag (Type: Weapon), and how many fit (1 by default);
- **title** and **intro** ("Your party", "Plan who you'll take and what they'll become").

Until its Set up exists (slice 3), the starter data sets it, as Tier lists did.

## Where it lives

Its own Page, "Party" (short "Party"), right after Units in the bottom bar. A small "Your party" card
on the game's home showing the next three steps comes in slice 2. Why: it's the one screen a player
returns to every session, so it earns a place in the bottom bar rather than sitting under the
Units list and the tier list. Every Page needs a color and all seven are taken, so this needs an
eighth (proposed: slate, a quiet blue-gray, since the plan is the player's own notebook rather than
game content). Matt decides.

## Private, shared, voted

Private by default: a plan is a player's own notes. Slice 3 adds **Share** (a link and a picture,
as shared tier lists do). No voting on plans: they're personal, and taste is already voted on in
Tier lists. Later, the community's picks can be counted ("Most Theodora runs take Fabio") from
shared plans only.

## Build plan

1. **Slice 1: the party list.** The Planner Block type and `planSetup` in the starter data; the
   Party Page for Fortune's Weave; picking, ordering and removing units; the next-step line from
   recruit steps and the Recruited tick; one plan per route; saved on the device and to the
   account (one table, `party_plans`, one row per player, Block and route, the plan as checked
   jsonb; a save function with a rate limit). Migration reviewed by the hub first.
2. **Slice 2: a member's plan** (built 2026-11-14). Class steps (with "Classes for <name>" as the first
   picks) and gear slots, the "Your plan" section on the unit's card, the line moving on to gear and
   class steps. Saving builds to the account needs `20261116000000_planner_builds.sql`.
2b. **Slice 2b: around the app** (live 2026-11-14). "In your party" marks on Units and on planned items, the "Your party"
   card on the game's home, dragging to reorder. (Split from slice 2 to keep it reviewable.)
3. **Slice 3: Set up and sharing.** The Planner's Set up in the Workshop (roster, size, class
   steps, slots); Share with a picture; abilities as a slot (once skills are entries somewhere).

## Slice 3 (built 2026-11-14, Matt: "Do it here")

**Set up in the Workshop.** The Workshop leaves Planner Blocks out today (`workshop/page.tsx`). Slice 3 brings the
Party Page back as a tab there with one thing on it: **Set up** for the Planner, in the shared `EditorShell` on
the Workbench, with the app's look as the preview (a sample party of three from the roster with their lines, and
one unit's plan). What it sets, all in `plan_setup`:
- **Roster**: which Characters Block (a list of the game's Characters Blocks).
- **Party size**: a number, or "No limit".
- **How to get a unit**: the roster's fields to join on the line, in order (chips to tick and arrows to move).
- **Class steps**: a Classes Block, or "None".
- **Gear slots**: add, rename, remove; each with its Items Block, an optional tag limit (Type: Weapon) and a count
  from 1 to 10. A slot's key never changes once made, so renaming keeps everyone's plans.
Moderators save it, like every setup (they already write `game_blocks` directly, as Field setup and the map do),
so Set up needs no new SQL. (2026-11-21: anyone else signed in sends it as a setup Draft, and publishing rebuilds
`plan_setup` from checked parts: 20261127000000, docs/workshop.md.)

**Share a party.** A Share button in the Party list's header, like a tier list's: it makes this route's plan
readable by its link and opens the phone's share menu (or copies the link). The link opens a read-only party in
Village (`/g/<game>/plans/<id>`; `src/lib/plan-share.ts`, the share picture `src/lib/og-party.tsx`): "Matt's Theodora run", the units with their class steps and gear, and
"Make your own". A share picture shows the party's pieces. "Its link is shared · make it private" under the list.
This needs SQL (`20261118000000_planner_share.sql`, passed hub review 2026-11-14): `party_plans.shared`, a select policy for shared rows, `share_party_plan(block, route,
on)`, and a way to read a shared plan with its maker's display name. Plans already hold no free text (a step's
tier is checked against its class), so the only words shown are the maker's display name.

**As built:** Set up is `PlannerSetup.tsx` in the Workshop (the Party Page shows there with only the Planner's Set
up; it isn't offered as somewhere to add entries). A shared page leaves out spoiler units, classes and items. Share
for a guest says to sign in, since the link shows your name. Until the sharing SQL runs, the Party list reads plans
without the shared column, so nothing breaks if the code goes live first. Checked on a local production build: the
Workshop's Party tab and Set up with its preview, adding a slot (not saved), Share as a guest, and an unknown link
showing Not found. Not yet checked: saving a setup (needs a moderator signed in) and sharing (needs the SQL and a
signed-in villager).

**Still later:** abilities as a slot, "most picked" counts from shared plans, a plan per difficulty.

## Sheets (Build 59, 2026-12-29)

Players keep spreadsheets of a game: a Pokopia farm plan is rows of Pokémon with purpose, farm, habitats and favorites, all typed. A sheet here
is picked, not typed: its columns fill themselves from the app, and it shows what goes together. It only earns its place if it beats a
spreadsheet, so the win is live data and spotted matches.

**The moments**

| | "Who can live together?" (primary) | "Set up my farm" | "Where did I put Squirtle?" | "Look at my plan" |
|---|---|---|---|---|
| **Trigger** | Building a house or a habitat | A new area, a handful of new arrivals | Mid-game, one question | A friend asks in chat |
| **State** | Comparing, game paused | Relaxed, phone on the sofa | A glance | Proud |
| **Done** | Knows which ones share a home or a favorite | Everyone has a purpose and a farm | Found | The link is in the chat |
| **Time** | 30 seconds | 5 minutes | 10 seconds | 10 seconds |

**Taps** (counted): a new sheet 1 to the picker from the Block's own start ("Compare Units"), 2 for any other list (Something else, which one), then one each, or all that fit a
filter in one ("Add these 12"). A column of your own: 3 and its words, once. A chip: 1. Regrouping: 2. Who shares it: 1. Sharing: 1.

**What it does**
- **A Block of their own** (Matt, 2026-12-29; at first they sat under every party, which read as part of the Planner): a Planner is only the party. Sheets are a
  Block added, moved and deleted like any other, saved as a Planner with no party (`plan_setup` `{"sheets": true}`, `isSheets`). Fortune's Weave has one below Your party.
- **Adding it to a game** (2026-12-29): "Sheets" in the Workshop's Add Block, for any game with a Block to pick from, no Characters Block needed.
  Moderators add it; anyone else suggests it. A game has one at most: where it's there already the list says so, and where.
  Taps: Add Block (1), Sheets (2), Send (3). The preview is a made-up sheet (`SampleSheet`), never the player's own.
- **Rows** are entries of one Block, picked in the Planner's picker (tags as filters; spoilers out, and said).
- **Seen before it's explained** (2026-12-30, Matt: "not clear what it is or what it's for... other than seeing it in use"): with no sheet yet, the Block
  shows one, "For example": three of the game's own entries laid out as a sheet would be (`exampleRows`: figures that are filled in, or two that
  share something and one that doesn't; never a spoiler). It's read from the app like any sheet and can't be changed. The heading and the button
  say what it's for, not what it is: "Put Units side by side" and "Compare Units", or "See which Pokémon go together" (`startWords`), which
  is also the new sheet's name. It opens on who's in the game (a Characters Block), then the fullest list (`sheetStarts`).
- **What a sheet can be made of**: only Blocks with something to compare (a figure, or words rows can share), asked as "What do you want to
  look at?". A Block that's only reading (Story, How to) isn't offered, unless nothing else is.
- **Ways in**: "Compare" on Your party, where the Page has the player's sheets, opens the party as a sheet, filled in and saved
  ("My party, side by side"): they've picked who already. 1 tap. **"Compare these 5 here"** leads a Block's Download menu, where the game has
  sheets and the Block has something to compare: what the Block is listing now, after its filters and search (`listedNow`, told by `OpenPanel`),
  as a new sheet. 2 taps. It sits with Download on purpose: no new icon in the Block's header, and both are "this list as a sheet". Every Block
  knows where the game's sheets are (`sheetsHome`, `sheetHref`). Still to build: "Add to a sheet" on a card.
- **Each start has its own example**: up to four of the game's lists are chips over the example, and tapping one shows that list's example and
  makes it the button. Builder-set starter sheets were considered and left out (Matt, 2026-12-30: the design has to work whatever a game's data
  is, so the starts are worked out from each Block's shape, never set by hand).
- **A number of your own** (`kind: 'number'`): a column made as "A number" has no chips. Each row gets a number, tapped up and down or typed
  (the one place a sheet takes typing, and never required). One plain number, nine digits and three after the point, the database's rule too.
- **Totals**: under the rows, what adds up: the player's numbers and a Block's number fields (a price), where two or more rows have one. Never a stat.
- **None of these has**: "See what none of these has" under the rows lists, per column that shows, the Block's values no row has (a party with
  nobody from a faction, a team missing a type). Only for a column with 2 to 24 values in the whole Block, and two or more rows. Never a spoiler's.
- **Shared by players**: the Block lists up to three sheets players shared in this game (`shared_sheets`, one a player, the newest; read once for
  everyone and kept a few minutes, `src/lib/shared-sheets.ts`). A shared sheet's page has **Make a copy**: its rows, columns and chips as the
  visitor's own sheet (`copyOf`). Sharing now says a shared sheet may be listed; one made private may stay listed a few minutes, and its link
  says it isn't shared.
- **A Block of figures** (three or more, and more figures than tags: a tactics game's units) opens on its one-word tag and its figures, up to
  ten (`leads`). Any other opens as before, on what rows can match on.
- **Never a column of dashes**: until the player picks their columns, one that none of their rows has anything in isn't shown.
- **The highest** figure in a stat's column is tinted, where the rows differ. Only stats (more is better), never a price or a number in a list.
- **Columns** are the Block's fields. Shown first: up to four that rows can match on, never a spoiler, and a tag most of the Block shares
  (which Pokédex) comes last. The player hides, shows and moves them.
- **Not columns yet**: another Block's links back, steps, write-ups, pictures and the community tier.
- **The player's own columns** are chips they name once and tap per row. There's no free text in a cell. A row with none has them all
  laid out; once one is picked the rest fold behind a "+", but never while that row is being tapped.
- **Group** by any column of words (by a figure or a line of text every row would be its own group), **sort** by any column. They're part of the sheet, so they're kept (not view settings). A row with two of the values is in both groups.
- **Matches**: a value two or more rows share has the same soft tint in each. A tap lists the rows that share it; from there, their cards.
- **Phone**: cards, the group's name staying in view; two or more figures are one strip of small boxes, the same places on every card, so a stat reads down the screen (nine stats, three units to a screen; it was one and a half). **Computer**: a table whose heads and names stay put; a head sorts.
- **Live**: a sheet keeps only which entries, and the player's chips. What each entry says is read from the app each time.
- **Private by default.** Share gives a read-only link (`/g/<game>/sheets/<id>`, not in search engines) and a "#" card in chats. The link shows
  the player's column names and chips, so it can be reported, and a moderator can take the link down; the player keeps the sheet.
- **Saving**: to the account, a moment after each change, with a copy on the device until it's in. Changed on two devices, the newest
  version is shown and it says so.

**Fast** (100 rows, Pixel 7 screen, computer slowed 4x, `scripts/perf-sheets.mjs`): opened from the list 0.2 s (all rows 0.4), from its link with
the whole page 0.7 s (all rows 1.0); regrouped 0.07 s, 0.08 at worst; a chip 0.02 s. How: the rows on the screen are drawn first and the rest
follow; past 120, only as the reader gets near. A chip redraws one row, because matches don't depend on chips.

**Code**: `src/lib/player-sheets.ts` (what a sheet is; `sheets.ts` is the Workshop's spreadsheets), `src/components/planner/` (`Sheets` the list, `SheetView` one open,
`SheetGrid` table and cards, `SheetPicker`, `SheetColumns`, `SharedSheet`, `useSheets` saving), `/api/sheet-source`.
**Database**: `20270116000000_sheet_numbers.sql` (run by Matt 2026-12-30: number columns and the shared list; before it, a number column
saved as an empty chip column and the list was empty). `20270112000000_sheets.sql` (run by Matt 2026-12-29), then, once the site is live, `20270112100000_pokopia_planner.sql` (Pokopia's Planner Page).
`20270113000000_sheets_block.sql`: publishing a suggested Sheets Block. `20270114000000_delete_blocks.sql`: Sheets beside a party, and Fortune's Weave's.
**Tests**: `sheets-check.mjs`, `player-sheets.test.ts`, `e2e/sheets.spec.ts` (also on WebKit as iPhone Chrome), and `scripts/check-sheets.mjs` (the farm
plan with real local accounts, on the local Pokopia that `scripts/local/pokopia.ts` adds).

**Left open by Matt**: showing a sheet inside a Block; rows from several Blocks in one sheet.
**Next**: "Add to a sheet" on an entry's card; browser tests for the number column, totals, "none of these has" and the shared list (they have unit
and database checks, and were tried by hand on 2026-12-30).

## Decisions

- 2026-11-14: the design above, as proposed (Matt: "Yes, as proposed"). The party list is the
  front door, with a next-step line per unit read from the ticks players already keep; planned is
  an outline, done is solid; one plan per route; builders set roster, size, class steps and slots.
- 2026-11-14: its own Page, "Party", after Units, in an eighth standard color, slate (Matt). Why:
  players return to it every session; slate because the plan is the player's notebook, not game
  content.
- 2026-11-14: slice 1 saves to the account as well as the device (Matt). Why: plans get made on a
  computer and read on the phone by the TV.
- 2026-11-14: a full party blocks adding, with "swap someone out" (Matt). Why: the limit is the
  game's own, so going over would plan something the game won't allow.
- 2026-11-14: no separate abilities slot for Fortune's Weave (Matt). Why: its skills come with
  classes; abilities wait for a game that needs them.
- 2026-11-14: plans are private; sharing comes in slice 3; no voting (Matt).

- 2026-11-14: the next-step line, slice 1. Not recruited: "To recruit:" and the first sentence of each
  field the setup names (`unlock`), the player's route first (Goliath on Theodora: "Support 3, Renown 9 ·
  Deliver 3 Giant's Meat."). A unit whose route text says "joins automatically" counts as got. A unit
  with no recruit steps at all (a Flame Lord) shows its description without "To recruit", as a solid
  piece. Recruited: "Recruited". Why: Theodora read "To recruit: Flame Lord of the Wolf Obelisk" in
  the first try.
- 2026-11-14: tapping a unit opens their card over the Party Page (`?e=units.ninae`), with arrows
  through the party, links and "Classes for <name>" as on Units. Why: the player stays in their plan,
  and slice 2 puts "Your plan" on that same card.
- 2026-11-14: reorder and remove sit behind "Reorder or remove" (up, down, take out, thumb-sized);
  dragging comes later. The Recruited tick on each row is the same tick as on the unit's card.
- 2026-11-14: with "All" picked in the route switcher, the Block asks "Whose run is it?" rather than
  mixing routes. The sidebar leaves out the Party Page's count (it has no entries).

- 2026-11-14: slice 2, a unit's plan. At the top of their card on the Party Page: one class step per
  tier of the Classes ladder (the Block's first tag, in its header cards' order), and each gear slot.
  A step's picker leads with the 3 classes that suit the unit most ("Classes for <name>", by their
  strengths, with the stats each raises), then every class in that tier on the player's route. Gear
  pickers group a slot's items like the Items Block (ranks best first), searchable. Planned is the
  split outline; "Reached" (a class) and "Got it" (the same tick as on the item's card) turn it solid.
  A tier is hidden as a spoiler when every class in it is one (Master, Divine), with "Show them".
  Taking a unit out of the party drops their build. Fortune's Weave: class steps from Classes, and
  "Weapons and magic", up to 3. Why: the spec as agreed; 3 is a starting count builders can change.
- 2026-11-14: the line's order, slice 2: recruit, then the first planned item not got ("Get: Steel Axe
  · Hightown armory."), then the first tier not reached ("Next class: Brigand · Axes C"), then
  "Planned: Brigand · Steel Axe" once everything is done, else "Recruited".

## Checked (2026-11-14)

On a local dev server with the Party Page fed from the starter data (the SQL isn't run yet), desktop and
phone (375 px): the slate Page after Units in the sidebar and the bottom bar; "Whose run is it?" on
All; picking four units on Theodora's route, grouped by faction, with spoilers held back; their lines;
the Recruited tick snapping solid; Ninae's card opening over the Page; reorder and remove; the plan kept
on the device across reloads; no sideways scroll; no console errors. Not yet checked, as it needs the
SQL and a signed-in villager: saving to the account, and a plan made on one device showing on another.

Live (2026-11-14, 261c5e2): the Party Page on the live site, Theodora picked, Goliath added with his
recruit line, no console errors. The SQL and seed were in by then.

Slice 2, on a local dev server with the starter setup (its SQL isn't run yet), desktop and phone: Goliath's
plan at the top of his card; Master and Divine held back as spoilers; the Beginner picker leading with
Soldier, Gladiator and Hunter for him; Gladiator picked; Levin Sword +1 added; his row reading "Get: Levin
Sword +1", then "Next class: Gladiator" once got; the build kept on the device; no sideways scroll. Not
yet checked: saving builds to the account (needs the slice 2 SQL and a signed-in villager).

Slice 2 live (2026-11-14, after its SQL and a rebuild, 1750907): Goliath's card on the live Party Page opens
with his plan, the class steps (Master and Divine held back) and Weapons and magic, 0 of 3; no console errors.
Saving builds to an account is still for Matt to try signed in.

Slice 2b, on a local production build (desktop and phone): the home card "Your party · Next for 3 of them" with
each one's step; "In your party" on Goliath's card on Units (opening his plan) and "Planned for Goliath" on
Levin Sword +1; dragging Ninae to the top by her grip; reorder rows fitting a phone once the step line hides
while reordering; no sideways scroll. Touch dragging needs a real phone (the browser here sends mouse moves).

- 2026-11-15: three changes from Matt's first look. **The picker lists units A to Z** in one grid ("too spread
  out" by faction). **Each row shows what else there is to plan**: "Classes" and gear-slot chips under its line, "+"
  and dashed while empty, then the last class ("Shido · 2 of 5") or the count ("Weapons and magic · 2 of 3"), each
  opening the unit's plan, with "Tap a unit to plan their classes and gear" above the list. **All shows "Your runs"**
  instead of a blank "Whose run is it?": one card per route with that run's party as pieces (or "Start a Leda run"),
  tapping one picks that route; with nothing planned anywhere, a three-step explainer and a real example line first.

- 2026-11-20: from a review of a second playthrough (Theodora, desktop and phone; Matt: "Do it here"). **The picker**
  shows each unit's group (and class, when the roster has a class tag) under the name, and a note when they don't join by
  ordinary recruiting: "Your Flame Lord", "Joins automatically", "Joins in Part II/III", or grayed "Only now and then" /
  "Not known how" (`joinKind` in `src/lib/planner.ts`, read from the unit's text). Filters: Everyone, You recruit, Join
  automatically, Join later, plus group and class. **Party rows**: the Recruited tick has its word under it ("Recruited" /
  "Recruited?"), and a unit still to recruit shows their portrait inside the split outline (bare outlines all looked alike on
  a phone). The party index now also keeps who still has a class to reach in each tier (`bands`), so Last chances can say
  which party members a reward helps.
- 2026-11-20: **My run**, under the party list (`MyRun.tsx`, logic in `src/lib/my-run.ts`). Matt: "Order by Renown, level".
  The route's last chances grouped by the chapter of their deadline (Chapter 8, Chapter 11, End of Part I...), then a
  "When you're ready" group just before the end of Part I: each party member still to recruit (their route's line) and
  each planned class step (the tier's needs from its list, plus the class's exam), least Renown first, then lowest
  level. Nothing gets a chapter it doesn't have. A class step waits for its unit's recruit Renown while they're still to
  recruit, and recruits come first at equal Renown. A ring and "Next: ..." on top; done items fold away under "Show done".
  The ticks are the same as everywhere: a last chance ticked here is ticked on Last chances, a recruit on Units, a class
  "Reached" on the unit's plan. The Party Page gets the game's checklists with its roster (`deadlines` on `Roster`).

## What's tracked elsewhere, shown in the Planner (2026-11-22, Matt: "Yes, as proposed")

Matt: "anything tracked outside the Planner is also shown in the planner... without needing to mark it twice". From the
expanded-design steps. The Planner's job stays one sentence: your party for this run, and the next thing to do for each.
Two entries put together from anywhere ("Use with…", docs/blocks/my-play.md) are gear when the unit is in the party and has room, and otherwise show on their card here as "Also with".

The app keeps its ticks in one store (`player_marks`): checklist ticks (Last chances), Recruited, Got it
(items) and Cleared (World places). My run already shows the route's last chances, recruits and class steps with the same
ticks. What's missing is the link between a tick and the unit it's for.

| Tracked elsewhere | Same moment | How often | Pain if missed | Proposed |
|---|---|---|---|---|
| A last chance a party member needs (Buccar: "clear Leda's Paralogue"; Diego: Orchel's Regret) | High | Med | High (missed for good) | **Full**: the row shows it with its deadline and tick; My run says who it's for |
| An item a recruit needs (Giant's Meat for Goliath, Paradise Fish for Ninae) | High | Med | Med | **Full**: the recruit line ticks it off ("Deliver 3 Giant's Meat ✓ got") with the item's own Got it |
| Planned gear still to get | High | Med | Low | **Lite**: in My run's "When you're ready", with the item's Got it |
| A planned class's unlock quest (a secret class) | Med | Low | Med | **Lite**: on the class step, when its unlock names a checklist entry or item |
| Cleared places (World) | Low | Med | Low | **Leave out**: exploring is a different moment; place names in lines already open the place |
| Last chances for nobody in the party (weekly activities, supports) | Med | Med | Med | **Already there** in My run; no change |

Links are found by name, both ways (a unit's text names the entry, or the entry names the unit), as the app's text links
already do, so builders set nothing up. One tick everywhere: ticking it in the Planner ticks it on Last chances or the
item's card, and the other way round.

**As built:** `src/lib/ties.ts` (tested) finds the links: what a unit's route line and own words name (either side of a
colon, "Leda's Paralogue"), an entry named after the unit ("Creek"), or one whose text names the unit in a sentence
about getting them ("Recruits Goliath", "Unlocks Diego"; a gift "really liked by Goliath" doesn't count, found when
330 gift items made Goliath's row list every gift). `TieChips.tsx` shows each with its tick, name and deadline under a
unit's recruit line while they're still to recruit, and under a planned class in the unit's plan. My run adds "for
Buccar" to a last chance and lists planned gear still to get. The Party Page gets the game's Items Blocks with its roster
(`items` on `Roster`). Checked on a local production build (Theodora, desktop and phone): Goliath with Giant's Meat,
Diego with Orchel's Paralogue and its deadline, Ninae with Paradise Fish, Buccar with Leda's Paralogue; ticking
Orchel's from Diego's row counted on Last chances (1 of 10); My run's "for Buccar" and "Get Levin Sword +1 for Goliath".

## The Party Page, reshaped (2026-11-22, Matt: "Yes, rebuild it")

Matt: "I'm just scrolling through lists and it doesn't feel intuitive regarding what I'm doing." A walkthrough on the live
site (Theodora, a party of five, 375 px) found the page 3,078 px tall (nearly four phone screens), saying most things twice
(each party row's "To recruit…", then My run's "Recruit Goliath" again), with "Next:" 1.4 screens down, and every row the
same weight (ten empty dashed "+ Classes / + Weapons" chips for five units; "Recruited?" on Theodora, the Flame Lord).

Now, top to bottom (`MyRun.tsx` renders all three, the party strip handed in from `Planner.tsx`):
1. **Next up**: the one next open item, big, in yellow ("your choice"), with its group ("Next up · Chapter 8"), why it
   matters (who it's for), its ties and its tick.
2. **Your party**: a strip of faces, names under them like app icons, the split outline for anyone still to recruit, "→
   Myrmidon" under a unit heading for a class, and "Add". A tap opens the unit's card with their plan. Share, Reorder or
   remove, and the save state sit behind "⋯"; Reorder turns the strip into rows with a grip, up, down and remove.
3. **Your run**: the one timeline. The next four open items in order, plus the party's own steps ("When you're ready":
   recruits, classes, gear) always; "Later · N more" folds the rest, "Show done" the done ones. A recruit's ties (Giant's
   Meat) sit under it. The rows' recruit lines, tie chips, plan chips and Recruited ticks are gone: a recruit is ticked in
   the timeline (the same tick as on Units), and a Flame Lord or a unit who joins on their own has nothing to tick.
The page came to about 1,700 px (two phone screens, from nearly four) for the same party, with Next up in the top third of the first screen. Both grids are pinned to the screen width, so a long chip truncates instead of widening the page.

- 2026-11-22: **the party as a deployment board** (Matt: "more fun and interactive, with larger images"; the strip of
  48 px faces looked "small and formless"). Each unit on a card of their own: a 72 px portrait (outline with the portrait
  inside while still to recruit, and a yellow "To recruit" tag), the name in heavy type, their class path as small pieces in
  the Classes color (solid once reached, outline while planned) with "→ Myrmidon" for the class they're heading for, and a
  weapons count. Cards lift when pressed; "Add a unit" is a dashed card of the same size, with the spots left. Three cards
  to a row on a phone, four or five on a computer. The heading says "7 · 3 still to recruit". A light fill sits under a
  portrait while it loads, so it doesn't flash a dark blob.

## Open questions

- Weapon slot count for Fortune's Weave: 3 to start. Matt can change it.

## Later

- Comparing a plan's party to the community's most-picked.
- A plan per difficulty or per playthrough ("Hard mode run"), beyond one per route.
- Patch notes: flag a plan whose picks changed in a patch.
