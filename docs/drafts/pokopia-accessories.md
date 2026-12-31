# Pokopia · Accessories: the plan (2026-12-28)

**Status:** all three steps are done (2026-12-28): the Block `accessories` is live on the Items Page with its 66, the guide change is published, and both were checked live at phone size. What the check found is at the end.

## The answer in short

66 accessories, in an Items Block called **Accessories**, as the **second Block on the Items Page**, with its sections by **where it's worn**. No code.
Tapping Cute on any of them leaves the cute ones, sorted by head, face, neck, back and ribbon: pick from different sections and a model is dressed.

## The moments

| | "What do I put on my three models?" (primary) | "Where do I get that one?" | "Do I trade for this?" |
|---|---|---|---|
| **Trigger** | A new trend on Friday, or the story's first pic | Saw it in someone's photo, or on a list | At Galcremie's shop, a few on show today |
| **State** | Planning, game paused | Wants that exact one | About to spend |
| **Knows** | The trend's name | What it looks like, maybe the name | The name |
| **Done** | Three that fit, for each model | Knows the place, or that it's down to luck | Knows if it fits, if they have it, and if it can be had for free |
| **Time** | A minute | 20 seconds | 15 seconds |

**Taps:** cute ones, from the app's home: Items, Accessories, Cute on any card or in Sort & filter (3 or 4). One by name: search (1, and typing).

## What a card says

| Field | Kind | Example, Top hat |
|---|---|---|
| Worn on (the sections) | tag | Head |
| Trend | tag, several, same five as Items | Beautiful, Clever, Cool |
| Where to get it | list | Galcremie's shop: about 200 in trade · Lying around: Dream Islands (Butterfree), at random |
| Paint | tag | Can be painted |

**Sections, in this order:** Head (34) · Face (9) · Neck or chest (12) · Back (7) · Head or tail (4, the ribbons).
The sections go on the tag's own list, so the last one keeps its place though it has only four.

| How many fit | Beautiful | Clever | Cool | Cute | Tough |
|---|---|---|---|---|---|
| Head | 22 | 13 | 12 | 24 | 15 |
| Face | 2 | 5 | 5 | 3 | 5 |
| Neck or chest | 9 | 8 | 6 | 8 | 3 |
| Back | 2 | 2 | 5 | 6 | 7 |
| Ribbon | 4 | 0 | 0 | 4 | 0 |
| **All** | **39** | **28** | **28** | **45** | **30** |

Every trend has at least one for the head, face, neck and back, so three that fit is always possible.

**Not on the card:** the 3D printer's cost and the game's description (the same sentence on every one). That a copy can be printed goes in the Block's words once, if anywhere.

## Why this Block, and why here

- **An Items Block** has it all: sections, search, "Got it" ticks, and the tag tap that went live today.
- **Not a new type inside Items:** all 66 would be one long section, and "one for the head, one for the face" is the whole question. "Worn on" would also sit empty on 412 items.
- **On the Items Page, not its own:** only owners of the Expansion Pass can use it, and the bottom bar already has six Pages. With two Blocks the Page shows both names at the top,
  so it's one tap away. Fortune's Weave does the same with Items and Weapons and magic.
- **The catch:** it sits below 412 items, so nobody finds it by scrolling. The names at the top and the link from the trendy pic guide have to do that job. If it feels buried at phone size, its own Page is the fallback.

## The facts

Read on 2026-12-28: Serebii's list and its page for each of the 66, a Japanese guide (Kōryaku Daihyakka, 55 rows, updated 2026-12-14), and Pokodex's guide.

**"No source says where each one comes from" was wrong.** Serebii's page for each accessory does, and the Japanese guide lists it too.

| | |
|---|---|
| Trends | Serebii's page for each one agrees with its five trend lists, 66 of 66. That's one source twice, not two |
| Galcremie's shop | 58 of the 66 on Serebii |
| Prices | On all 27 with a price in the Japanese guide, it's a fixed step up from Serebii's value: 50 is 100, 100 is 200, 300 is 500. Pokodex says the same |
| Butterfree's Dream Island | 28 on Serebii |
| Large lost stylish relics | 29 on Serebii, to be appraised by Professor Tangrowth |
| Rewards | Story: Flower crown, Chef's special hat, Professor's headpiece, Dolloped-Up hairpiece, and Mossflower from Mosslax. PC challenges: Tiara, Helmet with headlamp, Striped ribbon |
| Painting | 28 can be painted. Paint can add a trend and never takes one away, so the tags always hold |

**They disagree, or only one says so**

| | Serebii | The Japanese guide | What we'd say |
|---|---|---|---|
| Blue flower crown, Checkered Bonnet, Dotted bow tie, Head towel, Sunglasses | Shop and Dream Island | Shop only | Both. The Japanese guide lists what it has seen so far |
| Familiar backpack, Healing wings, Poke Ball bib, Professor's headpiece, Sylveon ribbon, Team Rocket hat, Mossflower | Also from relics | No relics | Both, for the same reason |
| Decorative vacation glasses | Nothing | Shop and Dream Island | The Japanese guide's |
| Helmet with headlamp | Nothing | A PC challenge and the Dream Island | The Japanese guide's; Pokodex has the challenge too |
| Squirtle bag | Relics and shop | Dream Island | Serebii's, plus the PC challenge Pokodex names |
| Crown | Relics | Not listed | Relics. Pokodex adds the shop (about 1,000) and a PC challenge |
| Golden crown | A high score | Not listed | Both: Pokodex says relics |
| Black wings, ID card with lanyard | No challenge | No challenge | Pokodex says a PC challenge. Left out |

**Nine have one source for where:** Medal, Golden tiara, both Familiar hats, both Ditto pieces, Wobbuffet eye mask, Substitute-doll bag, Scientist glasses.
Three-strand hat and Crescent headpiece are probably on the Japanese list under names I couldn't match for certain. Each card's Source line names only who says so.

**Not known:** which colors add which trend, piece by piece, and whether a name tag and a necktie can be worn together (one is "chest", the other "neck").

## The sheets

- **`pokopia-accessories.tsv`**: 66 rows, columns Name, Worn on, Trend, Where to get it, Paint, Source. Read in with the site's own code: 66 new, no problems, every value as written.
- **`pokopia-guide-trendy-pic-fix.tsv`**: the trendy pic guide's list, one line reworded so Flower crown, Ribbon and Bow tie link, and one new line that sends players to the Block. The rest is as it's live.
  It goes live **after** the accessories, or it points at a Block that isn't there.

Different from the plan:
- **"Head or tail"** instead of "Ribbon" as the last section, the game's own words for where they go.
- **Paint: "Can be painted"** instead of "Can be painted: Yes", so the tag makes sense on its own.
- **Checkered bonnet** and **Poké Ball bib**, where Serebii writes "Checkered Bonnet" and "Poke Ball bib", to match our other names.
- **Prices** say "about". Where only Serebii has the accessory, the price is worked out from its value, with the step that held 27 times of 27. The two worth most, "about 1,000", rest on Pokodex's price for the Crown.
- **Medal, Golden crown, Golden tiara**: "a high-scoring trendy pic", as Serebii doesn't say how high.

## Two things to watch

- **Names that are ordinary words.** Ribbon, Crown and Medal become links wherever they appear. Today that's few places: the two Galcremie guides, and Ribbon cake, which has a card of its own.
  Checked before sending. No accessory shares its name with one of the 412 items.
- **The guide says "flower crowns, ribbons and bow ties".** Once the cards are live, one small change can make it name them so they link, and send players to this Block.

## Considered, and not suggested

| Idea | Why not |
|---|---|
| Its own Page | A seventh in the bar, for expansion owners only. The fallback if it's hard to find |
| Trend as the sections | Most fit two or more trends, and a section shows each entry once |
| A checklist | "Got it" ticks are already on every item |
| An outfit planner, three models by five places | A tool for one moment in one game. The game shows stars as you dress them |

## Steps, if Matt agrees

1. Write the 66 as a sheet, each checked, plus the change to the trendy pic guide. Nothing sent.
2. Add the Block to the Items Page with its four fields, and send the sheets for review.
3. Matt publishes. Then a check at phone size: is it easy to find, does Cute give 45, do the links work.

## Sources

[Serebii, accessories](https://www.serebii.net/pokemonpokopia/accessories.shtml), its page for each one, and [trends](https://www.serebii.net/pokemonpokopia/trends.shtml) ·
[Kōryaku Daihyakka (Japanese)](https://gamepedia.jp/pocoapokemon/archives/8410), also on Yahoo! Japan, counted once ·
[Pokodex](https://www.pokodexapp.com/guides/dazzling-accessories-how-to-get).

## Phone check, live (2026-12-28)

Works: "Accessories 66" at the top of the Page; five sections (34, 9, 12, 7, 4); Cute gives 45 of 66 in all five and leaves Items alone;
the guide's Flower crown, Ribbon, Bow tie, Butterfree doll and Tiara links; "Galcremie won't continue" now links Flower Crown, School handbag
and Professor's Headpiece too. Nothing runs off the side.

Not right then (all four fixed for every game, live and checked at phone size 2026-12-28, e6fac7d; `docs/blocks/items.md`):
1. A link straight to a Block (`/items#accessories`) opens at the top of the Page (2 of 2 tries).
2. The first tap on "Accessories 66" misses the Block's title (28px down once, 222px past the top once); the second tap lands right. Likely cause: Items'
   rows off screen have a guessed height (`content-visibility`, Items.tsx) until they're drawn.
3. A card opened from a guide has plain tags, but the guide says to tap the trend "on any card".
4. Row symbols are guessed from the name (`src/lib/item-kinds.ts`): "bow" makes both bow ties a sword, three masks a key, five bags and wallets a
   spanner, the headlamp helmet a shield; the other 55 get the plain pouch. One symbol per "Worn on" in the Block's setup would replace them all.

**Symbols, set live 2026-12-28** (Set up, "Worn on", Edit list, "Pick a symbol"): Head a crown, Face glasses, Neck or chest a shirt, Back a backpack,
Head or tail the bow. All 66 rows show theirs.
