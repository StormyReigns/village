# Pokopia · Who lives together: the plan (2026-12-27)

Part 1 is live and switched on for Pokopia (2026-12-27). Part 2 is built and tested, not pushed or switched on. Matt's order: Story help, then this, then Cooking.

## The moment

I found no player threads to quote, only tools and guides, so the moments come from what those are for. Matt's play should correct them.

| | "Who can move in with Pikachu?" (first) | "What do I put in this house?" | "Sort my whole town" |
|---|---|---|---|
| **Trigger** | A new Pokémon has no home, or a house has a free spot | Residents are in, comfort is low | Many homes, a free evening |
| **Knows** | One Pokémon's name | Who lives there | Who they've recruited |
| **Done looks like** | Two or three names, and why | A short list of items that please most of them | A full list of houses |
| **Time** | Under 30 seconds | A minute | Ten minutes or more |

## What the game does

| Fact | Who says so |
|---|---|
| A home you build holds 4 at most | Vandal, PokéBase |
| Kits hold fewer: Hut 1, Cottage 2, House 4. Sources disagree on the colored huts | PokéBase, one wiki |
| A house needs 3 pieces of furniture before anyone moves in | Vandal, one wiki |
| Comfort rises faster in a house | Vandal, and our own guide's sources |
| One item in a house pleases everyone in it who likes that kind | PokéTools and a second guide (seen in search results only). Nobody says they tested it |
| Opposite ideal habitats (Bright and Dark, Warm and Cool, Humid and Dry) in one house lower comfort | PokoMatch says they conflict, Pokodex says comfort drops. How much: nobody says |
| Two of the same item count twice? | Nobody says |

Looked again 2026-12-27 (eight guides and tools; none says it tested or datamined). The app claims none of these: it lists only the same ideal
habitat, and says which items count as a favorite of each, not how much comfort they add. Duplicates need a look in the game: put a favorite item
in a house, note the comfort, add the same one again.

## What other tools do, and where ours fits

At least five fan tools pair Pokémon by shared favorites. They score with percentages and tiers they don't explain, and they stand apart from the facts: you leave
the Pokémon's page to use them, then go somewhere else for the items. Ours can start on the card the player already has open, say why in plain words, and lead
straight to items that count, since those links are already live. A whole-town solver isn't worth copying first: it's the rarest moment and the best served.

## Does our data hold up?

394 Pokémon, all with an ideal habitat. Counting favorites shared with someone of the same ideal habitat:

| Best housemate shares | Pokémon |
|---|---|
| 5 of 5 | 87 |
| 4 | 161 |
| 3 | 120 |
| 2 | 26 |

Half have at least 4 housemates sharing 3 or more. The 26 at 2 still get an honest answer ("shares 2"). Pikachu: Raichu (4), then Elekid, Flaaffy, Pawmi, Pawmo
and Plusle (3 each). Families come out on top a lot, which is right but not news, so the list shows more than one.

## The build

**Part 1: "Good housemates" on a card.** Three or four names on each Pokémon's card, each with what they share ("Raichu · Electronics, Rides and 2 more"), then
"See all". Worked out from the fields, so builders fill in nothing. 0 taps once the card is open.

**Part 2: "What suits this house".** From that list, tick up to 4 housemates. The app shows the favorites they share, the most shared first, and each opens the
items that count. About 5 taps from the card.

**Not now:** the whole-town sort, moving in and out, percentages.

**For every game.** It's a setting on a Block, "Goes well with", and not a Pokopia feature. A builder picks:
- what has to match (here Ideal habitat; may be empty),
- what to count (here Favorites; any field that holds several tags),
- what to call it ("Good housemates") and how many go together (4).

Elsewhere: villagers who like the same gifts, party members with the same strengths, gear with the same effects. No new Page or Block. It needs a Set up change;
whether it needs SQL is checked at the start of step 1.

## Steps

1. The setting and Part 1, with tests. No push. **Done** 2026-12-27, no SQL needed. The group size (4) waits for Part 2.
2. Turn it on for Pokopia after Matt has seen it. **Done** 2026-12-27.
3. Settle the three open facts. **Done** 2026-12-27, but for duplicates, which only the game can answer.
4. Part 2. **Built** 2026-12-27, not pushed. Then set "Players can tick" to 4 on Favorites.

## For Matt to decide

Agreed 2026-12-27: on the card first, same ideal habitat only, Recruited ones first.

1. **On the card first** (recommended), or a house planner of its own?
2. **Same ideal habitat only** (recommended, until the rule is known), or show the others too, marked?
3. Should Pokémon the player has ticked "Recruited" come first? Recommended: someone they don't have can't move in.

## Sources

[PokoMatch on habitats](https://pokomatch.com/pokopia-habitat-roommates) · [Pokodex on comfort](https://www.pokodexapp.com/guides/comfort-level-guide) ·
[Vandal on houses](https://vandal.elespanol.com/en/pokemon-pokopia/pokemon-pokopia-how-to-build-houses-and-buildings-and-invite-pokemon-to-move-in.html) ·
[PokéBase on capacity](https://pokemondb.net/pokebase/438600/which-houses-can-hold-how-many-pokemon-in-pokopia) ·
[PokéTools' roommates](https://www.poketools.com/pokopia-roommate-calculator) and [houses](https://www.poketools.com/pokopia-housing-calculator) ·
[Pokopia Companion](https://www.pokopiacompanion.com/homes/roommates) · [Housing solver](https://github.com/mdlincoln/pokopia-housing-solver) ·
[The Games Wiki](https://thegameswiki.com/pokopia/wiki/dwellings-and-houses) (seen in search results only)
