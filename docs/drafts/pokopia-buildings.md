# Pokopia · Buildings: the plan (2026-12-27)

**Status:** step 1 (note links and "5:00") is live and checked (d653dde); step 2, the sheets, is written and checked; step 4, the Page, its Block and all three sheets, is published; step 5, the live check at phone size, is done (2026-12-27). The plan is finished.

## The answer in short

58 building kits, in an Items Block called **Building kits**, on a **Page of its own, Buildings**, after Cooking. Sorted by what a player asks first:
how many Pokémon can live there. The Block needs no code. One small fix, useful in every game, makes the 85 items that name a kit link to it.

## The moments

| | "Where do these four live?" (primary) | "Is this kit worth it?" | "How do I get this Pokémon?" |
|---|---|---|---|
| **Trigger** | Picked good housemates, needs a home for them | At the PC, a kit for sale | Zapdos, Moltres or Articuno's card names a kit |
| **State** | Planning, game paused, phone in hand | About to spend | On a hunt |
| **Knows** | How many need a home | The kit's name | The kit's name |
| **Done** | Knows a kit, where to get it, what to gather | Buys it or walks on | Knows what to gather, and who to bring |
| **Time** | 30 seconds | 15 seconds | 20 seconds |

**Taps:** a home for four: Buildings, a kit (2, the section is on top). From a legendary's card: the kit's name (1, once its name is right, see below).

## What a card says

| Field | Kind | Example, Pink cottage kit |
|---|---|---|
| Kind (the sections) | tag | Home for 4 |
| Where to get it | list | Whirlpools |
| Made from | links to Items | Lumber 20, Squishy clay 20, Twine 20, Seashell 20 |
| Who builds it | text | 7 Pokémon: 1 Build, 2 Burn, 4 of any kind |
| Helpers | tag, several, opens the Pokémon who can do it | Build, Burn |
| Ready | tag | Next day |
| Size | text | 8 wide, 8 deep, 8 high |
| What comes with it | links to Items | Bookcase, Plain sofa, Plain chest, Plain table |

**Sections, in this order:** Home for 4 (16) · Home for 2 (6) · Home for 1 (10) · Shops and sights · Power and machines · Pokémon Centers · For a legendary (3).
The colored cottages look like the small ones by name but hold four, so the section matters more than the name.

**Not on the card:** prices (seen for four kits only), color choices, and the wall and roof parts (building blocks, not furniture).

## Why this Block, why its own Page

- **An Items Block** already has everything: sections, search, "Got it" ticks, Made from with amounts, and tags that open the Pokémon who can help, as in Cooking.
  "With what I have" isn't there and isn't needed: 29 materials, and players usually want one kit.
- **Not inside Items**, as another type: a kit would sit among 407 things, and its helpers, size and room would be fields every other item leaves empty.
- **Not on Habitats:** 275 rows above it, and habitats are where Pokémon *appear*; kits are what you *build for them*.
- **Its own Page**, as Matt chose for Cooking. Name "Buildings", color teal, symbol Castle (there's no house among the symbols; the house is Village's own logo).

## The one bit of code

"Comes with: Fashion boutique kit" on an item is drawn as plain words. In a list written "Name: note", names in the **note** should link like names anywhere else
(`CharacterCard.tsx`, the "Name: what it does" rows). Every game gets it. "5:00" showing as "5: 00" comes from the same lines, so both go in one fix, with tests.

No other side for "What comes with it": the item already says "Comes with", so it would say it twice.

## The facts

Read on 2026-12-27: Serebii's page and item page for all 58, and Pokopia Guide's table.

| | |
|---|---|
| Materials on both | 45 kits. 43 agree, 2 don't (below) |
| Serebii only | 12: the Bubbly Basin and Dazzling Decorations kits, and the Tent |
| Poké Ball house | Pokopia Guide lists it without materials |
| Pokopia Companion | Agrees with Serebii on 52, but shares its oddities (Pink hut "Next day"), so it isn't counted as a second opinion |
| How many live there | Serebii has it for 52 kits. Bulbapedia (search summary) says the same for Pink, Yellow, Orange and Gray cottage and Log cabin (4), and for City, Sand and Leaf cottage (2) |

**Settled: a Yellow cottage holds four.** The Games Wiki's "cottages hold two" is about the leaf, sand, stone and city ones.

**They disagree**

| Kit | Serebii | Pokopia Guide | What we'd say |
|---|---|---|---|
| Gray cottage | Stone 5 | Stone 20 | A look in the game. Until then 20, with the other three at 20, and a note |
| Yellow hut | Iron ingot 5, Pokémetal 5 | Iron ore 5, no Pokémetal | Serebii's |
| Leaf cottage | 6 helpers | 4 helpers | 6, like the other three cottages of its size |
| Building time of 8 small kits | 1 hour, or next day for the Poké Ball house | 15 minutes, or next day | Serebii's |
| Which town level sells the leaf and stone den and hut | Den 3, hut 2 | Den 2, hut 3 | Den 2, hut 3: smallest first, as both say for the sand ones |
| Orange, Gray and Yellow hut | Level 5 | Level 4; Orange from Makuhita's request | "Level 4 or 5" |

**No number on Serebii for who lives there:** Aqua cottage, Laboratory, Supermarket, Clock tower, Ocean temple, Basin Pokémon Center. The first is a house by its own description, so
it goes last under Home for 4 only if a second source says so; otherwise "Shops and sights" with the number left out.

**Our own cards to put right:** Moltres says "Altar of the Flame kit"; the kit is "Altar of Flame kit", so the name wouldn't link.
**Materials without a card:** Copper ore, Ice, Lava rock, Seashell fencing, Ocean door. Five new items, sent before the kits.

## For someone who plays to check

- Gray cottage kit: 5 or 20 stone?
- How many can live in the Aqua cottage?

## Later, not now

"A home for these four" as a button on Good housemates. First see if players find the Page.

- The Imperial cottage and Imperial house: how many Pokémon build them, and which kinds?
- The Basin Pokémon Center kit's town level (10, on one site), and the shop level of the Gray hut, Yellow hut and Fountain plaza (4 or 5, 4 or 5, 4 or 8).

## The sheets

| Sheet | Rows | Block |
|---|---|---|
| `pokopia-items-buildings.tsv` | 5 new | Items |
| `pokopia-moltres-fix.tsv` | 1 changed | Pokémon |
| `pokopia-buildings.tsv` | 58 new | Building kits (`building-kits`) |

Through the site's paste code: every column found, no problems. All 316 links to items have a card (with the five new ones), all 116 "Comes with" notes on items
name one of the kits, and what Serebii's kit pages say is inside matches our item cards. Send the items first, so the kits' links find them.

- **Left empty:** who builds the two Imperial kits (not on Serebii), and the size of the five Pokémon Center kits (they remodel one that's there).
- **Where to get it** uses both sites: Serebii gives the City kits for Cloud Island only, Pokopia Guide adds Sparkling Skylands level 2 to 5. Requests (Raticate, Piplup,
  Torchic, Makuhita, "Brighten up the town") are from Pokopia Guide only. The Wasteland Pokémon Center kit is at Withered Wastelands level 10; Serebii's shop line says Bleak Beach, its
  other line Withered Wastelands.
- **Confectionery house and Fashion boutique:** Serebii says only "shop", with the Expansion Pass, not which town.
- **Ocean temple:** Serebii's page names the fencing twice; the second picture is the Ocean door, so it's 2 Ocean doors.
- **Not in the sheet:** the five kits that rebuild a town's first Pokémon Center (level 3, only on Pokopia Guide). They belong to the story.

## Steps, if Matt agrees

1. Build the note links and the "5:00" fix, with tests. **Built** 2026-12-27.
2. Write the sheets: 5 items, the Moltres fix, the 58 kits. Check them with the site's own paste code. Nothing sent. **Written** 2026-12-27, see "The sheets".
3. Push the fix (full tests first), then check it live. **Done** 2026-12-27. Names already on cards link too: "Bulbasaur's request", and "Dream Islands (Clefairy)", which opens the Pokémon, not the doll.
4. Add the Buildings Page and its Block, and send the sheets for review. **Sent** 2026-12-27: 5 items, Moltres, 58 kits. All published 2026-12-27.
5. Check links and rows on the live site at phone size. **Done** 2026-12-27: all 58 kits match the sheet, all 316 links are there, nothing too wide, no errors; sample taps open the right cards. Seen: "Power and machines" (4) and "For a legendary" (3) share one "Other" section, because sections under five items fold together (`SMALL_SECTION`, `src/lib/items.ts`). Fixed and live 2026-12-27 (03728bf): a kind on the builder's list keeps its section.

## Sources

[Serebii's kits](https://www.serebii.net/pokemonpokopia/building.shtml) ·
[Pokopia Guide's kits](https://pokopiaguide.com/habitat/construction-kits) ·
[Pokopia Companion](https://www.pokopiacompanion.com/build/kits) ·
[Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Yellow_cottage_kit) and [The Games Wiki](https://thegameswiki.com/pokopia/wiki/dwellings-and-houses), search summaries only
