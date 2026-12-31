# Pokopia · Today: the plan (2026-12-27)

**Status:** Matt said yes to piece 1 (2026-12-27). The guide, the five dolls and four small card fixes are published. Piece 2 is built and live; the Today list is on the Guides Page, and its eight rows are published.

## The answer in short

Village answers "how do I get this?" well now. It doesn't answer the question a player has every evening: **"what's worth doing today?"** Two pieces:

1. **Which doll should I use today?** A list guide for Dream Islands. Nothing to build: guides can be lists now.
2. **A daily list that clears itself at 5:00.** Checklists can't do that yet. It would work for any game with daily things.

## Why Dream Islands first

- **A wrong pick costs a day.** Drifloon takes you to one island a day, and what you gather there doesn't come back until the next.
- **Our own app sends players there.** 134 of our 402 items, 6 legendary Pokémon and 1 guide mention Dream Islands, and nothing explains them.
- An item's card already says which doll ("Dream Islands (Pikachu)"). Missing is the other way round: "I have a Pikachu doll, what's there?"

## The moments

| | "Which doll today?" (primary) | "Did I do everything today?" |
|---|---|---|
| **Trigger** | Standing at Drifloon, dolls in the bag | Just started playing, or about to stop |
| **State** | Relaxed, game paused, phone in hand | Relaxed, a bit worried about missing something |
| **Knows** | The dolls, or the material they're short of | A few of the daily things, not all |
| **Done** | Picks one and goes | Everything ticked, or happy to skip the rest |
| **Time** | 15 seconds | 10 seconds, every day |

## Piece 1: the guide

One guide in Story help, written as a list. From the Home button's search: "doll", then 1 tap.

| Sheet | What's in it |
|---|---|
| `pokopia-guide-dream-islands.tsv` | The guide, 9 lines, the legendary one covered |
| `pokopia-items-dolls.tsv` | 5 new items: Clefairy, Starmie, Butterfree, Ditto and Substitute doll |
| `pokopia-items-dream-fixes.tsv` | "Where to get it" on 4 items, so the cards and the guide agree |

Checked on the site's own paste code (2026-12-27): 1 new guide, 5 new items, 4 changed, no problems. Send the dolls before the guide, so its links open.

**Settled**

| Question | Answer | Who says so |
|---|---|---|
| Where to go for Pokémetal and Crystal fragment | The Dragonite doll's island | Serebii's Dream Islands page, Nintendo Life, VGTimes, Pokopia Guide. Serebii's item pages also name Eevee and Clefairy, so those stay on the cards |
| What you find there | Pokémetal fragments, smelted into Pokémetal | Serebii, Nintendo Life, Pokopia Guide |
| Sea glass fragments with Pikachu, Sea grapes with Starmie | Yes, and our cards left them out | The same pages, though Pokopia Guide gives nothing for Starmie |
| Which legendary with which doll | As in the guide. Never certain | VGTimes for all six; Nintendo Life's links for all six; Pokopia Guide for all but Cresselia. Our own Pokémon cards say the same |

**Still open**

| Question | What we have | What we say for now |
|---|---|---|
| Is the Clefairy doll sold in Palette Town? | Nintendo Life and Pokopia Guide (level 3) say yes. Serebii's Palette Town list doesn't have it | Not on the card |
| Palette Town levels for the Pikachu and Arcanine dolls | 3 and 5 (Serebii), 5 and 4 (Pokopia Guide) | Serebii's, already live |
| Butterfree's ribbons and stylish relics | Serebii and VGTimes, not Nintendo Life | Left out of the guide |

Copper ore, gold ore and grubby pearls have no card, so they're plain words in the guide.

## Piece 2: a daily list that clears itself (planned in full 2026-12-27)

A Checklist that starts over at 5:00, called **Today**, first on the Guides Page. Eight rows. No SQL.

### What goes on it

"Two sources" means two that say it's daily. Fextralife and Pokopia Guide are fan sites, both from spring 2026, before the big updates.

| Row | What the row says under it | Sources |
|---|---|---|
| Get your stamp | At the PC. Five fill a card, and cards are handed in on Fridays for Life Coins | Serebii, Pokopia Guide |
| Do the Daily Challenges | At the PC, for Life Coins | Fextralife, Pokopia Guide; Nintendo Life names them |
| Look at today's items in the shop | At the PC. They change every day | Fextralife, Pokopia Guide; Serebii's recipes name a daily special |
| Visit a Dream Island | One a day. Links to "Which doll should I use today?" | Six sources |
| Give Mosslax something to eat | One boost a day, by flavor. Links to "What to give Mosslax" | Five sources |
| Swap Honey with Vespiquen | 3 Honey for one piece of furniture, four a day | Fextralife, Pokopia Guide |
| Take a drink from each vending machine | One a day from each, if it has power | Fextralife, Pokopia Guide |
| Break the glowing spots | New ones every day | Fextralife, Pokopia Guide (only the second says they move) |

The three PC rows come first: one stop, three ticks.

**The sheet** (2026-12-27): `pokopia-today.tsv`, eight rows. Checked with the site's own paste code: 8 new, no problems. Sent for review the same day.

- Set up it needs: starts over every day at 5:00 am by the player's clock; grouped by **Where** (At the PC, Around town, Out and about); a text field
  **Opens up**, shown on each row; Description when tapped.
- Order: the three PC things, then what's in town, then what's outside.
- Search summaries of Bulbapedia and Game8 now also back the Honey swap, one stamp a day and one drink a machine. Both sites refuse to be read
  directly, so they aren't named as sources on the rows.
- They disagree on two things, so the rows don't say them: whether the first stamp card comes with the first PC or on a Friday, and whether the player picks Vespiquen's
  furniture or gets a random choice.
- Weakest row: "Break the glowing spots". No page beyond the two fan sites says new ones come every day.

**Left off**

| Thing | Why |
|---|---|
| Asking each Pokémon about its comfort | One source, and it's dozens of taps, not one |
| Watering crops | Serebii says they grow by themselves near water or a sprinkler |
| Healing at the Pokémon Center once a day | A limit, not something to go and do |
| Pokémon's requests | Nobody says they reset |
| Shop Day and Challenge Day | One source, and it doesn't say which weekday |

### What a player sees

- On the game's home, for anyone who has ticked it before: one line, "Today · 3 of 8 done". One tap opens the list.
- On the list: the usual ring and rows. Under the ring: "Starts over at 5:00".
- After 5:00 every box is empty again, with no message. No streaks, and no "you missed a day": the game doesn't punish it, so we don't either.
- **Start over now**, a small button with Undo, for players who move the Switch's clock forward.

Taps: home, the line, then one per row. Finding it the first time: Guides, then it's the top Block.

### How a builder sets it up

In a Checklist's Set up, one choice: **Starts over: never** (as now), **every day** or **every week**. Then the hour, the weekday for a weekly one, and whose clock:
**the player's** (Pokopia) or **one moment for everyone** (online games that reset for all at once).

A list that starts over can't also have deadlines or be a board.

**Other games:** daily quests, weekly bosses, shop rotations. Our own games so far have no other daily list, so Pokopia is the only real test.

### How it works underneath

- Ticks are kept as short marks on the device and on the player's account. For these lists the day goes into the mark ("today.get-your-stamp@2026-12-27"), so yesterday's just stops counting.
- Players can already add and remove their own marks, and the Set up rules accept the new setting as it is. So **no SQL**.
- Older days' marks are deleted when the list is opened, or they'd pile up: eight a day is about 2,900 a year for one player.
- The list changes over by itself if the page is open at 5:00, and when the player comes back to the tab.
- One helper makes the mark, because the list, the home card, the party plan and a card's "how many left" all work it out by themselves today.

### Fix first: the home calls everything a last chance

Found while planning, live now. For anyone past their first visit, "Coming up" on a game's home takes the first unticked entry of **any** Checklist and labels it "Last chance":

- Pokopia: "Last chance · Sandy digging spot" (a habitat, always there)
- Ocarina: "Last chance · Great Fairy by Ganondorf's Castle"

It should only show entries that have a deadline. Otherwise the daily list would turn up there as a last chance too.

### For later

"Not for me" on a row, for players without the Honey or not that far in the story. The first version says in the row when a thing opens up, so an unticked row makes sense.

### For someone who plays to check

- Does the PC still have Daily Challenges, today's items and the stamp, after the 3.0 update?
- Does Vespiquen still swap four times a day?

## Considered, and why not first

| Idea | Why not now |
|---|---|
| **Lost relics, fossils and CDs** (172) | Relics and CDs are nearly all random finds, so a card could only say "dig". The game keeps its own collection. The 22 fossils have fixed spots, and our items have fossil cards already |
| **Why won't my town's level go up?** | "Raise the Environment Level" covers it. Two tips worth adding to it: rain lowers some Pokémon's comfort, and moving one away takes its share along |
| **What can I cook with what I have?** | Needs players to tick a whole bag first |
| **A map** | The biggest build, and the towns change as you build them |
| **The last expansion** | Due in 2027, no date yet |

## How sure is this?

I still can't read players' own threads (Reddit and GameFAQs refuse), and the guide pages had no reader comments. So this rests on what guides cover, the game's own rules, and what our
cards point at without explaining. Anyone who plays can overrule it.

## Steps, if Matt agrees

1. Settle the Pokémetal and Crystal fragment question, and prepare the five dolls and the guide as sheets. Nothing sent. **Done** 2026-12-27.
2. Send them for review. **Published** 2026-12-27.
3. Plan the daily list in full. **Done** 2026-12-27.
4. Fix "Last chance" on the home, with tests. **Live** 2026-12-27.
5. Build "Starts over" for Checklists, with tests, and the home line. **Live** 2026-12-27.
6. Write the eight rows as a sheet. **Done** 2026-12-27.
7. Add the Today Block to Pokopia's Guides Page, and send the eight rows for review. **Done** 2026-12-27, published the same day; rows, links and ticks checked on the live site at phone size.

## Sources

[Serebii](https://www.serebii.net/pokemonpokopia/dreamislands.shtml) ·
[Nintendo Life](https://www.nintendolife.com/guides/pokemon-pokopia-dream-island-guide-all-materials-dolls-and-islands) ·
[VGTimes](https://vgtimes.com/guides/177633-pokopia-dream-islands-all-dolls-legendaries-and-how-to-unlock.html) ·
[Pokopia Guide](https://pokopiaguide.com/guides/dream-island-guide) and its [relics page](https://pokopiaguide.com/guides/ancient-items-guide) ·
[AllThings.How on town levels](https://allthings.how/pokemon-pokopia-maxing-out-each-towns-environment-level/) ·
Daily things: [Fextralife](https://pokopia.wiki.fextralife.com/Day_Reset_Explained), [Pokopia Guide](https://pokopiaguide.com/guides/beginner-guide),
Serebii on [stamps](https://www.serebii.net/pokemonpokopia/stampcard.shtml), [Mosslax](https://www.serebii.net/pokemonpokopia/mosslaxboosts.shtml) and [crops](https://www.serebii.net/pokemonpokopia/vegetables.shtml)
