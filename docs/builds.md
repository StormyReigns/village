# Build prompts

One build per prompt, written by the manager chat (`docs/manager.md`, "How prompts are written"). Newest first. Builds 1 to
70 were written by an earlier assistant in Matt's own doc and aren't copied here; `docs/build-log.md` records what they did.

Every worker reads `docs/village-intent.md` and CLAUDE.md first, works on its own branch in its own worktree, reports to
the manager, and never merges, pushes to main, or runs SQL on the live database.

---

## Build 72: long lists you can get through, and pictures shown whole

**State:** running (started 2026-12-30). **Bar:** 1. **Backlog:** notes 4 and 7. **Replaces** Build 64 (placeholder hexes).
**Branch:** `build-72-long-lists`, from origin/main. **Picked by Matt** from the options page (`.claude/town/options-2.html`): 1A and 2B+A.

### Why

Matt, on Pokopia's Pokémon list (394 entries; a small picture inside a solid blue hexagon, a name, one line): "This looks
bad. Maybe we need to reconsider how images are displayed in blocks." And: "it feels like just an infinite scroll, surely we
could handle this better? Maybe the convenience to jump to a letter, and/or re-sorting as smaller tiles past a certain
quantity of entries." On the rule that every entry is a hexagon piece: "I'm indifferent about that brand rule, I just like
tying things together when it makes sense to do so."

The player: mid-game, phone in one hand, looking for one entry or browsing for one that fits. Today about 7 entries fit a
phone screen, so 394 is about 52 screens. The comparable to beat is a Pokédex list on a big Pokémon database site on a
phone: picture-led, many per screen, a quick jump.

### What should be true after

1. **An entry with a real picture shows it whole** (option 1A): on a pale tile in its Page's colour, never clipped by the
   hexagon and never fighting a solid colour. An entry without a picture keeps today's solid piece with its symbol or
   initials. The two sit well side by side in one list. This is one shared change, wherever a list or card shows an
   entry's small picture; map pins, share pictures, the front page's gems and the logo keep the hexagon.
2. **A long Block opens as a picture grid** (option 2B): past a set number of entries (start at 60, one setting), four
   across on a phone, each tile the picture and the name. A grid/list switch sits where the view switch is today and
   explains itself without words. Target: at least 16 entries on a 390 by 844 screen at the top of the list (today about 7).
   A Block under the number looks and behaves exactly as today.
3. **Any letter is one slide away** (option 2A's rail): while a long list is in name order, letters run down the right
   edge; sliding or tapping jumps there, with a large marker showing the letter and how many entries it has. In another
   order (say by number) the rail shows that order's steps or steps aside: your call, said in the report.
4. **Nothing is added above the first entry** (CLAUDE.md, "Take away before adding"): the switch replaces what's there.
   The first entry stays within the top third of a phone screen (Build 71's test).
5. **It holds up at 394**: scrolling stays smooth and pictures load as they come into view.

### How it should feel

Like flicking through a well-kept collection: picture-led, quick, calm. A little showy is fine in the grid; the list stays plain.

### Where things are

- The Characters Block and its Profiles / List views: `src/components/app/Characters.tsx`, `CharacterCard.tsx`
  (`opensAsList` switches to List past 12 entries). A builder's default view per Block (Build 53) is in Set up:
  `docs/workshop.md`, `src/lib/fields.ts`. Decide how Grid joins those views and that setting; don't strand a Block whose
  builder chose Profiles.
- The small picture or piece for an entry: `src/components/Piece.tsx`, `EntryIcon` and its callers; pictures in a field:
  `src/components/app/Pictures.tsx` (`EntryPicture`). Items' small tiles and rows: `src/components/app/Items.tsx`.
- The pinned rows and their offsets after Build 71: `src/components/app/PageView.tsx`, `useOffsets.ts`; a found entry must
  not land under them. View switches reset per visit (`useViewSetting`, CLAUDE.md "View settings"); anything sideways is a
  `ScrollRow`; tooltips only through `Tip`; one z-index scale.
- Skins: Pixel and Fantasy restyle pieces and tiles (`globals.css` from about line 1133, `src/app/skins/fantasy.css`).
- The database on this PC has no Pokopia. Don't add content to it. Build a `/lab` page with a made-up Block of 394
  entries (some with pictures, some without; reuse a few local picture files) to develop, test and measure against.

### Decisions

- **Open: which Blocks get the grid.** Default: every Block whose entries are shown as a list of pieces with names
  (Characters first; Items' own tiles stay as they are unless the shared picture change touches them). Say what you chose.
- **Open: tile size on computers.** Default: as many columns as fit at the phone tile's size, capped so names stay readable.
- The brand rule changes with this build: write the new wording (an entry with a picture shows it whole on its Page's
  tint; the solid piece is for entries without one) into CLAUDE.md, "The piece".

### Leave alone

Chat and forums, the header, the front page, the bottom bar. Build 71's rows except where the switch sits. No SQL expected;
if you think you need some, stop and tell the manager.

### Proof

- **Measure before and after**, same method, at 390 by 844: entries on the first screen and screens to reach the end, on the
  lab Block and on the longest real local Block. Scroll smoothness on the lab Block with the CPU slowed 4 times (dropped
  frames, worst frame), list against grid, three runs each, medians.
- **Tests:** a Block over the number opens as a grid and the switch goes to List and back; one under it is unchanged;
  the rail jumps to a letter and shows its count; an entry with a picture is whole (its natural ratio kept) and one
  without is the solid piece; the first entry is still in the top third; a searched entry lands clear of the pinned rows.
- **Screenshots**, before and after, phone and one computer width: the lab Block (top and mid-list, grid and list), a
  short real Block (unchanged), in Clean; the grid also in Pixel and Fantasy.
- Run only your own specs, one worker. **Never the full suite**: the manager schedules it.
- **Stop rule:** under 10% gain from another change, or 3 failed tries at one thing: stop and report what's left.

### Finish

Update `docs/blocks/characters.md`, `docs/app-design.md` and the brand rule. Add a build-log entry. One commit on your
branch: "Long lists: a picture grid, a letter rail, pictures shown whole". Report to the manager in under 25 lines: the
measurements, the Open choices you made, what changed in the shared picture piece and where it shows, tests and build
results, anything skipped and why, what needs a real phone, the branch and commit, and absolute screenshot paths.

---

## Build 71: the top of a game page gets out of the way

**State:** done, live 2026-12-30 (first Items entry 320 px to 210). **Bar:** 1. **Backlog:** notes 2 and 3. **Branch:** `build-71-page-top`, cut from
`claude/lane-a-63b-5e4f97` (Build 63b, which changes the same files and merges first).

### Why

Matt, 2026-12-30, about a game page on his phone: "the top quarter just feels bloated and distracting instead of pulling the
user to the tool." And: the Block tabs ("Weapons and magic", "Items") "are both critical and overlooked. I've accidentally
searched within one Block, not realizing it was in another below it." He is happy with the header and the breadcrumb row.

A player opens Items mid-game to look one thing up. Today, on a 390 by 844 phone, seven rows sit above the first item and it
starts about 320 px down. The same thing is named twice, twice over: the Block's name is in a chip and again in the Block's
header right under it; the first type ("Sword 24") is in a chip and again in the section header right under that.
Build 63 set the target "the first entry starts in the top third (281 px)" and met it on Units, World and Last chances,
but Items was never measured or tested.

### What should be true after

1. **On a phone, the first entry starts within 281 px of the top on every kind of Page**, in the Clean, Pixel and Fantasy
   skins: Items first (today about 320), and it must not get worse anywhere else. Aim for 240 on Items; report what you reach.
2. **Nothing at the top is said twice.** On a Page with several Blocks, the pinned Block row and the Block's own header
   don't both name the Block. At the top of an Items Block, the first type isn't named in a chip and again right under it.
3. **The Block row reads as "these are the Blocks on this Page", not as filters.** It should look like the heading of what's
   below, with the Block in view clearly the current one. It still scrolls the Page: tabs that hide the other Blocks
   were ruled out (docs/app-design.md, "Sticky chips, not tabs"), and that stays.
4. **Every tool that's there today is still one tap away**: Add ("+"), the "…" menu (Download, Share, Chat with its count),
   the hold menu on a Block, the route filter, the spoiler switch, each section's sort and filter, the stat column heads.
5. **Take away before adding** (CLAUDE.md). This build removes rows. It adds no new control, label or setting.

### How it should feel

Calm, and pulled straight to the tool. The answer is the first thing on the screen; the controls are there when reached for.
A player who has never seen the Page understands in one look that it holds two lists.

### Where things are (checked against the code, 2026-12-30)

Rows on a phone, top down, with today's heights on /g/fortunes-weave/items:

| Row | Drawn by | Height |
|---|---|---|
| Ink bar and path (leave alone) | `TopBar`, `PageLine` in `src/components/Logo.tsx`, `PageLine.tsx` | 80 |
| Page search | `PageSearch` (`src/components/app/PageSearch.tsx`), placed in `PageView.tsx` | 40 + 6 |
| Block chips, route, spoilers | `BlockChips` in `src/components/app/PageView.tsx` (pinned at `--header-h`; `CHIPS_H`, `--chips-h`) | 40 + 2 |
| Block header | `BlockView` in `src/components/app/Blocks.tsx`, `BlockHead.tsx` (`[data-block-head]`) | 32 + 12 padding |
| Type chips (Items only) | `src/components/app/Items.tsx` (`[data-chips]`, `CHIPS_H` 3.25rem, pinned at `--items-top`) | 52 + 8 |
| Section header and stat heads (Items only) | `Section` in `Items.tsx` (pinned at `--items-top` + 3.25rem) | about 44 |

Things that will bite:
- `[data-block-head]` holds the hidden Download, Chat and Share buttons that `BlockMore` clicks, the hold-menu host, and the
  h2 behind `aria-labelledby`. If the header row goes on phones, those need a home. The Block's name must stay a real
  heading for screen readers.
- Sticky offsets are spread out and must agree: `--header-h`, `--chips-h`, `CHIPS_H` (two different ones), `useOffsets`
  (measures `.top-bar` and the first `[data-block-chips]`, but doesn't watch the chips row for changes), the section
  header's hardcoded 3.25rem, and two fallbacks in `Items.tsx` (`jump()` assumes 52 when `[data-chips]` is missing;
  `useCurrentSection` assumes 0). Put the numbers in one place while you're there.
- `[data-entry]` scroll-margin counts only the header and Block chips, so an item found by search on Items can land under
  the pinned type row. Fix it if your change touches it; otherwise say so in the report.
- Pixel and Fantasy restyle `.app-block`, `.surface`, `.page-field`, `.top-bar` and `.path-strip` (Pixel in `globals.css`
  from about line 1133, Fantasy in `src/app/skins/fantasy.css`). Neither names the chip rows, so check both by eye.
- Tests that pin this area and must still pass, or be updated for an honest reason you report: `e2e/page-search.spec.ts`
  (the 281 check, pinned chips, one-Block Pages, the "…" menu), `e2e/items.spec.ts` (`[data-chips]` jumps, one visible "Sort
  and filter" per current section, stat heads), `e2e/jumps.spec.ts`, `e2e/header.spec.ts`, `e2e/tags.spec.ts`,
  `e2e/ways-in.spec.ts`, and the helpers `pageSearch` and `blockTool` in `e2e/helpers.ts`.

### Decisions

- **Search stays a visible box.** (The manager suggested folding it to an icon; not taken: it's the tool that stops people
  missing the other Block.)
- **Computers keep today's layout** unless a change falls out for free. This build is about phones (under `sm`).
- **Open: where the Block's tools go when its header row is gone on phones.** Default: in the pinned Block row, acting on
  the Block in view. If that can't be made clear, say what you chose and why.
- **Open: how the first type stops being named twice.** Default: your call, as long as each section's sort and filter and
  the stat heads stay where the eye expects them. Show it in the screenshots.

### Leave alone

The ink bar and the path row. The bottom bar and Home button. Search's behaviour and scope. Chat, forums, the Workshop.
The database: no SQL is expected; if you think you need some, stop and tell the manager.

### Proof

- **Measure first, with the same method before and after:** at 390 by 844, the y of the first entry on Fortune's Weave's
  Items, Units, World and Last chances, Pokopia's Pokémon Page, and one Page each with a Checklist, a Guides and a Classes
  Block, in Clean; Items and Units also in Pixel and Fantasy. Put the table in your report.
- **Tests:** extend the 281 check in `e2e/page-search.spec.ts` to Items and to each Block type measured above. A test that
  each Block's name and the first type appear once in the visible top of the Page. All the specs listed above pass.
- **Screenshots**, before and after, same Pages, phone width: Clean, Pixel and Fantasy for Items; Clean for the rest.
  One of Items at computer width to show it didn't move.
- **Speed:** `node scripts/perf-items-scroll.mjs` no more than 10% worse than before. Loud: only after 4pm.
- While working, run only the specs for what you changed, on your own port. **Do not run the full browser suite**: the
  manager schedules it (one at a time across all chats).
- **Stop rule:** stop when another change would gain under 10% of the remaining gap, or after 3 failed tries at one thing,
  and report what's left.

### Finish

Update the specs that describe this (`docs/app-design.md`, "A lighter top" and its measurements; `docs/blocks/items.md`,
whose per-section search text is already out of date; the "Block header" rule in CLAUDE.md). Add a build-log entry in the
format CLAUDE.md gives. Commit once on your branch: "Page top: nothing said twice, first entry in the top third". Then
report to the manager in under 25 lines: the measurement table, what you removed, the two Open choices you made, test
results, anything you skipped or changed from this prompt and why, and what needs a look on a real phone.
