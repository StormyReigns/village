@AGENTS.md

# Village: notes for working on this project

Matt is building this. He relies on Claude for the tech; explain choices in plain words.

## What it is

Community-built companion apps for games, with a village theme. Two layers:
- **Game app**: Pages (topics, like "Units" or "Classes") made of preset Blocks (Characters,
  Items, Classes, Guides, Tier lists, Collection, Checklist, Timeline...), nothing freeform.
  Entries are pieces. Routes (e.g. Flame Lords) are a game setting a Block can differ by.
  Data lives in the database (`src/lib/app-data.ts`). A Block's card layout comes from its
  `fields` (`src/lib/fields.ts`), set up by builders in the Workshop ("Set up").
- **Workshop**: one per game. A chat beside a work column ("Drafts" and "In the app"),
  with Pages as folder tabs. Entry edits are Drafts, voted on and published by moderators.

All forum and chat pages use the shared forum shell; only background tint and accent follow the skin.
The forums (each game's, the site's, and Village talk; the shell, the one chat look, the reply box and the keyboard, the path on top, and the setting for Workshop
chats in All): `docs/forums.md`. **The forum home** (`/forums`, or `/g/<game>/forums` from a game; Build 62) is the one front door to every chat: the chat bubble
by the logo and the Forum button both open it, and every forum's and chat's path starts there.

Hints that teach a gesture use the one helper (`useHint`, `src/lib/hints.ts`): the thing itself moves, after a pause, a few
times at most, and never again once they've done it.

What each Block does, and where it's used: the roadmap, `docs/blocks/README.md`, and one spec per
Block in `docs/blocks/` (the source of truth: read the Block's spec before working on it).
Integrations (phone app, Discord, Spreadsheets, wiki links) have specs there too. The front page (the
village square) has its own: `docs/home.md`. The game app's smart Home button (a thumbstick: tap for home, swipe up to
search, hold for quick actions, swipe down for the builders; its look, left or right, motion in `src/lib/home-motion.ts`) and the bottom bar it sits in (one color per tab for every skin, `src/lib/nav-tabs.ts`): `docs/home-button.md`. Skins (optional looks for the game app): `docs/skins.md` (how they
work, and Pixel) and `docs/skins-fantasy.md`.

## How we work (a manager from 2026-12-30; replaces the hub)

- **The manager chat** takes Matt's notes, writes every build's prompt, starts the worker chats, checks what comes back and
  does the merges. How it works, and where things stand: `docs/manager.md`. The plan and its 8 launch bars: `docs/launch-plan.md`.
  Matt's notes, sorted: `docs/backlog.md`. What changed, newest first: `docs/build-log.md`.
- **Workers report to the manager, not to Matt.** A worker finishes on its own branch, runs its checks, says what it changed and
  how it proved it, and stops. It never merges, pushes to main or waits on Matt in its own chat.
- **The manager decides merges** (Matt, 2026-12-31: "I don't think you need to ask me for merge permissions. You're more informed than I am on impact"; before that he approved each one). One at a time, a full suite passed on what is merged, and Matt is told after. Still stopping for Matt: database changes, anything that deletes data, touches sign-in or permissions, can't be undone, or costs money.
- **Database changes stop for Matt.** The worker writes the migration file and shows the SQL; the manager reviews it against
  `docs/hub.md`'s checklist and the Safety rules below; Matt runs it. Nobody else runs SQL on the live database.
- **Take away before adding** (Matt, 2026-12-30). A build that adds a control, row, label or setting to a screen names what it
  replaces or removes. If nothing can go, the prompt says why the screen can carry one more thing.
- **Build log.** A finished build adds an entry at the top of `docs/build-log.md`: what changed, the areas, migrations (file, and
  whether Matt ran it), the commit, and what's left open. An audit's entry says only that it ran and how many launch-blocking
  findings it had. Reports that describe a security gap stay in `audit/`, which is never committed: the repo is public.
- **Shared code needs no go-ahead.** Check `git status` first, stage only your own files by name,
  and name the shared files you touched in the commit message.
- **One check per change.** Whoever pushes checks once that the deploy finished and the front page opens. Tests on the live site
  (`npm run test:live`) only when Matt asks (2026-12-27).
- **Model by task.** The manager and the deep audits on the biggest model; workers that write code on Opus; Sonnet for small
  fixes and notes. When a chat gets long, start a fresh one from its files.
- **Quiet hours.** From 8am to 4pm keep this PC quiet: no full suites, builds, speed runs or several agents at once. Silent by 8am, not from 8am (Matt, 2026-12-31): nothing loud starts unless it will be finished by 7:30am, and whatever is still loud at 7:45 is stopped.

## Running in parallel

Up to three agents run at once, one per lane, outside quiet hours; one lane at a time from late January 2027. Which builds are in which lane, and what waits on what: `docs/manager.md`.

1. Own worktree and branch per lane (e.g. git worktree add ../village-a -b lane-a). Each worktree gets its own .env copy, its own npm install, and its own dev server port (3000, 3001, 3002).
2. Merge one at a time, by the manager. When a build is done: rebase on latest main, run the full suite, report to the manager and stop. The manager merges and pushes; other lanes rebase after it lands.
3. One database change at a time. Only one open branch may hold a new migration or SQL. If you need SQL while another lane's SQL is still waiting for Matt, stop, say so, and write no migration. Matt runs each SQL himself, a few minutes apart.
4. Take turns on the local Supabase. Only one lane at a time runs the full browser suite or resets/seeds it (npm run test:seed). Read-only quick checks can run side by side.
5. Hands off the live database. No SQL, seeds, load scripts or backfills against live. After a deploy, only open live pages to look. Build 68's upload is the one live data job: run it alone, when no SQL is waiting, in small batches.
6. Every report names its lane and the files changed, and says "No SQL" or shows the SQL.
7. While working, run only the tests for the files you changed. Run the full browser suite once, after rebasing and right before merging. If it fails, re-run only the failed tests until they pass, then do one last full run. When a build ends, stop the dev servers and browsers it started, and nothing else.

## Decisions to keep

- **Releases**: Stable by default, Preview for opt-in, rollback per card by moving a
  pointer. Revisions are append-only. The game patch version is tracked separately.
- **Votes**: facts get "Looks right" / "Looks wrong" (2026-12-15; were "I can confirm" / "Seems wrong") and are settled by a source and
  review. Opinions get up/down votes. Totals stay hidden until 5 votes ("leaning yes"). A video has a Like instead, its count always shown (Build 60).
- **Sorts**: Standouts (default; `src/lib/standouts.ts`, mirrored by
  `public.wilson_lower` in SQL), New, Needs votes, Shipped.
- **AI-drafted cards** always need the author's "yes" before posting.
- **Rewards**: the "Village Rewards" doc
  (https://claude.ai/code/artifact/441b94bc-cc93-46a7-952d-da63d5684254). Two-part
  titles (tenure plus role), gray/colored/glowing badges, weekly Market Day. What's built (credit on
  share cards, Founding Builder #1 to #100, Market Day thanks, each app's credits page, the badges
  table, and from 2026-12-19 credit from what's live: entry lines, Builders pages, profile builder cards)
  and what's next: `docs/rewards.md`.
- **Launch mode** starts open and tightens as needed. From day one: a database limit on every table players
  write (2026-12-20, `20261220100000_limits.sql`: drafts 300 a day and 20 KB, votes 120 an hour, reports 20 an
  hour, pictures 50 a day; chat, videos, questions, polls and batches had theirs already; from 2026-12-28 ArchMods and the Admin change
  the amounts by role, for the village or one game: docs/staff.md, "Settings"), a report button, spoiler
  tags, and a "Theory" label on unconfirmed finds. New accounts come from Discord; email links only sign in
  existing villagers. There is no AI spam check yet.
- **Look** (agreed 2026-10-25; replaces "soft and illustrated"): clean and slightly goofy,
  for every kind of gamer. The frame is flat and quiet; the piece is the brand. Mockups:
  the "Block Silhouettes" canvas (https://claude.ai/artifact/5Zz5xxgX5BFR1Y8PkMyjJ3),
  boards 13 to 15. Rolled out across the site 2026-10-25; the village theme lives in the
  words (Workshop, Notice Board, Market Day). No made-up art: the front page's animation is real
  entries, a ghost becoming an entry (Build 19, 2026-12-20, docs/home.md; replaces an AI-made hill picture,
  deleted 2027-01-01).
- **Data**: our own words, sources cited, no leaks; contributions under CC BY-SA. Game art
  (portraits, icons) is preferred, credited to its source, and left out only where using it
  would be a legal problem (agreed 2026-10-29; replaces "no game art"). Without art, an
  entry's piece shows its group symbol or initials.

## Brand rules

- **The logo** (Build 54, 2026-12-28): **one mark everywhere** (Matt, 2027-01-01: "Six-gem logo should not exist"), `public/brand/header-mark.svg`: three raised
  gems (Fantasy, Action and Farm) over a house. The six-gem hive, its badge and the AI-made picture before them are deleted; `rules.test.ts` fails if a
  six-gem file comes back. **The SVG is the approved design, used as it is** (Matt,
  2026-12-29): never redraw, recolor, crop or restyle it in code or CSS, no shadow or filter either (one exception: the header's soft shadow, below). Its gems wear the design page's own bright
  colors, not the page colors of `src/lib/nav-tabs.ts`. The same file at every size: headers, footer, builder card, share pictures, pictures of a Block,
  the browser tab and the app icon (on a white square on phones). In pages, only
  `LogoMark`, and `TopBar` for the header. Every icon and the share pictures' logo are made from it by `scripts/build-logo.ts`; after a change, raise `ICONS` in
  `src/lib/site.ts` so phones fetch the new ones. **In the header the mark hangs over the bar's
  lower edge on purpose** (Matt, 2026-12-29), with a soft shadow, and the word sits under the Farm gem, its lowercase letters level with the house's
  centre (on computers the mark is 92 by 74 px, and the bar comes down behind mark and word, with a slanted end before the path, so they're one piece on the dark in each skin's own material; Matt, 2026-12-30), on a soft dark shadow so it reads over a light page, with the chat bubble just right of its "e". Sizes and places are all in `.header-logo` (globals.css), counted in the mark's own units.
  From 640px a forum's row under the bar starts to the right of the mark; on phones the mark hangs less, clear of what's under it. The word "village" as a logo is always `Wordmark`, with the slice.
- **The piece** (`src/components/Piece.tsx`, outline in `src/lib/piece.ts`): **one hexagon, pointy top, the logo's gem** (Build 54; replaces
  the old logo's silhouette). `hexagon()` there is the only place Village's shape is drawn: entries, nav gems, picture frames, map pins,
  share pictures, the front page's game gems and the logo all use it. Nothing else draws its own. Its box kept the old size, so it's narrower
  than its box. Only scaled, never stretched. It is every entry without a picture, every Page symbol's backing, and tick boxes.
- **An entry with a picture shows it whole** (Build 72, 2026-12-30; replaces "every entry is a piece"), on a pale tile of its Page's color, in
  lists and on cards; the solid piece is for entries without one. Both are `EntryPiece` (`src/components/EntryPiece.tsx`), never a `Piece` with an
  entry's picture. Map pins, share pictures, games' covers, the front page's gems and the logo keep the hexagon.
  Pages and Blocks are never pieces. Compact views of many items (Items' small tiles and rows)
  show the plain symbol instead of a piece (Matt, 2026-11-15). Entries show a group symbol (a Block's `symbols`, e.g.
  one per faction) when set, else initials.
- **Never blank**: a solid piece with no picture, symbol or initials has "village" cut out
  of it (a lone "v" under 64px), plain: the letters just show what's behind, no added
  color, with the wordmark's slice. The cutout is made once by `scripts/build-cutout.ts`
  into `src/lib/piece-cutout.ts`; rerun it if the outline changes.
- **The slice**: one band through the middle of the letters slides right, on the cutout and on
  every "village" wordmark, the front page and headers too (Matt, 2026-12-29; whole on the front page from 2026-12-12, and in headers for a day). Live text,
  cut in one place (`src/lib/wordmark.ts`), and still: the slice itself never moves. The one signature motion: when something turns solid (a tick), a
  band of the piece snaps into place (`snap` on `Piece`).
- **Inside a piece** only short initials or a symbol, in the middle. Names go under the
  piece in ink, like an app-icon label.
- **Pieces never touch in layouts**: leave a clear gap between them.
- **Solid = there, split outline = "not there yet, tap to fill"** (one meaning everywhere, 2026-12-30, Build 63b): an ink edge with
  pink (#ff2bd6) and violet (#8b3dff) offset copies. It covers the ways into building ("add", a new Page, an entry that still needs
  something) and a player's own unticked boxes. Never decoration, and never on something already there. The split is
  also the loading look (not there yet, on its way), the one kind you don't tap. Solid pieces are one color. (`glitch` on `Piece` and `Wordmark`, a
  yellow and violet split, was the old banner logo's look and is unused for now.)
- **The cut gem = hold it** (Build 73, 2026-12-30, `docs/blocks/my-play.md`): an entry's icon with a bevel lit from the top left can be held (right-clicked) to mark it: "I have it", "In my
  party". Marked, it catches more light and wears a small mark. Only on what can be marked, never decoration; the Planner's empty places are pale ones. One hold, one menu: a card's own rows sit under
  My play's. `cut` on `Piece` and `EntryPiece`, `holdMark` on the row.
- **Add and Fix** (Matt, 2026-12-20): the two ways to change the app look the same in every skin. Adding something
  new to a Block is a "+" in the split outline (`btn-add` in globals.css), at the right end of the Block's header.
  Fixing an entry is the yellow pencil, no word on it (`FixButton`, `src/components/app/FixButton.tsx`) in the same spot on the
  entry's card. Anything that changes an entry (a field's pencil, a missing part's "Add it") follows Fix; anything
  that adds to a Block follows Add. Spec: `docs/workshop.md`, "Two buttons".
- **Colors**: ink #15171c and signal yellow #FFC53D frame every screen (ink top bar,
  yellow main button). Yellow means "act on this" or "your choice". One standard color per
  Page in every game (eight: berry, sun, plum, sky, teal, leaf, indigo, added for Classes 2026-11-11, and slate, added for Party 2026-11-14); a game's genre may shift the shade, never the hue. Each game picks a
  `shade` in `src/data/games.ts` (standard, cozy, fantasy, shooter, openworld; table in
  `src/lib/shades.ts`); `GameShade` applies it to that game's screens only, and share
  pictures use it too. Fortune's Weave and Ocarina of Time are fantasy.
- **Three levels**: a Page is its color as a light tint behind the screen, a Block is a
  white panel, an entry is a solid piece in the Page color. Each Page has its own symbol;
  in navigation the current one sits inside a piece.
- **The Workbench** (agreed 2026-10-31): editors in the Workshop sit on a faint dot grid with
  white boxes edged in ink and a yellow ring on the box being typed in (`workbench` in
  `globals.css`). Previews never get special styling: they look exactly like the app (a Page
  tint behind white cards). Dots mean "you're building"; a Page tint means "this is the app".
  On a phone the preview is a sheet under the editor with a drag handle (`split.tsx`). The
  frame is `EditorShell.tsx` (main action and X pinned at the top; closing with unsaved
  changes asks Save draft or Discard). Built into Set up and the character form first; the
  rest of the Workshop follows.
- **Type**: Rubik only, heavy for names, regular for reading. One exception: the optional Pixel skin
  (`docs/skins.md`, 2026-12-11) sets headings, names, initials and the main button in Pixelify Sans, and the Fantasy skin
  (`docs/skins-fantasy.md`, 2026-12-12) sets them in Cinzel; reading text stays Rubik in both.
- **Skins** (`docs/skins.md`): optional looks for the game app, picked per game on each device. Each skin is a whole
  world (Matt, 2026-12-12): its own materials for the frame (top bar, windows, navigation), so inside a skin the ink
  bar and white panels give way to it. Every skin keeps the logo, yellow for "act on this", each Page's hue and
  Rubik for reading. Pixel is the Valley Almanac's wooden menu over a pixel sky; Fantasy is a mage's codex under
  a night sky (dark glass edged in gold, gem pieces). Because a skin can be dark, a component that colors words inline
  with a Page color passes it through `wordColor()` (`src/lib/skins.ts`), and a pale wash mixes into `var(--card)`,
  never `white`; pop-ups drawn over the whole page use `SkinPortal` so they keep the skin.
- **In code**: `Piece` (any width or `size="fill"`, `outline`, `image`), `NavSymbol` and
  `EntryIcon` for Page symbols and entries, `LogoMark`, `Wordmark` and `TopBar` in `Logo.tsx`, colors
  as CSS variables in `globals.css` (`--signal` is the yellow, `btn-primary` the main
  button). Check shapes at `/lab/brand`. Share pictures (`src/lib/og-card.tsx`) draw the
  piece with plain SVG and use the Rubik files in `src/lib/og-fonts` (next/og can't use
  the variable font) and the logo in `src/lib/og-art`. The tab and phone icons are the
  plain files `src/app/favicon.ico` (16 and 32), `icon.png` and `apple-icon.png`.
- **Side scrolling** (standard from 2026-11-29, modeled on "Just built"): anything that scrolls
  sideways is a `ScrollRow` (`src/components/ScrollRow.tsx`): mouse wheel, faded edges, arrows and
  a thin "how far along" bar, on phones too. Never a bare `overflow-x-auto` strip. Exceptions: the
  phone's looping Page bar (`AppNav`, no ends) and wide tables (`StatTable`).
- **The header** (2026-12-30, Matt: "always on screen", slim; `docs/forums.md`, "On every page"): two slim sticky rows on every page and skin. The ink bar
  (48px, 52 on computers): logo, bubble, then the Workshop's hammer (with what waits for you), bell and you. Under it the path's strip (32px, 30; on computers it starts after the logo): ‹ ›, the path,
  and an open chat's Search and Follow. Never a third row. `--header-h` is both. The game's name is a plain link home; other games, the Look and the button's
  side are in the Home button's menu. A forum's name opens the other forums, and the path starts at "Forums" (Build 62); in a chat
  it goes up to the forum and always shows whole: the title is cut, never the game (2026-12-30). On a phone in
  a game the chats' number is on the green chat bubble in the Home button's own outline (Build 89, `docs/home-button.md`, "The Forum
  bubble"), in a gem only when you're on the forum; on a computer Forum is the sidebar's first tile, with that bubble (Matt, 2026-12-30).
- **Block header** (standard from 2026-11-29; lighter from Build 63, 2026-12-30, `docs/app-design.md`, "Slice 2"): every Block has the one
  header in `BlockView` (`Blocks.tsx`): symbol and name, its builders' faces (`BuilderStack`), then Download, Chat, Share, Add. On a phone
  the first three are behind one "…" (`BlockMore`), so the name is never cut. Share is on every Block. Download only where there are
  rows (not Guides, Tier lists, Planners); Add not on Tier lists or Planners. The "Built by" line is at the Block's foot. A Page's only
  Block doesn't repeat the Page's name. **On a phone with several Blocks the pinned row of Blocks is the header** (Build 71): it names the
  Block in view and holds its "…" and Add; the first Block draws no header, a later one only its name. Nothing at the top is said twice.
- **Page search** (Build 63): one search per Page, `PageSearch`, with where it looks beside it (This page, one Block, Whole game); the
  game's home uses the same one. No search inside a Block. Every row, tile or card of an entry carries `{...entryMark(block.id, entry.id)}`
  (`find-entry.ts`), so a find can scroll to it. A Page's Blocks are a row pinned under the header, chips on a computer and headings on a phone (`BlockChips` in
  `PageView.tsx`). What pins there takes its height from `--tabs-h`, `--types-h` and `--section-h` (globals.css), never a number of its own.
- **View settings** (standard from 2026-12-12): a sort, filter, view mode or tab starts from the site's
  default on every visit and holds only while the player stays on the page (`useViewSetting`,
  `src/components/useViewSetting.ts`; it also resets when Next hides a page you left). While one isn't the
  default, a `ResetChip` says so beside it ("Sorted by Best Spd · Reset"); a dropdown is a `ViewSelect`,
  which marks the last pick "· last used" without applying it. Never `useStored` for these: that's for
  layout (panel widths, folded panels) and real saved work keeps its own storage.
- **Remembered filters** (standard from 2026-12-25): a filter never hides things unsaid. While one is on (the route, a Checklist's "Who and
  when" and "With what I have"), a `KeptChip` near the top names it and clears it in one tap; at the default there's none. On a phone a chip that has scrolled
  away stands in the pinned row till it's back, by itself (Build 71). While a phone's Page search is in use it takes the whole row and the route's
  chip steps aside: the search looks at every route and each find names its own, and the chip is back when the search is put away (2027-01-01). A list or
  search it leaves something out of shows a `KeptMiss` ("Also on 2 other routes: Maria and Tobias · Show all"), never a bare empty
  result. A new filter is one `KeptFilter` (`src/lib/kept.ts`) given to both (`src/components/Kept.tsx`).
- **Tooltips** (standard from 2026-12-12; touch rules 2026-12-14, rules in `src/lib/tip.ts`): only `Tip`
  (`src/components/Tip.tsx`), never a `title` attribute. One style (`.tip` in globals.css, restyled per skin). With a
  mouse: shows on hover, beside what it describes. On touch: tapping a control (button, sort header, filter, toggle)
  only does its action; its tip shows on a long-press, and the tap that follows is cancelled (an entry's long-press is its My play menu instead, and so is a long-press on any control inside a card that can be marked (2027-01-01, `hold-near-controls`)). Things that only explain
  (a badge, a time, a heat cell, or a trigger marked `explain`, like an (i) icon) show on a tap. A touch tip sits
  just above what was touched (below near the top of the screen), clear of the finger and never over it, and rings
  it (2026-12-15: a tip at the screen's edge was "nowhere near the thing I'm tapping"). Every tip closes on scroll (of the page or a box it's in), on the next tap or
  click anywhere, on Escape, and after 4 seconds on touch. Links and `mouseOnly` triggers (drag handles) show tips with
  a mouse only. A control that needs explaining on a phone gets a small (i) beside it (`Tip explain`), not a tap-tip.
  `bare` adds no box around the trigger.
- **Cursor** (Matt, 2026-12-27): whatever can be pressed shows the finger, from one rule in globals.css's base layer. Something pressable
  that isn't a button or link needs `role="button"` or `cursor-pointer`.
- **Motion and loading** (standard from 2026-12-25): one easing and set of times, `MOVE` (`src/lib/motion.ts`) and `--move-*` in
  globals.css. A loading shape is a `.shimmer` the exact size of what replaces it. A small button gets its 44px on touch from `.tap`.
  No CSS rule may ask `:has()` about an inline style (`src/lib/rules.test.ts`, 2026-12-26): it made every moving thing on the site recheck
  the whole page. A screen Next has put away carries `data-away` instead (`AwayMark`). Something that follows a finger is drawn the way
  `src/components/app/stick.ts` does it, not by writing styles or through React (docs/home-button.md, "Why it was choppy").
- **Pictures in a field** (standard from 2026-12-28, `docs/blocks/pictures.md`): only `EntryPicture` (`src/components/app/Pictures.tsx`), small or as
  wide as the card (`full`, a builder's choice in Set up), always whole, a tap opens it over the screen. A full one is a shrunk copy with its place held.
- **Layers** (standard from 2026-12-14): one z-index scale, CSS variables in globals.css: page (`--z-page`) < sticky
  header (`--z-sticky`) < tray (`--z-tray`) < video dock (`--z-dock`) < sheet/modal (`--z-sheet`) < the video dock while its spot is in the sheet on top (`--z-dock-sheet`) < tooltip and
  small menu (`--z-pop`) < toast (`--z-toast`); in Tailwind, `z-(--z-sheet)`. Never a bare number like `z-[90]`.
  Everything a route draws sits in `.page-layer` (layout.tsx), sealed (isolation), so nothing in the page (a gem's
  tilt or blur, a sticky header) can rise above a sheet. Every sheet and modal is an `Overlay`
  (`src/components/Overlay.tsx`): drawn at the end of <body> in the opener's skin, the page dimmed behind and held
  still (`useScrollLock`, which pins the body so it works on iPhone Safari, and puts the scroll back on close), and a
  tap on the dim closes it. The lock is taken as the sheet is drawn and first stops a page still gliding from a flick
  (on an iPhone a glide left running eats the next tap); an opener that shows its sheet a moment later (an address
  change) calls `holdScroll()` in the tap itself (`src/lib/scroll-lock.ts`). The sheet inside stops its own clicks (`onClick={(e) => e.stopPropagation()}`). One
  exception: the Workshop's editor (`EditorShell`) stays in the page (a column on computers, a modal on phones) so a
  resize never loses unsaved work; it still holds the page still. 3D effects (the gems' tilt) only with a mouse.
- **Above the header** (2026-12-24): what an iPhone shows above the top bar when it bounces is `<html>`'s background, so on every
  page with the bar it's `--above-header`, the color of the bar's top edge (globals.css; each skin sets its own), and
  `HeaderColor` gives the phone's status bar the same one. A new skin, or a new color for the bar, sets it too.
- **Editable** (Build 17, 2026-12-20; replaces the hammer-and-wrench pattern): one look for "you can edit this", an amber
  dashed outline (`--editable` and the `editable` class in globals.css), the same in every skin. It shows only while
  editing (an entry card in edit mode, an editor's editing area in `EditorShell`, your Party plan, your own tier list)
  and on the ways in while a ghost is open (the card's Fix, your own update's Edit), never while just browsing. Text
  boxes inside stay plain (the Workbench's dashed edge and yellow ring). Ghosts keep their violet hatch, so the two
  never look alike. It means community-editable content only, never an ordinary form field (signing in, your profile,
  a report, pasting a link), and never search and filter boxes.
- **Editing on the card** (Build 17, docs/blocks/ghosts.md): an entry's Fix turns the card itself into the editor (the
  entry form in card mode: a slim bar with the path and Cancel, the card's fields open, the rest under "More fields",
  one "Post my update · N changes"). Posting opens the player's update as its ghost. The fix sheet over the app stays
  for adding to a Block ("+").
- **Workshop simplicity** (Matt, 2026-12-15, from the Workshop load audit): judge every Workshop screen against a
  player mid-game, on a phone, with a minute to spare, who noticed something missing or wrong.
  - A flow started from the app opens over the app and returns there. It never strands the player in the Workshop.
  - The default view shows only what's needed to finish. Anything that can be guessed is filled in (Page and Block
    from the link, symbol, color, source "I saw it in my game"). Everything else goes under one fold ("Edit other
    fields", "More", "More map tools"). A new entry also shows the fields its Block's entries usually fill (Matt,
    2026-12-19): builders open it to fill what they already know.
  - A fix opens on the field it's about. The whole form is one tap away ("Edit other fields"), never the start.
  - Builder tools (Set up, Type, Wiki, Paste, arranging) sit behind one "Builder tools" menu per Block (and one for the Page, with Add Block), never a row
    of chips. In Set up a field row shows its name, a show switch and drag; the rest opens when the row is tapped.
  - Players' words in first-time flows: list, section, suggestion, "other players check it". Builder terms (Block,
    Page, Set up, moderator, Market Day) only in builder tools, with a `Tip` where needed.
  - One verb for every editor's main button: "Send". "Draft" means only a sent suggestion; work not sent yet is
    "unsent".
  - Players see three states: Waiting for votes, In the app, Not added. Facts are voted "Looks right" / "Looks
    wrong"; removals keep their own "Remove it" / "Keep it". The "fix this" icon is the pencil (2026-12-20).
  - Count the taps when adding a flow: a fix 4 or fewer, a new entry 5 or fewer, marking an entry a hold and 1. Write the count in the spec.

## Safety rules (launch audit, 2026-12-20)

1. Every SECURITY DEFINER function sets `search_path`, checks `auth.uid()` and the caller's right to act on the row
   it touches, and is granted to `authenticated` only, unless signed-out use is the point (then grant `anon` by name).
2. No `FOR ALL` policies. Moderators write through functions; a table policy only grants what a client may do directly.
3. An UPDATE policy's `WITH CHECK` repeats the INSERT rules, or the grant is limited to the columns that may change.
4. Nothing that keeps history is deletable from the client: history tables have no DELETE policy and no cascade from
   a deletable parent.
5. Every table players write to has a database cap (a slow-down trigger or a check inside the function), votes
   included. Writes that can be changed back and forth are counted in `write_log` (`count_write`).
6. Every new database rule gets a pglite check that tries the direct table write as `anon`, a stranger and a new
   game's starter, not just the happy path through the function.
7. Redirect targets go through the one `safeNext()` (`src/lib/safe-next.ts`). No hand-written `startsWith('/')` checks.
8. A route that serves other people's files from our domain sets a strict type allowlist, `nosniff` and a sandbox CSP.
9. `when others` in SQL always `raise warning` with what failed; never a bare `null`.
10. Unsent work is keyed by what it's about (game, block, entry), never one slot per game.

## Commands and folders

- `npm run dev`: the site on http://localhost:3000, and on the phone at the address it prints. Also `npm run build`, `npm run start`, `npm run lint`.
- **The database is on this PC** (2026-12-27, `docs/local-database.md`): made-up content, built from the migrations. `npm run db:start`,
  `db:reset`, `db:stop`, `db:status`. The live one is reached only by commands ending in ":live", which read `.env.live`. Never use those,
  or put a live address in `.env.local`, unless Matt asks for it. Never link the Supabase CLI to the live project.
- `npm test`: unit tests (`src/**/*.test.ts`, Node's own runner) and database checks
  (`supabase/tests/*.mjs`, on an in-memory Postgres).
- Browser tests (Playwright, `e2e/`, one spec per area: `pages`, `items`, `maps`, `skins`, `workshop`,
  `share-cards`, `credit`), each at computer and phone width, no console errors, screenshots in `test-results/smoke/`.
  `npm run test:quick` runs the quick set (`e2e/quick.spec.ts`, tagged `@quick`: home, a game page,
  search, sign-in; under 2 minutes); `npm run test:quick -- items` adds an area's spec. `npm run test:full`
  (same as `npm run smoke`) runs everything, four tests at a time. `SMOKE_URL=http://localhost:3000` runs either
  against `npm run dev`. A new area gets its own spec file, not a bigger quick set.
- Seed content for the forums and chats (made up, only staff see it): in the local database already; on the live site, `npm run seed:live -- counts`;
  `npm run test:seed` runs the browser tests with it in view. See `docs/forums.md`, "Seed content".
- `node scripts/perf-phone.mjs [label]`: the phone speed check (Pixel 7 screen, CPU slowed 4x) against a
  production build (`node scripts/test-site.mjs 3202`, then `PERF_URL=http://localhost:3202` in front): page-jump time, long tasks,
  dropped frames, layout shift, and tray drag delay and redraws. `PERF_ONLY=trays|navs`, `PERF_URL=<site>`.
  `node scripts/perf-items-scroll.mjs` does the same for flicking down the whole Items Page (pinned headers, chip jumps).
  `node scripts/perf-tray-open.mjs` times a Just built card opening on a game's home (tap to card, server trip, picture).
  `node scripts/perf-videos.mjs` times a spot with 8 videos: opening, first play, switching.
  `node scripts/perf-forum-trips.mjs` counts what a game's forum and the forum home ask the database, signed in, and how many round trips that takes.
  A local production server keeps old pages in `.next/server/route-cache`: delete it after a rebuild.
- `npm run backup:live` copies the live database and every picture to this PC, outside the repo; `npm run backup:try` proves the newest copy restores (`docs/backups.md`).
- `npm run db:seed-app` builds `supabase/seed-app.sql` from the starter Pages; `npm run db:check`
  checks the database answers and the schema and starter data are in. Made once, rerun when
  their source changes: `node scripts/build-cutout.ts`, `build-pixel-piece.ts`, `build-fantasy-art.ts`, `build-og-icons.ts`,
  `build-logo.ts` (every icon, from the logo files).
- Folders: `src/app` (pages and routes: the game app in `src/app/g/[game]/(app)`, the Workshop in
  `src/app/g/[game]/workshop`), `src/components` (the game app's Blocks in `src/components/app`),
  `src/lib` (logic, tests beside it), `src/data` (games and starter Pages), `supabase/migrations`
  (SQL Matt runs, in order) and `supabase/tests`, `scripts`, `docs` (specs), `public` (served
  files), `art` (full-size originals, not served), `e2e` (the browser tests).
- Styling: Tailwind v4 classes in the components, and one stylesheet, `src/app/globals.css`, for the
  colors (CSS variables) and the few shared styles (`workbench`, `metal`, `tip`...).

## Working notes

- **Browser tests, two levels** (Matt, 2026-12-13). They build the site when something changed and run on that copy, on port 3200
  (`scripts/test-site.mjs`, 2026-12-25), never on `npm run dev`: there the tests switch the site's cache off.
  That copy reads the database on this PC (starting it when needed), each question once a day, the rest from saved answers
  (`scripts/test-db.mjs`, `docs/test-database.md`), and a test that tries to change data fails the run. After changing local content a
  test looks at: `npm run test:refresh`; to put all of it back: `npm run db:reset`, never while another chat's tests run. One full suite at a time across all chats: they share this computer. Check that none is
  running first, in a step of its own. Each run keeps its results (a failed test's trace) in its own folder,
  `test-results/playwright/run-<date>-<time>-<id>`, for two days (2026-12-26), so a small run beside a full one can't break it. The
  small one needs its own port: `SMOKE_PORT=3202` in front.
  - While working, run only `npm run test:quick` and the specs for the area you changed
    (`npm run test:quick -- items`). To skip the build while changing one page, start `npm run dev` and put
    `SMOKE_URL=http://localhost:3000` in front; a few specs at most.
  - Run `npm run test:full` once, right before pushing. `npm run test:live` runs the quick set on the live site, only when Matt
    asks (each question asked live once a run, `e2e/live-once.ts`).
  - If test:full fails, stop and list the failures with a one-line likely cause each. Do not start
    fixing until Matt says which to fix.
  - Never wait on a running test with repeated checks. Run it in the foreground, or tell Matt it's
    running and stop.
- **The live database is on Supabase's Pro plan, Micro compute** (Matt, 2026-12-30; free before, and it ran over). The rules that keep its use small stay, because they also keep the site fast (`docs/database-use.md`). Look at a change on
  `npm run dev` and measure speed on a built copy (`node scripts/test-site.mjs 3202`), both on the local database, never on the live site. A server read
  everyone shares is `'use cache: remote'`, kept a minute when it failed. In the browser, who's signed in comes from
  `useAccount`/`useVillager`, never a read of its own, and a live line only goes where people wait for what it brings.
- Next.js 16 with Cache Components: `params` are promises. Read URL data inside
  `<Suspense>`. Compute dates in client components so pages can prerender.
- Run `npm test` after changing the schema or Standouts; `npm run build` before committing.
  After an SQL data change, delete `.next/cache/fetch-cache` before a local build, or it reuses old
  database answers.
- A Vercel deploy stuck on "pending" can finish later and replace newer ones on the live site
  (2026-11-09). After a stuck deploy, check the live site has the newest code, not just the
  latest commit's status; if it rolled back, push an empty commit.
- The phone app's service worker (`public/sw.js`, production builds only) also runs on the local
  `village-prod` server. After a rebuild, if a page looks old there, unregister it (DevTools →
  Application, or `navigator.serviceWorker.getRegistration().then(r => r?.unregister())`) and reload.
  On the live site pages always come from the network first.
- Vercel skips building commits that only change `docs/` or `*.md` files (`vercel.json`,
  `scripts/vercel-ignore.sh`), to keep the number of kept deploys and build minutes small (Vercel is on Pro from 2027-01-01, with a $10 monthly budget that pauses the site when reached). Rebuild commits
  and empty commits still build. A notes-only commit's GitHub status may say "skipped" or stay empty.
- The game app reads from the database (`src/lib/app-data.ts`, cached, refreshed when a
  moderator publishes). Starter Pages live in `src/data/pages/`; `npm run db:seed-app`
  turns them into `supabase/seed-app.sql`, which is safe to rerun and never overwrites
  community edits. Matt runs SQL in Supabase's SQL Editor before the code that needs it
  is pushed: Vercel's build reads the live database. `npm run dev` runs a new migration on the local one by itself.
- The folder name has a capital V, so npm-created packages go in lowercase subfolders.
