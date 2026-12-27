# Pokopia · Habitats: the plan (2026-12-26)

**Status:** approved and built 2026-12-26 (groups by the game's numbers, "Built" as the tick). All 275 habitats are live (`pokopia-habitats.tsv`), and the links from the Pokémon cards, "to meet" and "Brings someone new" are on. The 8 name corrections (`pokopia-habitat-names.tsv`) are live too. Checked afterwards on the live site: every habitat lists the right Pokémon (275 habitats, 394 Pokémon, 524 links), none is empty. **Block:** Checklist (`docs/blocks/checklist.md`), shown as its board.

A new Page, Habitats, with all 275 habitats: what to build, who it brings, and which ones still bring someone you haven't met.
Checklist needs three additions to do it. Each is a setting any game can use; none is about Pokémon, and none needs a database change.

## The moments

From how the game works and what fan trackers offer. I found no player threads to quote, so Matt's own play should correct this.

| | "How do I get this one?" (primary) | "What should I build next?" | "What am I missing?" |
|---|---|---|---|
| **Trigger** | Wants one Pokémon, for its job or to finish a set | In town with time to spare | A gap in the game's own Habitat Dex |
| **Knows** | The Pokémon's name | Who they've met | The habitat's number, or a part they own |
| **Done** | Knows the parts to place, goes and builds | Has a habitat that brings someone new | Finds that number and builds it |
| **Time** | 15 seconds | Under a minute | 30 seconds |

## What a player sees

**From a Pokémon's card** (1 tap): each habitat under "Where they appear" becomes a link. Tapping "Tree-shaded flower bed" opens its parts.
245 Pokémon have only one habitat, so this is usually the whole answer.

**The Habitats Page** on a phone:

```
 38 of 275 built · 1 of 8 groups done
 [ Brings someone new ]

 No. 1 to 49        ●●●●○○○  12 left
 No. 50 to 97       ○○○○○○○  48 left
   ┌───────────────────────────────────┐
   │ [ ] 51  Tree-shaded yellow tall…  │
   │     Yellow tall grass ×4, Large   │
   │     tree           1 of 2 to meet │
   └───────────────────────────────────┘
```

**One habitat, opened:** what to place, then "Who comes": each Pokémon as a piece that opens its card, with "Rare · night · any weather".
Ones you've recruited are marked.

**Search** finds a habitat by name, number or part ("lantern", "51").

Taps: Pokémon to parts, 1. Something new to build, 2 (the filter, then a group). A number from the game, search then 1.

## The three additions to Checklist

1. **Show what links here.** An opened entry lists the entries elsewhere that name it. Character, item and class cards do this already; a
   Checklist's entries don't. *Ocarina:* a heart piece could show the guide that explains it.
2. **Count who's left.** A row says "1 of 2 to meet", and one filter keeps only entries that bring something you don't have. It reads ticks
   players already make: Recruited, Got it, or a Checklist's own. The Builder picks which link to count and the words ("to meet",
   "to find"). With nothing ticked yet it says "Brings 2", not "2 of 2 to meet". The filter follows the site's rule: a chip names it and clears it.
   *Fortune's Weave:* a chapter's checklist could count the recruits you haven't got.
3. **Its own word for a tick.** The board says "found" everywhere, and a habitat is built. Set up gets one box: found, built, done. "Found" stays
   the default, so nothing changes for Ocarina.

## Fields

| Field | Kind | On the row |
|---|---|---|
| No. | number | yes |
| Group | tag, groups the board | the group's heading |
| What to place | list, "Tall Grass ×4" | yes |
| Who comes | worked out from the Pokémon cards | the count |
| Good to know | long text, off until someone has something to say | no |

Who comes is never typed here, so it can't disagree with the Pokémon cards.

## Grouping 275

The game numbers habitats in story order: each new town's grass starts a new run (yellow at 50, red at 98, pink at 137). So groups follow the
game's numbers, and a gap in the game's list is easy to find here.

| Group | Habitats |
|---|---|
| No. 1 to 49 | 49 |
| No. 50 to 97 | 48 |
| No. 98 to 136 | 39 |
| No. 137 to 183 | 47 |
| No. 184 to 209 (fishing, stages, shrines, fossils, café food) | 26 |
| Bubbly Basin | 36 |
| Dazzling | 17 |
| Event | 13 |

**Not by town:** 89 of the 209 main habitats work in every town (OP.GG), so "any town" would be one long list. **Not by kind** (grass, food,
furniture): the lines would be ours, and players would have to guess them.

## Left out, and why

- **"With what I have".** I suggested this before looking at the parts, and it doesn't fit yet. There are 412 different parts and 276 are used
  by one habitat only, so a player would tick hundreds first. Search by part covers "I have a lantern". It can come with an Items Block.
- **Pictures**, and the game's descriptions: the facts are listed, its sentences aren't copied.

## The data

`pokopia-habitats.tsv`: 275 rows, Name, No., Group, What to place, Source. Read by the site's own paste code: 275 new, no problems. All 275 link to at
least one Pokémon, and all 524 "Where they appear" lines find their habitat.

- **Parts** come from Serebii, compared with Game8 for all 275, OP.GG for the main 209, and Vandal where it lists them. 239 agree outright. The other
  36 each had one guide out of step with the rest, or two guides split and settled by more (below).
- **The 13 differences**: Serebii was the odd one out in each. It leaves out the high-up location (6, 12, 140), water (10, 113, 187), Plated food
  (33), Naptime bed (47), a second table (91), Science experiment (170), Pop art table (183) and Ribbon cake (209), and asks for 10 lights where
  the others say 1 (7).
- **The other 66** (the plan said 67; the last, Cozy log handicrafts, is a main one and agrees): Basin tall grass takes Seabed tall grass ×4 (Serebii's page is
  broken) and Marine mossy rest spot takes Sea moss ×4. Tree-shaded stylish flower bed takes a berry tree, and Hydrated stylish flowers Water ×2:
  three guides against two for each.
- **"(any)"** is from Game8 and OP.GG: "Seat (any)" where Serebii only says "Seat". A pedestal can be an exhibition stand too.
- **Names**: "Maritime teatime" (Game8, Vandal, Nintendo Life), not Serebii's "Marine teatime". "Tree-shaded tall grass" loses its double space.
  8 Pokémon cards use the old spellings: `pokopia-habitat-names.tsv` corrects them, and goes in before the links are turned on (step 6).

Check in the game: the water and tree for the two Dazzling flower beds; whether No. 7 needs one light or ten; "Maritime" or "Marine"; and whether
each Accessory display needs an accessory on it (only Nintendo Life says so).

## Found while preparing: pasted entries come out shuffled

A published batch isn't kept in the sheet's order: the Pokemon Block starts Jellicent, Bastiodon, Serperior. A Checklist lists a group in the stored order,
so "No. 1 to 49" would be jumbled. Fixed for any game 2026-12-26: a grouped Checklist with a number on its rows lists each group by that number (no SQL,
pushed the same day).

## Steps

1. **Build the three additions**, with tests, and check Ocarina's board looks the same as before.
2. **Prepare the 275 habitats** as a sheet, with the 13 differences settled and the 67 checked where a second source exists.
3. **Commit and push**, once Matt says so, then check the live site.
4. **Add the Habitats Page and Block** in Pokopia and set it up.
5. **Send the habitats for review**: two batches (200 and 75). Matt publishes.
6. **Turn on the links** from the Pokémon cards, and check both directions on a phone.
   Send `pokopia-habitat-names.tsv` first. "To meet" and "Brings someone new" are set here too: Set up offers them only once the cards link.

Step 6 comes last so no Pokémon card ever links to a habitat that isn't there.

## Done when

- From any Pokémon's card, its habitat's parts are one tap away.
- A habitat's "Who comes" matches the Pokémon cards for all 275.
- "Brings someone new" is right after ticking and unticking a Pokémon.
- The Pokemon and Habitats Pages scroll smoothly on the phone speed check: 394 and 275 linked entries is the most Village has held.

## For Matt to decide

1. **Groups by the game's numbers** (recommended), or by town with one group of 89?
2. **What the tick means:** "Built" (recommended), or "In my Habitat Dex"? They differ if you take a habitat down again.

## Checked on the live site (2026-12-26, signed-out phone)

All 275 rows are in number order and count the right Pokémon. Links open both ways, and ticking or unticking a Pokémon moves the count. Slowed 4x, flicking down
Habitats with groups open dropped 0 of 566 frames, and Pokemon 18 of 572 (worst gap 51 ms); no long tasks or layout shift.

Fixed 2026-12-26: an opened habitat said "227 of 275" and its arrows went in the stored order; now they follow the list (Bench with
greenery is No. 22, "22 of 275").
Fixed 2026-12-26: reloading, or sharing the address, while one card was open on top of another closed the top one.
In every game; the address tidy-up in PageView.tsx now keeps "peek". Test in e2e/links-here.spec.ts.
The part "Tall grass" links to the habitat of the same name.
