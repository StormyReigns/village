# Village launch plan

Written 2026-12-24 by Matt with his previous assistant. Saved here 2026-12-30 by the manager chat, as Matt pasted it.
A work in progress for setting targets, not a bible: where it disagrees with the repo, trust the repo and tell Matt.
Known disagreements are listed in `docs/manager.md`.

## Strategy

Village launches when all 8 bars below are met, not on a date. A date pushes you to ship what's half done; a bar makes "ready"
something you can check.

- **What launch means:** Village is fully usable and ready for substantial growth and feedback, not complete. Launch day is the
  first public posts to 2-3 fan spots, with sign-up open to strangers. Before that, every change is cheap; after it, real people's
  work and trust are on the line.
- **The loop:** build, then audit, then fix, then re-audit only what changed. Each bar has one audit that proves it, so "done" is
  a passed audit, not a feeling.
- **Who does what:** Fable audits (on a temporary higher tier), Opus writes the fixes. Fable can code with leftover tokens once
  its audits are done.
- **What keeps audits fresh:** a build log in the repo that every Claude Code build appends to. Each audit reads only what changed
  since the last one.
- **The order:** intent first, so every later pass judges against what Village is meant to be. Then the user experience, then
  technical safety, then speed and polish.
- **Timing tip:** aim the launch a few weeks before a major game release, so a group can form around filling out that game together.

## Timeline (soft targets, agreed 2026-12-30)

Targets to steer by, not deadlines. The bars still decide when Village launches. Where to post in each phase:
`docs/marketing.md`. Release dates are from public lists and get re-checked before anything is scheduled around them.

| When | Milestone | Needs first | Signal that it worked |
|---|---|---|---|
| Early January 2027 | **Manager takes over.** Lanes A, B and C finished (Builds 63 to 70). Tidy-up: audit files protected, main folder cleaned, merge rule changed. | The running lanes done | One clean main branch, nothing stray |
| January | **Intent file (A0) and the feature-freeze line.** Then fixes and consolidation only. | Tidy-up | A written line saying what "stack complete" means |
| January | **Phase 0: friends as players** on Fortune's Weave, Ocarina of Time and Pokopia. | Usage data switched on (privacy-friendly, no cookies) | They open the app again unasked |
| End of January | **Phase 1: site ready to use.** A few strangers drawn in for feedback (dev communities, and the three games' communities). | Safety basics: new-account limits on pictures, links and public drafts; reports to Matt's phone; rules page; privacy policy and terms; backups with a tried restore; bot filter on | A stranger makes a fix; a stranger shares something on their own |
| February | **Trust levels** (voting that works with few people, bar 6) and the **safety audits** (A4 to A6). The Duskbloods' app structure prepared. | Matt's decisions on trust thresholds | No open launch-blocking safety findings |
| 18 March 2027 (listed) | **Phase 2: The Duskbloods pilot** (soft-agreed). Private test around a new release. | Blocks checked against a multiplayer build-focused game; import-with-credit for public trackers | Builders who come back day after day; Village pictures in threads Matt didn't start |
| Spring to summer | **Fix what the pilot showed.** Remaining audits (A1 to A3, A7 to A10) and their fixes. Decide on paid plans and funding (supporters first). | Pilot results | The 8 bars met |
| Autumn 2027 (no date announced) | **Phase 3: Pokémon Winds and Waves, the real launch.** Sign-up open to strangers. | All 8 bars; DMCA agent registered; a lawyer's hour before any income | Launch |

Standing constraints: one lane at a time from late January (smaller Claude plan); heavy local runs outside 8am to 4pm;
nothing that costs money until the pilot shows people come back.

## The freeze line: what "stack complete" means (agreed 2026-12-30; the manager sets and moves it)

Matt, 2026-12-30: "As long as we're in motion (including freezing village work for an audit) I'm ok with the freeze line
being wherever you want to put it." So the manager owns this list; the one rule is that work never stops.

Once everything in the first list is merged, no new features start until the audit pass and its fixes are done. Notes
that arrive after the line go to the backlog as "after the freeze" unless they fix something in the first list.

**In the stack (built before the freeze):**
1. What's in flight: Build 63b, the Pokopia picture script (Build 68), the fix for Vercel's saved-page allowance.
2. The top of every game page (backlog 2 and 3): first entry in the top third of a phone screen.
3. Long lists and pictures (backlog 4 and 7). This replaces Build 64 (placeholder hexes), which it overtakes.
4. The planning pass (backlog 6): equip, party, don't-miss and collections mapped onto the Blocks that exist, merging before adding.
5. Trust levels and the safety basics (bar 6): new accounts reviewed first and limited, a narrow automatic first pass, reports to Matt's phone, a pause switch, a rules page.
6. Usage data, and what link previews and search engines read from each page (bar 5's new line).
7. Reliability basics: realtime trimmed to what needs it, backups with a tried restore, account deletion.
8. The small-fix batch (the Forum bubble, the logo's sharpness, and whatever joins it).

**After the freeze (not started before the audits pass):**
Build 66 (home feed: Mix, Hot, New, polls), Build 67 (Ask beside the title, "already answered?"), Build 69 (the Home
button), Build 70 (bulk picture tool; pictures for the pilot game can be loaded by script as Build 68 did), the extra
hex in the logo, the public "Now / Next / Later" page, funding, Discord bots and deeper integrations, the colour direction
from the brand review.

**Then:** the audits in three sessions (experience; safety and data; code, speed and reliability), their fixes, and a
re-audit of only what changed.

## Launch bars

Each bar becomes a target you can check, a way to measure it, and the audit that proves it. Audit codes (A0 to A10) are defined in
the audit plan below. Numbers come only from measured comparables or the human thresholds: under 0.1s feels instant, under 1s
feels smooth, over 3s feels broken.

| Bar (Matt's words) | Target | Measured by | Proved by |
|---|---|---|---|
| 1. Every page and Block feels like something you'd use or people would want | Every visible page and Block is marked "I'd use it" or "people would want it". Anything else is cut or hidden. | Matt's page walk across every game, plus which pages new users never open after launch | A1 UX |
| 2. Home page serves its purpose | A first-time visitor finds their game, or asks for one that's missing, with no help | New-user tasks: "find game X", "ask for a game that isn't here" | A1 UX, A2 first-time use |
| 3. Chat fully built out, pulls people in and holds attention | Has the core features people expect from Slack and Discord web (reply, react, unread, jump to latest, mentions, search, notifications), and feels alive (presence, activity). Opening a chat and sending a message match Discord web on the same test. | Feature checklist against Slack and Discord web. Timed tests on the same phone and network for both sites. | A1 UX, A9 speed |
| 4. 3-4 games populated, ideally popular, with variety | 3-4 games Matt knows well enough to speak to, ideally popular, of at least 2 types. Which games is still open. No visible page looks empty, and Guides and Story have a real starting set that others can build on. | Content checklist per game: pages with content vs empty. A2's cold walk finds a set answer in each game. | A7 content and data |
| 5. Building and chat feel comfortably interconnected | From any entry, Block or ghost draft, one tap reaches its discussion, and one tap returns to the exact spot. A # card in chat opens the live entry. A shared entry or Block reads well where it's posted (Discord, Reddit, a group chat), without opening Village (added 2026-12-30; bots and deeper integrations are after launch). | Round-trip checklist on every page type, phone and desktop. New-user task: "fix an entry, then ask about it". Paste a shared entry link and a Block picture into Discord and Reddit: the answer shows without a click. | A1 UX, A2 first-time use |
| 6. A more thought-out voting system, with heavy moderation at first | One person with alt accounts can't push a draft through. Every report reaches the Staff Room and pings Matt. Reporters get a confirmation. Mods can find and act on a reported post from the alert in one tap. | Abuse scenarios run on a test branch. Report flow walk-through from report to action. | A6 moderation and abuse |
| 7. Multiple audits passed | Every audit in this plan has no open "blocks launch" findings, and a re-audit after the fixes confirms it. "After launch" findings can stay open as growth work. | The audit tracker below | All audits |
| 8. Teaching: people don't feel intimidated or confused | A first-time visitor finishes real tasks (find something in a game, fix an entry, reply in chat) without guessing. After launch, new users don't drop off at the same step, and first-day bug reports don't point at confusion. | A2's cold walk-through, with no context beyond the site itself. After launch: where new users drop off, and first-day bug reports. | A2 first-time use, then post-launch signals |

Bar 7 also carries the technical targets that aren't bars of their own: security, user safety, speed, reliability and
accessibility. Their targets sit with their audits below.

## Audit plan

Fable audits first and Opus fixes. Every audit is read-only, runs in its own fresh Claude Code session on Matt's PC, and writes one
report. Opus fix prompts come inside each report.

### What every audit reads first

- `docs/village-intent.md`, written once by A0. This saves Fable from rediscovering what Village is for on every run.
- `docs/build-log.md`: only the entries since that audit's last run, so a re-audit checks what changed instead of everything.
- CLAUDE.md, `docs/` and earlier reports in `audit/`. That includes Build 8's launch audit (Dec 20) and the Dec 24 Opus read-only
  review, so Fable checks and goes deeper instead of starting over.

### The audits, in order

| Code | Audit | Target | Measured against |
|---|---|---|---|
| A0 | Intent pass | One short intent file every later session reads | The launch bars, this doc, CLAUDE.md |
| A1 | User experience (Matt's 5 items) | Functional, low mental load to start, depth on offer, beautiful enough that people want to use it | Discord and Slack web for chat, Reddit mobile web for feeds, the big game wiki sites for app navigation |
| A2 | First-time use and teaching | A brand new visitor finishes each core task without guessing | Task-by-task walk as a new visitor on a phone-sized screen |
| A3 | Accessibility and phone feel | Text contrast meets WCAG AA in every skin. Tap targets meet Apple's 44pt guide. Keyboard, safe areas and reduce motion behave on a real iPhone. | WCAG 2.2, Apple's design guidelines, Matt's real phone |
| A4 | Site security | Every table has access rules. No full-access database function is open to signed-out visitors without its own check. No high or critical package warnings. Supabase security advisor is clean. | Supabase advisors, npm audit, code read |
| A5 | User security and safety | Accounts can't be taken over or impersonated. Profiles and DMs show nothing private by default. Uploads and links can't harm a viewer. | Code read, test accounts on a branch |
| A6 | Moderation and abuse | Votes can't be gamed by alt accounts. Spam is capped. Every report reaches the Staff Room with a ping, and mods act from the alert. | Abuse scenarios on a test branch |
| A7 | Content and data integrity | No edit is lost in a merge. Rejected drafts leave no trace in the live app. History can restore any entry. Seed content removes cleanly. | Test drafts on a branch |
| A8 | Code quality and unity | One way to do each thing (one chat shell, one editor pattern, one sheet). Dead code gone. Tests pass. | Code read, test suite |
| A9 | Speed | Match the best comparable on each measure, with any gap given a named cause | Discord web, Slack web, Reddit mobile web, a big game wiki, same phone, network and method |
| A10 | Reliability and cost | Backups exist and a test restore works. Errors alert Matt. The traffic at which Supabase and Vercel allowances run out is known. | Supabase and Vercel dashboards, a restore to a branch |

**Why this order:** intent before judging anything. Experience first, because fixing it reshapes the code. Safety next, because
it blocks launch outright. Code unity before speed, so speed work lands on clean code. Reliability last, because it depends on the
final shape.

**Saving Fable tokens:** run A0 to A3 as one session (same browser walk), A4 to A7 as one (same code and database read), then A8
to A10. Each audit still writes its own report.

**Where reports go:** `audit/YYYY-MM-DD-A1-ux.md` and so on, kept on Matt's PC only. The village repo on GitHub is public and
reports describe security gaps, so `audit/` goes in `.gitignore` and reports are never committed. Each run's build log entry says
only that it ran and how many blocks-launch findings it found.

**A second full pass (Matt, 2027-01-01).** The first seven audits found 29 launch-blocking items, so once all ten have run and their
fixes are in, all ten run again in full, in fresh sessions, not only on what changed. Bar 7 is met when a full pass comes back with
no open launch-blocking finding.

### Audit tracker

| Audit | Last run | Blocks-launch findings open | Status |
|---|---|---|---|
| A0 Intent | 2026-12-30 | 0 | Done: `docs/village-intent.md` |
| A1 UX | 2026-12-31 | 3 | Run; fixes under way (reports in `audit/`) |
| A2 First-time use | 2026-12-31 | 3 | Run; fixes under way (reports in `audit/`) |
| A3 Accessibility | 2026-12-31 | 2 | Run; fixes under way (reports in `audit/`) |
| A4 Site security | 2026-12-31 | 1 | Run; fixes under way (reports in `audit/`) |
| A5 User safety | 2026-12-31 | 4 | Run; fixes under way (reports in `audit/`) |
| A6 Moderation | 2026-12-31 | 6 | Run; fixes under way (reports in `audit/`) |
| A7 Content and data | 2026-12-31 | 4 | Run; fixes under way (reports in `audit/`) |
| A8 Code quality | 2027-01-01 | 6 | Run; fixes under way (reports in `audit/`) |
| A9 Speed | 2027-01-01 | 6 | Run; timings need one calm re-run (reports in `audit/`) |
| A10 Reliability and cost | 2027-01-01 | 7 | Run; fixes under way (reports in `audit/`) |

## Audit prompts

Three sessions cover all eleven audits, plus one prompt for re-audits. Each prompt stands alone, so paste it into a fresh Claude
Code session on Fable. Where a prompt says to paste plan sections, copy them from this doc.

### Session 1: A0 intent

```
A0: Village intent file (read-only, one file)

Target: write docs/village-intent.md, a short file that every later audit and build session reads first.
Why: every audit judges Village against what it's meant to be. If each session has to guess that, findings drift and tokens go on rediscovery.

Read: CLAUDE.md, everything in docs/, docs/build-log.md if it exists, every report in audit/, git log --oneline for the last 60 days, and the launch plan sections pasted below. Then walk the live site as a signed-out visitor and as a signed-in builder: home, one full game app, the Workshop, a game forum and Village talk.

Write, in plain English, in under two pages:
1. What Village is and who it's for: players, builders, mods.
2. The three core experiences. Players get what they need from a game's app with convenience and minimal mental load. Builders build and fix apps together, updating them as new information comes out. Everyone talks in a world-class chat wherever they are, and chat and app never distract from each other.
3. How it should feel: clean and minimal, smooth and premium, calm and in charge, alive, and easy to use on sight. Playful where gamers expect it.
4. Matt's standing design rules, as found in CLAUDE.md and docs/ (for example: avoid required typing, one editable look site-wide, one home per post, credit shows what someone built and never post counts). Quote the source file for each.
5. The 8 launch bars and their targets, from the pasted plan.
6. A map of where things live: main folders, the chat shell, the editors, Supabase tables grouped by area.
7. Conflicts: every place where the code, the docs and this intent disagree. List them; don't resolve them.

Rules for this run:
- Read-only. The only file you may write is docs/village-intent.md. Change no other file, run no SQL that writes, install nothing, commit nothing.
- Don't stop to ask. When something is missing, add it under a "Gaps" heading at the end and keep going.

[Paste the plan's Strategy and Launch bars sections here]
```

### Session 1 continued: A1 to A3, experience

```
A1-A3: Village experience audit (read-only, three reports)

Target: find what stands between Village and an experience people would choose over Discord, Reddit and the big game wikis, and hand back fixes ready for Opus.
Why: Village launches when its 8 bars are met (docs/village-intent.md). Experience comes first because fixing it reshapes the code the later audits will read.

Read first: docs/village-intent.md, CLAUDE.md, docs/build-log.md, and earlier reports in audit/. Treat old findings as leads: check whether each is fixed, then go deeper.

A1, user experience. Judge each item against the intent and name the comparable it falls short of:
1. Players can use a game's app to get what they need with convenience and minimal mental load. Compare with the big game wiki sites such as Fandom.
2. Builders can build and edit apps together, in the app itself, and keep them current as new information appears.
3. Everyone can coordinate in a chat that matches Discord and Slack web, wherever they are, without chat distracting from the app or the app from chat. The chat serves build coordination, site feedback and ordinary gamer talk.
4. The site is cohesive and easy to follow: one look, one way to do each thing, always clear where you are.
5. The site is attractive enough that people want to use it.
Overall bar: functional, low mental load on entry with depth on offer, and beautiful.

A2, first-time use and teaching. This stands in for outside testers, so it has to be cold. Hand it to a fresh sub-agent that gets only the site's address and the task list below, nothing from docs, code or this prompt, so it meets Village as a stranger would. It walks on a phone-sized screen with Playwright, one task at a time: find a set fact in each populated game, plan a party, find a guide, fix a wrong entry, add a missing entry, vote on a ghost draft, reply in a game forum, react to a message, report a message, get back to where you were, and ask for a game that isn't there. For each task it records the taps, every hesitation, any dead end, any moment it had to guess, and any word only an insider would know. You then match its notes to the code and write the report.

A3, accessibility and phone feel. Measure text contrast in every skin against WCAG 2.2 AA, and tap target sizes against Apple's 44pt guide. Check reduce motion, safe areas, focus order and screen reader labels. The keyboard, momentum scroll and home-screen web app behaviour need Matt's real iPhone: write those as a short checklist for him instead of guessing.

Rules for this run:
- Read-only. Write only audit/YYYY-MM-DD-A1-ux.md, audit/YYYY-MM-DD-A2-first-time.md and audit/YYYY-MM-DD-A3-access.md, using today's date. Change no code, run no SQL that writes, install nothing, commit or push nothing, deploy nothing.
- Use the live site as an ordinary visitor and test accounts only. Post nothing real.
- Don't stop to ask. List what's missing under "Gaps" and keep going.
- Put today's date and the commit you audited (git rev-parse --short HEAD) at the top of each report.
- Give each finding: what's wrong, where (page, component, file:line), who it hurts, severity (blocks launch, before launch, after launch), effort (S, M or L), and the launch bar it blocks.
- Keep the top 10 findings per audit. List the rest by title only under "Also seen".
- Write to Matt in short, plain English, one item at a time.
- End each report with Opus fix prompts: one build per prompt, standalone, with its target, reason, files, checks and stop rule. Write any SQL out in full for Matt to run in Supabase himself.

Also write a one-page summary at audit/YYYY-MM-DD-summary-experience.md: the blocks-launch findings across all three, in the order you'd fix them.
```

### Session 2: A4 to A7, safety and data

```
A4-A7: Village safety and data audit (read-only, four reports)

Target: Village is safe to open to strangers: no one can break in, harm another user, game the votes, or lose someone's work.
Why: these findings block launch outright, and they share one careful read of the code and the database.

Read first: docs/village-intent.md, CLAUDE.md, docs/build-log.md, and earlier reports in audit/, especially Build 8's launch audit of Dec 20 and the latest Opus read-only review. Check whether each earlier finding is fixed, then go deeper.

A4, site security. Every table has row-level security with rules that match its purpose. No full-access (security definer) function is callable by signed-out visitors without its own check. Storage buckets are only as public as they need to be. Sign-in redirects, sessions and the Discord, Google and emailed-link sign-ins are sound. No secret reaches the browser bundle or the repo, and none was ever committed: the repo is public, so search its full git history. Security headers are set. npm audit shows no high or critical warnings. The Supabase security advisor is clean.

A5, user security and safety. Accounts can't be taken over or impersonated, including look-alike display names. Profiles, avatar cards and DMs show nothing private by default. Uploaded pictures can't run code, and their location data is stripped. Outside links are marked. Blocking and reporting work in DMs and group DMs. Threats, self-harm, child safety and personal information reports go straight to ArchMods.

A6, moderation and abuse. One person with alt accounts can't push a draft through or bury a Workshop, including with throwaway email addresses through the emailed sign-in link. Posting, voting and uploads are rate limited. Every report reaches the Staff Room, pings Matt, and opens on the reported post. The reporter gets the confirmation message Matt designed. Game mods' one-hour ban lands in the Staff Room for ArchMod review, and every mod action is logged.

A7, content and data integrity. Overlapping drafts merge by field without losing an edit. A rejected draft leaves no trace in anyone's app view. History can restore any entry or Block. Seed content removes cleanly with seed:remove. Deleting an account handles its content as the intent file says. Migrations can be rolled back.

Rules for this run:
- Read-only. Write only audit/YYYY-MM-DD-A4-security.md, -A5-user-safety.md, -A6-moderation.md and -A7-data.md, using today's date. Change no code, run no migrations or SQL that writes, install nothing, commit or push nothing, deploy nothing, and change no settings in Supabase, Vercel or Discord.
- You may run SELECT-only queries, including catalog views such as pg_policies, pg_proc, information_schema and storage.buckets.
- No live attacks on production. Reason from code, rules and grants, and say how you'd confirm each finding on a Supabase branch with test accounts.
- Don't stop to ask. List what's missing under "Gaps" and keep going.
- Put today's date and the commit you audited (git rev-parse --short HEAD) at the top of each report.
- Give each finding: what's wrong, where (file:line, table, function or policy), who it hurts, severity (blocks launch, before launch, after launch), effort (S, M or L), and the launch bar it blocks.
- Keep the top 10 findings per audit. List the rest by title only under "Also seen".
- Write to Matt in short, plain English.
- End each report with Opus fix prompts: one build per prompt, standalone, with its target, reason, files, checks and stop rule. Write any SQL out in full for Matt to run in Supabase himself.

Also write audit/YYYY-MM-DD-summary-safety.md: the blocks-launch findings across all four, in the order you'd fix them.
```

### Session 3: A8 to A10, code, speed and reliability

```
A8-A10: Village code, speed and reliability audit (read-only, three reports)

Target: Village's code is unified enough to keep building on, it feels as fast as the best comparable, and it survives real traffic and mistakes.
Why: Village was built in patches. Unifying the code first means speed work lands on clean code, and reliability depends on the final shape.

Read first: docs/village-intent.md, CLAUDE.md, docs/build-log.md, and earlier reports in audit/.

A8, code quality and unity. Find where the same job is done two or more ways (chat shells, editors, sheets, buttons, data fetching, styles per skin) and propose one way each. Find dead code, unused packages, type errors, flaky or slow tests (including the 90-second Playwright trace hang), and core flows with no test. Suggest up to 10 rules for CLAUDE.md that would keep the code unified.

A9, speed. Measure Village and the comparables the same way: same phone profile, same network throttling, cold and warm loads, five runs each, median reported. Comparables: Discord web and Slack web for chat, Reddit mobile web for feeds, a big game wiki such as Fandom for app pages. Measures: first view of the home page, opening a game app page, opening a chat, a sent message appearing, tap response, and scroll smoothness. Target: match the best comparable on each measure. Any gap needs a named cause. Human thresholds as a floor: under 0.1s feels instant, under 1s smooth, over 3s broken. Stop rule: stop chasing a measure when a change would save under 10% or after 3 failed tries, and report what's left.

A10, reliability and cost. Check that backups exist and whether a restore has ever been tested (the restore itself is a fix build, not this audit). Check error alerts, visitor counts, the bug report link, and whether Matt can see where new users drop off on their first visit. Read current Supabase and Vercel usage, measure usage per active user, and work out at what number of users each plan allowance runs out. Use the dashboards' real figures, not guesses; if you can't see them, put it under "Gaps".

Rules for this run:
- Read-only. Write only audit/YYYY-MM-DD-A8-code.md, -A9-speed.md and -A10-reliability.md, using today's date. Change no code, run no migrations or SQL that writes, install nothing, commit or push nothing, deploy nothing, and change no settings.
- Measure against the live site and the local build only as an ordinary visitor.
- Don't stop to ask. List what's missing under "Gaps" and keep going.
- Put today's date and the commit you audited (git rev-parse --short HEAD) at the top of each report.
- Give each finding: what's wrong, where, who it hurts, severity (blocks launch, before launch, after launch), effort (S, M or L), and the launch bar it blocks.
- Keep the top 10 findings per audit. List the rest by title only under "Also seen".
- Write to Matt in short, plain English.
- End each report with Opus fix prompts: one build per prompt, standalone, with its target, reason, files, checks and stop rule. Write any SQL out in full for Matt to run in Supabase himself.
```

### Re-audit, after fixes land

```
Re-audit of [audit code and name] (read-only, one report)

Target: confirm that the findings in [report path] are fixed, and check only what changed since that report.
Why: a full audit is costly, and most of the site hasn't moved since.

Read: docs/village-intent.md, [report path], the docs/build-log.md entries dated after that report, and git diff --stat from the commit named at the top of that report to HEAD. The diff is the truth; the log says why things changed.

For each finding in the report: fixed, partly fixed or open, with where you checked. Then check every area the log entries touched for new problems of the same kind. Rerun the original measures for any measured target.

Rules: read-only; write only audit/YYYY-MM-DD-[code]-recheck.md. Don't stop to ask; list gaps and continue. Same finding format and caps as the original audit. End with Opus fix prompts for anything still open.
```

## Opus fix prompts

Fable writes the fix prompts; Opus runs them, one build per session. Every fix prompt follows the same shape, so Matt can check one
at a glance.

- **One build per prompt.** A build that touches two areas becomes two prompts.
- **Standalone.** It names the files, the finding and the report it came from, because Opus won't have the report open.
- **Target and reason, no role.** What should be true after, and why it matters to players or builders.
- **Feelings for small calls.** Words like "calm, in charge" or "premium" settle choices the prompt doesn't spell out.
- **Checks that prove it.** Tests pass, nothing else changes behaviour, and a before and after measure for any speed or size target.
- **A stop rule.** Stop when a change would save under 10% or after 3 failed tries, and report what's left.
- **SQL shown, never run.** Any migration is written out for Matt to run in Supabase. Opus confirms afterwards with read-only queries.
- **A build log entry at the end.** See the build log section.

```
[Build name]: [what should be true after]

Target: [the end state, in one or two sentences]
Why: [who it helps and how; the finding code and report path it fixes]
Feel: [one or two words that guide small decisions]

Scope:
- Files: [paths]
- Leave alone: [anything nearby that must not change]

Steps:
1. [...]
2. [...]

Database: if this needs a migration, write the SQL out in full in your final message for Matt to run in Supabase himself. Don't run it. After he says it ran, confirm with SELECT-only queries.

Checks:
- The quick and full test suites pass.
- [Behaviour that must stay the same]
- [Before and after measure, if the target is measurable]

Stop rule: stop when a further change would save under 10%, or after 3 failed tries, and report what's left and why.

Finish: commit with a clear message, then append an entry to docs/build-log.md as CLAUDE.md describes.
```

One overlap to watch: Builds 11 (database speed) and 12 (tidy-up) from the Dec 20 audit were held for after launch. A4, A8 and A9
will likely find the same things, so let those audits absorb them instead of running both.

## Build log

A build log keeps audits from going stale: every build adds a short entry to `docs/build-log.md`, and every audit reads only the
entries since its last run. Each report also names the commit it audited, so a re-audit can diff from that exact point.

### What an entry holds

```
## 2026-12-24 · Build 26b: one chat shell
- Changed: forums share one chat look; only tint and accent follow the skin
- Areas: chat, forums, Workshop chat
- Migrations: none (or the file name, and whether Matt ran it)
- Fixes: A1-03 (or none)
- Commit: abc1234
- Left open: real-phone keyboard check
```

Audits get an entry too ("Audit A4 ran, report audit/2026-12-28-A4-security.md, 3 blocks-launch findings"), so the log is the one
timeline of builds and audits.

### Setup prompt (Opus, one short build)

```
Build log setup

Target: a build log every Claude Code session keeps up to date, so audits and later builds can see what changed since a given date without rereading the whole codebase.
Why: audit reports go stale as builds land. A log lets a re-audit check only what moved.

Steps:
1. Create docs/build-log.md with a one-line intro and the entry format below. Newest entries go at the top.
2. Backfill one entry per build from git log for the last 30 days, grouping commits by build name where the messages show it. Mark backfilled entries "(from commits)" and don't guess at anything the commits don't say.
3. Add this rule to CLAUDE.md, near the top:
   "Build log: when a build is finished and committed, add an entry at the top of docs/build-log.md: date, build name, what changed in one line, areas touched, migrations (file name and whether Matt ran it), audit findings fixed, commit hash, and anything left open. Audits add an entry naming their report. Never rewrite old entries; correct them with a new one."
4. Add audit/ to .gitignore. The repo is public and audit reports describe security gaps, so they stay on this PC. Audit entries in the log say only that an audit ran and how many blocks-launch findings it had, never the findings.
5. Commit the three changed files with the message "Add build log".

Entry format:
## YYYY-MM-DD · Build name
- Changed:
- Areas:
- Migrations:
- Fixes:
- Commit:
- Left open:

Checks: the file renders as plain Markdown, CLAUDE.md still reads cleanly, no file changes besides these three.
```

The Dec 24 Opus review was written before this log existed. When Fable runs, A0 can read the review alongside git log from that
night onward, so nothing between the two is missed.

## Pre-launch tasks

These run once the bars are close. Most are covered by an audit; the rest are Matt's.

- [ ] Full read-only code review and its fix runs (A4 to A8)
- [ ] Access rules on every table, backups, and a test restore to a branch (A4, A10)
- [ ] Real domain, and sign-in email sent from it
- [ ] Sign-in with Discord, Google, and an emailed sign-in link for people with neither. An emailed link beats password
  registration: no passwords to store, reset or leak. Its alt-account risk is covered in A6.
- [ ] Privacy policy, terms, fan-site notice and a takedown contact
- [ ] Error alerts, visitor counts and a bug report link (A10)
- [ ] Cold sign-up walk-through on a phone-sized screen (A2), and drop-off tracking for new users (A10)
- [ ] Launch posts written for 2-3 fan spots

## After launch

- Lots of feedback driving new and better Blocks, with proposers able to see their impact.
- A few casual dabblers, and hopefully a few committed people who get it off the ground.
- More games, about 90% added by Matt.
- A group forming to fill out a hot new game together. Capturing that once or twice is what gets Village going.
- A more defined draft and voting system, and lots of change overall.
