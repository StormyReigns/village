# Ghosts: waiting updates on entry cards

Status: **Live, first version** (Build 14, 2026-12-20). Map it was built from: [../ghost-drafts-map.md](../ghost-drafts-map.md).

## What it's for

A player reading an entry sees, on the card itself, that someone has sent an update that's waiting for votes, and
what it changes, without opening the Workshop. Later builds add confirming it from the card (Build 15), its talk in
a sheet (Build 16), and Timeline rows (Build 17).

## How it looks

- **The cue**: an entry with waiting updates shows one quiet pill at the top of its card, "1 update waiting" /
  "3 updates waiting", in the ghost look (violet dashed edge, light hatch). Nothing when there are none. In the
  Characters strip and list, a small dashed dot on that entry ("Eshmel, updates waiting" to a screen reader).
- **Ghost view** (a tap on the cue): the live entry with the update's changed parts laid over it, placed by the
  change keys. One shared look (`.ghost-*` in globals.css, the same in every skin): a violet dashed edge and a light
  diagonal hatch on each changed part; a small "New" tag on parts it adds; "Removed" with the words struck through on
  parts it takes away; changed words highlighted beside the old ones struck through. A number shows the old one
  struck beside the new. A removal request marks the whole card "Removed".
- **The pair sits in the box with the change** (Build 86; until then a line at the top said what changed and by whom): under the words
  that changed, "kestrel_fw's fix · 2 days ago. **Does it match your game?**" and the vote buttons. With several changed parts it's in the
  first that can hold it, and the line names them all. Changes the card has no place for (order, map pin, wiki page, a switched-off
  field) are listed on top of the card in the same look. An update opens scrolled to its pair.
- **The bar**: a small dark pill over the card's top edge, ‹ 1/3 ›, and a separate close button (`--z-sticky` inside
  the card). The arrows, a sideways swipe on the card, and ← → on a keyboard move between updates, oldest first.
  Close (or Escape, or the phone's Back) returns to the normal card at the same scroll spot. While it's open the
  card's own arrows (to other entries) and pencils step aside.

Taps: 1 to see the first update (the cue), 1 more per update.

## Checking, your own view, your own update (Build 15, 2026-12-20)

- **One pair, everywhere** (Build 86, 2027-01-01, Matt's pick 2B): "Looks right" / "Looks wrong", under the words that changed, the same box on the
  card, in the chat and in a forum's list (`ChangeCheck.tsx`, around `DraftVotes`). A removal asks "Should it leave the app?": "Remove it" / "Keep it".
  It's the one vote in `draft_votes`; tapping the lit one takes it back. Nothing opens or closes. Yours is never yours to vote on.
  It replaced the wide yellow "I saw this in my game", "2 players saw this", the chat's "Vote" button and two of the quick replies.
  **Taps**: a check is 2 from the card (the cue, the button), 1 from a chat or the forum.
- **After "Looks wrong"** on a fact: one optional line, "What's in your game?", which goes in the entry's chat as "In my game: …".
- **Signed out**, the same pair; a tap opens the sign-in sheet, and coming back (`?ghost=<draft>` in the address, kept through the `?e=`
  rewrite) opens the same update again.
- **"Show in my app"**: "Looks right" ticks it, "Looks wrong" takes it out (`showsAfter` in `src/lib/checks.ts`), and the tick box shows only then, on
  your own update, or while it's on; unticking keeps the vote. Your own new update is
  ticked from the start (`sendDraft`). Signed in it's a row in `draft_shows`. Signed out nothing new can be ticked; what was before is kept on the device under
  `village:shows:<game>` (not with unsent work), and moves to the account on signing in (`src/components/app/shows.ts`).
  A moderator in Visitor view sees none of theirs, nor their own vote (2026-12-31).
- **Pending**: kept updates are laid into your normal card the same way publishing would (`pendingOf`), with a small
  "Pending · only in your app" pill beside the cue. Two that change the same part: the newer one shows, and the part
  gets a dotted "Newer update" tag. Each time a page shows, the list is read again: one that went live leaves quietly;
  one turned down, removed or withdrawn leaves with a note said once ("An update you were showing for Anna was turned
  down.").
- **Your own waiting update**: "Withdraw" under your own ghost, with a one-line confirm. It leaves the queue for
  everyone; its talk stays in the Workshop with a "Withdrawn" note. Replacing it (same Draft, same talk, checks
  cleared) is in the database already; its "Edit" comes in Build 17.
- **Database** (20261220200000_own_drafts.sql, run by Matt 2026-12-20): `draft_shows` (only your own rows, 200 ticks an
  hour), the `withdrawn` status, and `own_draft(d, 'withdraw' | 'replace', content)`. Tests:
  `supabase/tests/own-drafts-check.mjs`; `e2e/checks.spec.ts` (5 at both widths).

## The talk over the app (Build 16, 2026-12-20)

- The small green bubble beside the pencil, the same one with or without a ghost open (Build 36, docs/forums.md, "Ways in";
  it was "Discussion (4)" under the ghost), or a gray outline of it with no number when nobody has spoken (2026-12-25). It
  opens the entry's Workshop thread as a sheet over the app (`DiscussionSheet.tsx`, loaded once a chat
  here can be opened; in the one chat look, whatever the app's skin): its messages, reactions, polls and the same box, plus one quick reply above it ("Where is this from?"), sent as an
  ordinary message. A waiting update in its timeline has its changed words and the pair right under its line (Build 86; `WaitingBox`, the words by `WaitingWords`: the first four parts, long
  ones cut around what changed). "See it" steps the ghost to it, or opens the Workshop for one that isn't waiting.
- It loads that one thread only: `useWorkshop(game, me, null, scope)` reads the thread's messages, its Drafts, and the
  reactions and poll votes on those messages, and no moderator reports. The chat's components take `ThreadData` (the
  parts they use); the whole Workshop's data fits it, so the Workshop is unchanged. `ChatLinks` comes from
  `useThreads` with just the entry's Block.
- Close (the X, Escape, or the phone's Back) returns to the ghost where it was; the count is read again. Signed out,
  the talk reads, and writing (the box or a quick reply) opens the sign-in sheet, which comes back with the update and
  its talk open (`?ghost=<draft>&talk=1`).
- Workshop chat lines about a still-waiting update (a "new version" note) open its ghost in the app
  (`ghostHref` in `src/lib/chat-target.ts`); a withdrawn or turned-down one opens its Draft in the Workshop. Timeline
  rows have no ghosts yet, so theirs open in the Workshop.
- Tests: `e2e/discussion.spec.ts` (open, quick reply, write, close, Back, the same thread in the Workshop, signed
  out, a withdrawn update's talk in the Workshop; both widths), `src/lib/chat-target.test.ts`.

## Editing on the card (Build 17, 2026-12-20)

- **Fix turns the card into the editor**, in place, on the pop-up card, a character's profile, the open guide ("Fix this
  guide" no longer leaves for the Workshop) and each Timeline row (a small Fix on every row). The entry form runs in
  card mode (`EntryForm`'s `card`, through `useFixSheet`'s `card` option and `FixSheetForm`): a slim bar with the path
  ("Units › Anna"), "Fixing Anna" and Cancel; the parts the card shows open, in the card's order (the form follows the
  Block's Set up, as the card does) and every Picture field the Block shows, filled or not; everything else under "More fields", which
  names what it holds ("More fields · Where, Notes"; 2026-12-31). Every input is the form's own (chips, picks
  from the game's Blocks, stats across a row, picture framing), so nothing was dropped or renamed. Field pencils open
  the same mode on their part.
- **Which empty fields open** (2026-12-31; Matt added a picture field and couldn't find it on the card): only Picture fields. They can't be typed anywhere
  else, and an empty one is a single button. An empty field of any other kind waits in the fold, by name, so one a builder has just added is always in sight
  and the editor never becomes the whole form; what most entries have and this one lacks is asked for by "Needs ..." in the Workshop's list, which opens on it. In code: `cardParts` and
  `foldedFields` (`src/lib/completeness.ts`). **Taps**, from an entry's open card with no picture yet: 4 (Fix, Upload a picture, the picture, Post my update);
  another empty field: 3 and typing (Fix, More fields, Post my update). Not covered: a Checklist entry's own small picture (the one in its header) has no box in the form at all.
- **Cancel and "Post my update" are one row pinned at the top of the card** while it's edited (2026-12-31; the button was at the foot, 500 px under the screen after typing on a
  phone): under the header and the row of Blocks on a page, at the sheet's top in a sheet, and in view with the keyboard up (`.card-edit-bar`, `useKeyboard`). On a phone the
  card opens on the words people fix, not on the picture box. Not tried on a real iPhone.
- **One update per edit**: "Post my update · 2 changes" (counted by part), greyed until something changes, the same
  signed out, where a tap opens the sign-in sheet and comes back with the editor open (`resume=1`). Unsent work is kept
  as it's typed under the same device key as before (`village:draft:<game>:entry:<block>:<entry>`), so the card, the
  fix sheet's "You have unsent work on…" and the Workshop all bring it back. Cancel keeps nothing.
- **After posting** the card goes to the new update's ghost, last in the bar, "Show in my app" ticked (`sendDraft`),
  with "Your update is up and shows in your app. Others can check it now." The ghost takes over the editor's step in
  the history, so Back closes it.
- **Your own waiting update**: its ghost's "Edit" opens the same mode on the update itself and saves over it
  (`own_draft(d, 'replace', …)`): same Draft, same talk, checks start again.
- **Timeline rows** now have ghosts too (title and words marked, anything else listed above). Chat lines about a
  waiting Timeline update still open the Workshop (rows open by `#`, not `?e=`).
- **Fallbacks**: none. Every type the form edits on a card edits in place. Adding something new to a Block ("+") keeps
  the sheet over the app; Block setups stay in the Workshop.
- **One look for editable spots**: an amber dashed outline (`--editable`, `.editable` in globals.css), replacing the
  hammer-and-wrench pattern in the editor's editing area, your Party plan and your own tier list. On a card it shows
  in edit mode and, in ghost view, on the ways in (the Fix button, your own update's Edit); never while browsing.
  Ghosts keep their violet hatch.
- Tests: `e2e/edit.spec.ts` (post a stat and a recruit row as one update, edit your own update, Cancel, a long name at 390 and 320 px, unsent work
  across a reload and in the Workshop, every field of the Workshop's form reachable, a guide, a Timeline row, the
  outline, signed out), and the Workshop's fix tests in `e2e/workshop.spec.ts` now edit on the card.

## Where

Every entry card in the app: the pop-up card (`EntryPanel`, the generic layout for Collections and Checklists, and
`CharacterCard` for Characters, Items and Classes), a character's profile (`Characters.tsx`), and the open guide
(`GuideReader` in `Guides.tsx`). Peeked cards from other Pages and the game's home too. Not yet: Timeline rows (Build
17); Block setups, maps' setup and new entries stay in the Workshop. Workshop previews never show ghosts.

## How it works

- **Data** (`src/components/app/waiting.ts`): loaded in the browser after the page shows, never in `getApp` (its cache
  holds only what's live). One drafts query per Page for all its Blocks (and a Planner's roster), filtered by game,
  Block, status open or checking, and action edit or remove, on entries only (`card_id` set); the index
  `drafts_game_idx` serves it. Then the vote totals (`draft_scores`) and your own votes for those Drafts, kept for
  Build 15. Cards from another Page ask for their Block, batched. A fix sent from the fix sheet reloads them. No
  database change: signed-out visitors may read open Drafts ("read drafts", init.sql).
- **Compared against its base** (`src/lib/ghost.ts`): a fix written on an older version is merged onto the live one
  first (`mergeEntry`, as the Workshop and publishing do), so newer published edits never look undone. Until that
  older version has loaded, the update isn't shown rather than shown wrong. An update that changes nothing any more
  isn't counted.
- **Change keys** (`src/lib/changes.ts`, moved from the Workshop): every change has a `key` in the entry form's and
  the pencils' words: `name`, `icon`, `stat`, `stats` or `chart:<key>` (with `stat` naming the number), `order`,
  `spot`, `description`, `cat:<key>`, `section:<key>` (with `route` for one route's version), `routes`, `wiki`,
  `spoiler`, `flag`. `fieldPart(f)` gives a card field's key.
- **Drawing** (`src/components/app/Ghost.tsx`): `useGhostView` gives each card its cue, bar, line and the content to
  draw (the update's version with what it takes away kept, `unionOf`). The card's parts wrap themselves in `GhostMark`
  (the frame and tag) and `GhostBody` (the words), and stat boxes use `useGhostStat`; outside ghost view both draw
  their children as they are. Opening is a step in the browser's history, like the fix sheet.
- **Replaced**: the card's own "A fix is waiting for votes" lookup (one query per opened card, by `card_id`, which has
  no index).

## Tests

- `src/lib/ghost.test.ts`: the key for every part, stats by chart, a route's version, labels unchanged, a fix on an
  older version not undoing newer edits, removals, what's kept to strike through, titles, times, word diffs.
- `e2e/ghosts.spec.ts` (computer and phone width, signed out, Drafts stood in): 3 updates on a character (cue, strip
  dot, bar, Next, swipe both ways, close at the same scroll spot, Back), none on another, a removal on a Foe
  ("Removed", Escape), a guide's tip; and no per-card drafts request.

## Checked on live data (2026-12-20)

Four fixes to Items (Roca, Almamet, Agave, Solgi) show Symbols "Removed". That's right, not a bug: the 2026-12-15
symbols fill (`20261215000000_item_symbols.sql`, "filled in from its own words") tagged these trade materials Poison
only because their "Used for" mentions a Poisonhunt or Poisonbane Gem, and each fix unticks exactly that tag. The
entry form keeps a symbols field unless it's tapped, and won't send a fix that changes nothing. The same fill also
tagged Angela Poison from "the combat art Poison Burial": worth a look in the game.
