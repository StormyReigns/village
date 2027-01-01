# Block 3: Guides

**Status:** Live, first version (2026-11-06), designed with Matt · **Chat:**
`Village · Block: Guides` · **Mockup:** none yet · **Code:** `src/components/app/Guides.tsx`
(the list, one guide, `GuideCard`), `src/lib/guides.ts` (steps, spoiler and picture marks),
the guide fields in `src/lib/fields.ts` (`GUIDE_FIELDS`, the Steps kind), the steps input in
`CharacterInputs.tsx` (`StepRows`), and Set up in `FieldSetup.tsx` · **Database:**
`supabase/migrations/20261106000000_guide_pictures.sql`, then
`20261106000100_guides_in_short.sql`, then `seed-app.sql` (all run by Matt, 2026-11-06) · **Live on:** Fortune's Weave ·
Guides · How to (5 guides); Ocarina of Time · Guides · How to (empty)

Built on Characters and Items: the same fields model (`src/lib/fields.ts`), the piece, the
card parts and the Workshop editors (`EditorShell`, `split`, `FieldSetup`, the entry form).
Guides adds steps you can follow along with, an answer up front, and spoilers step by step.

## What it's for

The "how do I…?" Block. A player picks it up when they're stuck or about to try something:
a fight they keep losing, something they don't know how to do (recruit someone, change
class, reach a place), or a choice they want to get right. The game is paused or on the
retry screen, the phone is in one hand and the controller in the other, and they glance back
at the phone while they play. They want a plan they can act on, without spoiling what comes
after.

### The moments (from the intuitive-design steps)

| | Stuck on a fight: "how do I beat this?" (primary) | Lost: "how do I do this?" | Choosing: "what's the best way to…?" | New: "what should I know?" |
|---|---|---|---|---|
| **Trigger** | Lost a battle, or retrying it for the third time | A quest, a recruit or an unlock needs something they don't know how to do | Between chapters: planning builds, money, classes | Just started the game, or reached a new system |
| **State** | Frustrated, wants a plan, not a lecture; scared of spoilers past this fight | Mildly stuck, ready to follow along | Relaxed and curious, reads more | Curious, a little overwhelmed |
| **What they know** | The chapter or the boss, and the units they have | What they want ("recruit Fabio", "change class") | The goal ("more gold", "best class for Fabio") | Very little; everyday words |
| **Surroundings** | Retry screen; glances at the phone during the fight | Switching between game and phone at every step | On the couch, game paused | Game paused |
| **Done looks like** | A plan for the next try: who to bring, what to do first, what to avoid | Did each step and it worked | Picked an approach | Knows the three to five things that matter |
| **Time** | 30 seconds to the gist, then glances | A few minutes, step by step | Several minutes | A few minutes |

Real-world signal (general knowledge of how players ask, not a fresh study): questions are
phrased by situation ("can't beat chapter 9 on hard", "how do I get to the island", "best way
to farm gold"), not by system. The usual complaints about wikis and walkthroughs: walls of
text before the answer, spoilers in the very next line, losing your place when you switch
back to the game, and long videos when one step was missing.

What this means for the design:
- **The answer comes first.** Every guide opens with "In short": two or three lines that are
  enough for most players ("Bring two archers, kill the healers first, the boss never
  moves").
- **Steps you can follow along with.** Each step is ticked off as you do it, and the next one
  stands out, so switching back to the game never loses your place. Kept on the device.
- **Warnings before the steps, not after.** "Watch out" (a missable, a unit who mustn't die)
  sits above step 1, where it can still help.
- **Spoilers step by step.** Any step or part can be covered until tapped, so a player who
  wants a nudge doesn't see the whole solution.
- **One guide at a time.** A list to find the guide, then the guide alone, big enough to read
  at a glance. Not every guide open on one long page.
- **Found in the player's words.** Search looks in titles and text, so "chapter 9", a boss's
  name or "Fabio" finds the guide; kinds ("Beat a fight", "How to"...) narrow it.
- **Linked to the rest of the app.** Names of characters, items and places in a guide are
  already links (`RichText`); "You'll need" shows the ones that matter as pieces.

## What a player sees

- **The list** (the default): one row per guide, in the builders' order. Each row: the
  guide's piece (the Block's symbol, or a group symbol when a Kind is set up with symbols),
  its name, up to two lines of "In short" (or of the first step that isn't a spoiler), and a
  quiet line like "Chapter 9 · 5 steps". With more than three guides, a search box ("What are
  you stuck on?") sits on top; it looks in names and text, and knows a few game words that
  mean the same (join = recruit, beat = defeat, gold = money, job = class; `src/lib/search.ts`).
  When a tag (Kind, Difficulty) has two or more values, chips under it narrow the list.
  Under a search's results: "Also in the app", up to three entries from other Blocks whose
  names the player typed ("how does Anna join" shows Anna · Units), then "Not it? Ask the
  village". A search that finds nothing says so, shows those entries and close names, then
  "Ask the village" (the main button, the question filled in) and a quiet "Know the answer?
  Write this guide".
- **One guide**: tapping a row opens the guide in place of the list, and the address holds it
  (`?e=how-to.change-class`), so links, share cards and the phone's back button work. The
  guide scrolls up to just under the top bar, and the Block's own share and + step aside, so
  there's one share button and a short guide fits one phone screen. On top:
  "All guides", "2 of 5", share, and arrows to the previous and next guide. Then the guide:
  its name (with any short fields beside it, tags and when under it), then every part in the
  builders' order. The starter order: "In short" in a box tinted the Page color, "Watch out"
  in a red box, the numbered steps down a line in the Page color, and the tip as the sticky
  note. "Videos related to this guide" sits under "In short" when the guide has videos of its own (added in its editor) or links to
  entries that do (docs/blocks/videos.md, "On a guide"). Under
  the guide: "Add a video" while it has none, and
  "Next: <name>".
- **Ticking off steps** (2026-12-27, for Pokopia's long requests, in every game): each step's number is a tick box, the split outline until it's
  done, then solid with a check and its words quieter. Over the steps: "Tick each one as you do it", then "2 of 4 done" and **Start over**
  (with Undo). The guide's row in the list says "2 of 4 done" too. A covered step can be ticked and stays covered. A guide of one step has no
  box. Kept with the player's other ticks (`useTicks`: the device, and their account when signed in; no SQL), under a key made from the step's
  words (`stepKeys`, `src/lib/guides.ts`): adding, moving or covering a step keeps every tick, and a rewritten step alone starts over.
  Previews show the boxes without a tap; Copy as image leaves the player's ticks out.
- **A list** (2026-12-27, in every game): a guide of choices or things to look up ("What to give Mosslax", "Who teaches which move") has nothing
  to do in order, so nothing to tick. Its lines show under "The list" with a dot, no numbers; spoilers and pictures work as on steps. Its row
  in the guides list says "List". Shared, it isn't numbered. The writer picks it: see Builders.
- **Steps**: a spoiler step shows as the chat's "Spoiler · tap to show" until tapped, its
  picture included. A picture sits under its step, small or as wide as the card (a builder's choice, [pictures.md](pictures.md));
  tapping it shows it over the whole screen.
- Spoiler fields are covered until tapped; a whole-guide spoiler opened from a link asks
  first. Route-specific parts show for the player's route (every route's version, named,
  when "All" is picked), and a guide for one route only hides on the others.

## Fields

Every Guides Block starts from these common fields (`GUIDE_FIELDS`); all are optional.
Values live on entries as they always have, so the four guides already live keep working:
their "Steps" and "Tip" sections are these fields.

| Field | Key | Kind | On by default | Where it shows |
|-------|-----|------|---------------|----------------|
| Kind | `Kind` | tag (Beat a fight, How to...) | no | a pill under the name; chips on the list |
| Difficulty | `Difficulty` | tag (Normal, Hard...) | no | a pill under the name; chips on the list |
| When | `When` | when ("Chapter 9", "Part II") | no | under the name with a clock, and on the row |
| In short | the entry's description | long text | yes | first, in a box |
| Watch out | `Watch out` | list | yes | a red box, before the steps |
| Steps | `Steps` | steps | yes | numbered down a line (Quick steps) |
| Write-up | `Write-up` | write-up | yes | sections with headings, paragraphs and pictures |
| Tip | `Tip` | long text | yes | the sticky note after the steps |
| What you get | `What you get` | list | no | its own heading |

A guide has one body: Steps (as steps or as a list) or Write-up. When both fields are switched on, the form asks the
writer which, and switching moves the text into the other and clears the old, so a saved guide
never has both. If one ever does (an old Draft, a direct edit), both show, Steps first.

Builders can add their own fields of these kinds: short text, number, tag, place, when, list,
other guides, long text, yes or no, toggle, **Steps** or **Write-up**. Charts aren't offered
in Guides, and Steps and Write-up are offered in Guides only. A Guides Block with no setup of its own uses these
fields, so Ocarina of Time's empty Block is ready too.

How steps are kept (`src/lib/guides.ts`): one step per line of the `Steps` text. A spoiler
step is wrapped in `||`; a picture is a `[picture:game/person/file]` mark at the end of the
line. A picture mark only counts when it names a file in the `guide-pictures` bucket in that
exact shape (no web addresses, no `..`); anything else is dropped. New ones carry the picture's size (`#1600x900`), which holds its place. "What changes" in the
Workshop spells the marks out ("2. (spoiler) Behind the altar (picture)").

A list is the same `Steps` text with `[list]` on a line of its own, first (`isList`). No new field and no database change; a sheet can have it too.

How a write-up is kept: the `Write-up` text, one section per `## Heading` line (`##` alone
for a section without one; the words before the first heading are a section without one).
A `[spoiler]` line covers the section, heading, words and picture, in the app, in share
cards and in "What changes" (which still lists the section as "(changed)" when only covered
words changed, so the fix can be sent). A `[picture:…]` line is its picture, with the same
rules as a step's. A blank line starts a new paragraph. Marks count only at the very start
of a line, so words that happen to look like one are kept as words.

## Builders

- **Set up** on a Guides Block (in the Workshop's "In the app" tab) opens the same field
  setup as Characters and Items, on the Workbench, with a sample guide ("Beat the bridge
  fort") as the preview, a spoiler step included. Adding a field shows an example with
  guide-like names (What you get, Missable, See also). Moderators save setups; anyone else signed in sends one as a Draft for votes (2026-11-21, docs/workshop.md).
- **Writing or fixing a guide** uses the same form as characters and items: fields in the
  guide's order, "In short" with the hint "What would you tell a friend, in two lines?",
  Watch out as one box per row, then "How do you want to write it?" with three choices, Quick
  steps ("numbered steps for a simple task, like changing class"), List ("things to pick from or look up, nothing to tick") and Write-up ("sections and
  paragraphs, for strategies and explainers, like the best classes for Fabio"), and since Build 59 Walkthrough (below). Once picked,
  a "Written as" switch above it changes version, bringing everything along. A write-up is a
  box per section: a heading, the words, and up and down, Spoiler, Picture and remove, with
  "Add a section". The steps are rows. Each step has up and down, a Spoiler
  switch, a Picture button (signed in; photos are redrawn and stripped of location data, as in
  the chat, 5 MB at most), and remove. Enter starts the next step. The live preview beside it
  (a sheet on phones) is the guide exactly as players see it.

## Walkthroughs (Build 59, 2026-12-29)

A long guide, like a whole dungeon: **sections** ("Water Temple") of **numbered steps**, each with its words, a picture and a video. It's a way of writing a
guide, not a Block of its own: same lists, tags, search, Fix, drafts and votes. Its row says "Walkthrough · 6 sections · 60 steps".

**Code:** `src/lib/guides.ts` (the text), `src/lib/text-refs.ts` ("#" links in guides), `src/lib/walk-place.ts` (your place),
`src/components/app/Walkthrough.tsx` (reading), `TextRef.tsx` (links and cards in the words), `WalkthroughRows.tsx` and `RefArea.tsx` in the Workshop (writing) ·
**Tests:** `e2e/walkthroughs.spec.ts`, the unit tests beside each file, `supabase/tests/walkthroughs-check.mjs` · **Speed:** `scripts/perf-walkthrough.mjs` ·
**SQL:** `20270111000000_walkthroughs.sql`.

- **How it's kept**: the `Steps` text, first line `[walkthrough]`, a section per `## Name {k3f9ab}` line, a step per line with `{its id}`, then
  `[picture:…]` and `[video:<YouTube id>@<seconds>]`; `||` covers a step. Numbers start over in each section and are never stored.
- **Ids are for good**: six letters, given once. A link names the id, never the number, so it holds when steps move or are renamed.
- **Links**: `…/guides?e=how-to.the-long-tower&step=k3f9ab`, and the same `step` on a share link. A tap on a step's number or a section's link shares it. A step
  that was taken out opens the walkthrough at the top and says so.
- **"#"**: a section by its name, a step once a number is typed ("#Water Temple 3"), in every chat and in guides. In a guide it's
  `[[Water Temple, step 3|card:<id>~<step>]]` and shows the live card a chat does; it opens over the guide you're reading. In guides: this game only.
- **"You are here"**: the bar under the top bar, section and step. A tap opens the jump list: every section, the current one opened out. Two taps to any section. Where two steps meet on its line it names the later one, and the one before again as soon as that one leaves the line.
- **Your place**: a step counts once you've stayed on it (0.6 s). On this device only, not on your account. Coming back, jumping, or following a link offers
  "Back to step 7", one tap. Reading three steps on past it moves your place there; × does so at once. A look around never does.
- **Pictures** follow the Block's Thumbnail or Full width choice. **Videos** play in the step, from its moment. They're the guide's own videos too (12 in all), so they
  can be reported and taken down like any other, and aren't repeated in "Videos related to this guide".
- **Writing**: "Walkthrough" in "How do you want to write it?". Enter goes on to the next step. Steps, lists and write-ups can be switched into one with their words and
  pictures; switching back drops the videos and the ids. Taps: a new one from the "+": Walkthrough, then type; a video, two taps and a paste.
- **Speed** (60 steps, 10 pictures, 5 videos; Pixel 7 screen, CPU slowed 4x, 10 Mbps, 2026-12-29): from a link 0.86 s (was 1.5), at a linked step 0.93 to 0.99 s (1.02 at
  the slowest), from the list 0.27 s, a jump 55 ms.
- **Opening from a link**: a guide's own address is filled in by the server as it's sent (`connection()` in `[item]/page.tsx`, `OpenFirst` in `entries.ts`), so it's
  there before the scripts are, and a few lines of script put a linked step in place. The page above it still settles then, so the guide is held under the header until it has (`landOn`). The other Blocks' links are as they were.
- **Not built** (Matt, 2026-12-29: only if he adds them): ticking steps off in a section, and blurring what's ahead of your place.

## Starter data

Fortune's Weave's five guides each get an "In short" line written from what their steps
already say (`IN_SHORT` in `src/data/pages/fortunes-weave.ts`). On the live site they arrive
through `20261106000100_guides_in_short.sql`: a new revision on Stable, only for guides still
exactly as they started. No new fight guides from us without a source; those are the
community's to write, or we add them with sources cited. Ocarina of Time's Guides Block stays
empty for now.

## Decisions

- 2026-11-06: Guides is Block 3 (picked by the hub). Why: Characters and Items are idle, and
  "how do I…?" is the question players reach for most when stuck.
- 2026-11-06: a list, then one guide at a time (Matt). The list is searchable; tapping a guide
  opens it on its own in the Block, with "All guides" to go back, arrows for the previous and
  next guide, and the address holding it so links open straight to it. Why: a guide is read
  in glances mid-fight, and one long page of every guide gets lost once there are dozens.
- 2026-11-06: the first version adds "In short" at the top of every guide (Matt). Ticking off
  steps, "You'll need" and kinds wait for later. Kind, When and Difficulty are still there
  as common fields switched off, for builders who want them.
- 2026-11-06: any single step (or field) can be marked a spoiler and stays covered until
  tapped; whole-guide spoilers keep working (Matt). Why: a nudge without the whole solution.
- 2026-11-06: pictures in steps ship in the first version (Matt): an optional picture on any
  step, tap to see it bigger. They need a storage bucket for guide pictures, so a database
  change Matt runs in Supabase before the release.
- 2026-11-06: Guides join the fields system, like Characters and Items, so builders get the
  same Set up and form. "Steps" is a new field kind, offered in Guides Blocks only. Each step
  stays one line of the "Steps" text (a spoiler step is wrapped in `||`, a picture is a
  `[picture:…]` mark at the end), so the four live guides, Drafts and history work unchanged.
  "Watch out" (a list shown above the steps) is on by default: it only shows when written.
- 2026-11-06: the Block keeps its title, "How to" ("How to · Beat Chapter 9" reads fine).
- 2026-11-06: built. A guide opens in place of the list (not in the side panel), since it's
  read like a page. Set up shows for every Block laid out by fields. Characters and Items are
  unchanged (`fields.test.ts` still matches their pinned output).
- 2026-11-06: a guide's own link (/g/fortunes-weave/guides/change-class) opens that guide, and
  a guide Draft in the Workshop previews as the guide. Share cards (Discord previews) list the
  steps but say "A spoiler: open it in the app to read" for a spoiler step, and never show a
  picture mark. Why: a link shouldn't spoil what the guide itself covers.

- 2026-11-08: guides come in two versions (Matt). **Quick steps** (what's live) suits simple
  tasks. **Write-up** is the creative one: a short article of sections, each with an optional
  heading, paragraphs and a picture, for strategies, explainers and "best way" guides. Both
  open with "In short". Why: not every guide is a sequence of steps; "best classes for Fabio"
  is an argument, not a list.
- 2026-11-08: the writer picks the version when starting a guide ("Quick steps" or
  "Write-up", each with a one-line example), and can switch later without losing what's
  written: steps become paragraphs of a write-up, and paragraphs become steps (Matt).
- 2026-11-08: every guide has its own link, always in view on the open guide (on computers
  the share button was hidden until pointed at; fixed). Why: Matt wants guides attached to
  other Blocks later (Esmeralda's recruitment guide on her profile), and a guide's own link
  is what gets pasted or attached.

- 2026-11-16: a design review (intuitive-design) walked the moments on a phone. Fixed (Matt):
  a search in the player's words ("how does Anna join?") found nothing, though the answer was
  on Anna's card and in "Recruit a unit"; the empty search offered only writing a guide, so
  asking now comes first; the open guide started halfway down the screen under two share
  buttons; an empty "See it done · Add a video" sat between "In short" and the steps; list rows
  cut "In short" to about 25 characters. Why: a stuck player wants the answer in a glance, and
  is not there to write. Still open from the review: ticking off steps (in Later), and "In
  short" that just repeats a three-step guide (a wording hint for writers).

- 2026-12-27: steps can be ticked (Matt, from `docs/drafts/pokopia-story-help.md`). Why: a request with nine parts in any order, over several
  evenings, leaves "which part is left?". No step is marked as next, since parts often go in any order.

- 2026-12-27: a name two cards share links by the word after it: "Red tall grass habitat" opens the one in Habitats, "Red tall grass item" the one
  in Items (the Block's or Page's title, singular or plural). Without that word it's the last Page's card, as before. Every text that links names
  works this way (`src/lib/text-names.ts`).

- 2026-12-27: a guide's body can be a list (Matt, after the Mosslax guide said "Tick each one as you do it" over six flavors to choose from).
  Picked per guide by its writer, as a third way beside Quick steps and Write-up; switching keeps every line. A mark in the text, not a new
  field, so no Block needs setting up again.

## Open questions

- None open with Matt right now.

## Later

- **Guides attached to other Blocks** (Matt, 2026-11-08): a guide shows on the entry it's
  about, like Esmeralda's recruitment guide on her profile card. Likely a field kind that
  links to guides in another Block, and a "Guides" part on character and item cards. It
  touches the shared card and fields, so it goes through the hub.
- "You'll need": the characters and items a guide needs, as pieces linking across Blocks.
- Kinds (Beat a fight, How to, Best way, Basics) as symbols and chips.
- Other ways: several players' plans for the same fight, voted on (opinions get up and down
  votes; facts in a guide still get "I can confirm").
- "Guides for this" on a character's or item's card, from the guides that link to it (the
  card is shared, so it goes through the hub).
- Short video clips or a map spot per step.
