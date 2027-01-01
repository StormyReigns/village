# Map for ghost drafts and editing in the app (Build 13, 2026-12-20)

Read-only map for the next four builds: waiting drafts shown as "ghosts" on entry cards, confirming them from the
app, showing them in your own view, and editing on the card. Line numbers are as of commit 39ff243.

Since the Dec 19 report two things moved: drafts are no longer only in `useWorkshop` (the fix sheet sends through
the exported `sendDraft`, and `EntryPanel` already reads open drafts per card), and the fix sheet already puts
`EntryForm` over the app.

## 1. Which Blocks show entry cards, and with what

`BlockView` picks one component per Block type: `src/components/app/Blocks.tsx:48`. The full card is always
`EntryDetails` (`src/components/app/EntryPanel.tsx:258`), which hands off by type (`EntryPanel.tsx:272-274`):

| Block type | List view (in the Block) | Full card |
|---|---|---|
| characters | rows `Characters.tsx:309`; profile view draws `CharacterCard` inline `Characters.tsx:288` (FixButton `:281`, fix sheet `:232`) | `CharacterCard` size 136 (`CharacterCard.tsx:49`) |
| items | rows `DetailRow` `Items.tsx:448`, opened inline as `Opened` `Items.tsx:521` (no Fix there; "More" opens the panel) | `CharacterCard` size 96 |
| classes | `Tile` `Classes.tsx:192`, `Row` `:209` | `CharacterCard` size 96 |
| guide | `GuideRow` `Guides.tsx:199`; the open guide is read inline as `GuideCard` `Guides.tsx:112` (`GuideCard` at `:227`) | `GuideCard` |
| collection (incl. maps) | `Portrait` `Blocks.tsx:310`, `Slot` `:333`, map `MapBlock.tsx:48` | generic `EntryDetails` body |
| checklist | rows in `Checklist` `Blocks.tsx:415` | generic `EntryDetails`, laid out by Set up when it has fields |
| timeline | rows drawn inline `Blocks.tsx:347-393`: **no panel, no Fix, no pencils** | none |
| tierlist, planner | another Block's entries | `EntryPanel` at `TierList.tsx:113`, `Planner.tsx:255` |

The panel around the card is `EntryPanel` (`EntryPanel.tsx:111`), opened by `OpenPanel` (`blockParts.tsx:93`) and by
`Peek` (`Peek.tsx:198`, entries from other Pages). (A map pin opens `EntryPanel` too, since 2026-12-25.)

Field pencils exist only on the panel: `fixHref` is passed at `EntryPanel.tsx:179`. The Characters profile card
(`Characters.tsx:288`) and the guide reader don't pass it.

**What EntryForm can edit**: every entry Block except Planner (`EntryForm.tsx:172`) and Tier list (no entries of
its own; `FixSheetForm.tsx:33` leaves them out). The field-based form (`CharacterInputs`) is used when
`fieldForm(block)` is true (`src/lib/fields.ts:50,60`): characters, items, classes, guide, and checklist or timeline
with a Set up. Collection and plain checklist or timeline get the generic form, maps with a pin (`EntryForm.tsx:283`).
Its preview picks GuideCard / CharacterCard / EntryDetails the same way (`EntryForm.tsx:707-716`).

## 2. How a page loads entries, and the cheapest way to add open drafts

- The page is a server component (`src/app/g/[game]/(app)/[page]/page.tsx:51`) that calls `getApp(gameId)`
  (`src/lib/app-data.ts:17`). `getApp` is `'use cache'`, tagged `app:<game>`, refreshed on publish and hourly. It reads
  only the Stable pointer: `card_pointers` where `channel = 'stable'` (`app-data.ts:28-30`). Each entry carries
  `ref: { card, revision, at }` (`app-data.ts:42`), which is what a draft must be matched against.
- Drafts must not go into `getApp`: they change between publishes and would break prerendering. Load them in the
  browser after the page shows, like `useOpenFixes` does today (`EntryPanel.tsx:33-50`, one query per opened card).
- **Cheapest**: one browser query per Page, in a provider beside `FixSeed` in `PageView.tsx:183`:
  `drafts.select('id, card_id, block_key, base_revision_id, action, kind, theory, status, created_at, content,
  author:profiles!drafts_author_id_fkey(display_name, username)')
  .eq('game_id', g).in('block_key', <this Page's Block ids, plus roster Blocks>).in('status', ['open', 'checking'])
  .in('action', ['edit', 'remove'])`. The existing index `drafts_game_idx (game_id, block_key, status)`
  (`20261020000000_init.sql:158`) covers it, so no migration. `content` is needed for the marks; an entry draft is
  about 1 KB (`20261220100000_limits.sql:94`), capped at 20 KB. Add `draft_scores` (`ups, downs`) and the player's own
  `draft_votes` for those ids, as the Workshop does (`useWorkshop.ts:405-406`): three light queries, no realtime.
- Then retire `useOpenFixes`: it filters on `card_id` alone, which has no index (a full scan of drafts per opened
  card). Peeked entries from other Pages (`Peek.tsx`) are outside the page query: fetch those per card, but still
  with `game_id` and `block_key` so the index applies.
- **Signed-out visitors can read open drafts.** The policy is `"read drafts" for select using (status <> 'removed' or
  is_moderator(game_id))` (`init.sql:277`), and no later migration revoked `select` from `anon`. Votes and profiles are
  public too (`init.sql:271,279`), so vote totals are readable through the API even while the screen hides them under 5.

## 3. `changesBetween`

`src/app/g/[game]/workshop/changes.ts:14`. It returns `{ label, before?, after? }[]` in words:

- Name; Picture and Picture framing; the Key fact; one row per stat (by the stat's label, across all charts for
  characters, items and classes); Order; Pin; the description (labeled by its field); each category key; each section
  by label (in words: steps numbered, symbols as names, spoiler sections hidden; a change only to hidden words still
  shows as "(changed)"); Appears on (routes); per route, "<label> as <route>"; Wiki page; Spoiler; Confirmed.
- Kind of change is readable: no `before` = new, no `after` = removed, both = changed.
- **But it has no key**, only a display label. Labels can collide (a category and a section with the same name) and
  don't match the card's parts. The card's pencils name parts as `description`, `stats`, `chart:<key>`, `routes`,
  `section:<key>` (`EntryPanel.tsx:240-356`, `CharacterCard.tsx:225,255`). To drive marks on a card, add a `key` to
  `Change` in those same terms (e.g. `name`, `icon`, `stat:<key>`, `cat:<key>`, `section:<key>`, `routes`,
  `route:<route>:<label>`). A small change to shared code, with `changesBetween` tests to match.
- Diff against the right base. The Workshop compares Stable with the fix merged onto it (`Workshop.tsx:1145`,
  `useMergePlan.ts:13`). A ghost whose `base_revision_id` differs from `entry.ref.revision` must do the same, or it
  will show newer published edits as being undone. Revisions are public, so it is one more query for stale drafts only.
- A removal draft (`action = 'remove'`) has no diff: mark the whole card. A new entry (`card_id` null) is a ghost
  entry in the Block, all "new".

## 4. `draft_votes` today

- Table: `init.sql:168-174`. `value` is 1 or -1, one vote per person per draft (`primary key (draft_id, voter_id)`).
  Words on screen: facts "Looks right" / "Looks wrong" (`Workshop.tsx:1168-1169`), removals "Remove it" / "Keep it"
  (`:1161-1162`), batches the same as facts (`BatchCard.tsx:110-111`). Totals show at 5, before that "leaning yes"
  (`Workshop.tsx:1152-1153`).
- Who: signed in, never on your own draft, on insert and on update (`init.sql:292`;
  `20261220000000_moderator_powers.sql:124-127`). A vote can't move to another draft (`moderator_powers.sql:116`).
  Capped at 120 vote writes an hour across draft, batch and community votes (`limits.sql:109-128`, counted in
  `write_log`; an upsert counts once). Practice votes on your own draft stay on the device (`useWorkshop.ts:92,303`).
- What it does: **nothing gates publishing.** `ship_draft` checks only that the caller moderates the game and the draft
  is undecided (`20261219000000_merge_fixes.sql`, `ship_draft`). Votes feed Standouts in review (`draft_scores` view,
  `20261024120000_draft_scores_invoker.sql`), "needs your vote" in yellow (`Workshop.tsx:1157`), "yes votes from
  others" in builder credit (`20261219300000_builder_credit.sql:98-104`), profile counts and weeks
  (`20261219100000_profile_counts.sql:23-26`), and inbox news (`20261124000000_inbox_news.sql:263`).
- Where it's written: `vote()` in `useWorkshop.ts:646-669` (upsert, or delete for 0), called from the draft card
  `Workshop.tsx:1154` and the review card `:1275`. It is a closure over the Workshop's state, so the app needs its
  own small vote helper (the same upsert and delete).

## 5. A draft's chat in a sheet over the app

- The thread view is `ThreadPanel` (`chat/Chat.tsx:1237`), built from `ThreadInfo` (`Chat.tsx:43`: key, title, where,
  block, entry, drafts, storedKeys). Thread keys: `card:<card id>` for an entry, `draft:<id>` for a new entry until it
  ships (`src/lib/threads.ts:20-33`).
- It takes `live: WorkshopData` (all of `useWorkshop`), but the chat files use only 12 parts of it: `state`, `send`,
  `react`, `reactions`, `pollVotes`, `votePoll`, `closePoll`, `myReports`, `report`, `mod`, `moderate.markSpoiler`,
  `moderate.removeMessage`, plus `loadThread` called in `ThreadPanel` (`Chat.tsx:1251-1255`).
- Mounting `useWorkshop` in the app would load the game's last 300 messages, every open draft, all scores and reports,
  and open a realtime channel (`useWorkshop.ts:284`, `:325`, `:405`, `:583-592`): too heavy for a sheet.
- What it takes: (a) narrow the prop to a `ThreadData` type with those parts (Workshop passes `live` unchanged);
  (b) a small `useThread(gameId, keys, draftIds)` that runs the same query as `loadThread` (`useWorkshop.ts:353-361`),
  sends with `thread_key` / `linked_draft_id` (`useWorkshop.ts:622-630`), and reads reactions for those messages only;
  (c) draw it in an `Overlay` in the opener's skin, a step in history like `useFixSheet` (`FixSheet.tsx:37-63`);
  (d) `onDraft` and `onEdit` open the ghost and the fix sheet instead of the Workshop's panels (`Workshop.tsx:506-511`).
  The thread is styled ink and ruled paper (`Chat.tsx:63`); check it in the Pixel and Fantasy skins.

## 6. The "you can edit this" look, and the Fix button

- The hammer-and-wrench pattern is `.editable` (`src/app/globals.css:252-263`, pattern in `src/app/tool-pattern.css`).
  Used in three places only: the editor's editing area `EditorShell.tsx:136`, your Party plan
  `src/components/planner/BuildPlan.tsx` (gone since Build 78b), your own tier list `src/components/tiers/TierList.tsx:647`. The
  Workbench's typing boxes get a dashed edge without the pattern (`globals.css:266-276`).
- Other "you can change this" marks on cards: the field pencil `FixPencil` (`EntryPanel.tsx:61`) and `Fix`
  (`CharacterCard.tsx:307`), both turning yellow on hover; the missing-part invite, a dashed box with a yellow "Add it"
  (`EntryPanel.tsx:376`); the Block's "+" `btn-add` (`Blocks.tsx:116`).
- The new "Suggest a fix" button: `src/components/app/FixButton.tsx`, used in `EntryPanel.tsx:163` and
  `Characters.tsx:281`. Clicks are caught by `useFixSheet` (`src/components/fix/FixSheet.tsx:37`), which opens
  `FixSheetForm` (`src/components/fix/FixSheetForm.tsx`) over the app.
- Not yet in line: the guide reader's "Fix this guide" (`Guides.tsx:118-121`) is a plain ring button and has no
  `useFixSheet`, so it **leaves the app for the Workshop**. Timeline rows have no Fix at all.

## 7. Clashes with Builds 9 to 12

- **Draft content can't be edited after sending.** Clients may update only `status, decided_by, decided_at,
  decline_reason` (`moderator_powers.sql:69-70`), the update policy is moderators only (`init.sql:309`), and the guard
  allows only declined, removed or open (`moderator_powers.sql:72-87`). The 20 KB rule relies on content never changing
  (`limits.sql:94`). So editing a ghost on the card always sends a **new** draft, and an author can't withdraw or
  replace their own waiting draft. Doing either needs a new SQL function, reviewed by the hub.
- **Confirming from the card** is a vote: not on your own draft (the button must hide for the author), sign-in needed
  (signed-out players see ghosts but get the sign-in sheet), and each tap counts toward 120 an hour.
- **Unsent work** (`src/lib/device-draft.ts`, `village:draft:<game>:<kind>:<Block>:<entry>`, a week, 10 per game).
  Editing on the card must keep using `unsent.ts` with the same keys, so the fix sheet and Workshop still bring it back.
  "Show this draft in my view" is not unsent work: don't store it there (it would use up the 10 and expire). Per
  CLAUDE.md, a view choice resets each visit (`useViewSetting`); if it should last, that's a decision for Matt.
- **Drafts a day**: 300 per author (`limits.sql:68-91`). One card edit that touches several fields must send one draft,
  not one per field. A rename already sends extra link-fix drafts (`EntryForm.tsx:288-298`); those count too.
- **Grants**: nothing here needs a new grant if ghosts are read with the anon client and votes go through the existing
  policies. A per-card "withdraw mine" or "edit mine" does (see the first point).
- **Status**: treat `open` and `checking` alike, as every Workshop check does (`Workshop.tsx:325`).
- **Caching**: ghosts come from the browser after load. Publishing refreshes `getApp` by tag, so the page query should
  rerun after a send or vote, and the ghost disappears when its draft ships.
