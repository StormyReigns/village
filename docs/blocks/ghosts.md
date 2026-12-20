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
- **The line** at the top: what it changes, who sent it and when: "Stat growths · by kestrel_fw · 2 days ago" (a
  removal: "Take this out of the app"). Changes the card has no place for (order, map pin, wiki page, a switched-off
  field) are listed just under it, in the same look. A slot under the line is kept for voting and the talk.
- **The bar**: a small dark pill over the card's top edge, ‹ 1/3 ›, and a separate close button (`--z-sticky` inside
  the card). The arrows, a sideways swipe on the card, and ← → on a keyboard move between updates, oldest first.
  Close (or Escape, or the phone's Back) returns to the normal card at the same scroll spot. While it's open the
  card's own arrows (to other entries) and pencils step aside.

Taps: 1 to see the first update (the cue), 1 more per update.

## Checking, your own view, your own update (Build 15, 2026-12-20)

- **"I saw this in my game"**: one wide yellow button under the ghost, and under it "2 players saw this" (or "Nobody
  has checked this yet"). Hidden on your own update. Signed out, it opens the sign-in sheet, and coming back
  (`?ghost=<draft>` in the address, kept through the `?e=` rewrite) opens the same update again. Tapping it again takes
  the check back. Every rule about checks is in `src/lib/checks.ts` and nowhere else: today a check is a +1 "Looks
  right" vote, and checking also ticks "Show in my app". Votes still don't decide publishing.
- **"Show in my app"**: a tick box under it. Checking ticks it; unticking keeps the check. Your own new update is
  ticked from the start (`sendDraft`). Signed in it's a row in `draft_shows`; signed out it's kept on the device under
  `village:shows:<game>` (not with unsent work), and moves to the account on signing in (`src/components/app/shows.ts`).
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

- Under a ghost, "Discussion (4)" (players' messages in the entry's thread), or "Discuss" when there are none. It
  opens the entry's Workshop thread as a sheet over the app (`DiscussionSheet.tsx`, loaded the first time a ghost
  opens): its messages, reactions, polls and the same box, plus three quick replies above it ("Matches mine",
  "Different in mine", "Where is this from?"), sent as ordinary messages. A Draft in its timeline ("Vote", "See
  Draft") steps the ghost to it, or opens the Workshop for one that isn't waiting.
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
