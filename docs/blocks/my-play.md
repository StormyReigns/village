# My play: hold an entry to mark it

Build 73 (2026-12-30), slice 1; Build 78a (2026-12-31): "Use with…". One gesture for "this is mine" on anything in the app: hold it, and say so.

## What a player does

- **Hold an entry** on its card, its list row, its tile or its picture. A small menu opens by the finger with what it can be marked as today:
  - **I have it**: any entry that had a tick before (an item, a unit or creature that can be recruited). The same saved ticks as "Got it" and "Recruited"
    (`got:` and `recruited:` in the player's marks), so nothing anyone ticked is lost.
  - **In my party**: a unit on a Planner's roster. A switch. It joins the picked route's party; with All picked, the menu asks whose run.
  - **Use with…**: an entry of a Block a Planner picks from (its units, its classes, what its gear comes from). It opens a picker of the Planner's other Blocks:
    what it's with now on top, then the likely ones (the party, what you have), searchable. A tap puts the two together, another takes them apart. From either side it's one saved thing.
- With "I have it" and "In my party" both there, the menu stays open, so two things take one visit. Otherwise choosing one closes it. Letting go without choosing does nothing.
- **A computer** right-clicks. **A keyboard** has the menu key or Shift F10 on a row, and the card's picture is a button (a tap on it opens the menu too).
- **On a card it's the one menu**: My play's rows on top, then Discussion, Fix, Share and Report a concern (`Talk.tsx`).
- A Checklist's rows keep their box and have no hold. On the Party Page every unit, class and item on a card can be held too (Build 78b).
- **A small piece on a recipe** (Build 83, docs/blocks/checklist.md, "Recipes"), on its tile or its card, can be held where it stands. Its menu has the same rows as that entry's own hold:
  "I have it" at once, the rest as the entry arrives. A green check says you have it; what it's put with shows on its own card (`PieceHold`, `pieceHold` in `MyPlay.tsx`).

Taps: putting two together, or taking them apart, is a hold and 2 ("Use with…", then the entry; searching adds typing).
"I have it" from a list, a hold and 1 (3 before: open, find the pill, tap). From a card, a hold and 1, or 2 taps (1 before, after scrolling down to it).

## What it looks like

- **The cut gem** marks what can be held: a bevel inside the icon's edge, lit from the top left, in shades of its own color (`src/lib/gem-cut.ts`, drawn from
  `hexagon()`; pictures as CSS variables, so 394 are one picture drawn 394 times). A picture's square tile has the same bevel and a still glint across
  its corner (`.tile-cut` in globals.css; the quiet one of three, Matt, 2026-12-31). Fantasy cuts deeper; Pixel cuts to its grid. An entry with nothing to mark is flat.
- **Pressed**, the light turns round and the icon gives a little. **Marked**, it catches more light and wears a small gem: green with a tick (you have it), slate with a
  clipboard (in your party, with something, or planned for someone). Beside the name in a list, on the corner of a picture or a card's icon.
- **The Planner** wears it too: its symbol when you're on its Page, beside "Your party", and pale on its empty places (they were the split outline).
- **The card says it in one quiet line** under the name: "You have it", "In your party", "With Anna" (put with her, or planned for her: then it opens her card on the Planner), with **Undo** for 7 seconds after a change.
  The pills ("Mark as got", "Mark as recruited", "In your party", "Planned for") are gone.
- **The hint**: on a phone, the icon presses itself in and says why: "Hold to say you have it" ("Hold to add to your party", "Hold to use it with another" where that's all there is; `holdWords`).
  Words in place of the picture of a menu it showed before (Build 85). Never after a hold, or a tap on a card's picture (`useHint`). Nothing stays on screen.
  - **On a card** (Matt's pick 1B, 2027-01-01): once the card has been still for 1.5 seconds with its picture in view, beside the picture. Only on one that isn't marked yet. On two cards at most, in a
    count of its own, so a list can't use it up.
  - **In a list**: after 2.5 seconds, on the first icon in view, at the end of its row (under a tile's icon). Twice ever. It waits while a card is open.

## Where it's kept

- **On the device** always; signed in, in the account too. `my_play` answers with a player's marks and links together, in place of the marks' own request, so a Page asks no more than before.
- **What's taken away stays away** (`src/lib/synced.ts`): the device keeps a list of what the account hasn't been told. Signed in, the account's list wins, with those on top.
- **Two accounts, one device** (`src/lib/shelf.ts`, `whose.ts`): marks, links and parties are kept on shelves, one per account (the key ends in `@` and the account) and one for what's made
  signed out (the plain key). Each account's shelf has its list and what it hasn't been told. So:
  - Signing in moves the signed-out shelf, in every game, onto that account's own, once. Nobody gets or sends another's; what one couldn't send waits for them.
  - Signing out shows the signed-out shelf, so nothing of theirs is on screen. Their shelf stays in the browser's storage, for what isn't sent yet and to show at once next time.
  - A party made signed out fills a run the account has none in. Where it has one, the account's stays, and the other is there again when signed out.
  - A sign-in that can't be renewed for want of a signal still counts, so a phone with no signal shows its player's things.
  - **The limit**: a device from before this has no record of whose things it holds. The first to sign in gets all of it added to theirs, once, so what was mixed before stays mixed, and a tick
    taken away elsewhere can come back that once.
- **A link** (`player_links`, written only by `save_links`) is two entries and a run: the picked route's, or every run with All picked. The database checks that both are in the game and that
  one Planner on a Page uses both Blocks; one that isn't so is left out without stopping the rest.
- **Gear stays gear**: an item used with someone in the picked run's party, with room in a slot that takes it, is saved in the plan as it always was. Anything else is a link. Screens show
  both, once each, and taking apart works wherever it was kept (`put-together.ts`): a link made for every run goes from every run, whichever route is picked. The Planner gives a link a place on the member's card while
  one is free, and lists the rest under "Also with" (`docs/blocks/planner.md`, "Cards"). A class in someone's plan counts as with them everywhere, like their gear.
- **Caps**: 500 links and 5,000 marks a game; 300 link saves (200 links each) and 1,200 mark saves an hour. A refusal is said on the card; no signal is not, and it's sent later.
  Marks and links don't wait for each other, and what's taken away goes first, so a full account can always be made room in. A mark over 200 characters stays on the device only.
- **Gaps**: a shared party shows only what has a place on a member's card, not "Also with" or pairs. A device that has never opened a party made elsewhere keeps an item for its members as a
  link; the Planner shows it as their gear all the same.

## How it works

- `src/lib/my-play.ts`: the rules, tested. `src/components/app/MyPlay.tsx`: the provider around a Page, one listener for all its entries, the menu, the marks, Undo.
  `useHold` (`src/components/chat/useHold.ts`) is the same hold as a chat message's, with `within` (one listener for many) and `pressMs`.
- `src/lib/together.ts`: the links' rules. `play-store.ts`: marks and links, on the device and in the account. `UseWith.tsx`: the picker (`PickSheet.tsx` is its look, the Planner's empty places use it too), its code fetched as a menu opens; it reads the list
  the Home button's search loads (`/api/find`), asked for the first time it's opened.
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

Build 78, `scripts/perf-my-play.mjs` (Pixel 7 screen, 2026-12-31, the middle of 7 runs; main's in brackets, the same evening):

| | CPU slowed 4 times | Full speed |
|---|---|---|
| Finger down to the menu, an item | 541 ms (518) | 478 ms (479) |
| "Use with…" to the first names | 512 ms | 347 ms |
| A name to its tick | 175 ms | 31 ms |
| The Party Page with four members, from its address | 2106 ms (2106) | 348 ms (339) |

The 394 with 40 links is still to be measured.

## On an iPhone (2027-01-01)

Holding an entry brings up My play and nothing of the phone's own: no picture menu, no magnifier, no picked words, no link preview. One rule in
`globals.css`, for whatever carries a hold: `data-holds` (rows, tiles, linked pieces), `data-hold-too` (a card's picture) and every piece on a card with a
menu (`data-own-menu`). It's always on, because an iPhone has decided what a touch is before a hold is known to be one, and a piece's `<img>` is never what's
under the finger. Words on a card can still be picked.

On a card that can be marked, a hold on a control (the tier letter, a stat, Fix, Share, an arrow, a link, a picture in a field) is a hold on the card, and its own
action or tip stays away: a control there acts on a tap only. Before, those were left out of the card's hold, so holding the tier letter opened the tier list.
Left alone: what's typed in or played, and a linked entry that has a hold of its own. `OWN_MARKED` in `Talk.tsx`. A mouse on a link keeps the browser's menu.
Checks: `e2e/hold-quiet.spec.ts`, `rules.test.ts`. Only a real iPhone shows its menus.

## Later

"212 of 394" on a Block's header; other marks (caught, read, wanted); Fortune's Weave's own words in the Planner's rules.
