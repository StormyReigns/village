# Pokopia · Items: the suggestion (2026-12-26)

**Status:** Matt said yes to the two links first (2026-12-26); they're built, tested and pushed the same day. The Items Page is added, all 377 items (`pokopia-items.tsv`) are published, and the links are on (2026-12-27). Eight more, named in the story guides, are published too (`pokopia-items-story.tsv`). The fix that shows all 377 is "Past 1,000 entries", below. **Block:** Items (`docs/blocks/items.md`), on a new Page, Items.

About 375 items: everything a habitat asks for, and what those things are made from. Not the whole game's list of about 1,900.

## Why this one

A Pokémon's card says which habitat to build, and the habitat says "Lantern, Wooden crate ×2". Then the app stops. "Where do I get that?" is
the next question for all 275 habitats, and the player has to leave to answer it. Items answers a second one too: a card says Pikachu's
favorites, but not one thing that counts as any of them.

I found no player threads to quote (searches return guide sites only), so this comes from what guides are written about (lumber, recipes, favorites,
comfort) and from where our own app stops. Matt's play should correct it.

## The moments

| | "Where do I get this part?" (primary) | "What would this Pokémon like?" | "Should I keep this?" |
|---|---|---|---|
| **Trigger** | A habitat asks for something they haven't got | Raising comfort, or furnishing a home | Bag is full |
| **Knows** | The part's exact name | The Pokémon, and its favorites | The item's exact name |
| **Done** | Knows the place, the shop or the recipe | Has two or three things to make or place | Knows which habitats or recipes want it |
| **Time** | 15 seconds | Under a minute | 10 seconds |

Taps: habitat to part, 1. A Pokémon's favorite to the items that count, 1. An item from its name, search then 1.

## Fields

| Field | Kind | From |
|---|---|---|
| Type | tag, the sections (Furniture, Outdoor, Materials...) | Serebii |
| Where to get it | list (town, shop and its level, relics) | Serebii |
| Made from | links to other items, with amounts | Serebii; shows "Used to make" on the material |
| Counts as | tag, several: the 43 favorites | Serebii |
| Used in | worked out from the habitats | nobody types it |

## What the Blocks couldn't do (built 2026-12-26)

Both work for any game, with no database change (`docs/blocks/entry-links.md`).

1. **Parts with a how-many didn't link.** A Checklist's list could already point at another Block (this plan first said it couldn't), but
   "Lantern ×2" wasn't read as a Lantern, two of them. Now it is. *Ocarina:* a heart piece could link the item it needs.
2. **The same tag in two Blocks didn't connect.** Tapping "Spooky stuff" on a Pokémon showed other Pokémon with it, never the items.
   Now one setting on the tag, "Tapping one also shows", opens them under the tags. *Fortune's Weave:* a unit's weapon type could show the weapons of that type.

## The data (counted 2026-12-26, first pass)

- 382 different parts in our habitats: 336 are items by exact name, 335 of them with a source. The other 46 are mostly "any" parts ("Table (any)")
  or terrain ("Water") and stay plain words.
- Their recipes add 39 materials: 375 in all, 232 of them craftable. Pokémetal is in 84 of those recipes, Lumber 66, Iron ingot 44.
- 325 of the 375 count as at least one favorite, and all 43 favorites have at least one. Thin ones: Nice breezes 1, Healing 2, Sharp stuff 2.
- Serebii marks its favorites pages as work in progress, so they need a second source. Recipes and places need one too.
- No item descriptions: those sentences are the game's.

## The sheet, checked (2026-12-26)

`pokopia-items.tsv`: 377 items (two more than the first count, which missed names spelled with other capitals). 234 have a recipe, 327 count as
at least one favorite, all 43 favorites have some. The site's paste code reads every row; all 442 recipe links and 539 habitat parts find their item.

- **Recipes** (Game8, RankedBoost, OP.GG, PokeTools): 223 of the 234 match Game8. One of the other 11 is only spelling. In the other ten
  the sheet has what most sites say; Stepping stones is 1 Stone (Game8, RankedBoost), not Serebii's 3. School handbag has no recipe from Serebii, so it's left empty.
- **Where a recipe comes from** (Game8): 54 of 58 shop levels and 81 of 87 "daily special" recipes match. Straw table, Shower, Cannon and Plain bed follow
  Game8 and RankedBoost over Serebii. Recipes lying in a town use Game8's spot, in our words.
- **Favorites**: 1,372 pairs on Serebii. RankedBoost has 1,348 of them, so close that one may be copied from the other. GamerTW's shorter list is the better test:
  758 of its 773 pairs are on Serebii too. 17 pairs with one site behind them are left out; five Serebii lacks but two others have are in.
  250 pairs rest on Serebii and RankedBoost alone, mostly plants and rocks.
- **One source only**: the towns where something already stands or grows. OP.GG and Dittobase have the same lines in the same words, so they don't count as a check.
- **OP.GG and Serebii share wording and a typo** ("Stones"), so OP.GG is never counted as a second opinion on recipes.
- **To check in the game**: Stepping stones' cost; "Withered Wastelands" (Serebii, and our live entries) or "Withered Wasteland" (Game8, RankedBoost).

## Past 1,000 entries (2026-12-27)

These items took Pokopia to 1,046 entries. The app asked the database for them in one request, which brings 1,000 at most, so 46 items
were published but didn't show (Pizza, Soda float, Wooden crate...). Nothing was lost. `getApp` now reads page by page (`allPages`,
`src/lib/review-load.ts`), and so do the Workshop's vote counts. A test in `src/lib/rules.test.ts` keeps both that way.

## The links, checked (2026-12-27)

On a phone screen, on a copy of the site with the fix, against the sheets: all 377 items show; 539 habitat parts, 442 recipe parts and all 43
favorites open what they should, 0 wrong. Scrolling is as smooth as before the links (0 long tasks). Part names that aren't items ("any" parts,
terrain) stay plain words.

## Considered, and why not first

Matt's order for what's next (2026-12-27): **story help**, then **who lives together**, then **cooking**. Each gets a plan first; story help's is `pokopia-story-help.md`.

- **Story help** (Guides or Timeline): the most written-about part, so it's already well served elsewhere, and all of it would be our own writing.
  A good next one after Items.
- **Who can live together** (a planner on shared favorites): useful and nobody's guide does it simply, but it's a new Block, and it's better once
  Items can say what to furnish with.
- **Cooking**: 36 meals. Small enough to be a later section of Items.
- **All 1,900 items**: most are walls, blocks and accessories no habitat asks for. Players can add what they miss.

## Steps, if Matt agrees

1. Build the two additions, with tests. No push until he says. **Done.**
2. Prepare the 375 as a sheet and compare it with a second source; report the differences. **Done** (below).
3. Add the Page and Block, and send the items: two batches (200 and 177). **Done**: published 2026-12-27 for Matt; the live text matches the sheet exactly.
4. Turn on the links from habitats and favorites, last, and check both ways on a phone. **Done** 2026-12-27.

## For Matt to decide

1. 375 to start (recommended), or every item?
2. The favorites link in the first version (recommended), or parts only?
