# Rewards for builders

**Status:** Items 1 to 4 built 2026-12-12, with a general badges table. The SQL
(`supabase/migrations/20261212000000_rewards.sql`) waits on the hub's review and Matt's run; until then the parts
that read it stay hidden. · **From:** the "Village Rewards" doc
(https://claude.ai/code/artifact/441b94bc-cc93-46a7-952d-da63d5684254) and Matt's plan of 2026-12-12 · **Code:**
`src/lib/credits.ts` (wording, ordering, the creator note, which Market Day to show; tested),
`src/lib/credits-data.ts` (server reads, cached), `src/lib/og-card.tsx` (`BuiltBy`),
`src/components/inbox/LiveNotice.tsx`, `src/components/profile/VillageBadges.tsx`,
`src/components/home/BuiltByVillage.tsx`, `src/app/g/[game]/(app)/credits/page.tsx`, `src/app/builders/page.tsx`,
`src/lib/live-credit.ts`, `src/components/app/EntryBuiltBy.tsx`, `src/components/profile/BuilderHeadline.tsx`,
`src/components/credits/CreatorNotes.tsx` · **Tests:** `src/lib/credits.test.ts`, `src/lib/inbox.test.ts`,
`src/lib/live-credit.test.ts`, `supabase/tests/rewards-check.mjs`, `supabase/tests/credit-check.mjs`,
`e2e/credit.spec.ts`. Build 7 (credit from what's live) built 2026-12-19; its SQL
(`20261219300000_builder_credit.sql`) was run by Matt the same day.

## The plan, in order

| # | Reward | Build | State |
|---|---|---|---|
| 1 | Credit on shared cards, and a "your fix is live" notice with a share link | Small | Built |
| 2 | Founding Builder badge, numbered #1 to #100 | Small | Built |
| 3 | Market Day thanks on the front page and posted to Discord each Sunday | Small | Built |
| 4 | Creator credits page in each app, and a note to each featured creator | Small | Built |
| 5 | Impact counts ("your Iron Sword entry was viewed 140 times"), private at first | Medium | Later |
| 6 | Limited event badges (Launch Crew for a new game's first two weeks, expansion week) | Medium | Later: one `badges` row each |
| 7 | Leaderboard of top builders, once there are about 20 monthly builders | Small | Later |
| 8 | Discord role sync (badge becomes a server role); each server adds a bot | Large | Later |

## Who it's for, and when

**Primary: the moment a fix goes live.** A builder's Draft was published (usually on Market Day). Trigger: the
pop-up under the bell, or the inbox. State: proud, a few seconds to spare. Done: they shared it to their Discord or
friends, and the card that shows there carries their name and Village's. Time: one tap.

**Secondary**
- **A player seeing a shared card** in Discord: who built it is on the picture, so Village reads as made by people.
- **A first-time visitor on the front page**: real names thanked last Sunday, and "88 Founding Builder numbers left".
- **A creator** whose video is featured: a thank-you note from a moderator, and a page they can link to.

## 1. Credit on shared cards, and "your fix is live"

- **Share pictures** of an entry say "Built by Ana and Ben" (`BuiltBy` in `og-card.tsx`): under the name when the card
  has a piece (characters, places, weapons), else at the bottom (guides). Names are everyone whose change to that
  entry reached the app, the latest first, two then "and N more" (one extra name rather than "and 1 more"). Removals
  aren't building it. Starter content has no Drafts, so it shows no credit (nothing made up).
- **The entry panel** says the same ("Built by …", three names, each opening their profile), replacing "Last improved
  by". Names take the panel's own text color: the Fantasy skin darkens "ink" under the panel's scrim.
- **"Your fix is live"**: the inbox's `draft_published` now reads "Your fix to Iron Sword is live" (or "Iron Sword is
  in the app" for a new entry, from the new `fresh` flag) and has a Share button. When one arrives, a card drops from
  the bell once (`LiveNotice`), with Share up front and "See it"; several at once (Market Day) are one card. Closing,
  sharing or opening it marks the news read. It isn't shown on the inbox page, which lists it.
- Share addresses are `/g/<game>/<page>/<block>.<slug>`, which always opens the entry with its preview card.

## 2. Founding Builder

- The first 100 villagers whose change reached any app, numbered in that order, for good. Village-wide, not per game.
- Builders from before the SQL are numbered by their first change in the app, quietly. **The Founder isn't counted**
  (he has his own Founder mark); 100 numbers go to the community. Matt can change this: one line in the SQL.
- New ones: a trigger on Drafts reaching the app gives the next number and sends `badge_new` news ("You're Founding
  Builder #12"). It never blocks a publish; at 100 it stops.
- Shown on `/me` and `/u/<name>` (a chip beside the title, and a tile with the game badges), beside names on Market Day
  thanks and the credits page ("#12"), and as the recruiting line on the front page: "Founding Builder, numbered #1
  to #100 … 88 numbers left", or "All 100 numbers are taken" once full.

## 3. Market Day thanks

- Each Monday at 04:00 UTC (Sunday evening in the Americas), `market_day_thanks()` keeps, per game, every builder whose
  changes reached the app in the week before (Monday 04:00 to Monday 04:00 UTC), with their count. That week's Market
  Day is the Sunday in between. A week is kept once, so it posts once.
- **Front page**: replaced 2026-12-19 by the small "Built by the village" row (see "Credit from what's live"). Each
  game's Builders page shows its builders of the Market Day just past as "This week" (hidden once over a week old,
  worked out in the browser).
- **Discord**: a new kind of post, "Market Day thanks" (`spotlight`), on by default for new channels and turned on once
  for channels already connected; moderators untick it on the Discord card. One post per game, names linked to
  profiles, the title linking to the game's credits page. Nothing is posted in a quiet week. It never pings anyone.
- The SQL fills in the last finished week (no post), so the front page has something from day one.

## 4. Credits page, and a note to each creator

- `/g/<game>/credits`, linked from the bottom of the app's home ("Credits: who built this app").
- **Creators**: every channel whose videos are on the app's entries, most videos first, each with an anchor creators
  can link to (`#creator-<handle>`), its videos (thumbnail, title, the entry it's on). Names and titles come from
  YouTube, never from whoever added the video. Spoiler entries are named "a spoiler".
- **Builders**: everyone whose changes reached the app, most first, with Founding numbers; then "Add your name: help
  build it".
- **The note**: Village can't message a YouTube creator, so the game's moderators see "Copy a thank-you note" on each
  creator. It names the video and entry, links to their anchor, and says how to have it taken down. They send it as a
  comment or email, then tap "I sent it"; `creator_notes` remembers, so nobody sends two ("Not sent after all" undoes).
- "credits" is reserved: a Page called Credits gets the key `credits-page` (TS and SQL).

## Builder credit everywhere (2026-12-12)

One component, `BuilderName` (`src/components/BuilderName.tsx`), wherever a builder is credited: the name (opening
`/u/<name>`), their title as a small pill and their Founding Builder number as a small badge ("Kai · Keeper · Founding Builder #12"; "FB #12" where space is tight, `founding` on `BuilderName`),
each with the standard tooltip (what it means, what the next title takes). The Founder shows "Founder" in the badge's
place. A Villager (no change in the app yet) shows just their name. `BuiltByLine` is a row of them: up to 3, then "+N more".

- **On a Block** (Build 63, 2026-12-30): up to three builders' faces in its header, then "+N" (a tap opens everyone, with titles and
  badges), and the full "Built by" line at the Block's foot. Before that the line sat under the header, two lines on a phone.
- **Where**: the game home ("Built by", the top 3 builders, "+N more" opening the credits page), each Block (its faces and its foot, above),
  each entry (its panel, a Characters profile, an open guide), Just built, the front page's credit example and
  Market Day thanks, the credits page, and in the Workshop: Draft and batch rows, "A suggestion by …" in Set up, the
  posted-Draft lines and the published, declined and removed notes.
- **Pictures**: share cards and the Copy as image footer say it in plain words, no pills (`fitBuiltBy` in
  `src/lib/builder-credit.ts`): "Kai · Keeper · FB #12", or "Kai (Keeper · FB #12) and 3 more" when two names won't
  fit. The pill line is left out of Copy as image pictures (`data-capture-hide`), since their footer credits builders.
- **Data**: titles come from the role ladder in `ranks.ts`, counted the same way as profiles (each published Draft,
  village-wide); numbers from `badge_awards`, the same read as the front page. `builderRanks` and `gameCredits`
  (`credits-data.ts`) are cached and refreshed when a game publishes; the browser reads them once a visit from
  `/api/builders` and `/api/builders/<game>`. An answer with a failed read in it is kept for about a minute on the server,
  not an hour (`keep`, 2026-12-22). No SQL change.
- **Left as plain names, on purpose**: Workshop chat speakers, replies and quotes (conversation, not credit); Just
  built's small tiles ("by Ana", no room; their tooltip has the title); the maker of a shared tier list or party plan
  (a player's own list, not the app); profile pages, which already show the full title; the staff room.
- **Sample**: `/lab/brand` (dev only) shows made-up builders with numbers in each skin.

## Credit from what's live (Build 7, 2026-12-19)

Matt's rules: credit shows what someone built that's in the app now; never post counts, chat or votes cast. Credit
from others counts most (other people's yes votes on your Drafts, your answers that became entries); your own vote on
your own work never counts. For gamers: it should look good and be easy to share.

- **Counted by the database** (`20261219300000_builder_credit.sql`): `entry_credit(game)` per entry (who added it,
  whose fixes still show) and `builder_credit(game, who)` per builder per game (entries live, fixes live, yes votes
  from others, answers that became entries, live changes in the last 7 days, moderator). Read only.
- **Faster** (2026-12-25, `20261231700000_faster_credit.sql`): the same counts, starting from published Drafts and taking apart only
  the versions a fix is judged by; one builder's credit reads only their own work. `faster-credit-check.mjs` holds it to the first version's answers.
- **Helpful answers** (Build 39, 2026-12-24, `20261231200000_answers_and_votes.sql`): `builder_credit` also counts someone's replies in a
  game's Help posts that another player said helped, or that the asker or a moderator marked best (docs/forums.md, "Votes"). Each reply once,
  worth 2 like the rest of the credit from others. Not on your own question, not marked only by yourself, not from seed accounts. It shows as
  "2 helpful answers" on the Builders page and the avatar card, and "Helpful answers: 2" on a profile. Someone who has only answered is on
  the Builders page but isn't counted in "Built by N builders" (`buildersOf`).
- **"Still shows"**: a fix counts while at least one part it changed (the parts Build 1's merge compares: name,
  picture, each other top-level key, each stat, each section by label) has the value it gave. What a fix changed is
  its version against the one just before it, so a merged fix is judged by what it really changed. An entry a Draft
  added counts while the entry is in the app. Versions after a rolled-back pointer are left out. A value put back
  later credits the fix that first gave it (those are the words players see). Removed entries credit no one; removals
  and setups aren't credit. Answering your own question isn't an answer credit.
- **Entry line**: "Added by Alex · fixed by Sam and 2 others" (`EntryBuiltBy`), in the entry panel, a Characters
  profile and an open guide. Names open profiles (the header's arrow returns); "2 others" names them in a tooltip; two
  fixers are both named. No line without builder data. Left out of Copy as image pictures. Share pictures and each
  Block's "Built by" use the same live credit (`entryCredits`, `blockCredits`, `gameCredits` in `credits-data.ts`).
- **Builders page** (`/g/<game>/credits`, kept so shared links work; titled Builders, in the game's skin): "This week"
  from `market_day_builders`, then everyone ranked by credit (entries + fixes + 2 × (yes votes from others + answers + helpful answers),
  `rankBuilders`), each with title, Founding number and a Moderator mark (not ranked differently), then Creators. The
  game home's "Built by N builders ›" counts the same list and opens it; it replaces the top-3 "Built by" line and the
  old "Credits: who built this app" link at the bottom.
- **Creators**: channel names come from YouTube, saved per video and refreshed daily (docs/blocks/videos.md, "What YouTube says"), so
  YouTube isn't asked on every page view.
- **Profiles** lead with a builder card (`BuilderHeadline`): name, title, Founding badge with its number, "12 entries
  live · 34 fixes live", then per game. Under it "Confirmed by others: N" and "Answers that became entries: N", each
  hidden at 0. Votes cast and active weeks only on your own profile, lower down ("Just for you"). Your own profile has
  "Share my builder card": a 440px picture of the card made by Copy as image, with no footer (copied on computers,
  saved on phones).
- **When a profile can't load** (2026-12-26): each question a profile asks is asked once more if it fails (`twice`, `src/lib/twice.ts`); if that
  fails too, that part says "Couldn't load what they built just now" with Try again (`LoadFailed`), on /u and /me. A failed answer never reads as
  "Nothing of theirs is in an app yet" or "No villager by that name". Why: the credit count timed out once (visitors get 3 seconds) and did.
  The front page's lists: docs/home.md, "When a list can't be read". Not done: the count itself could be faster; a game's credits page (its
  videos, Market Day thanks) and the old front page's banner still keep a failed answer for up to an hour.
- **Front page**: "Built by the village ›" (`BuiltByVillage`): this week's top builders across games ("12 changes live
  this week": new entries and fixes in the last 7 days), opening the village-wide Builders page (`/builders`, each
  game's builders in short). Under it, while numbers remain, "Founding Builder spots left: 100 of 100" (the Founder
  isn't counted). The Help build pitch keeps its own Founding line.
- **"Your fix is live"**: unchanged. `inbox_draft_decided`'s note already opens the live entry and has a Share link.
  What sends it is `20270119000000_draft_news_trigger.sql`.

## The badges table

`badges` (key, name, note, game or null, numbered, cap, an event's start and end) and `badge_awards` (one per
villager per badge, its number, the Draft that earned it). Public to read; only `award_badge()` writes (players can't
call it). A Launch Crew badge is one row with `starts_at`/`ends_at` and a trigger or job that calls `award_badge`;
profiles show it with no new code.

## Decisions

- 2026-12-12 (building, for Matt to confirm): the Founder isn't a Founding Builder; numbers go by first change in the
  app; removals and Page or setup changes count as changes (as they do for titles).
- 2026-12-20 (launch audit batch B, 20261220000000, for Matt to confirm): Founding Builder numbers go only to changes
  reaching a **launched** game's app (prelaunch, launch or live). Anyone can start a game and moderate it, so publishing
  into your own unlaunched game handed out numbers. Still open: a starter of a launched game publishing their own Draft
  still earns one; "published by someone else" would close that too, at the cost of a lone builder waiting for a
  second moderator.
- 2026-12-12 (building): the weekly thanks run Monday 04:00 UTC, so a Sunday evening of publishing in the Americas
  lands in that week. Change the time with `cron.schedule('village-market-day', …)`.
- 2026-12-12: this supersedes the Discord decision of 2026-11-09, "No separate Market Day roundup": Matt's rewards plan
  asks for Sunday thanks. "New in the app" posts are unchanged.

## Open questions (for Matt)

- Should the Founder have a Founding Builder number (#1)? Today he doesn't.
- Is Monday 04:00 UTC a good time for the Discord thanks?
