# What Village is meant to be

Written 2026-12-30. Source: "What Village is for" in `docs/manager.md`. Matt's newest words win.

## 1. What it is, and who it's for

Tools, not just data. It began at the launch of Fire Emblem: Fortune's Weave. The data wasn't out, and players were scattered over Reddit and Discord, sharing guesses, building heatmaps and trackers, and enjoying tier lists. Village is the place for those players.

- **Finders and tool-makers** produce.
- **Regular gamers** use the resulting app.
- **Mods** review changes and keep people safe.

## 2. Three core experiences

1. **Players** get what they need from a game's app, with little to think about.
2. **Builders** build and fix apps together, in the app itself, as new information comes out.
3. **Everyone** talks in a chat held to Discord's quality bar, not a copy of it. Chat and app never distract from each other.

## 3. How it should feel

Clean and minimal. Smooth and premium. Calm and in charge. Alive. Easy to use on sight.

For gamers: ease of entry, a rewarding grind, recognition and flaunting, a little goofiness.

In order, all required: it works, it's intuitive, it's beautiful enough that people want to use it.

## 4. Tests for any Block, page or feature

- Does it replace something players make by hand, or get a regular gamer the answer faster than a wiki? If neither, it may be cut.
- Can the tool appear by itself from data already entered? (Stats in, heatmap out.)
- What does it replace or remove? "Taking away is generally better than adding."
- Is it useful where it's posted (Discord, Reddit), without opening Village?
- Does the maker feel promoted, never robbed?

## 5. Standing design rules

1. Judge screens as a player mid-game, on a phone, with a minute to spare. [CLAUDE.md]
2. Answer first, browse second. [app-design.md]
3. Avoid required typing. Fill in what can be guessed. [launch-plan.md, CLAUDE.md]
4. A flow started in the app opens over it and returns there. [CLAUDE.md]
5. One look for "you can edit this": the amber dashed outline, only while editing. [CLAUDE.md]
6. Add is a "+". Fix is the yellow pencil. Yellow means "act on this". [CLAUDE.md]
7. A filter never hides things unsaid. [CLAUDE.md]
8. One home per chat, shown in many places, never copied. One chat look. [forums.md]
9. Credit shows what someone built that's in the app now, "never post counts, chat or votes cast". [rewards.md]
10. Gesture hints move the thing itself, a few times at most, and stop once learned. [CLAUDE.md]
11. Builders make everything. No game's names or terms in code. [app-design.md]
12. Our own words, sources cited, no leaks. [CLAUDE.md]

## 6. The 8 launch bars

All eight decide the launch, not a date. Targets: `docs/launch-plan.md`.

1. Every page and Block is something you'd use or people would want.
2. Home: a first-time visitor finds their game, or asks for it, without help.
3. Chat is fully built, feels alive, and matches Discord web on the same timed tests.
4. 3 or 4 games populated, of at least 2 types, with no page looking empty.
5. Building and chat are one tap apart, both ways. Shared things read well where they're posted.
6. Voting can't be gamed by one person. Every report reaches the Staff room and Matt.
7. Every audit passes with nothing open that blocks launch.
8. Newcomers finish real tasks without guessing.

Soft timeline:
- End of January 2027: ready to use, with a few strangers.
- Around 18 March: The Duskbloods pilot.
- Autumn, undated: the real launch, with Pokémon Winds and Waves.

## 7. Where things live

- **Pages:** `src/app`. Game app: `g/[game]/(app)`. Game forum: `g/[game]/(forum)`. Workshop: `g/[game]/workshop`. Front page: `home/new`.
- **Blocks:** `src/components/app`, plus `planner` (sheets too), `tiers` and `videos` beside it.
- **Forum shell:** `src/components/forum/ForumShell.tsx`. **The chat itself:** `workshop/chat/Chat.tsx`, with parts in `src/components/chat`.
- **Editors:** `EditorShell.tsx` (frame), `EntryForm.tsx` (entries), `FieldSetup.tsx` (Set up), all in the Workshop folder.
- **Logic:** `src/lib`. **Browser tests:** `e2e`. **Specs:** `docs/blocks`.
- **Database:** `supabase/migrations`. Tables by area:
  - Games and content: games, pages, Blocks, cards and their history
  - Building: drafts, batches, votes, credits
  - Chat: messages, topics, reactions, polls, mentions, saves, pins
  - Questions, videos, communities, Discord posts
  - Players' own: plans, sheets, maps, marks, tier lists
  - People: profiles, badges, inbox, Market Day
  - Safety: moderators, reports, concerns, mutes, limits, mod log

## 8. Conflicts (listed, not settled)

**Plan against code**
- Sign-up: the plan expects Discord, Google and email. Only Discord makes new accounts.
- The audits check DMs. None exist.
- The plan says Build 11 (database speed) was held. Its migration exists. Build 12 is unclear.
- The audits walk the live site. The working rules keep testing on the local database.

**Matt's newer notes against CLAUDE.md**
- "Every entry is a piece": Matt is now indifferent where the hex hurts a picture.
- The Forum tab's "always filled" gem: Matt wants a coloured chat bubble.

**Rules against each other, or against the code**
- "Send" is the one verb for every editor. Fixing on the card says "Post my update".
- No game's terms in code: `deadline.ts` and `my-run.ts` still read Fortune's Weave's chapters and Renown.
- One chat look: the Staff room has its own.
- `chat.md` says app players never see the chat. Entry cards and Blocks now open it.
- Builders should build games without Matt. The plan expects him to add about 90% of them.
- `blocks/README.md` puts fantasy and adventure first. Pokopia is live; the pilot is multiplayer.
- CLAUDE.md lists Collection as a Block. Add Block no longer offers it, and offers Sheets.
- Two front pages exist; the old one is at `/?home=old`.

**Ways of working**
- When the full suite fails, one CLAUDE.md rule says stop for Matt. Another says rerun until it passes.
- `blocks/README.md` and `chat.md` still send work through the retired hub.
- `rewards.md` says its first SQL is waiting, yet later work built on it is live.
- CLAUDE.md plans around 10 GB of kept deploys. Vercel showed 71.6 GB.

## 9. Gaps

- "Stack complete" is undefined.
- Bar 4: which games is open.
- Trust levels need Matt's thresholds.
- "Hints only for new basics" and "no required typing outside the reply box": no doc states either.
- No doc says what happens to someone's work when they delete their account.
- `docs/builds.md` doesn't exist yet.
- Not checked on the live site or database. Specs were only skimmed.
