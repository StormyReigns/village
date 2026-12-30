# Build prompts

One build per prompt, written by the manager chat (`docs/manager.md`, "How prompts are written"). Newest first. Builds 1 to
70 were written by an earlier assistant in Matt's own doc and aren't copied here; `docs/build-log.md` records what they did.

Every worker reads `docs/village-intent.md` and CLAUDE.md first, works on its own branch in its own worktree, reports to
the manager, and never merges, pushes to main, or runs SQL on the live database.

---

## Build 71: the top of a game page gets out of the way

**State:** running (started 2026-12-30). **Bar:** 1. **Backlog:** notes 2 and 3. **Branch:** `build-71-page-top`, cut from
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
