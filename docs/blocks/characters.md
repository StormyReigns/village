# Block 1: Characters

**Status:** Refined, still being polished · **Chat:** `Village · Block: Characters` (the
chat that built it, renamed from `Village · Brand & Blocks`) · **Mockup:** board 18 of the
[Block Silhouettes canvas](https://claude.ai/artifact/5Zz5xxgX5BFR1Y8PkMyjJ3) ·
**Code:** `src/components/app/Characters.tsx`, `CharacterCard.tsx`, `src/lib/fields.ts`,
`src/app/g/[game]/workshop/FieldSetup.tsx` · **Live on:** Fortune's Weave · Units

## What it's for

The people in a game: who they are, where and when you meet them, how to get them on your
side, and how they compare. Players pick it up mid-game to answer "can I recruit this
person, and how?", "who is this?" or "who's strongest for this job?". Nearly every
fantasy or adventure game has a cast, which is why it's Block 1.

## What a player sees

- **How it opens**: more than 60 characters open as the Grid (2026-12-30, "A long cast" below), more than 12 as the List, a smaller cast as
  Profiles (`isLong`, `opensAsList`, `src/lib/cast.ts`). A link to someone opens their card over
  the Page, whichever it is (Build 85). Switching holds while the player stays on the page.
- **Profiles**: a strip of small pieces across the top to jump between
  characters, with one profile card below. Swipe the card sideways for the next one:
  it follows your finger, a short swipe springs back, and a long one slides it off while
  the next slides in. Up and down still scrolls the page.
- **List**: rows to scan, sort and filter. Tapping a row opens the details panel.
- **Child or Adult** (2026-12-26): when a short text field holds a few values that also come together ("Child", "Adult",
  "Child and adult"), it gets its own All / Child / Adult switch, named after the field. Whoever is both is under each. The
  site finds the field itself (`eitherFilter`); Builders set nothing up.
- **Search and spoilers** (2026-12-26): with spoilers off, a search never matches words in a spoiler field, a spoiler tag or a
  covered part of a guide, in any Block. With spoilers on, it does.
- Search, filter chips and sorts (A to Z, Z to A, by any tag, and by any stat). Any tag
  with two or more values can sort and filter the cast (Group, Role or class, Playable or
  NPC...): the chips start on the Block's own filter, a small chooser before them switches
  tag, and sorting by a tag brings its chips up.
- **Hold someone to mark them** (2026-12-30): "I have it" and "In my party", on their row, picture or card (`docs/blocks/my-play.md`). Replaces "Mark as recruited".
- The address holds the character, so links and share cards open straight to them. Closing a linked card leaves the player at their row; in Profiles, on their profile.

## A long cast (Build 72, 2026-12-30)

Matt, on Pokopia's 394 Pokémon: "This looks bad", and "it feels like just an infinite scroll". He picked these from mocked options (1A, 2B+A).
Code: `LongList.tsx` (the grid and the letters; neither knows which Block it's in), `src/lib/letters.ts`. Try it: `/lab/long-list`.

- **Past 60 entries it opens as the Grid**: pictures, four across on a phone, as many as fit at that size on a computer (80 px at least, so
  names read). `GRID_PAST` is the one number. It counts what a player first sees, spoilers hidden, so showing them never changes the view:
  Fortune's Weave's Units (67, 55 without spoilers) stays a List. At 60 or under nothing changed.
- **The switch** is Grid and List, where Profiles and List were. Profiles stays as a third where Builders chose it in Set up, and while a link
  has someone's profile open. Set up offers Grid to a Block of any size; Auto follows the number.
- **A tile** is the picture whole on a pale tile (CLAUDE.md, "The piece") and the name: two lines where it has a space to break at, else cut
  short. Where most of a cast has pictures, someone without one has their piece on the same tile; with only a few pictures the pieces stay plain. Recruited
  is a tick on the tile's corner, updates waiting the dashed dot. Only the first screen's pictures
  start with the page (at most 24 on a phone, 48 on a computer, or what's on the screen if that's more); from the first touch or scroll
  none is held back, and the browser loads what's within about a screen and a half (`useFirstPictures`, 2027-01-01). Never one by one as they near: a flick then carried about half as far.
- **The letters** run down the right edge, in the Grid and the List, while the order is A to Z or Z to A. Tap one or slide along them: the page is
  there at once, and a big piece beside the finger says the letter and how many it has; it fades within 2 seconds, finger down or not, and never takes a tap (2026-12-31). Only letters with entries are there. The rail stands
  still just above the bottom bar, near the thumb. As the page scrolls, the letter in view wears a piece. To a keyboard it's one slider.
- **In another order the letters step aside** (a tag's words and a stat's numbers don't fit a rail), and each tile says under its name what it's sorted
  by. They also go once filters leave 30 or fewer.
- **Measured** at 390 by 844, 394 made-up entries: 20 whole ones on the first screen (8 in the List) and 14 screens to the end (38). Scrolling to the end with the CPU
  slowed 4 times (`node scripts/perf-long-list.mjs`, medians of 3): 12% of frames dropped, 34 ms at worst; the List 21% and 50 ms.
  Measured again 2027-01-02, medians of 9: 14% and 50 ms, the List 22% and 34 ms, with 7 flicks to the grid's end (13 while pictures came one by one). The
  first touch takes one frame of 50 ms. For a day a `:has()` rule on the search's row had it at 34% and 133 ms. The cut gem's bevel made no difference to the grid.

## The card

Laid out by the Block's fields (Matt's layout, 2026-10-29):
- **Portrait** on the left: game art when there is some, whole on a pale tile; without it a piece with the group's symbol (e.g. a
  flame for Fiery Mane), else initials.
- **Name** in bold, with a short field beside it (Age).
- **Tags** under the name as pills (Role or class, Group, Playable or NPC, yes/no fields).
  Tapping a tag pill shows everyone with it: the List, with that tag's chip on.
- **Location**, with **Time of arrival** beside it (a chapter, a date, a time).
- **Charts** (Stats, Growths...): a web chart on the right, its foot level with the name and
  reaching up beside the portrait (the first chart with one; the name never moves for it), and a row of number boxes, "STR" over each, colored from gray to the Page's
  color against every other character. Tapping a box opens the full heatmap of everyone,
  sorted by that stat, with this character picked out. A light tick box by each name keeps that
  character at the top (the one it was opened from starts ticked), to compare a few; they sit
  under "Selected characters", and a line and "Everyone else, by <stat>" start the sorted rest. Builders can switch the web or the
  boxes off for each chart.
- **Description** as the main body, then the other fields in the builders' order.
- Empty fields don't show. Spoiler fields stay hidden until tapped. Route-specific values
  show for the player's chosen route.

## Fields

Every Characters Block starts from these common fields (`COMMON_FIELDS`); all are optional.

| Field | Kind | On by default |
|-------|------|---------------|
| Playable or NPC | a toggle: a green "Playable" or red "NPC" pill (kept as a category, so it can be filtered on) | no |
| Age | short text, beside the name | yes |
| Role or class | tag | yes |
| Location | place | yes |
| Time of arrival | when | yes |
| Stats | chart (the Block's stats) | yes |
| Skills | list ("Name: what it does") | yes |
| Description | long text | yes |
| How to recruit | long text | yes |
| Relationships | links to other characters | yes |
| Likes and gifts | list | no |

Builders can add their own fields of any kind: short text, number, tag, place, when,
list, other characters (links to characters in the same Block), long text, yes or no
(a pill with a tick when yes), toggle (one of two choices, a green or red pill; named
"X or Y", those become the choices, and they can be renamed in Set up), or chart. Short
text and numbers always sit small beside the name, like Age. A Block can have several charts (Base stats and
Growths, say), each with its own stat names.

Values live on entries as they always have: tags as categories, the description as the
description, stats as stats, everything else as sections named by the field's key. The
first chart (`@stats`) uses the Block's `stats`; any other chart keeps its own stat list
on its field, with keys that start with the field's key and a dot ("Growths.hp"), so every
chart's numbers sit side by side in an entry's `stats` and the heatmap helpers work as is. A
field's key never changes, so renaming a field keeps every entry's value, and Drafts work
unchanged.

**Fortune's Weave · Units** uses the common fields plus Group (tag), with "How to recruit"
kept as `Recruit` and "Likes and gifts" switched on as `Likes`. Each faction has a symbol.

### Tags that hold several (2026-12-26)

A tag can hold more than one value: a job each for a Pokémon that can Burn and Fly, a weapon list for a class. In Set up, a
tag's row has **Can have more than one** (Characters, Guides, Classes and Items; not the tag that puts an entry in one place: an Items category or rank, a Classes band).

- **On the card**: a pill for each. A tap on one shows everyone who has it, whatever else they have.
- **In the form**: a chip for each choice, "tap every one it has". Without a list of choices, a box adds a new one.
- **Filters combine** (Characters). Pick Burn, change the tag to Ideal habitat, pick Dark: only who is both. In a tag that
  holds several, two picks mean "has both"; in one that holds one, another pick swaps. A chip's number is who'd be left after
  tapping it, and a value nobody left has isn't offered. With two picks, or one on a tag whose chips aren't up, each shows as a
  chip that clears in one tap; a search the picks leave something out of says so ("Also without Water: Ember · Show all").
- **Items, Guides and Classes** still filter by one tag at a time; an entry with several is under each.
- **Kept as**: the values one per line in the entry's same `categories` value, so nothing changed in the database and a tag can
  be switched either way without losing anything. Switched back, an entry with several keeps them until someone fixes it.
- **Pasting**: one per line in a cell, or with commas (`docs/blocks/spreadsheets.md`).

Code: `src/lib/tags.ts` (reading, counting, picking), `TagsPick` in `ChipPick.tsx`. Tests: `tags.test.ts`, `e2e/tags.spec.ts`.

## Builders

In the Workshop, **Set up** on a Characters Block opens the field setup: switch fields on
or off, rename, reorder, mark spoilers, and add new ones. A **John Doe** preview beside it
shows the card those choices make, before anyone adds a real character. While adding a
field, a small example card shows that kind of field with the name typed so far (under the
preview on wider screens, inside the add box on a phone). Stat names come with a
**Suggestions** menu: whole sets (Tactics RPG, Classic RPG, Tabletop, Action RPG, Monster
battler) or one stat at a time. The how-to text sits behind an "i" beside the title. On a
phone the setup fills the screen as a split: the fields on top and the preview underneath,
each scrolling on its own; a button on the preview's bar makes it bigger or tucks it away.
Anyone can try a setup; for now only the game's moderators can save it.

**Adding or fixing a character** (the Workshop's entry form) follows the same lessons:
the fields come in the order the setup puts them on the card, each with an input that
suits its kind. Lists and other characters are one row per item with "Add another" (the
character's name is offered from the Block), yes or no is a Yes / No / Not sure choice,
stats are a compact grid, and tags and short values offer what other characters already
use as one-tap chips. On a phone it's the same split as the setup: the form on top, the
live preview underneath. On desktop the preview stays in view.
Code: `src/app/g/[game]/workshop/CharacterInputs.tsx`, and the shared `EditorShell.tsx` and
`split.tsx`. Set up and the character form share one frame: the title with its main action
(Submit, Save setup) and the X pinned at the top, the editor on the Workbench, the preview
beside it or in the sheet. Closing with unsaved changes asks: Save draft (kept on this
device for next time) or Discard. On wider screens the editor and the preview scroll on their
own, with a thin line between them; on a phone the sheet opens at the size it was last left at
(remembered on the device).

## Decisions

- 2026-10-29: Characters is Block 1, and fantasy/adventure comes first. Why: building every
  genre's Blocks at once spread the work too thin to get any one right.
- 2026-10-29: Profiles by default with a List toggle, remembered per device and Block.
  Why: one character at a time suits "who is this?", and a list suits comparing.
- 2026-12-26: a cast over 12 opens as the List (replaces "Profiles by default" for those). Why: Ocarina's 38 people opened on
  the Bean Seller, and finding anyone else meant scrolling a strip of initials.
- 2026-12-30: a cast over 60 opens as the Grid (replaces the List for those). Why: 394 rows were 38 screens, 8 to a screen.
- 2026-12-28: a builder can set which one it opens in (docs/workshop.md, "Default view"); unset, the rule above.
- 2026-10-29: a strip of small pieces above the profile card to jump between characters.
- 2026-10-29: stats as a chart that can scroll or open bigger. Why: convenience, it saves
  space, and it suits future integrations. (Replaced 2026-10-31, below.)
- 2026-10-29: every field is optional; builders pick from common fields and add their own.
- 2026-10-29: voting on field setups, and a "Community take" section, are left out for now.
  Moderators save setups until voting exists. (2026-11-21: setups can now be sent as Drafts for votes, docs/workshop.md.)
- 2026-10-29: game art is preferred, credited, and left out only for legal reasons.
- 2026-10-29: the card swipes sideways and keeps the page still. Why: on a phone, swiping
  through the cast is the natural move.
- 2026-10-31: a piece is never blank: initials, art or a symbol, and where nothing sits on
  it, "village" is cut out.
- 2026-10-31: "Add your own field" shows an example of the chosen kind on a small John Doe
  card. Why: the kind names alone (Links, Yes or no) don't say how a field will look.
- 2026-10-31: the setup's how-to text moved behind an "i" (hover, focus or tap), and stat
  names got a Suggestions menu that floats over the setup. Why: less to read up front, and
  quicker stats without taking more room.
- 2026-10-31: on phones the setup is a top and bottom split (fields above, preview below),
  each scrolling on its own. Why: building and seeing the result at the same time, without
  scrolling past one to reach the other.
- 2026-10-31: the field kind "Links" is now called "Other characters", and yes or no pills
  carry a tick. Each kind's example uses a likely name (Recruitable, Family, Skills), shows
  several items where a kind holds several, and has a line on how it behaves. Why: "Links"
  read as web links, and a yes looked like a tag.
- 2026-10-31: the character form got the same treatment: inputs by kind (rows for lists,
  a choice for yes or no, chips of values already used), fields in the setup's order, and
  the phone split with the live preview. Why: the lessons from the setup apply to the
  people filling characters in, who do it far more often.
- 2026-10-31: Set up and the character form sit on the Workbench (dot grid, ink-edged boxes,
  yellow ring when typing); the preview looks exactly like the app, on a sheet with a drag
  handle on phones. "What changes" moved to the editor, above Submit. Why: the preview was
  hard to tell from the editor, and the preview should stay true to the app, so the editor
  carries the difference. The Workbench is meant for the whole Workshop.
- 2026-11-01: "Playable or NPC" is one example of a new field kind, Toggle, which builders can
  add themselves with their own two choices. Short text and numbers always sit beside the
  name (the "beside the name" option is gone). A second chart's switch says its web sits in
  its own section, since only the first sits by the name. Role or class (and any role, class
  or job field) suggests the game's own classes and common ones, and every suggestion row
  narrows as you type.
- 2026-11-01: tag pills on a card (group, class, Playable or NPC) are tappable and show
  everyone with that tag. In Set up the Name row reads "Every character has one: the big title
  on their card" instead of "Always on, bold at the top".
- 2026-11-01: sorting and filtering work on any tag, not only the first (Group). Why: not
  every game groups its cast the same way, and players may want role or playable instead.
- 2026-10-31: the heatmap on phones: it opens over the whole page and keeps its own touches
  (a sideways drag scrolls the table instead of swiping the card), the stat names and ticked
  rows stay in view while the rest scrolls both ways, it opens with the tapped stat in view,
  and a tap only highlights that row and column; an arrow by the name opens someone. Tick
  boxes have a thumb-sized target. The locked part (stat names, Selected characters, and the
  "Everyone else" line) is solid white, so nothing shows through as the rest scrolls under it.
- 2026-10-31: "Playable or NPC" joined the common fields, off until a builder switches it on
  in Set up; then the character form asks Playable / NPC / Not sure, and the profile shows a
  light green "Playable" or red "NPC" pill. Common fields added later are offered in Set up
  (switched off) for Blocks set up before them. The editors scroll each side on their own on
  wider screens, and the phone's preview sheet keeps its size between editors.
- 2026-10-31: Set up and the character form now share one editor frame (EditorShell): the
  header stays pinned on desktop too, Save setup sits beside the X like Submit, and closing
  with unsaved changes offers Save draft or Discard. A setup's draft is kept on the device and
  picked up next time. The heatmap gained tick boxes to keep chosen characters at the top.
- 2026-10-31: in the character form, Submit sits at the top beside the X and the bar at the
  bottom of the form is gone; "Discard this draft" is a small link at the end of the form
  (the X closes and keeps what's written for next time). The preview sheet casts a clearer
  shadow onto the Workbench.
- 2026-10-31: the portrait sits on the left and the web is a little smaller, on the right,
  level with the name and age, so the name isn't pushed down. The preview sheet's drag moves
  the sheet directly, frame by frame, so it keeps up with the finger.
- 2026-10-31: charts are a web beside the portrait plus heat-colored number boxes that open
  the full heatmap, each switchable per chart; bars are gone. A Block can have any number of
  charts. Why: webs are what players expect, the heat colors answer "how does this one
  compare", and games like Fire Emblem need both base stats and growths. Matt: Characters
  is the foundation; if other Blocks need adjusting because of it, that comes later.
- 2026-12-26: tags can hold several, and filters combine. Why: 183 of Pokopia's 394 Pokémon have two specialties and nearly all
  have five favorites, and the question in play is "who can Burn and lives somewhere dark?". Any cast with several jobs, skills
  or likes needs the same.

## Open questions

- Whether characters missing a note for the chosen route should hide on that route.
- Voting on Block setups: built 2026-11-21 as setup Drafts (docs/workshop.md). Up and down votes, a moderator approves; how long a vote runs is still open.
- The Classes Block on the same Page has no stats or skills data yet.

## Later

- Every Page gets a search bar (Matt's intent, 2026-10-29).
- Community take and voting on characters.
