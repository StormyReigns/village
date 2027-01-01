# The Workshop (general UI)

**Chat:** `Village · Workshop Designer` · **Code:** `src/app/g/[game]/workshop/` (`Workshop.tsx` the frame,
`EditorShell.tsx` every editor's frame, `AddBlock.tsx` adding Pages and Blocks, `chat/` the chat) ·
`src/lib/block-types.ts` (the Block types Builders can add) · `src/lib/sample-game.ts` (the made-up game
in the Add Block preview)

How the Workshop itself works, apart from any one Block. Each Block's own editors are in its spec.

## Layout

- **Chat and work, one at a time on phones.** No Build/Chat switch (Matt, 2026-11-15). The chat folds
  to a thin bar on the left, with its count and an "@" for mentions. On phones the bar shows beside the
  work, and the chat's fold button goes back to it. Open, the chat is the whole screen, without the Workshop's title
  and Page tabs (docs/forums.md, "One shell"). On wide screens the chat starts open beside the
  work on every visit (the fold isn't remembered), and folds to the same bar.
- **The work column's top row:** the Page's name on the left; search and the Page's Builder tools (Add Block, from Build 63b) on the right. **Drafts, In the app and
  Questions are one switch, in words** (2026-12-31; three icons and a line under the name saying which was on, before), with the number that waits on the word. It's on the
  same row on a wide screen and a row of its own, as wide as the column, everywhere else, down to 320 px. Searching takes the name's place, and on a phone Builder tools step aside.
- **Waiting on you, on a phone** (Build 63b, 2026-12-30, `WaitingChip.tsx`): one yellow chip under the game's name in place of the unlabeled
  numbers on Drafts, Questions and the Staff Room's shield. Its number is the hammer's (`useWorkWaiting`), and a tap lists it by kind: To vote on, Your
  updates with news, For staff. None at zero. Lists of Drafts say "Open for votes · N", since that count is another one.
- **Market Day** is hidden here (its chip, and the chat's weekly "Market Day" and "This week" lines) until the voting system is defined:
  `SHOW_MARKET_DAY` in `HowItWorks.tsx`.
- **Editors never grow past their column**: a wide row inside (the Page chips) scrolls instead
  (2026-11-15 fix). The preview is drawn at 440px and shrunk to fit, with an "Actual size" switch, and
  the line before it drags to widen it (remembered per device).
- **Tap the preview to find a field** (Matt, 2026-12-31): in a Block's Set up, tapping any part of the sample card, row or guide
  brings that field's row into view in the list and rings it for a moment (the ring a search's find gets, `showRow` in `find-entry.ts`). **1 tap**, no new
  control. A row already in view stays where it is. It only points: the row doesn't open, and the part's own tap (numbers open the comparing table) is stopped; a spoiler's cover
  still lifts, and the name finds the Name row. The rows are one plain list, so none is in a folded group; a field switched off isn't on the card to tap.
  For recipes the list is folded away: a part goes to its line under "Which field is which?", and any other opens "All fields" first.
  In code: a card marks each part with `GhostMark` (or `FieldSpot` where a waiting update can't change it), and only Set up turns the marks on
  (`FieldSpots`, `FieldSpot.tsx`; `find-field.ts`), so in the app a card has nothing extra in it. A new part of a card needs one of the two.
  **On a map** the same: a pin tapped in the map's editor brings its place's row into view (yellow already, as the picked one), and clears a search that leaves it out.
  Not for a Planner's Set up: its sample party isn't made of fields.
- **On a phone Set up's bar is the Block's name** (2027-01-01): no "Set up" before it, on two lines when it's long, and a moderator's button says
  "Save". Screen readers still hear "Set up Units" and "Save setup".
- **The "+" Page tab** is pinned at the right of the tab row; the tabs scroll behind it.
- **"In the app" shows what needs help** (Matt, 2026-11-21: the lists felt bland and overwhelming, all
  brown and beige). Each Block has a progress line ("78 of 148 filled in") and a "need help" filter.
  Entries that still need something are split-outline pieces with "Needs Where to get it" in violet;
  filled-in ones are solid. A field counts when it's one of its type's core fields or most entries have
  it (`src/lib/completeness.ts`, tested). Lists over 12 are grouped by the tag the app filters by, in
  the tag's order (letter ranks best first). The repeated "Fix" became a pencil on hover.
  Tapping an entry that needs something opens its form on everything it's missing, in the card's order,
  highlighted, under a line like "Add Stat Growths and How to recruit for Castor", with the first field
  focused and the rest folded under "Edit other fields" (the 2026-12-10 and 12-11 reviews: Anatolia's
  "Needs How to recruit" opened about 20 fields with that one far down). Folded fields keep their
  values and go with the Draft. A field kept per route (a unit's Recruit for each lord) brings the
  Routes part along. "Needs ..." lists the fields in the card's order too. A plain Fix (an entry that
  needs nothing) opens the whole form as before. (`gaps` and `formPart` in `completeness.ts`.)
- **Arranging Blocks** (Matt, 2026-11-15): with one Page open in "In the app", moderators drag a Block by
  the grip at its top left (or use the arrow keys on it) to move it up or down the Page. Saving swaps
  the shown Blocks among the places they hold, so Tier lists (not listed in the Workshop) keep theirs.
  The drag is `useDragSort.ts`. Set up uses it too: each field row has a grip at its left (the up and
  down arrows stay, for keyboards). Fix forms don't: a field's order belongs to the Block, not one entry.

## Adding Pages and Blocks (slice 1 live, 2026-11-15)

Matt, 2026-11-15: a new game's Workshop starts with no Pages; a "+" after the Page tabs makes one.
"Add Block" (it was "New") adds a Block: pick its type from a dropdown at the top left, see an example
of it filled in on the right, and the example takes on your work as you fill it in.

- **Empty Workshop:** only the "+" tab ("Add your first Page") and a prompt in the work column.
- **New Page:** name, a one-word short name (the phone's bottom bar), one of the eight Page colors
  (ones other Pages use are marked), a symbol, and its first Block, all in one editor: an empty Page
  is useless.
- **Add Block:** the type dropdown starts open. Each type shows the player's question it answers,
  since Builders don't know our names. Offered: Characters, Items, Classes, Guides, Tier list,
  Planner, and Checklist and Timeline marked "first version". Collection isn't offered: Places and
  Foes will replace it. A Tier list needs a Characters, Items or Classes Block on its Page; a Planner
  needs a Characters Block in the game.
- **The preview** is the real app Block, filled with "The Lantern Isles", a small made-up game, so it's
  never blank and spoils nothing. Hovering a type shows its plain example; once picked, the example
  wears your name, line, symbol and the Page's color.
- **New entries** come from the "+ Add" on each Block, not the top button.
- **Who:** anyone can fill it in. Moderators add it straight away (today's database rules already
  allow it). Signed-in Builders send it as a Draft (slice 2, below); signed out, they can keep it on their device.

### Slice 2: Page and Block Drafts (built 2026-11-15; live, Matt ran its SQL by 2026-11-21)

Matt chose "any Builder, as a Draft". `20261122000000_page_block_drafts.sql` gives Drafts two more
actions, `add_page` (a Page with its first Block) and `add_block`, following how removal Drafts were
added. Tests: `supabase/tests/structure-check.mjs`.

- **Sending:** signed in and not a moderator, Add Block's button is "Submit for votes". The Draft is
  titled "New Page: Bestiary" or "Rivals on Units", and opens in Drafts once it's sent. Its content is
  `StructureContent` in `AddBlock.tsx`. Signed out, "Keep on this device" as before. Moderators still
  add directly.
- **Voting:** up and down votes (whether the app should have it is an opinion). A Block Draft counts
  on its Page's tab; a Page Draft shows under Everything.
- **The card** (`StructureDraftCard` in `Workshop.tsx`) says what it adds and shows the same preview
  its author saw. Moderators get "Approve and add".
- **Publishing** (`ship_structure`, called by `ship_draft`) checks everything a player typed: lengths,
  the type (only the ones Add Block offers), symbols (letters and digits), the color, and that a Tier
  list ranks a Characters, Items or Classes Block on its Page and a Planner picks from a Characters
  Block in the game. It builds the Tier list and Planner settings itself rather than copying them, and
  makes keys that never clash. The chat says "<title> is now in the app."; Discord skips these.

## Renaming a Page (Build 49, 2026-12-26; live, Matt ran its SQL)

- **Where**: Game settings, "Pages": every Page of the game with its name (up to 40 letters) and its word in the phone's bottom bar
  (up to 12). The word follows the name's first word until it's typed in itself. Two Pages can't share a name.
- **Who**: as for the other settings. The game's moderators save; anyone else signed in sends a Draft. A Page renamed since then is
  refused, so nobody undoes a name they haven't seen.
- **Links**: a Page's address (`page_key`) is made once, from its first name, and a rename never touches it. The name shows
  everywhere it's read: the navigation, the Page's header and tab title, the home's search, and its chats' paths on the forum home.
- **Taps**: Game settings, the name, Save: 3.
- **Database**: `rename_pages` (moderators only, 60 an hour) and `ship_game` for Drafts. `app_pages` can't be updated directly any more.
  A moderator's own rename isn't kept in a history.
- **After a save** the site draws its pages again while it runs. The game's two layouts say `instant = false` for that: without it Next
  refused, and games' pages answered with an error on the tests' copy of the site.

## Setups as Drafts (live 2026-11-21: Matt ran its SQL)

From Matt's Ocarina early-Builder review: Builders should build a game without Matt or moderators. Set up
(a Block's fields), a Planner's setup and a map picture saved for moderators only. Now anyone signed in
sends one as a Draft. `20261127000000_setup_drafts.sql` adds the action `setup`; tests:
`supabase/tests/setup-check.mjs`. Content and the "what changes" words: `src/lib/setup-draft.ts` (tested).

- **Sending:** signed in and not a moderator, Set up's and the Planner setup's button is "Submit for
  votes", and the map's is "Submit map for votes" (anyone signed in can now upload a map picture into
  their own folder). The Draft is titled "New setup for Units" or "New map for Places", and opens in
  Drafts once sent. Moderators still save directly.
- **What it carries:** the setup, and the Block's setup when it was sent ("before"). Publishing refuses
  if the Block's setup has changed since, rather than overwrite it; the card says so up front.
- **The card** (`SetupDraftCard` in `Workshop.tsx`, sharing `ProposalCard` with Page and Block Drafts):
  what it changes in words ("Renames Kind to Type", "Adds Weakness (list)"), the picture for a map, and
  "See it in Set up", which opens the editor with the suggestion and its preview (nothing to save there).
  Up and down votes. Moderators get "Approve and publish".
- **Publishing** (`ship_setup`) checks fields (60 at most, names, known kinds, links into this game,
  capped choice lists and stats), rebuilds a Planner's setup from checked parts (its Blocks in this game,
  sizes clamped), and takes a map only from the author's or a moderator's upload for this game.

## Default view (Build 53, 2026-12-28)

- **Where**: Set up, "Default view", above the fields, on a Block with more than one view (`src/lib/block-views.ts`): Characters (Profiles, Grid, List),
  Classes (Ladder, List, Compare with numbers) and Items (List, Table with numbers). A Checklist's board has its own choice, on its field.
- **Auto** is where every Block starts, and leaves it to the Block; the line under the chips says what that is now.
- A view holds only while a player stays on the page (CLAUDE.md, "View settings"), so the default opens on every visit.
- Kept in `game_blocks.default_view`; changing a Block's type clears it. A view the Block no longer has (its numbers went) counts as Auto.
- **Picture fields**, and how big pictures show: `docs/blocks/pictures.md`.

## Fixes merge (2026-12-19, live: Matt ran its SQL)

A second fix can't undo the first. `20261219000000_merge_fixes.sql`; tests: `supabase/tests/merge-check.mjs`
and `src/lib/merge.test.ts`.

- **Publishing a fix** to an entry that changed since it was written sends only the parts it changed, on
  top of what's in the app now. Parts: each top-level key (name, picture, description...), each stat on
  its own, and each section by its label. A list or map (categories, routes, route notes) is one part.
  A fix written on the current version publishes exactly as written, as before.
- **A clash** is a part this fix changed that also changed since, to something else. Publishing stops
  with the parts named ("Stats changed since this fix was written."). A moderator can publish it anyway
  (`ship_draft(draft, force => true)`): this fix wins for the clashing parts only, the rest still merges.
- **The card** says it before publishing: "Merges with 1 fix published since", or "Clashes: Stats changed
  since this was written". "What changes" lists what will actually change in the app (the merged result).
  On a clash a moderator's choices are "Publish mine for Stats" or Decline.
- **Batches** merge each row the same way; only a clashing row is set aside.
- **Unchanged**: removals, setups, new entries, new Pages and Blocks, game settings.
- `src/lib/merge.ts` mirrors the SQL's `entry_parts` and `merge_entry` for the card: change both together.

## Changing a Block's type (live 2026-11-21: Matt ran its SQL)

Matt's Ocarina review, item 6: Ocarina's Items and Foes started as Collections, an old type. A Block with
nothing in it yet can become another type: Characters, Items, Classes, Guides, Checklist or Timeline.

- **Where:** a "Type" button on the Block in In the app, shown only while the Block is empty, isn't a Tier list,
  Planner or map, and no Tier list or Planner uses it (`retypeProblem` in `src/lib/block-types.ts`, tested).
- **The editor** (`ChangeType.tsx`): Add Block's type list, and the picked type's example wearing the Block's
  name, symbol and color. Moderators change it straight away; anyone else signed in sends it as a setup Draft
  ("Foes as a Characters Block"), shown on its card with the same example.
- **Publishing** (`ship_setup`, `20261129000000_block_type_drafts.sql`, tests in `setup-check.mjs`): the type on
  its own, checked again (empty, not a map, nothing uses it, unchanged since sent). The old type's fields, look
  and settings go; the new type gets its usual filter. Set up comes after.
- **Later:** changing a Block that has entries (converting them), and new games starting with no Pages instead of
  prebuilt ones (`src/data/pages/ocarina-of-time.ts`; Ocarina's empty starters can stay or go, Matt's call).

### Rough spots

- Tier list and Planner previews show their empty starting state, not a filled-in example (a Tier
  list's community tiers and a party come from players). A sample list and party would read better.
- Set up for a fields Block is a separate step after adding. Starting from the type's usual fields
  keeps that short for most Builders.
- The Workshop hides Tier list Blocks (nothing to edit there), so a new one shows in the app only.

## Earlier versions, and undoing a sheet (2026-12-31)

A bad change that got in the app comes out again without typing the old values back in. For the game's moderators, its starter included.

- **One entry**: "Earlier versions" is in the entry's Fix, under "Ask to remove it", and on a published update's card, where it took the place of
  "Published to the app." Tap a version to see what would change, then "Put this version back". Why can be left out.
  Taps: 3 from the editor (Earlier versions, the version, Put back), 4 from the entry's card.
- **A sheet**: a published sheet's card has "Undo this sheet", where Publish and Decline were. It asks why. Taps: open the card (1), Undo (2), why, Undo it (3).
  What happens to each row's entry:

  | The sheet | Changed since? | What happens |
  |---|---|---|
  | fixed it | no | back to the version before |
  | fixed it | yes | only the sheet's changes come off; if a later fix changed the same part, it's left as it is and named |
  | added it | no | out of the app; fixes waiting on it are declined, saying why |
  | added it | yes | left as it is and named |
  | either | out of the app already, or put right by hand | nothing |

  An undone sheet stays under "In the app", marked undone, and each entry it took out has "Bring back".
- **Nothing is deleted.** Putting back adds a new version with the old one's content, so any of it can be put back again. A fix still waiting
  merges on top as usual ("Fixes merge").
- **If the entry changed while they were looking**, it says so and shows the list again. 60 entries and 10 sheets an hour.
- **Who's told**: a note in the entry's chat with what changed (a sheet: one note, in its Block's chat); one inbox note to each author with a
  part that was in the app and no longer is, never to yourself; one line in the mod log. Nothing on Discord, and nothing in the game's chat.
- **Credit** follows what's live by itself. The moderator gets none for it.
- **Code**: `EarlierVersions.tsx`, `putBack.ts`, `UndoSheet` in `BatchCard.tsx`, `src/lib/undone.ts`. **SQL**: `20270123000000_put_back.sql`
  (`revert_entry`, `undo_batch`). **Tests**: `put-back-check.mjs`, `e2e/put-back.spec.ts`.

## A Block's kind (2026-12-31)

Matt couldn't tell what kind of Block Pokopia's Habitats was (backlog 43).

- **Where**: beside the Block's name in "In the app", in Add Block's own word and symbol ("Habitats · Checklist"). On a phone it goes under the
  name when there's no room, so it's never cut. It took the place of the Block's own symbol there, which said nothing the name didn't.
- **In a builder's editor** (Set up, Map, Paste rows, Wiki links): under the title, in the same bar. Not in the entry form: players use it, and a
  kind is a builder's word. Change type already says it in its first line.
- **Taps to learn it**: 0. The old type Add Block no longer offers is "Collection"; with the map look it's Map, which Add Block offers.
- **Code**: `BlockKind.tsx`, `kindOf` (`src/lib/block-types.ts`). **Tests**: `block-types.test.ts`, `e2e/block-kind.spec.ts`.

## Deleting a Block (2026-12-29)

Matt added a second Planner by accident and couldn't take it back.

- **Where**: "Delete" at the end of a Block's Builder tools, for anyone signed in. It asks why, and says what players lose sight of.
  Taps: Builder tools (1), Delete (2), why, Send (3).
- **Always a suggestion**, a moderator's own too. Its card has "Delete it" / "Keep it" votes; a moderator has "Approve and delete", and
  "Bring back" afterwards. While one waits, Delete opens it instead of sending a second.
- **Nothing is lost.** The Block leaves its Page (`page_key` becomes empty); its entries, their versions, and players' parties, rankings and sheets
  stay. Bring back puts it on the same Page, in the same place. Its key stays taken, so a new Block never picks up an old one's entries.
- **Refused** while a Tier list or Planner works from the Block: that one goes first. Updates and pasted sheets still waiting on it are declined, saying why.
- The starter content (`supabase/seed-app.sql`) leaves a deleted Block deleted.
- A Page can end up with no Blocks: it says so, with a way to the Workshop. Deleting a Page isn't built.
- (With a second Block on Party, a phone's bar came back under the finger when a tap ended typing, and ate the tap. It now waits 0.2 s: globals.css.)
- **Code**: `DeleteBlock.tsx`, `usedBy` (`src/lib/block-types.ts`). **SQL**: `20270114000000_delete_blocks.sql` (`ship_block_removal`, `restore_block`).
  **Tests**: `delete-blocks-check.mjs`, `e2e/delete-block.spec.ts`, `scripts/check-delete-block.mjs`.

## Framing a picture (2026-12-12)

**Since Build 72 (2026-12-30)** lists and cards show an entry's picture whole, so framing is for what still cuts it to the hexagon: share pictures and map
pins. Its turn counts everywhere.

Matt: some Class pictures were cut off by the piece's shape. Now a picture can be framed:
- **The framing view** (`workshop/Framer.tsx`) opens from "Adjust framing" beside any picture in the entry form (anyone who
  can edit the entry, no new upload). From 2026-12-31 it no longer opens after an upload, which only shows the picture as lists and cards do, whole;
  and it leads with that same tile and Turn, the one setting that counts there. The hexagon is under a fold, "On share pictures and map pins": the
  picture in the shape, in the page's skin, with the part the shape cuts off faint around it. The small previews in each skin's shape went.
  Drag to move (one finger), pinch or scroll to zoom, a zoom slider, a turn slider with 90° buttons, Reset,
  and "Fit whole image" (the whole picture inside the shape, with room around). Built on plain pointer
  events, no library, so it works the same with a mouse and on phones.
- **Kept as settings, not a cut file**: the original upload stays as it is, and the entry keeps
  `iconFrame` beside `icon`: the focal point (x, y, percent across and down the picture), zoom, turn, fit
  (cover or contain) and the picture's aspect, so sizes can be worked out before it loads
  (`src/lib/framing.ts`, tested). The focal point always sits in the middle of the shape, so the same
  framing suits every skin's shape. Centered framing isn't kept, so pictures nobody framed look exactly
  as before. A reframe shows in the Draft's changes as "Picture framing".
- **Drawn the same way everywhere**: `Piece` takes `frame` (every entry picture: cards, tiles, rows,
  links, class fits, tier lists, parties, the Workshop), Items' small squares, share pictures (sharp places
  the picture by the same math before cutting the piece, `pictureData` in `og-card.tsx`), and "Copy as
  image", which copies the page as drawn. No database change: entry content keeps whatever keys it has.
- **Map pins** were checked at the same time: they're already kept as percentages of the map picture
  (`cleanSpot` in `src/lib/world-map.ts`), not pixels.
- The smoke test frames Diviner (Fit whole image, turned 90°) and checks the framing is still there after
  a reload, through the unsent Draft kept on the device.

## Simpler Workshop (2026-12-15, from the load audit)

Matt: building should feel easy for a player mid-game on a phone. The rules are in CLAUDE.md ("Workshop simplicity").

- **Two buttons** (Matt, 2026-12-20): every change to the app either adds something new to a Block or fixes an
  entry that's there, and each has one look in every skin. Add is a "+" in the split outline (`btn-add`, the brand's
  "not built yet") at the right end of the Block's header, also on "Add the first one" and the map's "Add it". Fix is
  the yellow pencil (`FixButton`, `btn-primary`; no word on it from Build 36, "Fix" is its label and tip) in the same spot on an entry's card and a character's profile, no
  longer at the bottom of the card, so it never needs a scroll. A field's pencil turns that yellow when pointed at, and
  a missing part's "Add it" is yellow too: it changes the entry, so it's a fix. Videos, questions, your own tier list
  and Builder tools are not suggestions to a list and keep their own looks.
- **Fix sheet** (`src/components/fix/`): the yellow Fix, a card's pencils and "Needs ..." open the entry form as a sheet
  over the app (EditorShell `floating`), starting with "What's wrong?" and the entry's parts as chips. A pick opens just
  that part, like a pencil; "Something else" opens everything. The source starts as "I saw it in my game". Sent, it
  closes back to the card: "Sent. Others will check it." It opens at once (2026-12-20, was 1 to 3 seconds on a phone):
  the form's code is fetched while the browser is idle after a game page shows, and drawn directly, not through
  next/dynamic (a lazy component makes React hold the sheet back up to 300ms). It starts from the Page on screen
  (`FixSeed`, src/components/fix/seed.ts; a peeked entry's own Block). The rest of the game (names, link fixes on a
  rename) follows once a visit from `appPagesForFix` (actions.ts) while the form is open; a rename waits for it to send.
- **Adding** from a Block's "+" uses the same sheet (Build 4, 2026-12-19): name and picture, then the fields this
  Block's entries usually fill (a third of them or more, `usualParts` in src/lib/completeness.ts; every field while it
  has under 5 entries), with "More · 3" for the rest and a light "4 of 9 filled". Stats are one compact row
  (`StatRow`: Enter moves on, a pasted row of numbers fills them in order). Fields are quiet: a faint line under each
  until it's tapped (`.quiet-fields` in globals.css). A tag without a list of choices, a place and a time are picked
  from chips, most used first, with a box to type a new one (`ChipPick`).
  The Page and Block choice and the search are kept behind `FormStart.pick` (nothing uses it).
- **Sign-in** (`SignInPrompt`) is a sheet over whatever the player was doing. An emailed link signs the tab in when they
  come back to it (useAccount looks again on focus); Discord comes back with `resume=1`, which reopens the fix.
- **Words**: every editor's main button is Send; work not sent is "Keep for later"; players see three states
  (`src/lib/draft-states.ts`); facts are "Looks right" / "Looks wrong".
- **Builder tools**: one wrench menu for the Page (Add Block), and one per Block in "In the app" (Set up, Change type, Wiki links, Paste rows, Move up or
  down). Set up's rows show the name, a show switch and drag; a tap opens the rest. The map editor keeps placing pins up
  front, with the picture, labels, zones and pin look under "More map tools". Add Block asks for a type and a name; the
  Page, symbol and the rest are under "More options".

Taps, signed in (the walkthrough test in `e2e/workshop.spec.ts`): a fix 3 (open the card, Fix, then Post my update after typing in the field on the card itself; Build 17; no scrolling to find it, as it's pinned),
something new 2 (+, Send, after typing its name), a new Block 4 from the Workshop (Builder tools, Add Block, a type, Send, after the name; 3 before Build 63b, which gave the spot to helpers).

**Add your own field** (Matt, 2026-12-15: "hard to understand what the field is or what it looks like"): Set up asks "How
should it look?" first, with each kind as a tile (a symbol, its name and a few words on what players see), then the
name, whose example follows the kind. Picking a kind, typing a name, or opening a field the Block has already puts that
field on a sample card of its own at the top of the preview, and the preview goes to it (Matt, 2026-12-31: "Anytime I click on a field, I see
the sample"; on a computer the example was under the whole card, out of sight). On a phone it takes the sheet, which comes up if it was tucked
away; "Show the whole card", closing the row or adding the field goes back.

## The hammer (Build 61, 2026-12-29)

The way in is a hammer in a gold-edged tile, in the header of the game's app and forum; its name and tooltip are "Workshop". **Code:**
`WorkshopButton` (`src/components/PageLinks.tsx`), `src/lib/work-waiting.ts` (the rules), `src/components/work.ts` (the reads) · **SQL:** none.

- **Its number** is what waits for you in this game, and only this one, so all of it is behind the tap. None at zero:
  - **Votes**: other people's updates and batches still open without a vote of yours, if you build the game: you moderate it, or have an
    update of your own there that's waiting or live. A batch is one.
  - **Your updates' news**: one for each unread notice about an update of yours (a reply or a doubt). Opening the update reads them, as the bell does.
  - **Staff**: this game's reports, concerns and bans to review that you may act on. Five reports of one message are one. The same number is on a
    "Staff Room" link in the Workshop's own header.
- **When it's read**: opening a game's screen or coming back to the tab, at most every 3 minutes, and right after a vote. No live line.

## Unsent work and the review list (Build 10, 2026-12-20, from the launch audit)

No database change.

- **Unsent work, one helper** (`src/lib/device-draft.ts`, tested): everything written and not sent yet is kept on the
  device under `village:draft:<game>:<kind>:<Block>:<entry>`, so a second fix never overwrites the first (CLAUDE.md,
  safety rule 10). Kinds: a fix or new entry (`unsent.ts`), a Block's setup, a new Block or Page, map pins and places,
  a pasted sheet, a question. Unsent work expires after a week and a game keeps its newest 10. Two kinds are kept for
  good, outside the 10: a tier list made signed out and a pasted sheet's column choices. The seven old keys are picked
  up once, on the first read for a game, then removed.
- **Where you see it**: opening a fix on an entry with unsent work brings it back. The fix sheet and the Workshop say
  "You have unsent work on X" with Resume for other entries. Resume from the fix sheet opens that entry's card in the
  app (`?e=…&resume=1`), never the Workshop. The page now keeps `resume` when a share address rewrites itself to `?e=`
  (`PageView`), which also fixes coming back from Discord's sign-in to a fix sheet over the app.
- **Every open Draft in review** (`src/lib/review-load.ts`, tested with 250 and 2300 Drafts): open and checking Drafts
  are read page by page, whatever their age; decided ones keep the newest 200. Reactions and poll votes are read newest
  first, up to 5000, so a big game drops its oldest.
- **Checked results**: a failed author credit or Draft view is logged (`console.warn`), never shown as a failed send;
  a failed community Dismiss says why under the listing.
- **Tests**: the Workshop tests open the "In the app" tab (`?tab=app`): the Workshop opens on Drafts while any wait on
  you, which is right, and the live data has some. A new one keeps two fixes across a reload. The Builders page test
  waits for the skin's font instead of a quiet network.
