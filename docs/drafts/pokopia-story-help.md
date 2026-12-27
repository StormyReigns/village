# Pokopia · Story help: the plan (2026-12-27)

**Status:** steps you can tick are live, and the 13 main-game guides are written as a sheet (2026-12-27): `pokopia-guides.tsv`, or `pokopia-guides.md` to read. The Guides Page and its Story help Block are added, and the 13 guides and the eight missing items (`pokopia-items-story.tsv`) are published (2026-12-27). **Block:** Guides (`docs/blocks/guides.md`), on a new
Page, Guides. **Size:** 15 short guides, and one addition to the Block (steps you can tick) that every game gets.

## The answer in short

Players don't get lost in Pokopia's story because it's complicated. There are only 13 main requests. They get stuck because the game doesn't
say **what it's waiting for**: a level, a real-life hour, another town, or one last part of a nine-part request. So each guide is named after what the
player sees ("The rocks around Onix won't break"), says in two lines what the game is waiting for, then gives steps they can tick.

## Where players get stuck

What I could read: the game's official patch notes (on Serebii), and guides from Vandal, Nintendo Life, GameRant and SimsCommunity. **I couldn't read
players' own threads.** Reddit, GameFAQs and Game8 don't allow it, and the comments on Nintendo Life's guides I could read had no questions. So this
is what guide writers and Nintendo's fixes point to, not a count of real questions. Matt's own play, or anyone's who plays, should correct it.

| | What the player sees | What's really going on | Seen in |
|---|---|---|---|
| **1. Which part is left?** (primary) | "Humidity is at 80 and nothing else goes up" | The big requests have up to nine parts, in any order, over several evenings. One is easy to miss: a hidden spring, a charm not set to rain | Vandal on all four big requests |
| **2. What now?** | A request ends and no new one appears | It waits for Environment Level 3 (rebuild the Pokémon Center) or 5, or for a chat with someone with a speech bubble | Vandal, Nintendo Life |
| **3. The hint is no help** | "Try progressing the story in Rocky Ridges" | It means one exact request, Time to Party!, and doesn't say so | GameRant, on the Dazzling expansion |
| **4. I can't get there** | A cliff, water, a gate, a rock that won't break | They're missing a move, and who teaches it is in another habitat or town | Nintendo Life |
| **5. Stuck, or just waiting?** | Nothing happens | A Pokémon Center is done the next day; each floor of the Huge Building takes about an hour; the level updates late | Nintendo Life, GameFAQs (search result only) |
| **6. Is it a bug?** | Someone is gone, a request won't start | Often it was. At least ten requests or characters got a fix between 1.0.2 and 3.0.0 | Patch notes |

## The moments

| | "Which part is left?" (primary) | "What now?" | "How do I get there?" |
|---|---|---|---|
| **Trigger** | A meter stops short of 100 | A request just ended | A rock, a cliff or water in the way |
| **State** | A bit annoyed, game paused, phone in hand | Relaxed, wants a nudge | Curious |
| **Knows** | The request's name, who they last helped | The town they're in | What's in the way, not the move's name |
| **Fears** | Spoilers: which legendary, who's trapped, the ending | The same | Little |
| **Done** | Knows the one part they missed | Knows the next thing to do | Knows who to befriend, and in which habitat |
| **Time** | 30 seconds | 15 seconds | 15 seconds |

Taps: from the Guides Page to an answer, 1. From anywhere, with the Home button's search ("onix"), 2 and the word.

## Why Guides

- **Guides** already has "In short" first, "Watch out" before the steps, spoilers step by step, "What are you stuck on?" as its search, and "Next".
- **Timeline** shows the order but not how to do anything.
- **Checklist** can be ticked, but has no numbered steps and can't cover one step.

## What the Block can't do yet: steps you can tick

Moment 1 needs it. A request with nine parts in any order, spread over days, is a list to tick, not a page to read. It's been under "Later" in the Guides
spec since the first version.

- Each step's number becomes a tick box. Ticked ones go quiet, and the top says "6 of 9 done".
- Kept with the player's other ticks: on the device, and on their account when signed in.
- A covered spoiler step can be ticked without uncovering it.
- As built, an unticked number is the outlined tick box Checklists use, not today's solid circle, so it's clear it can be tapped. A guide's row in the list says "6 of 9 done" once it's started.
- If a builder rewrites a step, only that step loses its tick.
- No database change: ticks already keep any short mark (`player_marks`), so there's no SQL to run.

**Other games:** a boss with phases, a long side quest, Ocarina's trading sequence, recruiting someone over several chapters in Fortune's Weave.

Left for later: "You'll need" as pieces that link. Names in the steps already link to our items, habitats and Pokémon.

## The guides

Named for what the player sees, with the request's own name beside it, so both can be searched. In story order, so "Next" is really next.

| # | Guide | Request | Town |
|---|---|---|---|
| 1 | Nothing's happening. What is it waiting for? | | Any town |
| 2 | Raise the Environment Level | Raise the Environment Level! | Any town |
| 3 | Rebuild a Pokémon Center | Rebuild the Pokémon Center | Any town |
| 4 | Who teaches which move | | Any town |
| 5 | The rocks around Onix won't break | Yawn Up a Storm! | Withered Wastelands |
| 6 | Bleak Beach or Rocky Ridges first? | | Withered Wastelands |
| 7 | Turn the PC on in Bleak Beach | | Bleak Beach |
| 8 | Get the brightness to 100 | Brighten Things Up! | Bleak Beach |
| 9 | Turn the PC on in Rocky Ridges | | Rocky Ridges |
| 10 | Get the mood to 100 | Time to Party! | Rocky Ridges |
| 11 | Reach the tower in the sky | | Sparkling Skylands |
| 12 | Rebuild the Huge Building, floor by floor | Rebuild the Huge Building! | Sparkling Skylands |
| 13 | What the tower on the beach wants | Do the... Team Initiation Challenge? | Every town |
| 14 | Bubbly Basin, from the gate to the temple | | Bubbly Basin (expansion) |
| 15 | Galcremie won't continue | Spread the Joy of Fashion | Dazzling (expansion) |

**Fields:** Town (a tag, the chips over the list), Request (short text), In short, Watch out, Steps, What's next. Guide 1 answers "what now?" on its own:
the four things to check, then what each story ending leads to.

**Spoilers:** titles name nobody the player hasn't met. A step that says which legendary appears, who the sleeper is, or how it ends is covered until tapped.

### One written out, to judge the voice

> **The rocks around Onix won't break** · Yawn Up a Storm! · Withered Wastelands
>
> **In short:** Rock Smash isn't enough yet. The ground has to be wet: raise the humidity until Slowpoke's yawn reaches 100 and it rains, then smash them.
>
> **Watch out**
> - Hydrated tall grass needs fresh water. The sea doesn't count.
> - Both weather charms have to hang on a wall and be set to rain.
>
> **Steps**
> 1. Bring Slowpoke: four Tall grass by the sea.
> 2. Break the three cracked spring blocks: where the game starts, behind the Pokémon Center left of the fountain, and on the cliff by the dry pond.
> 3. Do what Squirtle asks: Hydrated tall grass.
> 4. Do what Bulbasaur asks: Field of flowers, and water the dry trees.
> 5. Keep watering dry ground until Slowpoke looks sleepy.
> 6. Build a Rain dance site. Professor Tangrowth's old cave has the two weather charms.
> 7. *(covered)* Go and meet Kyogre on the beach to the south.
> 8. Go back to the cave and smash the rocks.
>
> **What's next:** the gates to Bleak Beach and Rocky Ridges are open. Either is fine first.

## Where the guides disagreed (checked 2026-12-27)

**Settled**

| Question | Answer | Who says so |
|---|---|---|
| Tower, first task: Leppa berries | 5, not 10 | Vandal, VGC, Serebii, Pokopia Guide; only Nintendo Life says 10 |
| Tower: how many tasks | 9 (some join the last two and count 8) | Serebii, Vandal |
| Paper before Sparkling Skylands? | Yes: Trubbish, in Bleak Beach, recycles | Nintendo Life, VGC, our own data |
| All four Centers for the ending? | No | Vandal, a reader who did it with one; VGC, Serebii and Pokopia Guide never ask for it. Only Nintendo Life says yes |
| Who teaches Strength | Machoke | Vandal, Nintendo Life's move list, Serebii |
| Huge Building helpers | 6, 10 and 15 in all | Vandal; Bulbapedia for the last two (seen in search results only). Nintendo Life says 8 for both |
| How you learn Dive | From Manaphy on an island off Bleak Beach, by Surf. It's in the free 2.0 update, so it comes before Bubbly Basin | Vandal's steps; Nintendo Life, Serebii and Pocket Tactics agree on who and where |

**Still open.** A look in the game settles each one.

| Question | What we have | What the guide says for now |
|---|---|---|
| Sparkling Skylands Center: gold or copper ingots? | Gold (Vandal, Pocket Tactics), copper (Nintendo Life) | Gold, with a warning to look at the kit first |
| Do the weather charms have to hang on a wall? | Yes (Vandal only) | "One guide says" |
| The third blocked spring, where the game starts | Vandal only; the other two spots have a second source | Named with the others |
| How long the Party Curry cooks | 5, 7, or 6 to 8 minutes | "A few minutes" |
| Where Bleak Beach's charging station is | Near the cave (Vandal), middle of town (Nintendo Life) | Doesn't say where |

Every guide has two sources or more, but some single steps rest on one: the Walkway to the beach, what each of the Bleak Beach helpers asks for after the
first few, Gyarados and Paldean Wooper's part in their moves, and Magnemite's Factory storage.

**Missing from Items.** Eight things the guides name: Washing machine, Refrigerator, Game Boy system, Party Popper, Crystal fragment, Tinkagear, Castform weather
charm, Lift platform. Published 2026-12-27, from Serebii's item pages. (Mysterious slate isn't used after all.) Also not there: Beans, Wheat, Tomato, Honey, and the meals. They stay plain words until added.

**One name, two cards.** "Red tall grass" and "Tall grass" are each a habitat and an item. The guides use the first once, for the habitat (guide 9). To check
in step 5.

**Pasting guides.** "Paste rows" is left off a Guides Block's Builder tools menu (steps sit awkwardly in cells), but `?paste=<block>` opens it and reads guides
right. The Block's own fields here: Town (five choices, gives the chips), Request, What's next. Tip is off.

**After publishing (2026-12-27).** Checked at phone size on the live site: all 13 guides open, all 99 different links in them open a card of that name, no errors.
Two things found, both fixed in code, pushed 2026-12-27 (the hub approved the SQL, Matt still has to run it; the guide's step needs its new wording published):
- **The list is out of order** (the tower guide comes first). A pasted batch gives every row the same time, and publishing sorts by time, then by a random id, so
  the sheet's order is lost. Any game's pasted batch does this.
- **"Red tall grass" in "Turn the PC on in Rocky Ridges" opens the item**, not the habitat it means. When two cards share a name, the last Page wins.
  Now "the Red tall grass habitat" opens the habitat.

## Steps, if Matt agrees

1. Build steps you can tick, with tests. No push until he says.
2. Write the 13 main-game guides as a sheet, each checked against a second source. Report what's still open. Nothing sent.
3. Add the Page and Block, and send the guides and the eight items for review. Matt publishes.
4. The two expansion guides, after a second source for each. **Published** 2026-12-27 (`pokopia-guides-expansions.md`), with the reworded Rocky Ridges step; all 50 different links open the right card. Bubbly Basin is a Town choice now.
5. Check on a phone that every name in a step links to the right card. "Tall grass" is both a habitat and an item, and in a step it should open the item.

## For Matt to decide

1. **Steps you can tick, first?** Recommended. Without it the guides still work, but moment 1 is only half answered.
2. **The main game first, expansions after?** Recommended: more players are there, and the expansion facts have one source each.
3. **Does the sample sound right?**

## Sources

[Vandal's request list](https://vandal.elespanol.com/en/pokemon-pokopia/all-important-requests-in-pokemon-pokopia-and-how-to-complete-them.html) and its
guides to each · [Nintendo Life's road to the credits](https://www.nintendolife.com/guides/pokemon-pokopia-everything-you-need-to-do-to-roll-credits) and its
guides to each (parts of three were read as a summary only) · [Serebii's patch notes](https://www.serebii.net/pokemonpokopia/patch.shtml) ·
[GameRant on Galcremie](https://gamerant.com/pokopia-dazzling-decorations-spread-joy-of-fashion-stuck/) ·
[SimsCommunity on Bubbly Basin](https://simscommunity.info/2026/08/19/pokemon-pokopia-story-walkthrough/)
