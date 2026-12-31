# My play: hold an entry to mark it

Build 73 (2026-12-30), slice 1. One gesture for "this is mine" on anything in the app: hold it, and say so.

## What a player does

- **Hold an entry** on its card, its list row, its tile or its picture. A small menu opens by the finger with what it can be marked as today:
  - **I have it**: any entry that had a tick before (an item, a unit or creature that can be recruited). The same saved ticks as "Got it" and "Recruited"
    (`got:` and `recruited:` in the player's marks), so nothing anyone ticked is lost.
  - **In my party**: a unit on a Planner's roster. A switch. It joins the picked route's party; with All picked, the menu asks whose run.
- With both, the menu stays open, so two things take one visit. With one, choosing it closes the menu. Letting go without choosing does nothing.
- **A computer** right-clicks. **A keyboard** has the menu key or Shift F10 on a row, and the card's picture is a button (a tap on it opens the menu too).
- **On a card it's the one menu**: My play's rows on top, then Discussion, Fix, Share and Report a concern (`Talk.tsx`).
- A Checklist's rows keep their box and have no hold. On the Party Page the party is changed in the Planner, so "In my party" isn't offered there.

Taps: from a list, a hold and 1 (3 before: open, find the pill, tap). From a card, a hold and 1, or 2 taps (1 before, after scrolling down to it).

## What it looks like

- **The cut gem** marks what can be held: a bevel inside the icon's edge, lit from the top left, in shades of its own color (`src/lib/gem-cut.ts`, drawn from
  `hexagon()`; pictures as CSS variables, so 394 are one picture drawn 394 times). A picture's square tile has the same bevel and a still glint across
  its corner (`.tile-cut` in globals.css; the quiet one of three, Matt, 2026-12-31). Fantasy cuts deeper; Pixel cuts to its grid. An entry with nothing to mark is flat.
- **Pressed**, the light turns round and the icon gives a little. **Marked**, it catches more light and wears a small gem: green with a tick (you have it), slate with a
  clipboard (in your party, or planned for someone). Beside the name in a list, on the corner of a picture or a card's icon.
- **The Planner** wears it too: its symbol when you're on its Page, beside "Your party", and pale on its empty places (they were the split outline).
- **The card says it in one quiet line** under the name: "You have it", "In your party", "With Anna" (planned for her; both open the plan), with **Undo** for 7 seconds after a change.
  The pills ("Mark as got", "Mark as recruited", "In your party", "Planned for") are gone.
- **The hint**: on a phone, 2.5 seconds without a touch and the first icon in view presses itself in while the menu peeks. Twice ever, never after a hold (`useHint`).

## How it works

- `src/lib/my-play.ts`: the rules, tested. `src/components/app/MyPlay.tsx`: the provider around a Page, one listener for all its entries, the menu, the marks, Undo.
  `useHold` (`src/components/chat/useHold.ts`) is the same hold as a chat message's, with `within` (one listener for many) and `pressMs`.
- A row that can be held carries `holdMark(marks)` beside `entryMark`, and its icon `cut={cutOf(marks)}`. Outside a `MyPlayProvider` (Workshop previews) nothing can be marked and nothing says so.
- **The party** (`party-store.ts`): only the one unit changes in the saved plan; everyone else's build is left as stored. Taking someone out and Undo brings
  back their place, classes and gear. Signed in, the account's newer copy is asked for when the menu opens and changed first; if it can't be saved the mark goes back. A plan with builds
  the account hasn't got yet is sent by the Party Page when it next opens.
- **Quick under the finger**: Chrome holds timers back for about 100 ms after a finger lands, so the press counts frames (30 ms). Turning off word picking restyles
  the whole page, so it waits till 250 ms.

## Measured (390 by 844, a built copy)

| | CPU slowed 4 times | Full speed |
|---|---|---|
| Finger down to the icon giving: Items, 394 list, 394 grid | 64, 67, 80 ms | 56, 57, 58 ms |
| Finger down to the menu | 630, 543, 636 ms | 479, 474, 474 ms |

Scrolling the 394 (slowed 4 times), dropped frames, new against old on the same evening: grid 24 of 171 and 26 of 156, against 25 of 235 and 23 of 170;
List 22% of frames against 19 to 21%.

## Later (slice 2)

"212 of 394" on a Block's header; other marks (caught, read, wanted); Fortune's Weave's own words in the Planner's rules.
