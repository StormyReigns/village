# Pokopia · Human records: the plan (2026-12-28)

**Status:** steps 1 and 2 of 3 done. The sheet is `pokopia-records.tsv`: 106 rows, read without problems by the site's own paste code (2026-12-28). Step 3, 2026-12-28: the Collect Page and the Human records Block are live, and all 106 rows are published and checked at phone size (every card opened: nothing cut off, the pass note on the right 22, 8 links right). The one-row fix `pokopia-records-grunt-fix.tsv` is live too.

## The answer in short

- **106 records** lie in fixed spots: 22 in Withered Wastelands, 21 in Bleak Beach, 22 in Rocky Ridges, 19 in Sparkling Skylands, 22 in Bubbly Basin.
- **23 give Ditto something**: 11 outfits, 8 emotes, 4 hairstyles. The other 83 are only to read.
- **What we add is the spot.** The game's collection menu already says which town a missing record is in. It doesn't say where in that town.
- **Block:** a Checklist, on its own Page called **Collect**. It works as it is; one small addition would put each town's list in a better order.

| The moment | |
|---|---|
| Trigger | The game's collection menu shows a gap, or they want an outfit |
| Knows | The town, the kind, and its place in the menu ("the 14th magazine") |
| Done | Knows which spot to walk to, and what they need to get in |
| Time | 20 seconds a record |

## Fields

| Field | Kind | Where it shows | Why |
|---|---|---|---|
| Town | tag, groups the list | the board's areas, in story order | It's the one thing the game tells you |
| Kind | tag | on the row | Newspaper, Diary, Magazine, Note, Letter, Paper, Photo, as in the game's menu |
| No. | number | on the row, and orders each town | Its place in that kind's list in the game's menu. Bubbly Basin has its own menu, counted from 1 |
| Gives | tag, counted at the top | counters: Outfit 11, Emote 8, Hairstyle 4 | Tap "Outfit" and only those are left. Records that are only to read stay empty |
| Where it is | long text | when tapped | The spot, landmark first |
| You need | list | when tapped | A move, a request, a rebuilt Pokémon Center. Only when a source says so |
| What you get | list | when tapped | "Ranger outfit" |

- Over 40 entries, so it's a board by itself: counters, a town per row, "3 left".
- **Why Gives is a counter and not a filter:** a filter tells the rest "Not as Outfit" under "Not yet", which is wrong for this.
- The word for a tick stays "found".

### One small addition, for every game (Matt's call)

A group lists by number only. So a town shows newspaper 1, diary 1, magazine 1, note 1, newspaper 2. The game's menu goes kind by kind.
**Suggestion:** when a tag with a list of choices stands before the number on the row, list by that tag's order first, then by number. Any collection numbered per kind
gains from it (hearts, then skulltulas; Riddler trophies, then riddles). Neither live board changes: Habitats has no such tag on its rows, and Ocarina's has no number.
Without it everything works, only the order is mixed.

## The Page

**Its own Page, "Collect"**, in plum (free, as is slate). Ocarina of Time already has a Collect Page, so the word means the same in both games.
- Guides has three Blocks already, and a list of 106 would push Story help down.
- Later collections (treasure maps, best shots, CDs) would have a home.
- It would be Pokopia's seventh Page.

## Clashes, and how they're settled

Vandal pictures the pick-up of 104 of the 106: the game's own "you found" message with the spot circled on the game's map. That beats any list.

| What | Who says what | Settled |
|---|---|---|
| Hacker's confessions #3, #4, #5: which town | Serebii: Bleak Beach, Withered Wastelands, Rocky Ridges. Vandal, Gamepedia and Pokopia Guide: Withered Wastelands, Rocky Ridges, Sparkling Skylands | The three. The pictures show it |
| Pocket World Weekly #76 | Serebii: Bleak Beach. Gamepedia, Pokopia Guide: a random Dream Island find | Dream Island, so it's left out |
| Comfy Living, twice as Vol. 11 | Serebii has Vol. 11 twice; Vandal, Gamepedia: Vol. 11 and Vol. 30 | Vol. 30 gives the Mermaid outfit |
| Rewards Serebii's list leaves out | Point Here, Greetings, Thumbs-Up, Parted hair | Serebii's own emote page has the three emotes in those towns; Gamer Guides and Power Up have the hair |
| Thumbs-Up: from which record | Gamepedia and GameWith: Contest Winner! Serebii gives only the town | Contest Winner! It's the one Bleak Beach emote left over |
| Misty's hairstyle | Pokopia Guide: "Tomboy". Serebii, Gamer Guides, Power Up: Mermaid | Mermaid. "Tomboy" is the Japanese name translated |
| Gym Leader Monthly (July) | Gamer Guides: in front of the museum. Vandal, Pokopia Guide: high in the lava cave | The lava cave. The map agrees |
| Unmasking the True Lt. Surge! | Pokopia Guide: by the power plant, west. Gamer Guides: by the furnace, south of the Center | The furnace. The picture shows it |
| Team R Grunt's journal #3, and Misty's cave: which way | Both "north-east": Gamer Guides for the first, Pokopia Guide for the second | The map: the journal is south-east of the Center, the cave north-west |
| To Harry | Pokopia Guide: stairs north of the Center. Gamer Guides: west mine entrance | The mine entrance. The picture shows the rails |
| Chef's diary: whose request | Pokopia Guide: Greedent's. Vandal: Chef Dente's | The same Pokémon |
| How many in Bubbly Basin | Vandal: 29, but its own sections add up to 28 | 28: 22 records and 6 treasure maps |

**Names** are the English game's, as Serebii and Vandal give them, without Serebii's typing slips. Pokopia Guide's names are translated from Japanese: never use them.

## Not settled

- **Hacker's confessions #3:** Power Up says the way in opens only once all 27 slates are placed; Pokopia Guide says it's behind a metal fence. Vandal says neither. The row says where it is and leaves the way in unsaid until a second source settles it.
- **Hearthome Journal** has no picture. North-west of Bleak Beach rests on one source, and so does needing Dive.
- **Bubbly Basin** spots have one written source, plus Vandal's picture. The rows describe what the picture shows. Three directions follow the map where Pokopia Guide says otherwise: Bike Catalog and Found: Wimpod are south-west of the Pokémon Center (not west), Post from October 25 is east (not south-east).
- **"You need"** is filled for 16. An empty one means no source mentions anything, not that nothing is needed.
- That the game's menu names the town of a missing record rests on Gamepedia alone (its records page and its Bubbly Basin page). A look at the menu settles it.
- Whether the game's menu shows the numbers, or players have to count. Two sites give all 83 in the same order.

## Left out

- Records on Dream Islands: random, and they change daily. One line on the Block says so.
- The six treasure maps: you dig them up at random. They'd be their own small list ("where does this map lead?").
- What a record says. The row says where, never the story. Grunt's journal (brainstorming) comes after the credits, so its row only says "later in the story".

## Steps, if Matt agrees

1. ~~Compare two sources for every record, settle the clashes, pick the fields and the Page.~~ Done 2026-12-28.
2. ~~Write the sheet: 106 rows.~~ Done 2026-12-28: `pokopia-records.tsv`. Nothing sent.
3. Add the Page and the Block, and send the sheet for review. Matt publishes, then a check at phone size. If Matt wants the kind-by-kind order, it's built before this.

## Every record, as in the sheet

Directions are from that town's Pokémon Center, read off the game's map in Vandal's pictures. Everyday words that are also item cards (brick, stone, dock, counter) were avoided, so they don't turn into links.
The texts link to six cards: Squirtle, Drilbur, Onix, Gardevoir, Iron ore and Vending machine.

**Open:** a Block's line isn't shown on screen, only read out by screen readers, so nothing visible says that Bubbly Basin needs the Expansion Pass. Matt said yes to "The Expansion Pass" under "You need" on its 22 rows: it is in the sheet (2026-12-28), and the corrected 106 were sent the same day, after Matt took the first batch back. **Fix sent after publishing:** "Grunt's journal (brainstorming)" shows its `||` bars, and the line isn't covered: covered lines only work in a guide's steps. Reworded to "No need to look for this one. You're given it later in the story." **Seen on the way:** a batch opened at phone width runs off the right edge in the Workshop (its rows are 393px wide in a 375px screen; `BatchCard.tsx`). The Block's line does say that Bubbly Basin needs the Expansion Pass and that Dream Island records aren't listed. "Where it is" and "What you get" are the starter fields "How to get it" and "Reward", renamed.

**P** Vandal's picture and map · **V** Vandal's text · **G** Gamer Guides · **K** Pokopia Guide (the same pictures and wording as GameWith, so the two count as one) · **U** Power Up Gaming.
The town of every one of the first 83 is also in Serebii and Gamepedia (the three clashes above aside); Bubbly Basin's 22 are in both too.

### Withered Wastelands (22)

| Kind | No. | Record | Where it is | You need | What you get | Checked in |
|---|---|---|---|---|---|---|
| Newspaper | 1 | Road Closure Announcement | On the west coast, where the broken road runs out to sea towards Palette Town. |  |  | P G K U |
| Newspaper | 2 | The Legendary Ninja Family | In the ruined house with a bed and a standing mirror, east of the Pokémon Center. |  | Ninja outfit | P G K U |
| Diary | 1 | Kenan's diary | On the high ledge above the spot where you meet Squirtle, south-east of the Pokémon Center. Climb the vines to get up. |  |  | P G K U |
| Diary | 6 | Hacker's confessions #3 | In the cave with the big slate wall, north of the Pokémon Center. Look for a narrow tunnel under the stairs. |  |  | P V K U |
| Diary | 10 | Professor's diary #1 | On the raised ground south-west of the Pokémon Center, by the picnic tables and the grave. |  |  | P G K U |
| Diary | 11 | Professor's diary #2 | In the ruin right next to the Pokémon Center, on its west side. |  |  | P G K U |
| Magazine | 1 | Message from the Poké Mart | In the ruined shop beside the north gate, by the window. |  |  | P G K U |
| Magazine | 2 | A Surprise in the Garden | By the fenced flower beds on the high ground east of the Pokémon Center. |  | Point Here emote | P G K U |
| Magazine | 3 | Selection of Pokémon Greetings | By the bench and the flowers just behind the Pokémon Center. |  | Greetings emote | P G K U |
| Magazine | 4 | This Year's Top Trend! | On the wooden lookout high up in the north-east, above the spot where you meet Drilbur. |  | Parted hair | P G K U |
| Magazine | 5 | Unmasking the True Misty! | In the cave where Onix is, north-west of the Pokémon Center. It's behind a few blocks you can break. | Rock Smash | Mermaid hair | P V G U |
| Magazine | 41 | Team R Grunt's journal #1 | In the ruined wooden house near the west coast. |  |  | P G K U |
| Magazine | 48 | Team R Grunt's journal #8 | In a small walled room off the tunnels by the slate wall's cave, north of the Pokémon Center. | Rock Smash |  | P V K |
| Magazine | 49 | Poké Life Dev Diary #1 | In the cave on the south-west shore, under the hill with the grave. |  |  | P V G K U |
| Note | 1 | Improving Your Quality of Life | By the yellow workbench in a ruined pink house, north-east of the Pokémon Center. |  |  | P G K U |
| Note | 7 | Someone's journal #1 | Inside the Pokémon Center. | The Pokémon Center, rebuilt |  | P V G K U |
| Note | 11 | Grunt's journal (brainstorming) | No need to look for this one. You're given it later in the story. |  |  | V K |
| Letter | 1 | Dear Elena | At the fenced viewpoint in the south-east that looks down on the lighthouse. |  |  | P K U |
| Letter | 2 | To my fishing fanatic big bro | On the wooden pier on the south coast. |  |  | P K U |
| Paper | 1 | Shellos report | By the bench on the cliff, north-west of the Pokémon Center. |  |  | P G K U |
| Photo | 1 | Photo #1 | In a small cave in the rocky hills, north-west of the Pokémon Center. |  |  | P G K U |
| Photo | 2 | Photo #2 | On the wooden floor up among the ruins, east of the Pokémon Center. |  |  | P G K U |

### Bleak Beach (21)

| Kind | No. | Record | Where it is | You need | What you get | Checked in |
|---|---|---|---|---|---|---|
| Newspaper | 3 | Recycling Slogan Contest (Youth) | By the trash can, just north of the Pokémon Center. |  |  | P G K |
| Newspaper | 4 | Vermilion Ranks No. 1 for 4th Year! | On the paved edge of the water channel, east of the Pokémon Center. |  |  | P G K |
| Diary | 2 | Sailor Dylan's Diary | On the big ship in the south: the engine room at the back, below deck. |  |  | P V G K |
| Diary | 4 | Hacker's confessions #1 | On the wooden deck with the beach chairs, on top of the south-east island. |  |  | P G K |
| Diary | 5 | Hacker's confessions #2 | At the back of the valley in the east, behind blocks you can break. | Rock Smash |  | P G K |
| Diary | 12 | Professor's diary #3 | In a cave in the far north-east. You get there over the water. | Surf |  | P V G K |
| Magazine | 6 | Interview for the Ages! | Inside the lighthouse, at the bottom. |  |  | P V G K |
| Magazine | 7 | Recruiting New Members! | In the ruined room on the small island south-west of the Pokémon Center. |  |  | P G K |
| Magazine | 8 | Unmasking the True Lt. Surge! | On the platform in the water south of the Pokémon Center, next to the big furnace. |  | Ranger outfit | P G |
| Magazine | 9 | Contest Winner! | In the house on the high ground, east of the Pokémon Center. |  | Thumbs-Up emote | P G K |
| Magazine | 10 | Solo Nighttime Strollers, Beware! | In the garden with the dead tree, by the shore north of the Pokémon Center. |  | Goodbye emote | P G K |
| Magazine | 11 | Enjoy an Extravagant Voyage | On the big ship in the south, in front of the wheel. |  | Sailor outfit | P G K |
| Magazine | 42 | Team R Grunt's journal #2 | On the beach in the south-east, by the parasol, close to Smearguru's place. |  |  | P G K |
| Magazine | 43 | Team R Grunt's journal #3 | In the ruin with the huge generator, south-east of the Pokémon Center. |  |  | P K |
| Magazine | 51 | Poké Life Dev Diary #3 | On the big ship in the south, in a small cabin on the upper deck. |  |  | P V G K |
| Magazine | 54 | Hearthome Journal | Somewhere in the north-west. It came with update 2.0, and one guide says you need Dive first. The exact spot isn't known here yet: if you've found it, add it. |  | Lie Down emote | K |
| Note | 2 | How to Open a Shop | By the yellow workbench in the ruin south-east of the Pokémon Center. |  |  | P K |
| Note | 8 | Someone's journal #2 | Inside the Pokémon Center. | The Pokémon Center, rebuilt |  | P V G K |
| Letter | 3 | To my fishing fanatic little bro | On the broken landing stage out in the water, south-east of the Pokémon Center. |  |  | P G K |
| Letter | 4 | Post from July 30: 6:00pm | In the small ruined house in the eastern valley. |  |  | P G K |
| Photo | 3 | Photo #3 | On the path just in front of the north gate. |  |  | P G K |

### Rocky Ridges (22)

| Kind | No. | Record | Where it is | You need | What you get | Checked in |
|---|---|---|---|---|---|---|
| Newspaper | 5 | Artificial Hot Spring Now Open! | In the small dripstone cave west of the Pokémon Center. |  |  | P G K |
| Diary | 3 | Katie's journal | In the house with the open door, east of the Pokémon Center. |  |  | P G |
| Diary | 7 | Hacker's confessions #4 | In the railway tunnel past the hot spring, far to the west. Metal fences are in the way. | Cut, after eating bread |  | P V G K |
| Diary | 13 | Professor's diary #4 | At the ruined food stall outside the museum, on its west side. |  |  | P G K |
| Diary | 16 | Chef's diary | On the ground outside the Pokémon Center. It isn't there until Chef Dente asks you to find a book. | The request "Find a book!" (comes after "Time to Party!") |  | P V K |
| Magazine | 12 | Seize the Week (Vol. 8) | In the flowers beside the northern gate, north-east of the Pokémon Center. |  | Smile emote | P G K |
| Magazine | 13 | Ophthalmology Journal (Spring) | By the crates in the mine tunnel where you meet DJ Rotom. |  | Super Nerd outfit | P V G |
| Magazine | 14 | Comfy Living (Vol. 866) | In the museum's recording room. |  |  | P V G K |
| Magazine | 15 | Bug Love (September Issue) | In a hidden room in the western mine. Metal fences and a heavy pillar are in the way. | Strength; Cut, after eating bread |  | P V G K |
| Magazine | 16 | Gym Leader Monthly (July Issue) | Past the tunnel where you meet DJ Rotom, high up in the lava cave. Climb the ladder. |  | Rock-Solid outfit | P V K |
| Magazine | 44 | Team R Grunt's journal #4 | In the kitchen building south of the Pokémon Center: up among the planks above the kitchen. |  |  | P V G K |
| Magazine | 45 | Team R Grunt's journal #5 | In the museum: push the broken bookshelf by the front desk. There's a gap in the wall behind it. | Strength |  | P V K |
| Magazine | 50 | Poké Life Dev Diary #2 | In the railway tunnel past the hot spring, to the west, behind brown blocks. |  |  | P V G K |
| Magazine | 52 | Poké Life Dev Diary #4 | By the pillars at the old garden, south-west of the Pokémon Center. |  |  | P G K |
| Note | 3 | Tomorrow's meals | In the kitchen building south of the Pokémon Center, upstairs. |  |  | P G K |
| Note | 9 | Someone's journal #3 | Inside the Pokémon Center. | The Pokémon Center, rebuilt |  | P V G K |
| Letter | 5 | You've Been Selected! | In the kitchen building south of the Pokémon Center, on the ground floor. |  |  | P G K |
| Letter | 6 | To Harry | At the entrance of the western mine, north-west of the Pokémon Center, where the rails start. |  |  | P G |
| Letter | 7 | Heya, Kaz! | In the western mine, near the lava: go down the rope and break the wall of blocks. | Rock Smash |  | P V G K |
| Paper | 2 | Project Cancellation Proposal | In the dark office at the east end of the museum, just before the way into the cave. |  |  | P G K |
| Photo | 4 | Photo #4 | In the room with the big blue crystals, in the cave near the museum. Metal fences are in the way. | Cut, after eating bread |  | P V G K |
| Photo | 5 | Photo #5 | In the museum, in the room with the sofa. Its door is buried in the wall. |  |  | P G K |

### Sparkling Skylands (19)

| Kind | No. | Record | Where it is | You need | What you get | Checked in |
|---|---|---|---|---|---|---|
| Newspaper | 6 | Celadon Department Store Reopens | A short walk east of the Pokémon Center. |  |  | P G K |
| Newspaper | 7 | Big Bargain Sale! | In the hollow with the iron ore and the oil drums, at the far edge of the south-east island. |  |  | P G K |
| Newspaper | 8 | Sabrina Sets Sights on Big Screen! | On the dance floor where you meet Gardevoir, at the north end of the north-east island. |  | Psychic Master outfit | P G K |
| Newspaper | 9 | This Week's Must-See Highlights | Behind the waterfall by the dojo, on the north island. |  |  | P G K |
| Diary | 8 | Hacker's confessions #5 | In a small ruined room at the north end of the north-west island. |  |  | P G K |
| Diary | 9 | Hacker's confessions #6 | In the small office near the gate, on the north-east island. |  |  | P G K |
| Diary | 14 | Professor's diary #5 | By the tall fir tree at the east edge of the main island. |  |  | P G K |
| Diary | 15 | Professor's diary #6 | On a small ledge north-east of the Pokémon Center, just below the path to the skyscraper. |  |  | P G K |
| Magazine | 17 | Message from the Game Corner | In a sunken room on the west side of the north-west island. Take the iron stairs down. |  | Team Rocket outfit | P V G K |
| Magazine | 18 | Black Belt Weekly (Vol. 48) | In the dojo on the north island. |  | Black Belt outfit | P V G K |
| Magazine | 46 | Team R Grunt's journal #6 | On the back stairs of the skyscraper. |  |  | P V G K |
| Magazine | 47 | Team R Grunt's journal #7 | Under the bridge on the south-east island. | Glide |  | P G K |
| Magazine | 53 | Poké Life Dev Diary #5 | In the hidden room under the skyscraper, the one with the rug and the round table. Go down the manhole beside the building. |  |  | P V G K |
| Note | 4 | Observation notes | By the yellow workbench next to the gate, on the north-east island. |  |  | P G K |
| Note | 10 | Someone's journal #4 | Inside the Pokémon Center. | The Pokémon Center, rebuilt |  | P V G K |
| Letter | 8 | Dear Douglas | In the ruined office across from Gardevoir, on the north-east island. |  |  | P G K |
| Paper | 3 | Daily Porygon2 notes | In the ruined room with the loose cables, near Gardevoir on the north-east island. |  |  | P G K |
| Photo | 6 | Photo #6 | In the white building with no roof, on the north-west island. |  |  | P G K |
| Photo | 7 | Photo #7 | Up behind the signboard of the colorful tower, east of the Pokémon Center. |  |  | P G K |

### Bubbly Basin (22)

| Kind | No. | Record | Where it is | You need | What you get | Checked in |
|---|---|---|---|---|---|---|
| Newspaper | 1 | Comfort Café Now Open! | In the middle of the deep sea, by the big orange corals. |  |  | P K |
| Newspaper | 2 | Request to Residents | In an old room inside a cave, north of the Pokémon Center. |  |  | P K |
| Newspaper | 3 | New Products in Stock! | On the metal plates by the chain fence, south-east of the Pokémon Center. |  |  | P K |
| Newspaper | 4 | Get Gems at Cerulean Jewelers! | In the ruined shop, south-east of the Pokémon Center. |  |  | P K |
| Newspaper | 5 | Bike Catalog | In the ruined building with the big window, south-west of the Pokémon Center. |  |  | P K |
| Newspaper | 6 | Subsea Power Grid in Development | In front of the stage in the deep sea. The way in is behind the Pokémon Center. |  |  | P K |
| Newspaper | 7 | Pool Open to the Public | By the vending machine and the benches, far to the north-east. |  | Warm-Up Stretches emote | P K |
| Magazine | 1 | Comfy Living (Vol. 11) | On the blue tiles near the gate you arrive through, in the south. |  |  | P K |
| Magazine | 2 | Cerulean City Press Release | On the open square in the middle of town, south-east of the Pokémon Center. |  |  | P K |
| Magazine | 3 | Kanto Monthly (February Issue) | Above the water in the east, on the paved path under the arch. |  | Crested hair | P K |
| Magazine | 4 | Sevii Islands Bulletin | Above the water in the north, on top of the ruined yellow house. |  | Ponytail hair | P K |
| Magazine | 5 | Comfy Living (Vol. 30) | In the old gym with the blue tiles and star markings, east of the Pokémon Center. |  | Mermaid outfit | P K |
| Magazine | 6 | Pokémon Fitness Monthly (Sept.) | Under the blue-roofed shelter on the hill in the north-west. |  | Triathlete outfit | P K |
| Magazine | 7 | Galaxy Monthly (Survey Results) | In the ruined red building, north-east of the Pokémon Center. |  |  | P K |
| Note | 1 | Taylor's diary | In the house right next to the Pokémon Center, on its west side. |  |  | P K |
| Note | 2 | Found: Wimpod | In the ruined yellow house, south-west of the Pokémon Center. |  |  | P K |
| Note | 3 | New Summer Menu Ideas | On the tiled path up the hill, north-west of the Pokémon Center. |  |  | P K |
| Note | 4 | Survey Notes (Team Member A) | Inside the Pokémon Center. | The Pokémon Center, rebuilt |  | P V K |
| Note | 5 | Survey Notes #1 (Team Member B) | In the ruin with the pink floor in the middle of town, east of the Pokémon Center. |  |  | P K |
| Note | 6 | Survey Notes #2 (Team Member B) | In the ruined house with the desk and bookshelves, in the far north-east corner. |  |  | P K |
| Letter | 1 | All Smiles Update | At the playground, north of the Pokémon Center. |  | Preschooler outfit | P K |
| Letter | 2 | Post from October 25, 2:00 p.m. | In the dark passage east of the Pokémon Center. |  | Hehehe emote | P K |

## Sources

[Vandal, records](https://vandal.elespanol.com/en/pokemon-pokopia/all-human-records-in-pokemon-pokopia-and-where-to-find-them.html) and [Bubbly Basin](https://vandal.elespanol.com/en/pokemon-pokopia/pokemon-pokopia-all-bubbly-basin-human-records-locations.html) ·
[Serebii, records](https://www.serebii.net/pokemonpokopia/humanrecords.shtml) and [emotes](https://www.serebii.net/pokemonpokopia/emotes.shtml) ·
Gamer Guides: [Withered Wastelands](https://www.gamerguides.com/pokemon-pokopia/guide/collectibles/withered-wastelands/all-withered-wastelands-human-records-collectibles), [Bleak Beach](https://www.gamerguides.com/pokemon-pokopia/guide/collectibles/bleak-beach/all-bleak-beach-human-records-collectibles), [Rocky Ridges](https://www.gamerguides.com/pokemon-pokopia/guide/collectibles/rocky-ridge/all-rocky-ridge-human-records-collectibles), [Sparkling Skylands](https://www.gamerguides.com/pokemon-pokopia/guide/collectibles/sparkling-skylands/all-sparkling-skylands-human-records-collectibles) ·
[Gamepedia, records](https://gamepedia.jp/pocoapokemon/archives/2545) and [Bubbly Basin](https://gamepedia.jp/pocoapokemon/archives/7104) (Japanese) ·
[Pokopia Guide](https://pokopiaguide.com/collectibles/human-records) · [Power Up Gaming](https://powerupgaming.co.uk/?p=91445)

GameWith's pages ask not to be read by automated tools (seen 2026-12-28, after eight had been read). Don't fetch them again. One spot, Hearthome Journal's, rests only on what Pokopia Guide shares with them.
Vandal's pictures were only looked at. None are copied.
