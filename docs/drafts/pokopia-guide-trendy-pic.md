# Pokopia · A trendy pic that scores 100: the plan (2026-12-28)

**Status:** step 1, both sheets, is written and checked, and both are published and checked live at phone size (2026-12-28). Step 3, the Trend tag: The tap that shows every item with a tag is live. The Trend field is live and both sheets are published and checked live at phone size (2026-12-28). Step 4, the Accessories plan, is written: `pokopia-accessories.md`.

## The answer in short

One new guide in Story help, **"Take a trendy pic that scores 100"**, as a list without ticks (it's used again with every new trend). No code.
The game never says what a pic is worth or why. The guide does, in one sum:

| Part | Points |
|---|---|
| Three matching accessories on each of the three models | 60 |
| A matching expression, frame and sticker, 5 each | 15 |
| Six different items that show stars **and** a heart | 27 or more |
| **Together** | **102 or more** |

## The moments

| | "It won't reach 100" (primary) | "What do I put on it?" | "How do people get 100,000?" |
|---|---|---|---|
| **Trigger** | Showed Galcremie the pic, the score is too low, the story is stuck | A new trend on Friday | The challenge on the PC, for the Tiara |
| **State** | Annoyed, guessing | Relaxed, decorating | Collecting |
| **Knows** | The trend is Cute, and the score. Not what counts | The trend's name | The number |
| **Done** | Knows the one or two things to add | Knows what to look for while placing | Knows it's more of the same, and how much |
| **Time** | 30 seconds | 30 seconds | A minute |

**Taps:** from "Galcremie won't continue", where the story asks for the pic: one, if its step names this guide. From the app's home: Guides, then the guide (2, and a scroll).

## What the guide says

The words are in `pokopia-guide-trendy-pic.tsv`: In short, three Watch outs, a list of ten and What's next. The change to "Galcremie won't continue" is in `pokopia-guide-galcremie-fix.tsv`.

Different from the first draft:
- **No write-up.** A guide has a list or a write-up, never both, so going for 100,000 is the list's last line.
- **Berry basket instead of Mug.** Names under four letters don't link. All three models like it too, and its recipe is in the Withered Wastelands shop.
- **"Camera icon", not "camera sign"**, which would link to the Sign item.

**The photo step in "Galcremie won't continue"** becomes "Take a trendy pic that scores 100, with all three on a Snapshot Stage." and links to the guide. A tick goes by a step's words, so players who had
ticked that one step have to tick it again. The other eleven keep theirs.

## How sure is this?

**The points: well settled.** Serebii has the formula. Yahoo's writer measured the same thing step by step without it, and the two fit: three of their scores
(302, 1,380 and 4,100) come out exactly right if you allow for the parts of a point the game doesn't show.

**They disagree, or only one says so**

| | |
|---|---|
| "The jump only starts with six different items" | Yahoo only. The formula explains the same numbers without it, so it stays out |
| A second and third accessory | Serebii and Yahoo agree on 20 for three. In between it's 17 for two |
| What you get at 60 and 100 | GameWith and Pokodex: one accessory each, at random. Yahoo: three of the same. The guide only says "accessories" |
| At 100,000 | Three medals, three Ditto eye masks, or others: random. The Tiara comes from the PC, and all agree on that |
| The PC's challenge says 10,000 | Yahoo only: 10,600 to 34,100 didn't count, 106,000 did. GameWith and Pokodex say 100,000 |
| What lies on the Dream Island | Pokodex only |
| Snapshot stage B's recipe | From Galcremie (Yahoo) or the shop (Nintendo Life, Pokodex). Either stage will do, so the guide leaves it out |

**Worked out by us:** the "liked by all three" line. It's Serebii's Cute list against the favorites and "Counts as" on our own cards. The heart in the game settles it, and nobody has
confirmed those six.

**What we have cards for:** all six items and all three Pokémon, and they link. No accessory has a card, nor does the Snapshot stage: plain words for now.

## What else would help

**A "Trend" tag on Items.** "What counts as Cute?" is where Nintendo Life's writer got stuck, and the guide can only name six. Serebii lists every item for each trend.

**Checked 2026-12-28:** 338 of our 412 live items fit at least one trend: Beautiful 161, Cool 141, Tough 127, Cute 124, Clever 115. The trend pages and 36 items' own pages (every ninth) agree on all 36.
Of the 74 without one, 59 are food, materials and blocks, which count for nothing anyway. The other 15 are on none of the five lists: Beach chair, Big swim ring, Counter, Dry tall grass,
Offering dish, Paper party cups, Party Popper, Plain bed, Plain chest, Plain sofa, Plain table, Professor's treasure trove, Seabed tall grass, Swim ring, Walkway.
Trends are for an item as it comes; paint and patterns can change them.

**The sheets:** `pokopia-items-trends-1.tsv` (167, Accessory display to Luxury table) and `-2.tsv` (171, Magazine rack to Yellow tall grass), because a batch holds 200. Read in by the site's own code,
they change Trend and nothing else. The field has to be there first (Set up: a tag, "Trend", several, its name shown, five choices), or the sheets change nothing.

**It needed a bit of code (live 2026-12-28).** Before it, in Items, a tag that holds several can't be tapped or filtered by: tapping one only works where it shows another Block ("Counts as" shows Pokémon), and Sort & filter
knows symbols, where to get it and who can use it. So with the sheets alone, a card would say "Trend: Cute" and lead nowhere. Searching Items for "Cute" gets close, but also brings what counts as "Cute stuff".
The fix, for every game's Items: tapping such a tag shows every item with it, across the sections, with a chip that says so and clears it.

## Considered, and not suggested

| Idea | Why not |
|---|---|
| Steps with ticks | It's redone with each trend, and old ticks would be in the way |
| Five guides, one per trend | The same guide five times. The tag does it better |
| A score calculator | A tool for one moment in one game. The game shows stars and hearts as you place things |
| Lists of Pokémon by trait (has wings, loves singing) | The stage's sign already suggests who fits |
| "Did you do this week's trend?" as a weekly tick | One row |

## Steps, if Matt agrees

1. Write the guide as a sheet, with one change to "Galcremie won't continue" so its photo step names it. Check that the name links. Nothing sent.
2. Send both for review. Matt publishes, then a check at phone size.
3. The Trend tag on Items: the check and the sheets (done 2026-12-28), then the tap that shows every item with a tag, then the field, then send.
4. Accessories: plan, with their trends from the start.

## Sources

[Serebii, trends](https://www.serebii.net/pokemonpokopia/trends.shtml), its page for each trend, and [accessories](https://www.serebii.net/pokemonpokopia/accessories.shtml) ·
[Yahoo Tech](https://tech.yahoo.com/gaming/articles/pokemon-pokopia-trendy-pics-scores-131932663.html) ·
[GameWith (Japanese)](https://gamewith.jp/pocoapokemon/594850) ·
[Nintendo Life](https://www.nintendolife.com/guides/pokemon-pokopia-dazzling-decorations-walkthrough-spread-the-joy-of-fashion) ·
Pokodex: [scores](https://www.pokodexapp.com/guides/trendy-pic-high-score), [accessories](https://www.pokodexapp.com/guides/dazzling-accessories-how-to-get).
Two more sites (Gamingdeputy, Critical Hits) repeat Yahoo's numbers, so they aren't counted.
