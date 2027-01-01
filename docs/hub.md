# The hub: Village · Main

**Retired 2026-12-30.** The manager chat does this job now: `docs/manager.md`. This file stays for its migration review
checklist ("Reviewing a migration", below), which the manager still uses, and as a record of what was decided and run before then.

The hub chat kept the roadmap (`docs/blocks/README.md`) and the parts every Block shares, and
reviews database changes before Matt runs them. This file is its hand-off note: a fresh hub chat
reads it first. Keep it short and current.

## How it works (from 2026-11-12)

Leaner, to spend fewer credits. Matt agreed on 2026-11-12.

- **Block chats talk to Matt directly.** They report outcomes to him, not through the hub. The
  hub isn't woken after every turn, so Block chats are best started by Matt, or detached from the hub.
- **Only database changes come to the hub.** That means new migrations, and changes to RLS,
  triggers or SQL functions. Shared code files (the piece, `src/lib/fields.ts`, the entry panel,
  `CharacterCard.tsx`, the Workshop, `types.ts`, `app-data.ts`) need no go-ahead. A Block chat checks
  `git status` first, stages only its own files by name, and says in its commit message which
  shared files it touched.
- **One check per change.** The chat that pushes checks the deploy and the live site. The hub
  doesn't re-verify.
- **Model by task.** Use the big model (Opus) for design, new Blocks and database work. Use Sonnet
  for small fixes, wording, notes and docs. A new chat can be started on either.
- **Fresh chats over long ones.** When a chat gets long, start a new one from its Block's spec or
  this note. Long chats cost more on every turn.

## Reviewing a migration: what has caught real bugs

- **A fix to a function starts from `supabase/current/functions/<name>.sql`** (2027-01-01), its text as it is now, never from an older migration: a third of them were changed by several, some by
  swapping lines, so the newest file that holds one whole can be many changes behind. Write the whole function again, no more swaps. Then run `npm run db:current` and commit what it
  writes: the diff there is exactly what the migration changes. `npm test` fails while the two disagree. After merging two branches with migrations, run it again rather than merging those files by hand.
- **No `row` as a variable name** in PL/pgSQL (`row.x` can fail to parse); use `vid`, `lst`...
- **Triggers on `drafts` must never block publishing.** Wrap their bodies in
  `exception when others then return new`.
- **Rate limits count `created_at`.** Players' rows get it stamped by `a0_created_at_now`
  (20261111130000). New player-written tables need that trigger, or the date forced in the slow-down.
- **Removed or moderated text must not come back** on resend, withdraw or copy. Key it per player
  (see `tier_removed_reasons`).
- **Views run as `security_invoker = true`.**
- **Draft statuses still waiting:** checking, open, approved, preview. A content migration skips
  cards with one waiting, or updates those Drafts too.
- **Update only untouched starter content** (exact jsonb match), append a revision, move the
  Stable pointer, and make it safe to run twice. A purely additive change (one key that's missing,
  nothing overwritten) may instead require the starter name plus the key being absent (20261119000000).
  For entries a seed added recently, "exactly one revision" also proves nobody touched them
  (20261119120000): every publish appends one. For older entries that earlier migrations changed,
  use "no revision with a `draft_id` or `created_by`" (20261123000000): every player publish goes
  through `ship_draft`, which sets both, and migrations set neither.
- **The SQL Editor only shows the last result.** Put all the checks Matt should read in one final select.
- **Say the run order at the top** (this, then `seed-app.sql`), and what happens if it's reversed.
- **Server calls to outside sites:** allow only known hosts, validate ids, cache, use short timeouts.
- **Community text in downloads:** never let a cell run as a formula.

## State on 2026-11-14

Live: Blocks 1 to 9 (Characters, Items, Guides, Questions, Videos, Tier lists, World map, Classes
with units linked both ways, Planner with party, builds and sharing), and the integrations: the
phone app, Discord posts and Communities, Spreadsheets download and paste-in batches, and wiki
links. The roadmap is in `docs/blocks/README.md`. All migrations up to 20261118000000 are run.

Since 2026-11-12:
- The bottom bar is one looping, swipeable row of every Page (no More tray). Matt kept it on 2026-11-20 when a review
  asked for a More tray again; don't bring the tray back without asking. Since Build 46 Home has its own slot beside it.
- The top of every Page is slim: a title row with the questions bar, then one row for Block
  tabs, the route drop-down and the spoiler eye. Page and Block descriptions are no longer shown.
- **No hourly limit on Drafts** (Matt, 2026-11-14; 20261117120000). Still no hourly limit, but since 2026-12-20
  (Matt's batch C, 20261220100000) a daily ceiling of 300 single Drafts and 20 KB each; batches keep 3 a day. Don't
  tighten it without asking.
- Entry names may be 1 character or more (Mu, Io), in Drafts and batches.
- The Workshop's "In the app" lists are A to Z.
- **Asking to remove an entry** (Matt, 2026-11-15; 20261120000000, waits on Matt's run): in an
  entry's editor, "Shouldn't be in the app? Ask to remove it" sends a Draft with `action = 'remove'`
  and a reason. Anyone signed in can ask, for anyone's entry; others vote "Yes, remove it" / "Keep it";
  a moderator approves or declines. Approving drops the entry's pointers (its versions stay) and
  declines fixes still waiting on it. A moderator can "Bring back" from the removal's Draft
  (`restore_entry`, 20261120120000): its newest version returns and the chat says it's back.
  Tests: `supabase/tests/remove-check.mjs`.
- **A tag can have a list of choices** (Matt, 2026-11-15; `choices` on a tag in `game_blocks.fields`,
  made in Set up's "Make a list" panel, `ChoiceList.tsx`). The entry form picks from it. On a Classes
  Block the band tag's list orders the ladder and its info heads each band, replacing tier header
  cards. 20261121000000 moved Fortune's Weave's five tiers into its Tier list (waits on Matt's run).

- **Last chances sort by deadline** (2026-11-20): the chapter is read from each deadline's words (`src/lib/deadline.ts`),
  so community edits keep sorting; choose-one items list each option, what it gives and who in your party it helps. Route-based
  screens wait for the saved route instead of flashing "All". 20261126000000 gives Theodora's real dates for Talimun's
  Paralogue (run 2026-11-20). **My run** on the Party Page: last chances by chapter, then recruits and class steps by
  Renown and level (docs/blocks/planner.md).
- **Builder readiness** (Matt's Ocarina early-Builder review, 2026-11-21; plan in docs/workshop.md): Page and Block
  Drafts (20261122000000) turned out to be run already. **Setups as Drafts** (20261127000000, run by Matt 2026-11-21
  without a hub review, since no hub chat was open): Builders submit Set up, Planner setup and map pictures for votes;
  `ship_setup` checks and rebuilds them and refuses a setup that changed since it was sent. Tests:
  `supabase/tests/setup-check.mjs`. **Checklist and Timeline Set up** (docs/blocks/checklist.md, timeline.md):
  20261128000000 lets setup Drafts change their fields (one line in `ship_setup`), run by Matt 2026-11-21.
  **Changing an empty Block's type** (docs/workshop.md): 20261129000000 adds a type part to `ship_setup`, run by Matt
  2026-11-21. **Starting a game** (docs/games.md): slice 1, games read from the database, is live (20261130000000, run
  by Matt 2026-11-21; the site falls back to `src/data/games.ts` for anything missing). Slice 2, Builders start a game
  at `/start` (20261201000000, run by Matt 2026-11-22), is live, and so is slice 3, launching at 5 votes or by a Village
  moderator (20261203000000, run 2026-11-22). Slice 4, game settings as Drafts (20261204000000, run
  2026-11-22), is live too: every item from the Ocarina early-Builder review is built.

- **The Staff room** (Matt, 2026-11-22; docs/staff.md): /staff, for Village-wide moderators since 2026-12-24: tools and numbers, a staff-only chat,
  and a site feed read from what the database already records. 20261205000000 (run 2026-11-22; tests:
  supabase/tests/staff-check.mjs).

- **Hiding Matt's test posts** (the 2026-12-10 review, fix 3): 20261206000000 marks 19 of Matt's own test messages
  in Fortune's Weave's chat as taken back by him (hidden, not deleted; moderators can Restore). Data only, run by Matt 2026-12-10.
- **Ocarina's card line** (the 2026-12-10 review, fix 5): 20261207000000 replaces "help build it before launch"
  (written before its Nov 5 release) with "Out now on Switch 2. The Workshop is open: help build its app", only
  while the old words are there. Data only, run by Matt 2026-12-10. The same review
  dropped spoilers from the sidebar's Page counts and the count from Tier list and Planner tabs.

- **Tidy videos** (Matt, 2026-12-19; docs/blocks/videos.md, "Many videos on one spot"): 20261219200000 adds
  `video_plays` and `count_video_play` (one play per viewer per video per day, for ranking only), plays in
  `video_tallies` (dropped and made again: new column), `back_my_video` (the adder's upvote, first 10 minutes, 3+
  videos only) and a 3-a-day cap for accounts under 7 days in `videos_slow_down`. Run by Matt 2026-12-19 without
  the hub's review, at his say. Tests: `supabase/tests/videos-check.mjs`.
- **Builder credit** (Build 7, 2026-12-19; docs/rewards.md, "Credit from what's live"): 20261219300000 adds read-only
  `credit_drafts` (internal), `entry_credit` and `builder_credit`, security definer because they read `moderators`;
  they send only counts, ids and the moderator mark. Run by Matt 2026-12-19 at his say, without the hub's review.
  Tests: `supabase/tests/credit-check.mjs`.
- **Rewards for builders** (Matt's plan, 2026-12-12; docs/rewards.md): 20261212000000 adds `badges` and `badge_awards`
  (a general table, so event badges are one row), Founding Builder #1 to #100 (a trigger on Drafts reaching the app,
  wrapped; past Builders numbered quietly, the Founder left out), `market_day_builders` and a Monday 04:00 UTC pg_cron job
  that keeps each week's builders and posts them to Discord (new kind `spotlight`), `creator_notes` (moderators only),
  `fresh` on `draft_published`, and `key_from` giving a Page called Credits the key `credits-page`. **Waits on the hub's
  review and Matt's run.** Tests: `supabase/tests/rewards-check.mjs`.
- **Game aliases** (the front page search pass, 2026-12-12; docs/home.md): 20261212100000 adds `games.aliases` (text[],
  up to 12, 1 to 40 characters, lowercase, checked by `game_aliases_ok`) and fills Fortune's Weave's and Ocarina's while
  empty. No policy, trigger or RLS change: reading and editing games stay as they were. The site works before and after
  (until it runs, the two games' aliases come from src/data/games.ts). **Run by Matt 2026-12-12**, then a rebuild
  commit to refresh the cached games; both games read their aliases from the database.
- **Tier list "Updated" date** (share cards for Discord, 2026-12-12; docs/blocks/discord.md, Part 3): 20261212120000 adds
  one read-only function, `tier_list_stamp(game, block)`: the newest `updated_at` among a Tier list Block's submitted
  lists, as a date only (no names, no lists). `stable security definer`, `search_path = public`, execute granted to anon
  and authenticated, like `tier_list_count`. No table, policy, trigger or RLS change. Runs on its own, in any order. The
  site works before and after: until it runs, a Tier list's share card date is the newest edit among the entries it
  ranks; after, its next card (within a few minutes) shows when the community list last changed. A withdrawn newest
  list moves the date back to the one before. Tests: two checks in `supabase/tests/schema-check.mjs`. **Run by Matt
  2026-12-12**; the live Unit tiers card now says "Updated Nov 20" (the newest submitted list).
- **Map framing** (Matt, 2026-12-13; docs/blocks/world.md, "Framing the map"): 20261213000000 replaces `ship_setup` with the
  20261129000000 version plus one part: a map Draft's `crop` ({ x, y, w, h, turn }, percent of the picture, turn 90/180/270)
  is tidied like `cleanCrop` and kept on the Block's map; the whole picture unturned is dropped. Same `security definer`,
  `search_path`, checks and revoke as before; no table, policy or RLS change. Moderators already save the framing directly,
  so the site works before and after; until it runs, a Builder's published map Draft loses its framing. If 20261127/28/29
  is ever rerun, rerun this after. Tests: two checks in `supabase/tests/setup-check.mjs`. Reviewed by the hub (this chat).
  **Run by Matt 2026-12-13.**
- **Map straightening, labels and zones** (Matt, 2026-12-13; docs/blocks/world.md, "Straightening, labels and zones"):
  20261214000000 replaces `ship_setup` with the 20261213000000 version plus three parts of a map Draft, each tidied like
  `mapOf` in src/lib/world-map.ts: `straight` (four corners in percent of the upload, kept 0 to 100; the flat copy's path
  checked exactly like the picture's: ours, this game's, uploaded by the author or a moderator; its size), `labels` (up to
  200: id, words trimmed to 60, spot, size s/m/l, angle -180 to 180, color from a fixed list; broken ones left out, two with
  one id refused) and `zones` (up to 60: id, name, 3 to 80 points, color, and a link kept only when it names a card of this
  game in that Block, its Page taken from the Block's own `page_key`). Same `security definer`, `search_path`, checks and
  revoke; no table, policy or RLS change. Moderators already save all three directly, so the site works before and after;
  until it runs, a Builder's published map Draft loses them. If 20261213000000 (or 20261127/28/29) is ever rerun, rerun this
  after. Tests: ten checks in `supabase/tests/setup-check.mjs`. Reviewed by the hub 2026-12-13 (two small notes, neither blocking: a straightened map sent without its size gets size 1 rather than a refusal, as the picture does; a label or zone name of only tabs or line breaks is kept as blank and the app then hides it). **Run by Matt 2026-12-13.** Changed after Matt tried the feature (03c5935): it also keeps the map's
  pin look (`pinStyle`: a palette color other than yellow, size s or l), labels keep font, effect and capitals and take sizes
  xs to xl, and colors are the 12-color map palette plus the first names. Reviewed again by the hub 2026-12-13; the
  readout gained `map_pin_look_kept`. Map changes now go in as a setup Draft for everyone, moderators included (no more
  direct save), so until this version runs, publishing one drops the straightening, labels, zones and pin look.
  **New version run by Matt 2026-12-13.**

- **Item symbols and the Items redesign** (Matt, 2026-12-13; docs/blocks/items.md): 20261215000000 (generated by
  `scripts/build-item-fill.ts`) adds `games.symbols` (jsonb: the game's symbol set, up to 60 of { id, name, glyph, color },
  checked by `game_symbols_ok` as a table constraint, so moderators' direct saves are checked too) and replaces `ship_game`
  with the 20261204000000 version plus "symbols" (same check, refused if the set changed since it was sent). Same
  `security definer`, `search_path` and revoke; no policy or RLS change. Data: Fortune's Weave's set (18 symbols, while
  null); its two Items Blocks' setup, only where missing (a Symbols list field, "Where to get it" source kinds, Who can
  use it as links to Units, headline stats and Uses); and 199 entries filled in from their own text as new revisions,
  only where the sections are still exactly the starter data's and no Draft waits (the second run adds nothing). If
  20261204000000 is ever rerun, rerun this after. The site works before and after. Tests: `supabase/tests/symbols-check.mjs`.
  **Waits on the hub's review and Matt's run.**
- **More points per zone** (Matt, 2026-12-14; docs/blocks/world.md, zones): 20261216000000 replaces `ship_setup` with the
  20261214000000 version, one change: a zone keeps up to 300 points when a map Draft is published (`where j <= 300`, was
  80), matching `ZONE_POINTS_MAX` in src/lib/world-map.ts. Same `security definer`, `search_path`, checks and revoke; no
  table, policy or RLS change. Until it runs, a published zone with more than 80 points loses the rest (its outline cut
  short), so run it before the app change goes live. If 20261214000000 (or 20261213000000, 20261127/28/29) is ever rerun,
  rerun this after. Note: the setup Draft's 200,000-byte cap still applies (each point is about 20 bytes, so roughly
  10,000 points in all across a map's zones); past it, sending is refused with "That setup is too big to send", not cut. Tests: one check in `supabase/tests/setup-check.mjs`. **Run by Matt 2026-12-14**
  (live readout checked: `zones_keep_300_points` true, the rest still true).

- **Moderator powers and votes** (launch audit batch B, 2026-12-20; audit/2026-12-20-report.md, findings 1, 4, 15):
  20261220000000 takes away moderators' raw table writes, since anyone who starts a game moderates it. Entries
  (`cards`, `card_revisions`, `card_pointers`, `pointer_events`): no browser writes at all. `games`: an UPDATE-only
  policy and a column grant (title, short_title, platform, release_date, genre, shade, cover, paths, symbols, wiki:
  what Game settings and the wiki check write), no insert or delete. `game_blocks`: insert and update for mods, no
  delete (it cascaded to every entry). `app_pages`: insert and update; delete only while no Block is on it (Add a Block's
  roll-back). `drafts`: column grant (status, decided_by, decided_at, decline_reason) plus `drafts_client_guard`, which
  for `anon`/`authenticated` only allows declined, removed or open, never touches a published Draft, and needs
  decided_by to be the caller. It deliberately raises (not wrapped): it returns at once for the publishing functions'
  owner, so publishing is never blocked. Votes: `draft_vote_stays_put` / `batch_vote_stays_put` triggers stop a vote
  moving, and the UPDATE policies repeat the not-your-own check (the app's upsert still works). `draft_credits`: only
  yourself, as author, on your own Draft. `founding_builder_check`: adds "the game is launched" (prelaunch, launch or
  live), and logs a warning instead of a bare `null`. App change: the Notice Board's "Remove Draft" isn't offered for a
  published Draft. Tests: `supabase/tests/powers-check.mjs` (43 checks, every direct write as a game's starter, a
  voter and a stranger) and one changed check in `schema-check.mjs`. **Run by Matt 2026-12-20** (live readout checked:
  old `FOR ALL` policies gone, 9 new ones in, no browser writes to entries, games status/popularity/delete and block
  delete refused, the 3 triggers and the new `founding_builder_check` in place).
- **Limits and tighter grants** (launch audit batch C, 2026-12-20; findings 5, 10, 12, 13, 16, 17): 20261220100000.
  Caps: single Drafts 300 a day per author (batch rows aside, Village moderators aside) and 20 KB of content (setups
  200 KB, as `ship_setup`), as `drafts_slow_down` plus the `drafts_content_size` constraint; Draft, batch and Community
  votes 120 an hour each, a changed vote counting like a new one (counted in the new private `write_log` by
  `count_write`; the app's upsert counts once); "was this right" reports 20 an hour; Draft views 1000 a day (past that
  not recorded, day forced to today); pictures 50 a day across the three buckets and only in a real game's folder
  (`picture_upload_check`, a trigger on `storage.objects`; Village moderators aside). `video_tallies` ranks signed-in
  plays only. Grants: default EXECUTE off for `public` and `anon` (postgres's defaults; supabase_admin's can't be
  changed by postgres, logged); every public function keeps its signed-in grant, loses `public`/`anon`, and 16
  read-only ones get `anon` back (the ten tallies and credits, the three moderator checks, `count_video_play`,
  `wilson_lower`, `profile_counts`); trigger functions callable by nobody. `search_path = public` on the 5 helpers;
  warnings instead of `when others then null` in the 7 functions (and in the unrun 20261124000000_inbox_news.sql).
  App change: email sign-in no longer makes accounts. Tests: `supabase/tests/limits-check.mjs` (59 checks).
  Reviewed by the hub checklist in the same chat. **Waits on Matt's run.**
- **Own drafts and "Show in my app"** (Build 15, 2026-12-20; docs/blocks/ghosts.md): 20261220200000_own_drafts.sql.
  `draft_shows` (draft, player, created_at; a row means "show this waiting update in my app"): RLS on, select, insert
  and delete only your own rows, insert only on a waiting (checking or open) Draft, no update, nothing for anon; dated
  by `a0_created_at_now`; 200 ticks an hour (`count_write`). A new Draft status `withdrawn` (constraint redone);
  `drafts_client_guard` as before plus: a withdrawn Draft can only be removed by a moderator, never reopened or
  declined. `own_draft(d, 'withdraw' | 'replace', content)`: security definer, `search_path = public`, authenticated
  only; only the author, only while checking or open with no `decided_by`, never a batch row; replace only an `edit`
  Draft, name 1 to 120, 20 KB, 300 a day (`count_write`, Village moderators aside), same Draft and base, votes and other
  players' ticks cleared, theory follows the new flag; each writes a system note in the Draft's talk (`withdrawn` /
  `replaced`, the replaced version kept in the note's `was`). No `when others`, no `row` variable, no trigger on
  `drafts` added. Tests: `supabase/tests/own-drafts-check.mjs` (56 checks, as anon, a stranger, another player and the
  game's moderator; runs twice). Reviewed by the hub checklist in the same chat. **Run by Matt 2026-12-20** (checked
  live: the table and function are there and closed to signed-out visitors).
- **Asking for a game** (Build 20, 2026-12-20; docs/home.md, "When search finds no game"): 20261221000000_game_asks.sql.
  `game_asks` (name_key, asker, name, game_id, created_at; one row per player per name): the key is the name's letters and
  digits (`game_name_key`, start_game's own rule), made by the database, as is the tidied name; RLS on, select and delete
  only your own rows, insert only the `name` column, no update, nothing for anon; refused for a game already in Village
  (any status but archived); dated by `a0_created_at_now`; 30 asks an hour (`count_write`, so taking back and asking
  again counts). A trigger on `games` links a new game's asks to it (`game_id`), wrapped so starting a game never fails
  (`raise warning`). `wanted_games(max)` and `wanted_count(name)`: security definer, read-only, counts and names only,
  granted to anon by name for the front page. Tests: `supabase/tests/asks-check.mjs` (44 checks, as anon, a stranger and
  a new game's starter; runs twice). Reviewed by the hub checklist in the same chat; one open point for Matt: the names
  players type show in Most wanted, and there is no way yet for a moderator to hide one. **Run by Matt 2026-12-20** (checked
  live: row security on, closed to signed-out visitors, the key the database's own, the link trigger there).
- **Most wanted needs two asks** (Matt, 2026-12-21; docs/home.md): 20261221100000_wanted_two_asks.sql replaces
  `wanted_games` with the same function plus `having count(*) >= 2`, so a name only one player typed is never handed to
  everyone. Nothing else changes (same grants, security definer, search_path; `wanted_count` returns no names). The page
  already hides single asks, so it looks the same before and after. Tests: three more in `supabase/tests/asks-check.mjs`
  (47 in all). Reviewed by the hub checklist in the same chat. **Run by Matt 2026-12-21** (checked live: the
  function needs two asks, signed-out visitors can still read it, counts only).
- **Chat data under the forums** (Build 25, 2026-12-22; docs/chat.md, "Step 6"): 20261222000000_chat_data.sql adds
  `chat_messages.scope` ('game', 'site', 'talk'; a game message has a game, the others none; all existing rows 'game',
  not rewritten) and `topic_id` (a post; the database names its thread `post:<id>`), `chat_topics` (read by all, added by
  moderators through `add_chat_topic`, 20 a day), `chat_thread_marks` (follow 'self'/'auto'/'off', posted, last read) and
  `chat_mentions` (tags and replies to your message), both read-own only and written only by functions or triggers.
  Triggers: `chat_place_check` (topics and post threads belong to their place), `chat_keep_place` (a client never moves
  a message or changes its author; not definer, checks `current_user`), `chat_thread_news` (the first poster follows,
  read marks move, mentions; wrapped, `raise warning`), `drafts_chat_marks` (publishing moves a Draft thread's marks to
  its card; wrapped). `chat_thread_of`/`chat_thread_rows` mirror `threads.ts` (invoker). Limits in `write_log`: follows
  200 an hour, read marks 2000 an hour (only a mark that moves counts). `chat_mentions` is in live updates. Tests:
  `supabase/tests/chat-data-check.mjs` (114 checks, as anon, a stranger and a new game's starter; runs twice).
  Reviewed by the hub checklist in the same chat. **Run by Matt 2026-12-22** (checked live: 223 messages all 'game', 8
  topics, 3 marks from the backfill, the four triggers and ten functions there, signed-out visitors can't follow,
  players can't write marks). Mentions don't reach the bell as inbox news (`supabase/not-run/README.md`): whoever
  writes that leaves its mention part out.
- **Editing and removing your own messages** (Build 30, 2026-12-22; docs/chat.md, "Step 7"): 20261224000000_own_messages.sql
  adds `chat_messages.edited_at` (stamped by the database only), `chat_message_edits` (the words before each change; read by
  the place's moderators, written by a trigger, no client writes or deletes) and two functions for signed-in players,
  `edit_message` and `remove_message` (author only, words only, 60 of each an hour in `write_log`; not a voted poll's question;
  not a post others replied to). No policy on `chat_messages` changes. Tests: `supabase/tests/own-messages-check.mjs` (as anon,
  a stranger and a new game's starter; runs twice). Reviewed by the hub checklist in the same chat. **Run by Matt 2026-12-23** (checked live: the whole readout
  true, the policies on `chat_messages` as before).
- **System lines in the forum** (Build 32, 2026-12-23; docs/forums.md, "System lines"): 20261225000000_forum_lines.sql adds
  `forum_lines` (a private queue: row security on, no policies, no grants), `forum_line_rules()` (every threshold and limit)
  and triggers on `chat_reactions`, `drafts` and `draft_batches` (all wrapped, `raise warning`) that queue a line and call
  `post_forum_lines()`; a pg_cron job (`village-forum-lines`, every 10 minutes) posts what had to wait. Every function is
  definer with `search_path` set, and callable by nobody. `chat_messages_thread_key_check` now also takes `line:<id>`, for
  system messages only. No policy changes. Tests: `supabase/tests/forum-lines-check.mjs` (as anon, a stranger, a moderator
  and a new game's starter; runs twice). Reviewed by the hub checklist in the same chat. **Run by Matt 2026-12-23** (checked live: the
  three triggers and the timer on, the list closed to players and visitors, only the milestones already passed in it).
- **Database speed** (Build 11, audit batch E, 2026-12-24): 20261228000000_database_speed.sql wraps `auth.uid()` in every
  `public` rule that calls it (rewritten from the live rules, read back, and stopped if anything else would differ), merges the
  two read rules on `tier_placements`, adds 68 indexes so every foreign key has one (67 live: `tier_removed_reasons` isn't there), and gives `moderators` (a number column:
  its `game_id` can be empty), `tier_list_saves` and `party_plan_saves` a primary key. Left alone: storage rules, the 5 "unused"
  indexes, and `chat_thread_marks` (no primary key, a unique index instead). If an older migration is rerun, rerun this after it.
  Write new rules with `(select auth.uid())`, and index new foreign keys. Tests: `supabase/tests/speed-check.mjs` (what six kinds
  of people can read, change and delete, before and after; runs twice). Reviewed by the hub checklist in the same chat.
  **Run by Matt 2026-12-24** (checked live: the readout true, the advisor down to `chat_thread_marks` and unused indexes).
- **Taken-down tier reasons stay down** (2026-12-24): live had an earlier 20261109120000_tier_lists_submit.sql than the file (no
  `tier_removed_reasons`, older `remove_tier_reason` and `tier_write`), so nothing failed, but a removed reason could come back.
  20261229000000_tier_removed_reasons.sql adds that table and the two functions, and nothing else. When a review changes a file
  Matt already ran, give the change its own migration. Tests: `supabase/tests/removed-reasons-check.mjs` (starts from live's older
  functions; as anon, a stranger, a new game's starter, the player and a moderator; runs twice). Reviewed by the hub checklist in
  the same chat. **Run by Matt 2026-12-24** (checked live: the table is closed to players, both functions use it, both lists as before).
- **Setup defaults** (Build 53, 2026-12-28): 20270106000000_setup_defaults.sql adds `games.default_skin` and `game_blocks.default_view` (a short lowercase
  word or empty), and teaches `ship_game` and `ship_setup` to take them and the Picture kind of field. Who may write either is as before.
  Tests: `supabase/tests/setup-defaults-check.mjs`. **Run by Matt 2026-12-28.**
- **My map** (Build 55, 2026-12-29): 20270107000000_my_map.sql adds `games.my_map` (moderators, or a settings Draft) and `player_maps`, one row a player a game:
  its owner reads it, nobody writes it directly. `save_my_map` rebuilds each pin from checked parts, `share_my_map` turns the link on or off, and
  `shared_map` (anon too, on purpose) answers a shared one without labels or the account. Tests: `supabase/tests/my-map-check.mjs`. **Run by Matt 2026-12-29.**
  20270107100000_pokopia_world.sql (Pokopia's World Page, My map on): **run by Matt 2026-12-29.** SQL that changes a game's row or Pages doesn't show on the
  site by itself (the games list is kept for days): afterwards a moderator saves a change in that game's Game settings.
- **Your pins** (Build 57, 2026-12-29): 20270108000000_map_overlay.sql, after 20270107000000 (run it again if that one ever is). No new table: `my_map_on` (inside only) lets
  a game with a map picture keep players' pins, `save_my_map` takes notes (80 characters) and which map a pin is on, and `shared_map` leaves notes out. Tests: `my-map-check.mjs`. **Run by Matt 2026-12-29.**
- **Never run, and moved out (2026-12-31):** 20261124000000_inbox_news.sql and 20261125000000_profile_pictures.sql are in
  `supabase/not-run`. Don't run them as they are: each needs a new migration written first. The one trigger the first held that later files
  count on is 20270119000000_draft_news_trigger.sql. Tests: `supabase/tests/draft-news-check.mjs`. **Run by Matt 2026-12-31.**

Open, waiting on Matt:
- **Tests only Matt can do (signed in or on his phone):**
  - the new bottom bar and the slim Page top on a real phone, and the iPhone home-swipe gap;
  - dragging to reorder a party by touch;
  - submitting and withdrawing a tier list, a personal list, and switching the tier badge off;
  - sending a real paste-in batch;
  - the pop-out video player and the chat's bottom bar on an iPhone;
  - the phone app's offline reading.
- **The Notice Board:** the idea of showing it to moderators only and renaming it "Reports" was never answered.
- **Patch watch:** waits for a game that patches.
- **Classes slice 3** and **World Foes:** next in their specs, when Matt wants them.
- **Later:** dark mode, banner art, measurement and a weekly report.

## Chats

Each Block chat is named `Village · Block: <name>`, and integrations are `Village · <name>`. Find
them in the sidebar or with ListAgents. The old hub chat (very long) is kept as history, renamed
"Village · Main (old)".
- **Review fixes** (2026-12-24): four files, in order.
  20261230000000_moderator_limits (a moderator updates only `spoiler`, `removed_at` and `removed_by` on messages and `status` on
  questions; `chat_guard_removal`; `staff_feed` closed for those who can't act), 20261230100000_mutes (`mutes`, one trigger
  `zz_not_muted` on 20 tables and `storage.objects`), 20261230200000_account_checks (`only_discord_signups` for the Before User
  Created hook, `profile_names_check`, `handle_new_user` tidied), 20261230300000_private_votes (own votes only; totals through
  `draft_vote_counts`, `batch_vote_counts`, `game_vote_count`, `vote_weeks`; 20 functions now run signed out). A new table players
  write to needs `zz_not_muted` too. Rerunning 20261220100000_limits.sql or 20261219100000_profile_counts.sql undoes part of the
  last file: run that again after. Tests: `supabase/tests/review-fixes-check.mjs`. **Run by Matt 2026-12-24** (checked live, reading only), and he turned the hook on.
- **Safety gaps** (2026-12-24): 20261231300000_safety_gaps.sql, before the site that goes with it: a message's pictures must be its
  author's own, private signal lines, new-account limits. Tests: `safety-gaps-check.mjs`. Run and checked live 2026-12-24.
- **Faster builder credit** (2026-12-25, docs/rewards.md): 20261231700000_faster_credit.sql, after 20261231200000. `credit_drafts` takes the
  builder too and starts from published Drafts; the same answers, compared before and after in its own readout. Rerunning 20261231200000 makes one
  builder's credit slow again: run this one after. Tests: `faster-credit-check.mjs`. **Run by Matt 2026-12-25** (its own readout, all true).
- **Search** (2026-12-25, docs/forums.md "Search"): 20261231500000_search.sql, any time after 20261231400000. `search_chats` runs as its
  owner and writes out who may read a chat message, so a change to those rules changes it too. Rerunning
  20261220100000_limits.sql stops visitors searching: run this again after it.
- **Starter questions** (2026-12-25, docs/home.md "Starters"): 20261231900000_starter_questions.sql, after 20261231000000. Words only, no table,
  function or rule: rewords the untouched starters, hides the test post 225 and what's under it (not if a real person is in it). Safe to
  rerun. Tests: `starter-questions-check.mjs`. Reviewed by the hub checklist in the same chat (the live triggers on `chat_messages` are
  the repo's; rehearsed with Windows line endings). **Run by Matt 2026-12-25** (its own readout, all true; checked live).
- **What YouTube says about videos** (2026-12-29, docs/blocks/videos.md): 20270109000000_youtube_details.sql, after 20270104000000. New tables `youtube_videos`
  and `youtube_channels` (anyone reads, only the service role writes), `youtube_lookup` (signed in, capped), `save_youtube` and `videos_to_refresh` (service
  role only). No timer in the database: Vercel's daily cron. **Run by Matt 2026-12-29** without the hub's review. Tests: youtube-check.mjs.
- **Which video comes first** (2026-12-29, docs/blocks/videos.md, "Ranking"): 20270110000000_video_ranking.sql, after 20270109000000. `score` and `pinned` on
  `videos` (set by the database only), `score_videos` (service role only), `pin_video` (moderators), a trigger on `card_pointers` that gives a published guide its own
  videos, and single-number limits. Redefines `video_defaults`, `videos_slow_down`, `videos_to_refresh`, `save_youtube`, `staff_limits` and `set_limit`: if 20270104000000 or
  20270109000000 is run again, run this one again after it. **Run by Matt 2026-12-29** without the hub's review. Tests: video-ranking-check.mjs.
- **Likes on videos** (2026-12-29, docs/blocks/videos.md, "Likes"): 20270115000000_video_likes.sql, after 20270110000000. No new table. Redefines `video_points`: if
  20270110000000 is run again, run this one again after it. `guide_passersby` (open to signed-out visitors on purpose: it only says which videos). **Run by Matt 2026-12-29**
  without the hub's review. Tests: video-likes-check.mjs.
- **Walkthroughs** (2026-12-29, docs/blocks/guides.md, "Walkthroughs"): 20270111000000_walkthroughs.sql, after 20270110000000. More room for a walkthrough's text in a
  draft. **Run by Matt 2026-12-29** without the hub's review. Tests: walkthroughs-check.mjs (30 checks).
- **Concerns** (2026-12-28, docs/staff.md, "Concerns"): 20270105000000_concerns.sql, after 20270104000000. New tables `concerns`, `concern_pictures` and `concern_salt`
  (closed to clients), a private `held-pictures` bucket, and storage rules: a picture under review can't be deleted, and only whoever may decide moves it.
  Open to signed-out visitors on purpose: `pictures_out`, and `raise_rights_concern` until 20270126000000_rights_form_after.sql. If 20270105000000 is
  run again, run 20270125000000_rights_form.sql and then 20270126000000 after it. **Run by Matt 2026-12-28** without the
  hub's review. Tests: supabase/tests/concerns-check.mjs.
- **Limits staff set** (2026-12-28, docs/staff.md, "Settings"): 20270104000000_limit_settings.sql, after 20270103000000. New tables `limit_kinds`
  and `limit_settings` (closed to clients), `game_id` on `write_log`, and one place that counts, `limit_hold`; the slow-down functions,
  `send_batch`, `start_game`, `answer_question` and `vote_chat` ask it. If an older file with one of those is run again, run this
  one again after it. **Run by Matt 2026-12-28** without the hub's review. Tests: supabase/tests/limit-settings-check.mjs.
- **Mod team** (2026-12-26, docs/staff.md): 20270101000000_mod_team.sql, after 20261231950000. New table `mod_log` (closed to clients) and one
  logging trigger on 17 tables; `moderators`, `mutes` and `flags` gain columns; `is_staff` lets in appointed game mods; longer mutes are the
  ArchMods' only. Rerunning 20261230100000, 20261230200000, 20261222000000, 20261227000000 or 20261231100000: run this again after.
  Tests: `mod-team-check.mjs`. **Run by Matt 2026-12-26** (its own readout, all true; checked live, reading only).
- **Page names** (2026-12-26, docs/workshop.md "Renaming a Page"): 20261231950000_page_names.sql, after 20261215000000 and 20261220100000.
  `rename_pages` (the game's moderators, 60 an hour), `ship_game` also takes `pages`, and nobody updates `app_pages` directly. Rerunning
  20261204000000 or 20261215000000 puts the old `ship_game` back: run this one again after. Tests: `page-names-check.mjs`.
  **Run by Matt 2026-12-26** (its own readout, all true; checked live, reading only). The hub hasn't reviewed it.
- **Closest matches** (2026-12-25, docs/forums.md "Search"): 20261231800000_closest_matches.sql, any time after 20261231500000. The rules on who
  may find what move, word for word, from `search_chats` into `chat_search_find` (nobody calls it from outside), and `search_chats_close` asks it
  for half the words or more. Rerunning 20261231500000 or 20261220100000_limits.sql: run this again after. Tests: `search-check.mjs`.
  **Live** (checked 2026-12-25, reading only: its four functions and who may call them match the file). No hub review is noted.
- **This helped, best answers, Agree/Disagree** (2026-12-24, docs/forums.md "Votes"): 20261231200000_answers_and_votes.sql, after
  20261230300000. `chat_topics.kind`, `chat_votes` (own rows only), `chat_answers`, `vote_chat`, `mark_best_answer`, `chat_vote_counts`;
  `builder_credit` gains `helpful`; the seed functions take votes. Rerunning 20261220100000_limits.sql or
  20261219300000_builder_credit.sql undoes part of it: run this one again after. Tests: `answers-check.mjs`.
  **Run by Matt 2026-12-24** (its own readout, all true).
- **Staff is Village-wide only** (2026-12-24, docs/staff.md): 20261231100000_staff_village_wide.sql, after the review fixes.
  `is_staff()` is now `runs_village(auth.uid())`. Rerunning 20261205000000_staff_room.sql undoes it: run this one again after. Tests:
  `staff-check.mjs`, `reports-check.mjs`. **Run by Matt 2026-12-24** (checked live, reading only).
