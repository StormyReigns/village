# Builder notes: filling Ocarina of Time's Items and Collect (2026-12-01)

Claude worked as a Builder on Matt's account, for the Switch 2 remake (released 2026-11-05), using only what the
Workshop offers: Type, Set up, and Paste. These are the "I wish it worked more like this" and "this doesn't suit
this game" moments, in the order they came up. The data notes are at the end.

## What got built

- **Items** (was an old Collection): now an Items Block. Type is a list in the game's own menu order (Item,
  Equipment, Upgrade, Song, Quest item, Mask, Trade item, Bottle). Added fields: **Age** (Child, Adult, Both; on
  the tile), **Ocarina notes** (on the tile, songs only), **Holds** (on the tile, upgrades only), and **Next in the
  trade** (links to items, shown as "Comes from" on the other side). Upgrades to is on, Made from is off.
  **106 items** sent as one batch and published (Matt's go-ahead).
- **Collectibles** (Hearts and Skulltulas): set up with **Area** (31 areas in game order; the list is grouped by
  it), **Kind** and **Who and when** on each row, plus **You need**, **How to get it** and **Reward** when tapped.
  Deadline, Where and Description are off. **160 rows** ready: 36 Pieces of Heart, 8 Heart Containers, 100 Gold
  Skulltulas, 6 Great Fairies, 10 Big Poes, sent as one batch after the first gap below was fixed, and published (Matt's go-ahead).

## Gaps, worst first

1. **Pasting into a set-up Checklist ignored its fields.** The paste screen offered only Name, Key fact and
   Description, so Area, Kind, How to get it and the rest all came up "Leave out". Download had the same gap. Only
   Characters, Items, Classes and Guides read their fields; an empty Checklist or Timeline fell back to the old
   Collection columns. *Fixed in `src/lib/sheets.ts` (a set-up Checklist or Timeline now uses its fields), with a
   test.*
2. **Batches are invisible in two places that say "nothing is waiting".** The Workshop's "Start here" says "Vote on
   something waiting: Nothing is waiting right now" while a 106-row batch waits, and the Staff room says "Nothing
   waiting in your games". Both count Drafts, not batches. After a reload the Workshop also reopened on "In the
   app", where the batch doesn't show at all, so for a minute it looked lost.
3. **A Builder can't rename a Block or a Page.** I wanted "Collectibles" to become "Gold Skulltulas" with a second
   Block for Pieces of Heart (the game counts them separately). Without renaming, everything stays in one Block
   called Collectibles, on a Page called "Hearts and Skulltulas" that also holds Great Fairies and Big Poes.
4. **One count for the whole checklist.** Ocarina players think in "42 of 100 Skulltulas" and "pieces toward the
   next heart". The ring counts all 160 together, and a list groups by one field only. Grouping by Area answers
   "did I miss anything here?" (the right first question), but I'd like per-Kind counts too, or Kind chips like the
   type chips on Items. *Built 2026-12-01: long grouped Checklists are now a board, with a meter per kind (rewards
   and sets included), Next up and tiles that turn solid (docs/blocks/checklist.md, "The board"). Filters for age,
   night and what you have come next.*
5. **Child and adult is this game's main split, and nothing is built for it.** It isn't a Route (one playthrough
   has both), so I made it a tag. The question players ask is "what can I get here *as a child, right now*?", and
   a Checklist can't filter by a tag. Items have "Who can use it" built in, but as short text, so it can't be a
   filter either; I added my own Age tag instead. *Built 2026-12-02: a Checklist tag can be a filter on the board,
   and a choice can count as others, so Ocarina's "Who and when" shows [Child] [Adult] chips, with "Either age" and
   the night choices under the right one.*
6. **Night-only had no home.** Many Skulltulas only appear at night. With two chips per row, I folded it into one
   tag ("Child, at night"). A third small chip, or a moon on the row, would read better.
7. **Checklist lists can't link to Items.** On Items, a list or links field can point at another Block ("Names
   point at"). On a Checklist it can't, so "You need: Hookshot" is plain text instead of opening the Hookshot.
   *Built 2026-12-02: "You need" points at Items, shows as pieces, the Hookshot lists the 24 collectibles it's
   "Needed for", and "With what I have" filters by the items marked Got it.*
8. **No symbol per Type.** Builders can't choose symbols for tag choices, so all 106 items show initials (DS, DN,
   BB...). A sword, shield, music note, mask, bottle and so on would make the shelf readable at a glance. (Already
   an open question in the Items spec.)
9. **Songs want buttons, not letters.** "Y X A Y X A" works, but the notes are the whole reason someone opens a
   song, and they'd read faster as button icons. They also change by platform (Switch 2 buttons vs the N64's
   C-buttons).
10. **Tile fields are per Block, but Ocarina's types want different things.** Songs need their notes, upgrades
    their capacity, gear the age. Empty fields hide, so it works, but all three tile places went to fields that each
    only one type uses.
11. **Chains have no shape.** The adult trade (11 steps to the Biggoron Sword) and the mask shop both needed a
    custom "Next in the trade" link. It works item to item, but a chain view (Pocket Egg → … → Biggoron Sword in one
    strip) is what a player at step 6 wants.
12. **"Both ways" on a link field is easy to misread.** Ticking it hides the "called on the other side" box and
    makes the link the same in both directions. I ticked it expecting "show it on both items, with a different name"
    and nearly made the trade chain point backwards.
13. **Small bugs:**
    - The Workshop lists all 160 collectibles as "Needs a description", though Description is switched off in the
      Block's Set up, so "160 need help" is noise.
    - Pointing a Checklist's "You need" at Items swaps its Set up example to "Jane Doe: Friend" (a Characters
      example) instead of an item.
    - On the board, a "Not yet" group is headed by the entry's raw value ("Child, at night"); "As a child" or
      "Not for an adult" would read better.
    - After changing Items' type, Set up didn't appear until a reload.
    - In Collectibles' Set up, "Where" was switched off but still took one of the two row places ("The row is full").
    - The paste screen's credit becomes the batch title, so a full credit makes a very long title ("106 new from
      Ocarina remake item list by … and 100% Guides"). A short title and a separate credit would fix it.
    - The chat thread stays "Setting up Items" after you leave Set up and open Paste.
14. **Seen in the app once published:**
    - **Items ignore the Type list's order.** I listed the types in the game's menu order, but the shelf shows
      Item, Equipment, Upgrade, Quest item, Trade item, Song, Bottle, Mask (the order they first turn up).
      Checklists do follow their list's order.
    - **No "game order" sort.** Inside a type it's A to Z, so Bombchu comes before Bombs and the songs aren't in
      the order you learn them. A Builder-set order (like a Timeline's) would match the in-game menu.
    - **Small tiles drop the tile fields.** Item (21) and Upgrade (20) show as small tiles, which only show
      numbers, so Age and Holds vanish there. Only the card sections (16 or fewer) show them.
    - A batch's rows show in a jumbled order in Drafts (the collectibles opened on "Great Fairy by Ganondorf's
      Castle", then "Tombstone chest"), not the sheet's order or by Area, so spot-checking one area is hard.
    - Publishing the 160-row batch gave no sign it was done: the card stayed up and no "now in the app" line came
      for 15 seconds, though the database had all 160 published.
    - A checklist row's details say "154 of 160" for a row near the top: the back and next arrows follow a
      different order than the list grouped by Area, so they jump around instead of walking through an area.
    - Publishing posted "Setting up Items: 106 new from … is now in the app." in the chat: the stale thread name
      and the long title together.
15. **Group order needs a tag.** Where is a Place field, but places have no order, so the list would group A to Z.
    I used an Area tag to get the game's order. A place list with an order, linked to the World map, would do
    both.

## Adding a Characters Page (2026-12-03)

Built as a Builder on Matt's account: a **Characters** Page (short name People, plum) with two Characters Blocks.
**People** (38): Role (Sage, Royal family, Ally, Shopkeeper, Trader, Game host, Helper, Villain), Met as, Where,
What they give you, About, and "Later in the story" as a spoiler field (who turns out to be a Sage, who Sheik is).
**Great Fairies** (6): Who can reach her, Where, Offering, Gift and You need, the last two pointing at Items, so
Din's Fire now says "Given by: Great Fairy at the summit". Facts from Questfern's remake guides; published with
Matt's go-ahead.

1. **Characters assumes a party game.** Five starting fields didn't fit Ocarina (Stats, Community tier, Time of
   arrival, How to recruit, Relationships), and every card has a **"Mark as recruited"** button, which reads oddly
   on a Great Fairy or the Bean Seller. The tick's wording should come from the Block ("Mark as met", "Found").
2. **The standard Page color clashes.** Characters' standard color is berry, but Collect already uses berry here,
   so the Characters Page is plum. A game with both Pages can't follow the one-color-per-Page rule.
3. **A new Page lands at the end**, after Guides, and I didn't find a way to move it next to Items.
4. **A to Z isn't the game's order.** People opens on the Bean Seller. Story order (or grouping by Role first) would
   put Navi, Saria and the Deku Tree up front.
5. **Spoilers inside a tag.** Role "Sage" would give away who becomes a Sage, so those allies say "Ally" and the
   truth sits in a spoiler field. A spoiler on a single tag value would be cleaner.
6. **Great Fairies live in two places.** They're on the Collect checklist (to tick) and on this Page (to read), with
   nothing linking the two entries, so a fix to one won't reach the other.
7. **A list can't link only the names that match.** "What they give you" mixes items (Fairy Ocarina) with other
   things ("A ride from the summit"); pointing it at Items would draw initials pieces for the rest, so it stays
   plain text.
8. **Set up quirks:** a new field silently becomes Short text if you don't pick a kind first, and the Workshop's
   tabs turned into unlabeled icons once the pane got narrow.
9. **No home for the remake's Hall of Fallen Foes** (boss rematches run by the owl). *Done the same day: see Foes
   below.*

## Filling World's Foes (2026-12-03)

World's **Foes** Block was an empty old Collection. I made it a Characters Block (the closest fit; there's no
bestiary Block) and set it up: **Fought as** (beside the name), **Kind** (Boss, Mini-boss, Enemy), **Where**,
**Weak to** (links to Items, "Works on" on the other side), **How to beat it**, **About**, **Leaves you** (links to
Items, "Won from") and **Hall of Fallen Foes** (a tag with the remake's four trials). **45 foes**: 10 bosses, 13
mini-bosses and 22 enemies, from Questfern's remake guides, published with Matt's go-ahead. Every Weak to and Leaves
you name matched an item, so the Longshot now says "Works on: Morpha" and "Won from: Dark Link".

1. **Characters assumes a party, again.** Five of its starting fields went off, "How to recruit" became "How to beat
   it", and Ganon's card has a **"Mark as recruited"** button. A foe wants "Mark as beaten", and the Hall of Fallen
   Foes wants a tick per rematch.
2. **The Kind chips ignore the list's order**: Mini-boss, Enemy, Boss (the order they first turn up), not Boss,
   Mini-boss, Enemy as listed. Same as Items' types.
3. **A to Z opens on Anubis.** Bosses in dungeon order (Gohma first, Ganon last) is how players think of them; the
   Boss chip helps, but inside it Barinade still comes first.
4. **An empty Block sits on top.** World's Places is empty, so on a phone a big "Nothing here yet" fills the first
   screen and Foes starts below it.
5. **One item, several names for "you use it here".** The Megaton Hammer now shows "Needed for" (Collect), "Needed to
   reach" (Great Fairies) and "Works on" (Foes): each Builder named their own side. Set up could show the names other
   Blocks already use, so similar links read alike.
6. **Where is plain text.** "Fire Temple" doesn't open the Fire Temple on the Dungeons Page; a place field that links
   to places would tie Foes, Collect and Dungeons together.
7. **Age can't filter here either.** I made "Fought as" short text beside the name, so the filter only offers Kind and
   Hall of Fallen Foes. For "what will I meet as a child?", it should have been a tag.
8. **The stale chat thread again**: publishing posted "Setting up Foes: 45 new from … is now in the app."

Data notes: Questfern disagrees with itself on Ganon's tail (Biggoron Sword vs Megaton Hammer), and both entries say
so. The Hall counts Wolfos as a mini-boss while the enemy guide calls it a regular foe. Missing so far: Tektites,
Guays, Shell Blades, Stingers, Torch Slugs, Biri and Bari, Tailpasaran, Spikes, Poes (the enemy, not the Big Poes
to collect) and the Gerudo guards who catch you.

## What worked well

- Paste matched every Items column by name on its own, showed "106 new", and previewed each card before sending.
- Set up's live preview made the tile choices obvious, and the tile limit message is clear.
- The choice list editor ("Enter adds it and keeps you here") made 31 areas quick.
- On Items, players can group and filter by my own Age tag ("Group and filter by Age"), with no extra setup.
- The custom trade link reads well both ways: Cojiro shows "Next in the trade: Odd Mushroom" and "Comes from:
  Pocket Cucco".
- Paste matched all ten Foes columns by name, links included, and every foe got a Zelda Wiki link on its own.
- The Profiles view with Kind chips reads like a bestiary: tap Boss and swipe through ten cards, each with what it's
  weak to as item pieces.

## Data notes (for whoever checks the batch)

- **Sources:** Questfern's remake guides (items and upgrades, songs, masks, bottles, Biggoron trade, Heart
  Pieces, Gold Skulltulas, Great Fairies, Big Poes, 100% checklist), Gamertag Mythras (what changed, citing Zelda
  Wiki), 100% Guides and Gaming Reinvented's preview. Game8, Zelda Wiki and Zelda Dungeon refused automated reads.
  Everything is in our own words; each entry names its source.
- **Names follow Questfern**, which drops apostrophes the N64 had (Zora Domain, Goron Ruby, Biggoron Sword,
  Scarecrow Song) and uses the remake's renames (Gerudo Proving Grounds, Mirage Desert, Evil Desert Colossus,
  Ganondorf's Castle). Worth checking against the game.
- **Weaker spots, marked in their text or source:** the 25 temple Skulltulas came from a summary of Questfern's
  page (it cut off), and one Forest Temple spot has no location yet; Age on items is the N64's where remake guides
  don't say; guides disagree on a few things (the fifth bottle, the moat scrub's grotto, Horseback Archery's score,
  the Lost Woods target), and each entry says so.
- **Missing:** the child trade (Weird Egg) chain, the remake's two amiibo masks, where Business Scrub Seeds are,
  dungeon maps, compasses and keys, and Fairy thoughts and grottos.
