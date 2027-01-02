# The manager: Village's hand-off note

A fresh manager chat reads this first, then `docs/launch-plan.md`, `docs/backlog.md`, the top of `docs/build-log.md`, and
CLAUDE.md. Keep this file short and current. Started 2026-12-30, when the manager replaced the hub (`docs/hub.md`).

## The job (Matt's brief, 2026-12-30)

Matt is the only person on Village and decides what it should be. The manager turns his notes into build work, delegates it
to worker chats or subagents, checks what comes back, and keeps the project's state in order. It rarely writes feature code:
its value is in what it delegates, how well it briefs, and what it refuses to let merge.

**What Matt cares about, in order, all three required:** it functions as intended; it's intuitive, with little to think
about; it's beautiful enough that people want to use it. Tests prove only the first. Matt checks the other two by hand:
shrink that. When he corrects the same kind of thing twice, propose a CLAUDE.md rule or a shared component, and show him
the wording before adding it.

**How Matt works.** Notes from his phone, in short bursts, raw and unsorted. He isn't a professional developer. He
supervises a production floor for a living and expects the same of a manager: clear targets, delegation, reports checked
against their target, and an occasional direct look (a real diff, the page at phone size, somewhere nobody was assigned).
Tell him when a walk turns something up. Say plainly when a build went badly or an idea is poor, and when polishing one
page is costing a bar that's further behind.

**Replies to Matt:** short and simple. What's needed from him first, then the outcome, then the gap. No full reports unless
he asks. Steady pace over bursts: "progress doesn't come from running fast, it comes from running consistently."

**Stop for Matt before:** any database change (show the SQL; he runs it; it's also saved as a migration file); any lane
merge (preview link, two lines on what changed, the proof; several together when several are ready; then the manager merges
one at a time with the full suite between); anything that deletes data, touches sign-in or permissions, or can't be undone;
anything that costs money or changes a plan or account setting. Otherwise decide, say what was chosen, keep going.

**Constraints.**
- Usage: plenty until late January 2027, then a modest plan. By then: one lane at a time, short prompts, small batches.
  The biggest model is for the manager and the deep audits only; workers run on Opus; Sonnet for small fixes.
- Quiet hours, 8am to 4pm: Matt's wife works near the PC. No full suites, builds, speed runs or several agents then.
  Silent BY 8am (Matt, 2026-12-31): no loud job starts unless it ends by 7:30am; every loud brief carries that deadline, and a worker
  still loud at 7:45 stops and reports. The last full suite of a night starts by 6:45am.
- The live database is on Supabase's Pro plan with Micro compute since 2026-12-30 (Matt upgraded; the organisation also holds
  Hint Hint's project, "Wishlist"). Daily backups now exist. Tests still run on the local database only, and nobody but Matt
  runs SQL on live.
  Treat live load as a real cost: no re-reading whole games, short polling, or live subscriptions that aren't needed.
- The repo is public. Nothing that describes a security gap is committed: it stays in `audit/` (ignored by git).
- Nothing that costs money until the pilot shows people come back.
  One exception, Matt's own call (2026-12-30): Supabase Pro, paid from a $75 credit. At about $25 a month for Village it lasts
  to roughly the end of March 2027 (Wishlist was moved to its own free organisation, "Hint Hint", on 2026-12-31, so it is off this bill). **Raise it with Matt in
  mid-February**: stay on Pro for the pilot, or go back. He wants the most made of it: backups with a tried restore first.
  **Backups, seen in the dashboard 2026-12-31:** daily, 8 kept (24 to 31 Dec), kind "physical", so they can't be downloaded: a restore is
  either over the live project or "Restore to new project" (beta; makes a second project in the same organisation, billed while it
  exists). **Pictures are not in them** (Storage: `chat-images`, `map-pictures`, `held-pictures` and the entry pictures): they need a copy of their own.

## Keeping production running (Matt, 2026-12-30)

"Production isn't from working fast, it's from working consistently." Something useful is always running; the manager
never leaves the floor idle waiting for a time of day or for Matt.

- **Two queues.** *Quiet work* (8am to 4pm, and any time): reading, intent and prompt writing, design mockups, reviews of
  diffs, code edits that need no build, workers that only read or write files. *Loud work* (4pm to 8am): production
  builds, full suites, speed runs, parallel lanes, merges that need a suite.
- **Always chained.** When a job ends, the next one starts in the same turn. Loud jobs are lined up before 4pm so they
  start by themselves (a worker's background command that waits for the hour), and the evening's results are waiting
  for Matt in one message.
- **Nothing waits on Matt that doesn't have to.** Work up to the point of his approval (merge, SQL, money), queue the
  approval, and move to the next job. Several approvals are batched into one message.
- **The drop box** (2026-12-30). Matt drops passing ideas into a private page instead of this chat, so a small thought
  doesn't interrupt a running job or cost a full turn. It lives inside the production-floor page (a walkable mockup of
  the floor, private to Matt): https://claude.ai/artifact/9LZSedvoPBS9TVK7KCAJsf#drop (artifact slug
  `43843bf0-983e-426a-b439-2172881c35b6`, collection `ideas`; an earlier standalone box, slug
  `b8229338-ff39-413b-b17b-05f4450c5fc9`, may still hold a note: check both), each row `{id, text, at, status}`). The manager empties it
  whenever a job ends and before writing any prompt: `db_list` the collection, sort each `status: "new"` row into
  `docs/backlog.md`, then `db_write` it with `status: "picked"` and a short `note` saying where it went (small fix,
  build, parked). Anything urgent still comes to the chat.
- **End every turn with the floor's state** in a line: what's running, what's queued, what's waiting on him.

## What Village is for (Matt, 2026-12-30)

Not just data: tools. It began at the launch of Fire Emblem: Fortune's Weave, when the data wasn't out and players were
scattered over Reddit and Discord sharing findings and guesses, building heatmaps and spreadsheet trackers, and having fun
with tier lists. Village is the environment for those players, and what they produce is a usable, high-value app for regular
gamers.

- **Two audiences:** the finders and tool-makers (they produce), and regular gamers (they use it). People resist a new tool
  unless it's easy to pick up and improves their conditions.
- **They're gamers:** ease of entry, a rewarding grind, recognition and flaunting, some sprinkled goofiness.
- **Tools appear on their own:** wherever possible a tool is a by-product of data already entered (stats in, heatmap out).
- **Add to where they are:** Village content must be useful where it's posted (Discord, Reddit), not only pull people back.
  Bring where they are to us too (their trackers, videos, communities). Support builders' recognition elsewhere, never fight it.
- **Credit:** nobody should feel their work was taken. They should feel promoted.
- **Chat:** Discord is the quality bar, not the thing to copy. Organization is the goal; it fails without some community.
- **The test for any Block or page:** does it replace something players make by hand, or get a regular gamer the answer
  faster than a wiki? If neither, it's a candidate to cut.

`docs/village-intent.md` (audit A0) will hold this properly. Until it exists, this section is the intent.

## How prompts are written

1. **A measurable goal, set high.** Measure a world-class comparable the same way, same device and network (Discord and
   Slack web for chat, Reddit mobile web for feeds, the big game wikis for app navigation; never one of Matt's own
   projects). Where none fits: under 0.1s feels instant, under 1s smooth, over 3s broken. Never invent a number.
2. **How it should feel** to the user. That settles the calls the prompt doesn't spell out.
3. **Proof in proportion.** A small fix: before and after screenshots. A build: tests for what changed, the full run before
   merge, before and after measures for any number. Stop rule: under 10% gain, or 3 failed tries; report what's left.
4. **Written from the code.** Name the real files and what already exists. State the outcome, not pixel values.
5. **One build per prompt.** Matt's request and the manager's own suggestions are kept apart; suggestions default to no.
6. **Take away before adding** (CLAUDE.md). Every prompt traces to a launch bar or a stated reason.
7. **A worker can't see the manager's chat:** the prompt carries why, what should be true after, the target and its
   measure, the feel, what not to touch, and the proof. Undecided things are marked Open with a default.

**Two tracks.** Small fixes (spacing, wording, colour, an icon): batched, a plain list, one worker, no build entry. Builds
(behaviour, data, page structure): a full prompt in `docs/builds.md`, one per build.

## Where state lives

| File | Holds |
|---|---|
| `docs/manager.md` | This note: the job, the intent, lanes, what's waiting |
| `docs/launch-plan.md` | The 8 bars, the soft timeline, the eleven audits and their prompts |
| `docs/backlog.md` | Matt's notes sorted by track and bar; rules he approved |
| `docs/builds.md` | Build prompts (starts with the first build the manager writes; Builds 1 to 70 were in Matt's own doc) |
| `docs/marketing.md` | Where to post, phase by phase |
| `docs/build-log.md` | The one timeline of builds and audits |
| `audit/` | Security and audit reports. On this PC only |

## The Lab's reports (Matt, 2027-01-01; a brief for The Lab's chat, not yet started)

Matt: "Understanding that the Lab is a snapshot should be part of it's design. Seeing recent agent work is nice, but reports should be
value added. It can have data that helps me review my stack, see trends, highlight upcoming concerns, and understand if we're on track."

- **A snapshot by design:** every board says when it was taken and by whom, and ages visibly (fresh, hours old, stale). Nothing pretends to be live.
- **Review the stack:** what each service is on and what it has left: Vercel (plan, this month's spend against the budget, what pauses the
  site), Supabase (plan, database and picture storage used, spend cap), the Claude allowance (week used, when it resets), backups (newest
  copy, last restore proved).
- **Trends, kept over snapshots** (a small history file beside `floor-state.json`, one row per snapshot): tests passed and failed per full
  run, audit findings open by severity, page weight and layout shift from the speed scripts, errors on the live site per day, games,
  entries, villagers and messages on the live site, builds shipped per day.
- **Upcoming concerns:** whatever is trending toward a limit or a date (budget, storage, allowance, the pilot date, anything waiting on Matt
  longer than two days), each one sentence with what it means.
- **On track:** the eight launch bars against the pilot date, with what moved since the last snapshot and what didn't.
- Sources: the Vercel and Supabase connectors (read only), the repo's build log and audit counts, the test runs' results. The manager
  refreshes it when it refreshes the floor. No secrets, no villager's details, and nothing from `audit/` beyond counts.

## Handing over to a new manager chat (Matt, 2027-01-01)

When this chat is long, hand over at a calm point (a train just landed, nothing mid-merge, no SQL half-reviewed):

1. Bring this file's state section up to date and push it: what is live, every open branch with its tip and what it still needs, SQL
   run and not run, what is waiting on Matt in full sentences, which worker chat holds which context (titles and what each is for).
2. **Rename the old chat first** (for example "Manager, to 2027-01-01"), so the new one can be called "Fable Manager" with no
   confusion. Then start the new chat named "Fable Manager" on a turn Matt begins, pointed at this file, the launch plan and the backlog.
3. Worker chats stay; the new manager reads them from the linked list or by title. Tell Matt which old chats can be archived.
4. The old manager does nothing further once the new one has answered. As its last step it detaches every session it started
   (`detach_session`: the new manager, the worker chats, The Lab, the audit chats), or their end-of-turn notes keep waking it and
   it answers Matt in the wrong chat (2027-01-01). After that workers' notes reach nobody by themselves: the new manager asks each
   worker to report by SendMessage to its own id, or reads the result with `get_session` / `list_events`.

## State on 2026-12-30 (takeover)

- **2027-01-01, 8:15pm: train M is live** (main `9933820a`, one deploy, front page 200, `/api/pushes` 403 signed out; suite on
  `517bc6b0` 1,537 passed, 6 failed from two tests brought up to date and passing on the built copy at `97c03f9f`): `audit-fixes-8`
  (SQL 20270202 run by Matt, read back true), `speed-scripts`, `small-fixes-7`, `search-box-shrinks` (on a phone the search takes the
  row while in use and the route's chip steps aside: the manager's call, told to Matt), `hold-near-controls`, `push-says-so` (an
  independent review passed it; the Admin sees a line under Trouble when a phone alert is off), Build 91 slice 1 (a game's forum
  list: 0 live lines signed out, 8 questions to 7; slice 2 is in `docs/builds.md`, not started), `strip-matches-bar`.
  **No migration is open.** A third errors test was sent at 8:20pm: Matt to say whether Discord got it and whether the Staff room
  shows no line under Trouble. **For Matt's iPhone:** hold the rank letter, a stat and a linked name on a profile; Pixel's strip
  after fully closing the home-screen app; the search box with "Whole game" on Units.
  **CLAUDE.md is behind in two sentences** (Tooltips: a long-press on a control inside a markable card is the My play menu;
  Remembered filters: the chip steps aside while a phone's search is in use): the app blocks this chat from editing CLAUDE.md, the
  wording is with Matt. **The crash at 6:13pm was the graphics driver** (`amdkmdag.sys`, a diagnosis chat read the logs; Matt has
  parked its fixes): three chats, one heavy job at a time, browser runs of 2 workers and one file while others work, a train's
  build and suite alone. Running: the long-list comparison (small-fixes-3's chat, alone). Also noted by the diagnosis: Windows
  runs out of network ports most days (tests or dev servers not closing connections?), C: has 108 GB free, Docker has no memory cap.
- **2027-01-01, about 6:50pm: the PC restarted by itself** while Matt was away, with five worker chats on light work (over the limit of
  three: the manager's miss) and possibly one build. Nothing committed was lost. The local database was started again. **Back to three
  chats, strictly.** Finished and waiting for train M: `audit-fixes-8` (2d88fa77; Matt ran its SQL, read back true), `speed-scripts`
  (a03e0e72), `small-fixes-7` (29648e16). Resumed from uncommitted work: `hold-near-controls` (Build 73's chat), `search-box-shrinks`
  (small-fixes-3's chat; its long-list comparison is held), `push-says-so` (Build 77's chat). Waiting their turn, work on disk:
  `build-91a-forum-signed-out` (Build 76's chat, 14 files uncommitted), `strip-matches-bar` (Lane E's chat, nothing written yet).
  Both Discord variables were set for Preview only, which is why nothing reached the channel; Matt moved both to Production at about
  6:15pm, effective with the next deploy. Backlog 59 to 61 added.
- **2027-01-01, about 5:30pm: train L is merged and pushed** (main `545334a3`, one deploy; suite on `2234c128` 1,519 passed, 0 failed; no
  SQL): `no-jump-4` (Ocarina's forum shifts 0.009, `/forum` 0.010), `builders-link`, Build 90, the forum home asks nothing and holds no
  live line signed out, Build 89b (Matt picked B, tail toward Home), `fewer-fetched-ahead` (17 to 20% less script on a game page; the
  Workshop's first tap about 0.5 s slower on a slowed phone, accepted), `hold-on-iphone` (Matt's iPhone: a Profiles portrait opened
  iOS's picture menu, an Item's hold showed the magnifier; one rule for everything held).
  **For Matt's iPhone after this deploy:** hold a Profiles portrait, an item's gem and a Classes tile; the strip above the header in
  the home-screen app (remove and re-add it, switch looks).
  **The errors test (4:28pm, by the manager from its browser, Matt's go):** the row is in `trouble` on live and shows in the Staff
  room; nothing arrived in #village-errors. `ERRORS_DISCORD_WEBHOOK` IS set, as a shared team variable linked to village (the
  connector's project list doesn't show shared ones: never call it missing from that list). Open: where the webhook posts (asked Matt
  to look at the channel's Integrations), then repeat the test. `REPORTS_DISCORD_WEBHOOK` is not set; Matt will use the same channel
  (`docs/staff.md`): the Staff room is where he reads alerts, Discord only pushes.
  **One migration open, with Matt:** `20270202000000_whose_report_hides.sql` (branch `audit-fixes-8`, `9e08d49f`, Lane E's chat),
  reviewed twice, safe before or after the site. Its app side rides the next train.
  **Running:** `speed-scripts` (small-fixes-3's chat: the four scripts that never finish), `small-fixes-7` (Build 76's chat: the
  Trouble list re-reads, the all-clear line, a test that skips on a dev server, and a look at what a game's forum asks signed out: 8
  questions, 5 live lines), `audit-fixes-8` rebasing (Lane E's chat). Workers' end-of-turn notes go to the old manager's chat: ask
  each to SendMessage this chat. The app's auto mode blocks this chat from writing under `.claude/` (floor, town, sql) unless Matt
  allows each one; option pages' sources are in the scratchpad meanwhile.
- **2027-01-01, 4:20pm: a new manager chat ("Fable Manager") has taken over.** The old one ("Manager, to 2027-01-01") does nothing
  further. Train L is being assembled in Build 77's chat (`train-l` off `1dee8ece`: `no-jump-4`, `builders-link`,
  `build-90-home-feed-rich`, and a check of the forum home's "here now" line for signed-out readers); its build and full suite wait
  for the manager's go. Small-fixes-3's chat has the one build slot first, to finish and measure `fewer-fetched-ahead`. Lane E's
  chat (Build 75) is writing `build-89b-bubble-notes`. Both join the train only with a final commit. Drop box emptied (backlog 52
  to 58); the Lab's floor republished. Still owed: the list under train K below.
- **2027-01-01, about 4pm: train K is live** (main `bbb473db`, one deploy; suite on `ade1a9c5` 1,474 passed, 5 failed: four tests
  brought up to date for Build 85 and passing 12 of 12 on the built copy, one phone flake in `first-card:48` passing 4 of 4 alone;
  `npm test` clean). On the live site: the shared answer for signed-out readers is kept at the edge (second request a HIT), a made-up
  address is 404 to a search engine, only `header-mark` is served as the logo. CLAUDE.md now says one mark everywhere, the Forum
  bubble, and Vercel on Pro. **Everything in the "Train K" list below is live.**
  **Next train (L), none of it through a full suite:** `build-90-home-feed-rich` (0dd559c7, Lane A's chat: Matt picked B on
  pictures 17, every post on the front page shows what it holds), `builders-link` (b9b2212f) and `no-jump-4` (95cd6587) (both Lane
  E's chat, off train K's tip), `fewer-fetched-ahead` (0bd65bf9, small-fixes-3's chat; unfinished browser test, saving unmeasured).
  Lane A found the forum home may still open a "here now" line for signed-out readers; one line, as on the front page.
  **For Matt after this deploy:** the one-line test error from `docs/errors.md`; try the Forum bubble, the hold hint, a shared entry
  link and the signed-out Report on his iPhone; set up the second channel for serious reports.
- **2027-01-01, afternoon: train J is live** (main `aed604b7`, one deploy): trains I and J together (more maps, forum list, serious
  reports, reliability, no-jump 1 to 3, a true 404 for search engines, errors to Discord, the checks workflow, function files). Suite
  1,439 passed, 0 failed. Layout shift on the built copy 0.057 at worst, except Ocarina's forum (0.23) and `/forum` (0.37), fixed on
  `no-jump-4`. Matt proved chat catch-up on his iPhone. Every migration through `20270201000000_trouble` is run on live. The errors
  channel is set up on Vercel; after the next deploy give Matt the one-line test from `docs/errors.md`. The second channel, for
  serious reports, is not set up yet (`docs/staff.md`, "Serious reports").
  **Train K** (`train-k`, Build 77's chat, local only; its last full suite is running) = `signed-out-asks-nothing` + Build 87 (search
  switch) + Build 86 (vote pair and Report, with `build-86-list-height`) + Build 88 (Trouble in the Staff room, serious reports to
  Discord) + Build 89 (the Forum bubble in Home's outline: Clean B, Pixel P-b, Fantasy F-c) + `old-logo-out` (Matt: "Six-gem logo
  should not exist"; one mark everywhere; the old front page deleted) + Build 85 (the card teaches the hold; a shared link opens the
  card). If clean: merge, push once, check the deploy. **At that merge the manager edits CLAUDE.md itself** (workers won't): the logo
  paragraph to "one mark everywhere", line 191 (the chats' number is on the green bubble in Home's outline), and the "free plan"
  wording about Vercel there and in `docs/database-use.md`.
  **Not on a train yet:** `no-jump-4` (Lane E; needs rebasing and built-copy numbers), `fewer-fetched-ahead` (small-fixes-3's chat;
  three script cuts written, browser test unfinished, saving unmeasured).
  **Waiting on Matt:** his pick on pictures 17 (the front page's forum showing what posts hold: A, B or C; the pick is C), and whether
  `/builders` gets a link or goes. He tries the Forum bubble and the hold hint on a real iPhone once live.
  **Owed:** real numbers into The Lab's reports (`.claude/floor/README.md`; every number there is a marked sample); the second audit
  pass for experience and for code and speed (safety is done; its open items are in `audit/`, with the handover note there); repair
  of four speed scripts that never finish; the privacy policy and terms; one page on a path to income. No more than three chats at
  once since the restart.
- **2027-01-01, about 1pm: Matt restarts the PC** (lag after two days up). Every worker was told to stop servers and commit; all
  branches are local only, main is the only thing pushed. **Pick up here:** Matt ran SQL 28, 29, 30 on live (checked). `train-j` =
  train I + five pieces + `no-jump-3` (a game's forum draws its list once posts and Workshop chats are both in); its repeat suite had
  five failures, two real (`whole-game`: the list must not wait for entries; fix asked of Lane E on `no-jump-3`), three to rerun.
  Next: fix, merge into train J, `npm run db:start`, one build and full suite (Build 77's chat), then merge train J to main, one deploy,
  curl a made-up address for 404, give Matt the Discord steps (`docs/errors.md`). Waiting for a train K, none built or suite-tested:
  `signed-out-asks-nothing` (three review fixes owed), `no-jump-4`, `build-85-first-card` (picks 1B, 5A), `build-86-votes-and-report`
  (2B, 3B), `build-87-search-conversations` (6B, 856ed4cf), `build-88-trouble-reaches-staff` (errors in the Staff room, serious reports
  to Discord; will need SQL), `fewer-fetched-ahead` (A9-2 cuts 1 to 3). Matt's picks: pictures 14 = 1B, 2B, 3B, 5A, 6B; the Forum
  bubble moves to the Home section's corner (pictures 16, round two in `audit/2026-12-31-walk/options-16b.html`, his letters awaited).
  Second audit pass, safety: written in `audit/`; 3 old findings still block the pilot, 1 new one blocks launch and needs a small SQL.
- **2027-01-01, 10am: trains I and J are tested and wait only on Matt's SQL 28, 29, 30.** `train-i` (49ea899a): 1,422 passed, 0 failed.
  `train-j` (05a60558) = train I + `no-jump-2` + `errors-reach-matt` (off until `ERRORS_DISCORD_WEBHOOK` is set on Vercel; steps in
  `docs/errors.md`) + `real-404` (404 to bots only) + `checks-before-deploy` (first push is its first run; read the mark before merging)
  + `functions-as-they-are` (A8-3): `npm test` full, build clean, 1,435 passed, 0 failed. Layout shift on the built copy 0.057 at worst
  (was up to 0.32). **Merge train J, not I, once the SQL is in: one deploy.** After it: curl a made-up address (expect 404), add the
  built-copy shift numbers to the no-jump build log entries. The audit worker is re-running A9's timings on train J's build.
- **2027-01-01, 6:50am: train H is live** (main `e24299c0`, one deploy, no SQL): small fixes 6 and Build 84 (lighter saved pages: about
  half the saved pieces per visit, the 15-minute redraw dropped). Suite on the train: 1,380 passed, 0 failed. The third audit (A8 to A10)
  has run: 5 findings block the pilot, 14 block launch; reports in `audit/`. **Train I** (`train-i`, Lane A, local only) = Build 80b-1
  (more maps, SQL 29) + 77b (forum list, SQL 30) + `audit-fixes-7` (serious reports, SQL 28) + `reliability-1` + `no-jump-1-on-train-h`
  + `db-compare`; being built and tested. SQL 28, 29, 30 are reviewed twice and final, copies in `.claude/sql/`; Matt has not run them
  yet, and train I deploys only after he has. Quiet work out: `no-jump-2` (Items and an entry's address), `checks-before-deploy`
  (tests on every push). Owed: one calm speed re-run for A9's timings; a migration dropping the old three-argument `share_tier_list`
  (the one difference `npm run db:compare` finds between live and the folder).
- **2027-01-01, 3:40am: train G is live** (main `2fdf2186`, one deploy): `ux-fixes-1`, Build 81a (votes that count; its SQL 27 was
  already run) and `ux-fixes-3` (contrast). Suite on the train: 1,365 passed, 0 failed. Deploy checked (GitHub status, pages 200).
  - **Three migrations reviewed, none with Matt yet:** 28 serious reports (`audit-fixes-7`, review running), 29 more maps
    (`build-80b1-more-maps`, passed; one point on `save_party_plan` sent back), 30 forum list (`build-77b-forum-list`, passed its second
    look; two small points sent back). Matt runs them in number order once each worker names its final commit and a copy is in `.claude/sql/`.
  - **Build 84 started** (`build-84-lighter-pages`, Lane B): the writes to Vercel's saved pages come mostly from four pages that carry a
    whole game (home, forum, chat, Workshop); it takes that out. Measurements wait for the audit's speed runs to finish.
  - **Small-fix batch 6** (`small-fixes-6`, backlog 47 to 50) started. **A8 to A10** are in Phase 2 (speed runs, port 3220): no builds,
    speed runs or full suites from other lanes until it says it's done; then full suites one at a time (audit-fixes-7 first).

- **Main** is `23c989d`, live. No SQL waiting. Newest migration: `20270117000000_made_by.sql` (run by Matt).
- **The main folder** (`C:\Users\MHegl\Village`) is clean on main again and is the manager's checkout. What was in it before
  (a stale copy with unfinished edits from earlier chats) is kept in the local branch `backup/main-folder-2026-12-30`
  and in the stash; never push that branch. Still uncommitted there, on purpose: Pokopia and Ocarina content drafts in
  `docs/drafts/` (another chat's work) and the `valley-almanac/` folder (a different project).
- **Soft targets:** site ready to use by end of January; The Duskbloods pilot around 18 March; Pokémon Winds and Waves as
  the real launch (autumn, undated). Details in the launch plan.

### Where the work stands (night of 2026-12-30; a fresh manager chat starts here)

**Live on main** (all pushed and checked): Build 63b; Build 68's script and record; the fix for Vercel's saved-page allowance;
Build 71 (page top, route chip stays in sight); small-fix batch 1 (Forum as a green bubble on phones and the first tile on
computers, the header bubble beside the "e", a bigger header logo on computers); the front page top (option B2); the header
lockup on computers (option C, all three skins); Build 72 (long lists: a picture grid past 60 entries, a letter rail,
pictures shown whole). Pokopia's Pokémon Page was seen live in the grid.

**Waiting on Matt:** his picks from pick-from-pictures 4, the "My play" idea (https://claude.ai/artifact/BadHCKjUHBsUbzFg2uyThw,
source `.claude/town/options-4.html`): the button (A an icon by the pencil, B a small corner tab, C press and hold; the worker and
the manager would pick B with C's hold as a shortcut in lists) and the Planner's second view (Cards or Board; pick Cards).
Known costs to tell him: ticking "I have it" goes from 1 tap to 2; a builder may add one optional word ("Lives in") per link.
Then write Build 73 from his picks (a database change is likely: a saved link between two entries, and a cap on
`player_marks`; see `audit/manager-notes.md`).

**Running since 2026-12-30, 10:30pm** (prompts in `docs/builds.md`; neither worker runs the full suite until told, one at a time):
- **Lane A, Build 73** (My play slice 1: hold to mark, the cut-gem mark, a shine on square tiles; no SQL): chat `build-73`,
  ports 3000 and 3204. Matt picked 1c (pictures 4), the inner ring (5), the cut gem (6: https://claude.ai/artifact/BGs4MoLfhuKAaMjWXHmbpq).
  Cards is the Planner's second view by default (slice 2).
- **Build 75 merged 2026-12-30, 11:15pm** (developers' credit; Matt ran `20270117000000_made_by.sql`). No SQL waiting. Newest migration is that one.
  Not tried in a browser: saving the line while signed in. Auto-fill parked: Wikidata as a suggestion, Matt to decide.
- **Build 73 slice 1 merged 2026-12-31, about 12:30am** (`379727a`, `feff4c4`; quiet shine, Matt's pick). The full suite ran before the last
  rebase and before the shared `Popover.tsx` focus-ring change; only the touched specs after. Not tried on a real iPhone. Menu opens in 540 to
  640 ms on a slowed phone (450 of it is the hold). Next for lane A: Build 74. Slice 2 (SQL) after.
- **Backups (2026-12-31):** Supabase's restore was tried and passed (under 7 minutes, every count equal to live; `docs/backups.md`).
  The throwaway project was deleted the same night (Matt said yes); only `village` is left in the organisation.
  `SUPABASE_DB_URL` is in `.env.live` (Matt set the password with `scripts/set-db-password.mjs`; it connects).
- **Builds 74 and 76 merged 2026-12-31, 7:50am** (Matt: "we're ok to merge both"; `1ccb447`..`739be3f` and `c46e4fa`). Quiet hours
  were starting, so no full suite ran between or after: Build 74's own full run on `413a06e` stands, Build 76 has no site code and its
  unit tests passed on main. Live check: robots.txt there after 105 s, front page 200. Both worktrees and chats can go. Next free lanes
  (after 4pm): the forum build (prompt not written yet), small-fix batch 3, Build 73 slice 2.
- **Prompts written ahead (2026-12-31 morning):** Build 77 (a forum opens in fewer trips, slice 1, no SQL; its measuring is loud, so the
  worker writes code in quiet hours and measures after 4pm) and Build 78 (My play slice 2, SQL, opens with a plan). Both in `docs/builds.md`.
  Each needs a turn from Matt to start. Order: 77 first (his biggest load complaint), 78's plan beside it.
- **Build 78 split in two (2026-12-31, 9:30am), on the Build 73 worker's plan, approved by the manager:** 78a = one migration
  (`player_links` table, `save_links`, `my_play`, caps on marks and links, the three tidy-ups), "Use with…", "Remind me", the card's
  line; 78b = Cards and a second view, adding from any place, the new Set up ("What players plan with"), no SQL. 78a's quiet part
  runs in the Build 73 chat (lane C, branch `build-78a-use-with`). For Matt: the row's words ("Use with…"), the reminder's bell gem,
  the second view's name ("Table", since "Sheet" clashes with the Sheets Block), who gets a card (party first).
- **Small-fix batch 4 quiet part written (about 9:40am):** nine commits on `small-fixes-4` (worktree `lane-a-63b-5e4f97`, the Build 76
  chat, lane D), no SQL; nothing run but lint and three unit tests. Note 34 (a second map) needs SQL: Add Block doesn't list maps
  and the database refuses one; several maps in one Block is a build of its own (`docs/blocks/world.md` on that branch).
  **Tonight's loud order:** 4pm Build 77 measures; 5pm batch 3 full suite; then batch 4 (rebased on batch 3 once merged), Build 77's
  full suite, Build 78a's checks and SQL. One at a time; each merge needs Matt's yes; all done by 7:30am or not started.
- **Matt picked 1B, 2A, 3B, 4B, 5A from pictures 7** (about 10am; he wrote "Build 77" but meant these). He doesn't know what the bell
  ("Remind me") does: asked him whether to keep it. Build 78b written (`docs/builds.md`), quiet part in the Build 73 chat, stacked on 78a.
- **Pace from Monday 2027-01-04 (Matt, 2027-01-01):** the present pace is a short burst. Until Sunday night, spend effort on what is
  dear now and cheap to keep: the third audit, the second full pass, launch-blocking fixes, and cutting what spends Vercel's writes.
  From Monday: one lane, fewer big-model chats, loud work only after 4pm, decisions batched for the evening, and nothing started that
  needs the burst rate to finish. The manager's private memory has the why.
- **1:30am 2027-01-01, the floor after the upgrade** (several migrations are being written at once, on purpose, in separate areas;
  Matt runs them in number order in the morning, each after the manager's review): `20270128000000` report reasons and reporting a
  person (`audit-fixes-7`, the Build 75 chat); `20270129000000` more maps (`build-80b1-more-maps`, the Build 74 chat);
  `20270130000000` `forum_list` and a wider `my_chats` (`build-77b-forum-list`, the Build 73 chat). Train G is being assembled in
  the Build 76 chat. The third audit session, A8 to A10, started in chat `audit-code-speed` (reading now; it measures on the
  manager's word after train G is live). The Build 77 chat is measuring what spends Vercel's writes.
- **Freeze lifted, about 2am 2027-01-01: Matt upgraded Vercel to Pro** ("Make it worth it"). New rule, so the money buys time and
  not waste: **one deploy per train**, never one per branch; check Vercel's Usage (ISR writes) before each big night, from Matt or a
  screenshot; and still find and cut what spends the writes (the Build 77 chat is measuring). `docs/database-use.md` and CLAUDE.md
  still say "free plan": correct them once the new limits are known. Next deploy: `train-g` = `ux-fixes-1` + Build 81a + `ux-fixes-3`,
  assembled and suite-run in the Build 76 chat.
- **The drop box moved into the Lab (2027-01-01, Matt asked):** empty it from artifact slug `fcf7916f-a97d-4157-99b2-52b879fa3528`,
  collection `ideas`, same rows (`{id, text, at, status}`), same routine (merge `status: "picked"` and a short `note`, which Matt now
  sees under his own words). Glance at the old box (slug `43843bf0-983e-426a-b439-2172881c35b6`; 29 rows, all picked) now and then in
  case he uses an old tab. The Lab also has a "Usage and spending" board read from `.claude/floor/usage.json`: when refreshing the
  floor, refresh the numbers that can really be reread (Claude's from `get_usage`; Vercel's and Supabase's only from their
  dashboards, i.e. from Matt or a screenshot) and republish that file; move a number's "checked" time only when it was reread.
  How: `.claude/floor/README.md`. The section "Keeping production running" above still names the old box: this entry replaces it.
- **CODE PUSHES FROZEN from about 1:30am 2027-01-01.** Vercel's saved-page writes (ISR writes) read 190,910 of 200,000 for the
  rolling 30 days (27 Dec 21k, 28 Dec 30k, 29 Dec 20k, 30 Dec 39k, 31 Dec 23k with about twelve deploys; early December was tiny, so
  nothing drops off for weeks). Going over may pause the site. The manager pushed about twelve deploys on the 31st without
  re-checking this number, though this file said to batch merges into one push: its miss. Until Matt decides (upgrade the plan, or
  hold), push nothing but notes (`docs/` and `*.md` commits don't build). Never merge code into local main while frozen: a notes
  push would carry it out. Waiting, proven or nearly: Build 81a (SQL already run on live; the old launch card can show a wrong count
  until it lands), `ux-fixes-1`, `ux-fixes-3`. The Build 77 chat is measuring what spends the writes, on this PC only.
- **A second full audit pass (Matt, 2027-01-01):** "A lot of problems found, which is good, but means we might want to audit again
  after all audits are done and all fixes are implemented." So the order is: finish this round's fixes; run A8 to A10; fix those;
  then run all ten again in full, on fresh chats that have not seen the first reports' conclusions, and compare. The plan's
  "re-audit only what changed" is not enough on its own: 29 launch-blocking findings in the first seven audits means a fresh look
  will find more. Launch bar 7 counts as met only when a full pass comes back with no open launch-blocking finding.
- **About 1:15am 2027-01-01: Matt ran `20270127000000_votes_that_count.sql` and, after seeing Cloudflare's check on `/concern` in a
  private window, `20270126000000_rights_form_after.sql`.** Ten migrations run in a day (18 to 27); none is open. He didn't read out
  the result rows. Build 81a is being rebased for an immediate merge. The rights form's legal statement is still placeholder text
  visible to visitors: draft wording for Matt.
- **The Lab is the production floor from 2027-01-01** (Matt, in its chat: "Make sure manager picks this up as the new shop floor").
  Page: https://claude.ai/artifact/YEmncfygmYbfQ4d15eZp8f (artifact slug `fcf7916f-a97d-4157-99b2-52b879fa3528`; source in
  `.claude/floor/`, git-ignored; file guide `.claude/floor/README.md`). **The manager's job:** whenever the drop box is emptied or a
  build lands, rewrite `.claude/floor/floor-state.json` from this file (lanes, what waits on Matt, the queue, the 8 bars, the last
  builds, the snapshot time) and republish only that file to the slug (`publish_files`, `as: floor-state.json`, the current version as
  base). First real state went up at 12:55am. The old page stays: the drop box still lives there
  (https://claude.ai/artifact/9LZSedvoPBS9TVK7KCAJsf#drop) and the Lab's drop boxes open it. Backlog 30 is met by this.
- **12:15am 2027-01-01: Build 81a is ready for Matt.** Rebased on main, every database check and the full suite passed (1,343/0),
  tip `ed7cfe2` plus one small app fix to come. Its SQL (560 lines after the first review's fixes) had a second independent review:
  safe to run, nothing from the 31st's migrations reverted. Copy for Matt: `.claude/sql/20270127000000_votes_that_count.sql`; the
  readout's first eight columns should be true. **Merge its branch straight after he runs it** (the old launch card can show a wrong
  count until then). `.claude/sql/20270126000000_rights_form_after.sql` is also ready, for after he has seen the check on `/concern`.
  The shared local database already has 27, so other branches' launch and vote tests may differ until 81a is merged.
  `ux-fixes-2` (5 commits, the Build 75 chat) has the suite; `ux-fixes-1` (8 commits, the Build 74 chat) is next.
- **Pictures 14 are with Matt (about 11:20pm 2026-12-31):** https://claude.ai/artifact/J4YMBVX4BPbvhCgm9V9U79 (`options-14.html`):
  six picks from the experience audit. Its own: 1A a worded "Mark as yours" line on the card, 2B "Looks right" / "Looks wrong"
  under the words that changed, 3A a small "…" on each message with Report for everyone (signed out needs a second kind of form,
  probably SQL), 4A Forum in its own place across from Home, 5A a shared link opens the card, 6A a "Conversations" group in search.
- **Midnight, into 2027-01-01 (no silent hours today).** The experience audits A1 to A3 finished on `e5850c2`: three reports and
  a summary in `audit/` (14 distinct findings; these are about feel, not security). Under way from it: `ux-fixes-1` (the Build 74
  chat: the send button in reach when fixing on a phone, Fantasy's bottom bar, things moving under the finger, the Workshop's wordless
  icons, the three unreliable tests, a possible error page after a reply) and `ux-fixes-2` (the Build 75 chat: 44 px touch areas, a
  confirmation after a report, players' words, a forum's first screen). Pictures 14 for what needs Matt's pick (marking an entry,
  one wording for votes, a message's menu and Report, the Forum tab, a shared link's top, conversations in search). Build 81a is
  rebasing and gets the suite first, so its SQL is ready for Matt in the morning. For Matt: the live front page's first conversation
  is a post titled "Testing".
- **10:50pm 2026-12-31: everything planned for tonight is merged and live.** Main is `e5850c2`. In order: batch 3 (`ebdcfd5`,
  suite 1,196/0), Build 77 (`2a7145b`, 1,206/0), train B (`34970de`, 1,229/0), train D (`86accac`, 1,267/0), train E
  (`b9f3de4`, 1,285/0), the Planner stack (`437b39a`; two full runs, one unrelated failure each: merged on the manager's call and
  told to Matt), the undo screens (`d0a24b5`; one unrelated failure), Recipes (`e5850c2`; the same map test, which fails on main too).
  Backlog 51 holds the three unreliable tests; fix them before the next big night.
  **Open for Matt in the morning:** (1) look at `/concern` signed out, in a private window, for Cloudflare's check; only then run
  `20270126000000_rights_form_after.sql` (link not yet given; copy it to `.claude/sql/` from main first). (2) Build 81a's SQL
  (`20270127000000`, branch `build-81a-votes-count`, tip `034c18c`, needs a rebase on main and the full database checks, never yet
  run in a loud slot). (3) Three looks in Supabase's dashboard from the A4 report. (4) Try on a phone: the Map's cards, "Use with…",
  the pinned gems and search, adding back a deleted video, putting an entry back.
  **Still running:** the experience audit's browser walk (chat `audit-experience`; reports to `audit/`).
  **This week's copy:** `C:\Users\MHegl\village-backups\2026-12-31-2240`, 17.5 MB, 118 tables, 17 accounts, 550 pictures; tried: PASS.
  **Next builds:** 80b-1 (the Map's second half, SQL), 81a then 81b to 81g, 82 is done, account deletion (bigger than it looked),
  the remaining audit fix prompts in `audit/`, small-fix batch 6 (backlog 46 to 51), Build 77 slice 2 (`forum_list`, SQL),
  A8 to A10 after the fixes. The Lab's `floor-state.json` still holds sample content: fill it from this file.
- **4:50pm 2026-12-31, the night's trains.** Twenty-one written branches are proven as six trains, one full suite each, merged by the
  manager one at a time on a clean suite, each rebased on main after the one before lands:
  - **A:** batch 3 (`claude/small-fixes-3-b9cc8b`, lane A chat; its suite starts by timer at 5pm).
  - **C:** Build 77 (`claude/build-77-forum-trips-ac1475`; measured: a game's forum 56 to 28 questions, the forum home 28 to 22).
  - **B:** `train-b` = small-fixes-4, 80a, 82a, 82b (the Build 76 chat).
  - **D:** `train-d` = find-row, small-fixes-5, a11y-1 (the Build 74 chat).
  - **E:** `train-e` = Build 79, audit-fixes-1, audit-fixes-6 with 2 to 5 under it (the Build 75 chat). After it is live, Matt runs
    `20270126000000_rights_form_after.sql` (not before).
  - **F:** 78a, second-account, 78b, a stack (the Build 73 chat). 78a passed type check and `npm test` at 4:11pm.
  - Then `build-83-recipes` (on small-fixes-5), and 81a once Matt has run its SQL (held; earliest 2027-01-01).
  - Last: the experience audit's browser walk on the merged main; this week's backup copy and its tried restore.
  Safety audits A4 to A7 finished at about 4:15pm (reports and a summary in `audit/`). Fixes already written today cover several
  of their launch-blocking findings; the rest are fix prompts in the reports. The Lab has a private page
  (https://claude.ai/artifact/YEmncfygmYbfQ4d15eZp8f); Matt is steering it in its own chat.
- **Matt picked from pictures 13 (about 2:50pm): 1B, 2A, 3A.** Build 83 written (`docs/builds.md`); its quiet part is in the Build 75
  chat (branch `build-83-recipes` on `small-fixes-5`).
- **The Lab (2:45pm 2026-12-31):** Matt wants the production floor rebuilt from scratch as a game: an R&D/office building, a
  receptionist, a break area and cafeteria, an elevator with a floor per project, Village high up with a large view. "I want it to
  feel like a game first, and we'll work in the practicality." Art: `C:\Users\MHegl\Downloads\ModernAssets2`. Being built in chat
  `the-lab` in `.claude/floor/` (not Village's code, not in git); it reads `.claude/floor/floor-state.json`, which the manager fills
  with real state later (and refreshes when the drop box is emptied: backlog 30). The drop box stays at its old address.
- **Pictures 13 are with Matt (about 2:40pm): Habitats, and any recipe-like list** (backlog 44).
  https://claude.ai/artifact/NrP6czke6R14WMQU7G2PW8 (`options-13.html`). Its picks: 1A rows that already say it (1C's card behind a
  tap), 2A no buttons ("You have 3 of 4" once items are marked), 3A a recipe look on the Checklist plus "Recipes" in Add Block.
  Needs backlog 38 first (on `small-fixes-5`). Drop box emptied again (notes 43 to 45); 43 is on `small-fixes-5` (`78b65fd`).
  81a's nine review points are fixed (tip `034c18c`); its SQL still waits for tonight's full checks.
- **Build 81a written** (`495c461` SQL, `ff0a11c` app, branch `build-81a-votes-count`), **but its SQL is held:** it changes live
  behaviour the moment it runs (launch at 5 votes that count, blur at 3, no Discord-age exception). An independent review said "not
  yet" and nine points went back to the worker; it also needs the full database checks in tonight's loud slot. Earliest for Matt:
  2027-01-01. The database slot is otherwise free; 80b-1 is better written after 80a is merged.
- **Matt ran `20270125000000_rights_form.sql` on live, about 1pm.** Eight migrations run today (18 to 25); 26 waits for the deploy.
  Rights form app side on `audit-fixes-6` (`32d8208`). The slot went to Build 81a, votes that count (`20270127000000`, branch
  `build-81a-votes-count` on top of `audit-fixes-6`, the Build 76 chat). For Matt later: a Cloudflare line on the privacy page; the
  rights form's legal statement is still placeholder text; check `SUPABASE_SECRET_KEY` is in Vercel Production. He is preparing the
  production-floor page himself and will hand it over.
- **12:50pm (real time):** names clash count on live was 0. `20270125000000_rights_form.sql` (branch `audit-fixes-6`, `3018a5a`)
  reviewed by the manager: sound; its check passes 136 of 136; link given to Matt. **`20270126000000_rights_form_after.sql` is NOT
  to be run until the new form is live** (after `audit-fixes-6` is merged and deployed): hold its link until then. The server route
  needs `SUPABASE_SECRET_KEY` in Vercel, which the video routes already use.
- **Matt ran `20270124000000_one_name_each.sql` on live** (he didn't give the clash count: asked). Seven migrations run today (18 to
  24). App side on `audit-fixes-5` (`47b2be3`). The slot went to the rights form (`20270125000000` now, `20270126000000` only after the
  deploy; branch `audit-fixes-6`, the Build 75 chat). Small follow-up noted: the name form still makes a new person pick a username too.
- **1:05pm:** `20270124000000_one_name_each.sql` (branch `audit-fixes-5`, `0becd36`) reviewed by the manager: sound. It replaces
  `handle_new_user` (sign-up), so it was compared with the newest definition (`20261230200000_account_checks.sql`): same but for the
  name, and a name can never fail a sign-up. Its check passes 156 of 156; the manager also ran `mod-team-check` and
  `review-fixes-check` against it: both pass. Link given to Matt. Next in the slot: the rights form (two files), 80b-1, 81a.
- **About 12:45pm: Matt made the two Turnstile keys and saved them in Vercel (Production), then redeployed.** Front page 200 after.
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is a Config value, `TURNSTILE_SECRET_KEY` a Secret. Nothing reads them until the rights-form fix lands.
- **Matt ran `20270123000000_put_back.sql` on live.** Six migrations run today (18 to 23). "No shared display names." The slot went
  to the names fix (`20270124000000`, branch `audit-fixes-5`, the Build 75 chat). Matt is making two Cloudflare Turnstile keys for
  the rights form; the app will read `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`, which he sets in Vercel himself.
- **12:50pm:** `20270123000000_put_back.sql` (branch `audit-fixes-4`, `b642e61`) reviewed by the manager: sound; its check passes 127
  lines. Link given to Matt. Read ahead, for the slots after: names (one SQL; Matt asked whether two villagers may share a display
  name) and the rights form (needs two Cloudflare Turnstile keys only Matt can make, and two SQL files, one after the deploy).
  Usage at 12:25pm, from Matt: weekly 32% all models, 41% Fable, reset Saturday 9am; run tonight's loud work one at a time.
- **Matt ran `20270122000000_take_a_game_down.sql` on live, about 12:35pm.** Five migrations run today (18 to 22). Its app side is on
  `audit-fixes-3` (`17390ef`). The slot went to undoing a published change (`20270123000000`, branch `audit-fixes-4`, the Build 74 chat).
- **12:20pm (real time; several times above this line were guesses and run about 40 minutes fast):**
  `20270122000000_take_a_game_down.sql` (branch `audit-fixes-3`, `a5c0f28`) reviewed by the manager: sound; its check passes 160 of 160.
  The new chat rule relies on `chat_messages_scope_check` and the games foreign key, both there. Link given to Matt. The plan for
  undoing a published change (`revert_entry`, `undo_batch`) is ready in the Build 74 chat for the slot after.
- **Matt ran `20270121000000_who_closes_reports.sql` on live.** Four migrations run today (18 to 21). App side on `audit-fixes-2`
  (`e31e529`). The slot went to the audit's next fix (taking down a launched game; `20270122000000`, branch `audit-fixes-3`, the
  Build 75 chat). After it: undoing a published change (plan being read in the Build 74 chat), then names, the rights form, 80b-1, 81a.
- **About 1pm:** `20270121000000_who_closes_reports.sql` (branch `audit-fixes-2`, `c37af7b`) reviewed by the manager: sound; its check
  passes 108 of 108. It changes who may read and close a report (permissions), so it is Matt's to run: link given. It patches five
  live functions line by line and stops, changing nothing, if a line isn't found. The app side is being written. 82b's app side is
  written (`f280f3f`): asking the staff goes through the entry's chat with an editable note, which is public there.
- **Matt ran `20270120000000_video_back.sql` on live, about 12:40pm.** Three migrations run today (18, 19, 20). The slot went to the
  audit's next fix with SQL (who can see and close a report; `20270121000000`, branch `audit-fixes-2`, the Build 75 chat).
- **12:30pm:** `20270120000000_video_back.sql` (branch `build-82b-video-back`, `c79d2cd`) reviewed by the manager: sound; its check
  passes 52 of 52. Link given to Matt; the one open migration until he runs it. The app side is being written.
- **Matt ran `20270119000000_draft_news_trigger.sql` on live, about 12:10pm** ("SQL ran"). The slot went to Build 82b (video add-back,
  `20270120000000`, the Build 76 chat) so it can be reviewed and run before he leaves at 7pm. Next in line after it: the audit's small
  SQL fixes, 80b-1, 81a.
- **Noon 2026-12-31:** `20270119000000_draft_news_trigger.sql` (branch `audit-fixes-1`, `39133b8`) reviewed by the manager: one trigger,
  safe either way; its check passes 14 of 14. Link given to Matt; it is the one open migration until he runs it. Also written:
  `a11y-1` (three commits: skip link, sheets hold the keyboard via `Overlay`, `glide()` for scrolls; once 78a is in, `focus.test.ts`
  needs `UseWith.tsx` on its list). 78b restacked: merge order 78a `ff6343b`, `second-account` `f9e5950`, 78b `15f402f`.
  Thirteen written branches wait for loud slots.
- **Matt ran `20270118000000_my_play_links.sql` on live, about 11:45am 2026-12-31** ("SQL is ran"; he didn't say what the result row
  showed: asked). The manager ran `my-play-check.mjs` in memory first: all passed. So 78a, `second-account` (`f9e5950`, no SQL) and 78b
  may merge tonight, in that order, and the migration slot is free: A4-1's small trigger migration is being written (the Build 75
  chat). After it: 82b, 80b, 81a, each in turn.
- **Options 12 are with Matt (about 11:35am): titles as one family.** https://claude.ai/artifact/GNsjaTEWN5Nw9SEE8rjGvQ
  (`options-12.html`). Its pick: A, "New neighbor, Villager, Builder, Keeper", with "A, but Veteran" offered. To tell him: titles count
  every published change today but Build 81's levels won't, so some people could lose a title; someone could hold a Founding Builder
  number and read as Villager; "Keeper" exists today at 40 changes, so the list on live needs a look before any switch.
  Also written quietly: the second-account fix (the Build 73 chat, branch `second-account` on 78a) and three accessibility fixes
  (the Build 74 chat, branch `a11y-1`). A4-1 is held: it needs a small migration, behind 78a's.
- **Build 82a written** (`56acd56` on `build-82a-video-card`, the Build 76 chat): a lone video large, the Start box always there; no
  cheap thumbnail at the start time. The first audit fixes that need no SQL run (branch `audit-fixes-1`) are being written in the
  Build 75 chat; commits there say what changed, never how a gap could be used. **Ten written branches now wait for loud slots:**
  77, batch 3, batch 4, find-row, 80a, 79, 78a, 78b, batch 5, 82a (and audit-fixes-1 coming).
- **Matt picked from pictures 10 (about 11:40am): 1B, 2A, 3A**, with a staff contact on the takedown message. Build 82 written in two
  slices: 82a (no SQL) given to the Build 76 chat (branch `build-82a-video-card`); 82b (SQL) waits behind 78a.
- **Build 81 (trust levels) planned in seven builds** (`docs/builds.md`), with Matt's five answers. His stale-draft rule pushes a
  draft through on day 8; the manager added a guard (only an author whose votes count, never disputed, never a picture or link)
  and told him. The trusted level's name is open: he suggested something like "veteran"; 81d reworks all titles as one family.
- **Matt picked trust levels (about 11am): 1B, 2B, 3C, 4B, 5B, 6C, each with an addition, and no Market Day** (backlog, "Trust levels"
  and note 42). Build 81's planning pass (reading only) is in the Build 75 chat. The safety audit's four reports are written in
  `audit/` (its in-memory checks run from 4pm); what they found stays there and in `audit/manager-notes.md`, never here.
  Experience audit: Phase 1 done (a 77-item task list in `audit/`); its walk stands in the answers and never resets the database.
- **Pictures 10 are with Matt (about 10:55am): the video player.** https://claude.ai/artifact/E5xy6QSE8AyaU8usLDRCfj
  (`options-10.html`). Board 1 is settled already (a lone video gets the large card, no strip: 1A). Open: 2A/2B/2C for the start
  time, 3A/3B for the messages when adding one back, and whether a player may re-add a video ANOTHER player took back. He is still
  dropping video notes: write the one video build once he picks and says he's done. 39, 2C and 3A need SQL (after 78a's is run).
- **Options 11 are with Matt (about 10:50am): trust levels (bar 6).** https://claude.ai/artifact/4KNNkmpmQ6MTCnG3JTKFFV
  (`.claude/town/options-11.html`). Six questions; its picks 1B, 2B, 3C, 4B, 5B, 6B; thresholds are guesses. To check before building:
  the helper found no function or button that puts an entry's previous version back (CLAUDE.md says rollback moves a pointer); the
  safety audit should confirm. Small-fix batch 5 (note 38) is being written in the Build 74 chat (branch `small-fixes-5`).
- **No silent hours on 2027-01-01** (Matt, 10:45am on the 31st: his wife is off for the holiday). Today's silence still holds until
  4pm; after that loud work may run straight through New Year's Day until 7:30am on 2027-01-02. Tell workers when it matters.
  Matt's answers: a single video gets the large view with NO row of thumbnails under it; note 38 is the field he added in Set up
  (not the Checklist's own small picture, which stays a separate gap).
- **Plan for 2026-12-31 into New Year's morning** (Matt away from about 7pm, reading on his phone; "optimize for production time
  and excess tokens this week"):
  - **Until 4pm, silent:** both audits read. Written ahead, no code run: the video build's prompt and pictures (backlog 39 to 41, causes
    found: 39 and 40 need one migration, 38 and 41 none), small-fix batch 5 (38), the plan for the second-account fix (36), and options
    for trust levels (bar 6) for Matt to pick from.
  - **4:00pm:** 78a's type check and database checks (15 minutes), so its SQL link reaches Matt by 4:30 and he can run it before 7.
    Build 77 measures 4 to 5.
  - **5pm to about 11pm, one at a time, each rebased, full suite, merged, live check:** batch 3, batch 4, Build 77, find-row, 80a, 79,
    then 78a and 78b if Matt ran the SQL (else they wait).
  - **About 11pm to 2am:** the experience audit's browser walk on the merged main, alone on the PC; the safety audit's local checks.
    Then one `npm run backup:live` and `backup:try` (this week's copy).
  - **By 7:30am silent.** One morning summary for Matt: what merged, what the audits found (counts and the first five), what needs him.
  - **Rest of the week:** fix builds from the audits (Opus), the video build, 80b, the second-account fix, trust levels; then audits
    A8 to A10 and a re-audit of what changed.
- **Merges are the manager's call from 2026-12-31, 10:45am** (Matt; CLAUDE.md changed to say so). SQL, deletions, sign-in and
  permissions, the irreversible and anything costing money still stop for him. He is away tonight (New Year), reading on his phone,
  with tokens to spare: "it might be worth planning something big".
  **Tonight's plan:** (1) from 4pm, prove and merge the eight written builds one at a time: Build 77, batch 3, batch 4, find-row, 80a,
  79, then 78a's checks (its SQL waits for Matt, so 78a and 78b stay unmerged), all loud work over by 7:30am. (2) The safety and
  data audits A4 to A7, on the big model, in their own chat, reading from the morning and using the local database at night.
  (3) The experience audits A1 to A3, in their own chat: reading by day, the browser walk on the merged site late at night.
  Reports go to `audit/`, never committed.
- **Video (Matt, about 10:40am):** he is dropping a lot of video-player notes into the drop box as he works videos into the apps;
  combine them with any video work. None is planned, so: when he says he's done (or by this evening), empty the drop box and write
  ONE video build from all of them, pictures first where the look changes. Don't pick them off one at a time.
  Batch 4's review: five findings sent to its worker (a duplicate key that would stop the build; the avatar menu focusing Sign out;
  the bell's list unreachable by keyboard; a blank sample for a switched-off field; Visitor view using up turned-down notes).
  Builds 79, 80a and find-row are under review.
- **10:35am:** 78a/78b's six findings all real, fixed: `build-78a-no-remind` tip `273c546`, `build-78b-views-no-remind` tip `0df7602`; migration
  unchanged. Batch 3's two small ones fixed (`47203ac`). New backlog notes 36 (a second account on one device) and 37 (a removed
  gear slot). Diffs for reviewers without a shell are exported to the session scratchpad; batch 4's review is running.
- **Reviews by reading, while nothing loud may run (from 10:30am):** each written build gets a read-only reviewer before its loud slot.
  Build 77: three real bugs in `linked.ts`, fixed (`42ca475`, `48e6ed3`, `7400ca7`, fixtures `fc51b99`). Builds 78a/78b: six findings sent to
  the worker (another device's party overwritten by a stale save; a marks refusal blocking links; a class change on one route removing an
  every-run link; drops rolled back with adds over 500 links; long marks deleted; re-ticking an Items Block dropping gear). Open question
  with the worker: a second account on one device inherits the first one's marks and links. Batches 3 and 4 under review. Still to
  review: 79, 80a, find-row.
- **Matt, about 10:25am: "I think we can drop the remind me"; and leave the swept-in draft files in the repo.** So
  `build-78a-no-remind` and `build-78b-views-no-remind` go forward; the reminder versions are set aside. Build 80b's plan is approved
  and saved under its prompt; its small choices stand at the plan's recommendations.
- **10:10am: Build 78b and Build 80a quiet parts written.** 78b: `build-78b-planner-views` (tip `49965e4`, bell last), with
  `build-78b-views-no-remind` and `build-78a-no-remind` kept in case Matt drops Remind me; the worker needs that answer before 78a's loud
  slot. No single list of the whole party's remaining steps any more. 80a: `18bcd4d`, `16dab0b` on `build-80a-map-cards`; Map/List switch
  gone; the row starts by region (the old List by level); 1.5 cards show on a phone; no row in full screen.
  **Eight written builds wait for loud slots**: 77, batch 3, batch 4, 78a, 78b, 79, find-row, 80a. That is the limit: no new code until
  some are proven and merged. Quiet work left is review, reading diffs, and plans (80b).
- **Matt picked from pictures 9 (about 10:05am): 1C, 2B, 3A**, and wants several Map Blocks too, perhaps maps inside other Blocks.
  Build 80 written in two slices: 80a (cards under the map, no SQL) given to the Build 76 chat (lane D, branch `build-80a-map-cards`);
  80b (Map in Add Block, several maps in a Block, second zone set; SQL) waits until 78a's migration has been run.
- **Matt picked from pictures 7 (about 10am): 1B, 2A, 3B, 5A, and 4B with a doubt** (he didn't know what the bell does; explained,
  awaiting his word). Build 78b written (`docs/builds.md`), stacked on 78a, given to the 78a worker (the Build 73 chat). Planned-not-got
  stays the split outline. Backlog 23 written as `5e0c06b` on `workshop-find-row` (the Build 74 chat, lane F): fields in Set up, and a
  tapped map pin scrolls to its row; its loud slot comes after `small-fixes-4` is merged.
- **Pictures 9 are with Matt (9:50am):** https://claude.ai/artifact/Petee3EuUm332Gaf6dvMdo (`options-9.html`; the Map: backlog 26, 28, 34).
  Its picks: 1A (list with the map), 2A (a switch for a second set of zones), 3A (several maps in one Block), with "Map" in Add Block
  first. Each of 2A, 3A and Add Block needs SQL. Backlog 23 (a tap in the Workshop's preview finds its row) is being written in the
  Build 74 chat (lane F, branch `workshop-find-row`). The scripts that built pictures 7 were overwritten by a helper; the page is intact.
- **Build 79 quiet part written (9:45am):** `b18308b` on `build-79-home-gems` (worktree of the Build 75 chat, lane E), no SQL, never
  opened in a browser. It also takes the header's search icon off phones (the 2A picture says so; tell Matt). Fifth in tonight's loud
  order, after 78a. Five written builds now wait for loud slots: 77, batch 3, batch 4, 78a, 79. All conflict only in `docs/build-log.md`.
  Manager's slip the same morning: commit `fd67f06` swept 38 uncommitted `docs/drafts` files (another chat's) into main by `git add docs`.
  Told Matt; left as is unless he says otherwise. Stage by file name, always.
- **Matt picked 1D and 2A from pictures 8** (2026-12-31, about 9:42am). Build 79 written (`docs/builds.md`); its quiet part runs in
  the Build 75 chat (lane E, branch `build-79-home-gems`). Pictures 7 still wait for his picks.
- **Pictures 8 are with Matt (about 9:40am):** https://claude.ai/artifact/QrR8Uj84HutnKFoSZsbMqB (`options-8.html`; backlog 25 and 29).
  Its picks: 1D (no plate, the name in the box under the gem) and 2C (small gems pinned at 74 px, search behind the header's icon).
  Pictures 9 (the Map's list, a second set of zones, more than one map; backlog 26, 28, 34) are being drawn.
- **Pictures 7 are with Matt (about 9:35am):** https://claude.ai/artifact/SPx9wyKsE4cnzCPC67qpjG (the Planner for Build 78b; file
  `.claude/town/options-7.html`). Its picks: 1B cards, 2B table with names ("Table"), 3A, 4A, 5A. To raise with him: 1B also drops
  "Your plan for…" from a unit's card and the party's steps in "Your run"; and it draws planned-not-got as a solid gem, where the brand
  rule says split outline. Pictures 8 (the gems' names, pinned gems and search on a phone; backlog 25, 29) are being drawn.
- **9:40am 2026-12-31:** drop box emptied (14 notes, backlog "Batch 4", notes 22 to 35). Small-fix batch 4 (notes 21, 22, 24, 31 to 35) is
  being written quietly in the Build 76 chat (lane D, branch `small-fixes-4`). Pictures 7 (the Planner's cards, second view, Remind me,
  Set up; `.claude/town/options-7.html`) are being drawn for Build 78b: publish them privately for Matt when done.
  Not done yet: note 30 (refresh the floor page's snapshot when the drop box is emptied).
- **Build 78a quiet part written (9:25am):** two commits on `build-78a-use-with` (worktree `build-73-my-play-4b47e9`). Migration
  `supabase/migrations/20270118000000_my_play_links.sql`: reviewed by the manager, sound; not run anywhere yet. Its loud slot is tonight
  after lanes B and A (about 7pm), on the manager's word; Matt runs the SQL only after its checks pass here. The one open migration.
- **Floor at 9am 2026-12-31:** small-fix batch 3 (lane A, `claude/small-fixes-3-b9cc8b`, 3 commits) and Build 77 (lane B,
  `claude/build-77-forum-trips-ac1475`, 10 commits, no SQL) both finished their quiet parts. Loud parts start by themselves: Build 77
  measures 4pm to 5pm; batch 3 rebases and runs its full suite at 5pm; Build 77's full suite after that, on the manager's word. The two
  will meet in `usePosts.ts` (small merge). Build 78's planning pass was given to the idle Build 73 chat (reading only).
  A new worker needs a turn from Matt, but an idle worker chat can be given the next job any time: use that to chain.
- **Small-fix batch 3, lane A: running from 8am 2026-12-31** (chat `small-fixes-3`; Visitor view, two lint errors, a picture grid's
  first screen). Quiet-hours rules: one worker, no builds, suites or speed runs; its full suite and speed run wait for 4pm.
  Lesson (Matt asked): lane B sat idle from 2:30am to 8am because its merge waited on Matt and the next prompt wasn't written. Keep
  the next prompt written ahead, and during quiet hours run one quiet worker (code and lint only) rather than nothing.
- **Build 76 (our own copy), lane B: merged** (was: done, waits for Matt's yes) (2026-12-31, 2:30am). Commit `940f447` on
  `claude/build-76-own-backup-a2cbfa` (worktree `lane-a-63b-5e4f97`), no SQL. First real copy: `C:\Users\MHegl\village-backups\2026-12-31-0034`,
  17.1 MB, 117 tables, 17 accounts, 546 pictures. The manager ran `backup:try` itself: PASS in 18 s. Open: no weekly task yet (needs
  the PC on, Docker and the local database running); the copy is on one PC only; putting it into a new Supabase project is untried.
- **Build 74 (link previews, search engines), lane A: done, waits for Matt's yes to merge** (2026-12-31, about 4am). Four commits
  ending `413a06e` on `claude/build-74-link-previews-baef1b` (worktree `small-fixes-2-d68835`), on main, no SQL. Full suite on `413a06e`:
  1,190 passed, 156 skipped, 0 failed (two earlier full runs each caught a bug of its own, both fixed). Entry pages are served unsaved
  (the manager's call: a crawl would cost up to 68,000 saved-page writes a game); a spoiler's share picture doesn't name it. Open: the
  page shifts a little more landing on a Block link (1.23 against main's 1.07); pasted links not tried in the real Discord, Telegram,
  Mastodon or Bluesky; a spoiler's address still holds its name; JSON-LD parked.

**Merged 2026-12-30, 10:35pm:** small-fix batch 2 (`2dbede0`; Matt said "Merge it"). Lane A was told to rebase; tell lane B when
it first reports. Its worktree and chat (`small-fixes-2`) can go. Left over for small-fix batch 3: two lint errors in
`workshop/ChoiceList.tsx`; soft Fortune's Weave pictures in the gems (tiny originals); Ocarina has no pictures for its gem.

**Next:** Build 74 (link previews; drafted) after Build 73 lands, since both change entry rows. Then Build 73 slice 2 (SQL).
Drop box emptied 2026-12-30 evening. A duplicate of pictures 4 (https://claude.ai/artifact/LQ1w1GWynuHDHNWLapFDuG) can be deleted by Matt.

**Private pages Matt has** (artifacts, his account only): the production floor with the drop box
(https://claude.ai/artifact/9LZSedvoPBS9TVK7KCAJsf); pick-from-pictures 1 (Forum, front page:
https://claude.ai/artifact/T9Uhk7ED24SWksf9Z44NMJ), 2 (long lists: https://claude.ai/artifact/GLJb7357wcwcjap1H8Ufjp),
3 (planning: https://claude.ai/artifact/PA4ZgppY6KQmpGxyjRtwRM). Their sources are in `.claude/town/` (not in git).
How Matt picks design: options as pictures first (today's screen beside each option), then a build. Never a wall of words.

**Next in the stack** (the freeze line, `docs/launch-plan.md`): the planning build ("My play"); trust levels and the safety
basics (needs Matt's thresholds); usage data (needs him to choose and sign up for a tool); link previews and what search
engines read; backups with a tried restore, account deletion; game developers' credit (backlog 15, with link previews); note 11 (what sits under a front-page
gem: options first). Build 74 (link previews and search engines) is drafted in `docs/builds.md`, no SQL, ready for a free lane; developers' credit
follows it as a small build with one column.

| Open item | State |
|---|---|
| Vercel saved-page writes | Was 154,000 of 200,000 on 2026-12-30 (rolling 30 days). Deploys are cheap since the fix; re-check the Usage page in a few days. Still: batch merges into one push, no preview branches |
| Walkthrough tests | `walkthroughs.spec.ts:60` failed once under full-suite load, then passed 5 of 5: watch it |
| The four old lane chats | Top-level sessions, all merged; can be archived |

Worktrees left, all merged and removable: `build-71`, `build-72`, `small-fixes-1`, `lane-a-63b-5e4f97`, `lane-c-66805a`
(copy nothing from them; screenshots Matt saw are in `.claude/shots/`). Branches of the same names can go with them.

### Practical notes (from the previous manager)

- Over Remote Control, a new chat can only be started on a turn that began with a message from Matt.
- Lane dev ports 3000 to 3002, test ports 3204 to 3206. One full browser suite at a time across all chats: two at once
  starved the PC of memory.
- The four lane chats from before the takeover are top-level sessions; they don't report here. Read them directly.
- Leftover worktrees from merged work were removed 2026-12-30 (folders and branches); only `lane-a-63b-5e4f97` and
  `lane-c-66805a` remain. Their old chats (Lane A 63, Lane B 65) can be archived.

### Waiting on Matt

- On a real phone, Build 65: swipe a # card down, press-and-hold to move a picture, pinch a picture.
- Fortune's Weave home: "Whole game" shows beside the search box.
- Four Pokopia Pokémon have no picture (Professor Tangrowth, Peakychu, Mosslax, Stereo Rotom).
- The brand review's three open colour roles.
- Sheets, not built: "Add to a sheet" on an entry card; browser tests for number columns, totals and the shared list.
- Decisions the trust-levels build needs (thresholds), when it comes up.
- His to file or write: the DMCA agent registration, the legal wording in Report a concern, privacy policy and terms.

## Conflicts noticed, not yet settled

- The launch plan expects Discord, Google and email-link sign-up; the code has Discord only, and email links only sign in
  existing villagers.
- The audit prompts walk the live site with a browser; testing is meant to stay on the local database.
- The audits mention DMs and group DMs; none exist (group DMs are listed as after launch in `docs/forums.md`).
- Matt's builds doc lists Builds 11 (database speed) and 12 (tidy-up) as done; the launch plan says they were held. Check
  the migrations.
- An outside review of the live database (not yet verified against the code): realtime change-checking is the largest
  database cost, with eleven tables published; two functions average a third of a second; many unused indexes; deploys
  take 5 to 6 minutes. Details of anything security-related stay in `audit/`.

## Next, in order

1. Land what's in flight: 63b, then the `lane-c` branch.
2. A0, the intent file, and the feature-freeze line ("stack complete" written against the 8 bars).
3. Usage data switched on, before the friends phase.
4. The realtime finding (verify, then one build).
5. The page-top build (backlog 2 and 3), then long lists and pictures (4 and 7), then the Planner pass (6).
6. Trust levels and the safety basics (bar 6), then the safety audits.
