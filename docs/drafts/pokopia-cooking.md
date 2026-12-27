# Pokopia · Cooking: the plan (2026-12-27)

Steps 1 to 4 are done (2026-12-27): the Cooking Page, 35 dishes and 17 new items are live, linked both ways. Not tried on a real phone. Matt's order: Story help, who lives
together, then this.

## The moment

Again no player threads to quote, only guides, so these come from what the guides are written about. Matt's play should correct them.

| | "This rock won't break" (first) | "What does Pikachu like to eat?" | "I have a pile of beans" | "What do I give Mosslax today?" |
|---|---|---|---|---|
| **Trigger** | A move is too weak to go on | A Pokémon wants its flavor, or its comfort is low | A full bag, or standing at the stove | Once a day, after Bleak Beach |
| **Knows** | The move | The Pokémon | One ingredient | What they want more of |
| **Done looks like** | One dish, and what goes in it | A dish of that flavor | What it can become | A flavor, and a dish that has it |
| **Time** | 30 seconds | 30 seconds | A minute | 20 seconds |

So the dish isn't where most people start. They start from a move, a Pokémon or an ingredient, and each of those should lead to the dish.

## What the game does

| Fact | Who says so |
|---|---|
| Cooking starts in Rocky Ridges, once you free Chef Dente | Serebii, Nintendo Life, TheGamer, PokopiaDex |
| Each tool makes one kind of dish, and each kind strengthens one move: cutting board, salad, Leafage; pot, soup, Water Gun; oven, bread, Cut; pan, hamburger steak, Rock Smash | Five sites |
| Blender, smoothie, Surf: needs the Expansion Pass and Bubbly Basin | Nintendo Life; the others list smoothies without saying so |
| Some dishes need a helper's specialty: Chop, Crush, Generate, Recycle, Water, Burn, Trendsetting, Explode | Serebii, Nintendo Life |
| "Any" slots take any ingredient | Five sites |
| A Pokémon's favorite flavor raises its comfort faster | Serebii, Nintendo Life, PokopiaDex |
| Cooking with Chef Dente along makes double | Serebii, and one guide seen in search results |
| Mosslax gives one boost a day by flavor, until 5:00: none, comfort; sweet, relics; spicy, more Pokémon in habitats; dry, legendary feathers; bitter, rare items; sour, shop discounts | Serebii, Vandal, Nintendo Life |
| Some dishes give Mosslax's strongest boost | Serebii only |
| How much of a move a dish gives back (PP) | Serebii only |

## The dishes

35: 7 salads, 7 soups, 8 breads, 7 hamburger steaks, 6 smoothies. Serebii and Nintendo Life list the same 35. The Party Curry is a 36th, made once for the
story; the guide "Get the mood to 100" already covers it.

The six guides disagreed on, settled 2026-12-27. Serebii quotes each dish's words in the game, which name the flavor for most of them:

| Dish | Settled as |
|---|---|
| Recycled Bread | A bread, any kind. Six sites; only Nintendo Life has a carrot, and its readers call that a mistake |
| Potato Hamburger Steak | No helper. Only Nintendo Life asks for Generate |
| Bitter Hamburger Steak | With the Lum Berry. Only Nintendo Life leaves it out |
| Vibrant Hamburger Steak | Any salad, a potato, one of anything. Serebii, Nintendo Life, Fextralife and Vandal agree on the potato and salad |
| Sweet Decorated Toast | Sweet: Serebii and Nintendo Life. PokopiaDex says none |
| Watermelon Smoothie | **Not settled**, so its flavor is blank. Sweet: Serebii, PokopiaDex, GamerTW. None: Nintendo Life, Vandal, AllThings.How, Pokopia Companion. The game's words don't say. Matt could look |

Two guides (pokopia.center and Pokopia Hub) list dishes and effects nobody else has. Not used.

## Where it goes

**A Page of its own, Cooking**, with one Items Block, Dishes. Items has 385 entries, and 35 dishes would be buried there. On its own Page a dish is
one tap from the bottom bar, and the kinds (Salads, Soups...) are the sections.

Each dish:

| Field | Example (Bread Bowl) |
|---|---|
| Kind (the sections) | Bread |
| Makes stronger (tag, a filter) | Cut |
| Flavor (tag, a filter) | Spicy |
| Made from (links to Items) | Wheat ×1, any ×1 |
| Uses a dish (links to Dishes) | Simple Soup |
| Needs help from (tag) | Burn |
| Where to cook it | Bread oven |

**What it connects to**, with what we already have:
- A Pokémon's Favorite flavor, tapped, opens the dishes with that flavor; a dish's flavor opens the Pokémon who like it ("Tapping one also shows").
- An ingredient's card says what it's cooked into (the other side of "Made from").
- Six dishes use another dish, so "Uses a dish" links inside the Block.
- The guide "Who teaches which move" already names the four foods; its words can link to the dishes.

- The helper a dish needs, tapped, opens the Pokémon with that specialty. All eight are specialties we have (Trendsetting: one Pokémon).

**17 items are missing from Items** and go in first, so the links have somewhere to go (`pokopia-ingredients.tsv`): Bean, Wheat, Tomato, Potato, Fresh carrot,
Seaweed, Cave mushrooms, Fresh Water, Honey, Sea grapes, Watermelon and its slice, Soda Pop, Chili sauce, Moomoo Milk Coffee, the Cooking pot and the
Frying pan. How you get 14 of them has a second source. Which towns they grow in is Serebii's alone, and so is all of Honey and the two pans.
Vandal has the Frying pan's recipe coming after Chef Dente's requests; the sheet has Serebii's daily shop special.

**The dishes** (`pokopia-dishes.tsv`, 35). A machine check against Serebii: ingredients and helpers all match, and 34 of 35 flavors. The site's paste
code reads every row of both sheets, and all 107 links have a target. Dishes with no flavor say "No flavor", so they can be found for Mosslax. What each
move does better, and which three steaks help most, is Serebii's alone.

**Mosslax** is one short guide in Story help ("What to give Mosslax"), not a field on 35 dishes: the boost follows the flavor, which every dish has.

## Does it need building?

No (tried 2026-12-27 on the made-up game): "Made from" can point at another Items Block, and an ingredient's card shows both "Used to make" and
"Cooked into". One small fix came of it, for every game: links from another Block now say "× 2", not "2".

**Not now:** "what can I cook with what I have" (ticking a whole bag), a Cooked tick, PP numbers (one source).

**Taps:** a rock that won't break: Cooking, Rock Smash, a steak (3). From a Pokémon's card: its flavor, a dish (2).

**Seen once it was live, still open:**
- ~~Every row in a kind says the same line.~~ Fixed 2026-12-27: said once per kind, and rows show flavor and helper.
- ~~A dish's tags don't say what they are.~~ Fixed 2026-12-27: "Say its name too" on "Needs help from".
- Right after publishing, some database answers timed out for about two minutes (everything refreshes at once, and the live check ran on top).
  Run the live check a few minutes after publishing, not during.

## Steps

1. Try the two links on the made-up test game. Nothing live. **Done.**
2. Prepare two sheets, the missing ingredients and the 35 dishes, and settle the six questions. **Done**, but for one flavor.
3. Add the Page and Block, send the ingredients, then the dishes. Matt publishes, or says I may.
4. Turn on the flavor links both ways, and check them on a phone.
5. The Mosslax guide. **Drafted** 2026-12-27 (`pokopia-guide-mosslax.md`), not sent.

## For Matt to decide

1. ~~A Page of its own, or a second Block under Items?~~ **Its own Page** (Matt, 2026-12-27).
2. **Is the first moment right?** Do you cook to get past something, or for the Pokémon? It decides which filter comes first.
3. **Mosslax as a guide** (recommended), or left out?

## Sources

[Serebii, cooking](https://www.serebii.net/pokemonpokopia/cooking.shtml) and [Mosslax](https://www.serebii.net/pokemonpokopia/mosslaxboosts.shtml) ·
[Nintendo Life, recipes](https://www.nintendolife.com/guides/pokemon-pokopia-cooking-guide-all-food-recipes-flavours-and-effects) and
[Mosslax](https://nintendolife.com/guides/pokemon-pokopia-all-mosslax-food-buffs-what-does-eat-do) ·
[TheGamer](https://www.thegamer.com/pokemon-pokopia-all-recipes-skill-upgrades-unlock-cooking-guide/) · [GamerTW](https://pokopia.gamertw.com/recipe) ·
[Fextralife](https://pokopia.wiki.fextralife.com/Cooking) · [PokopiaDex](https://pokopiadex.com/guides/cooking-food-flavors-guide-for-pokemon-pokopia) ·
[Vandal, Mosslax](https://vandal.elespanol.com/en/pokemon-pokopia/pokemon-pokopia-mosslax-offerings-and-their-special-effects.html)
