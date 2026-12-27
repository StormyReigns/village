# Pokopia · Pokemon: draft batch (2026-12-26)

394 entries, in `pokopia-pokemon.tsv`. Published 2026-12-26 on Pokopia's Pokemon Block, as two batches (200, Bulbasaur to Carkol, and 194,
Coalossal to Cresselia). Nobody has checked them in the game yet.

By Pokédex: Main 307, Event 15, Bubbly Basin 52, Dazzling 20. Forms with their own page count separately. Ditto is left out: that's the player.

## What a player asks

1. **Who can do this job?** Specialty (one or two each).
2. **How do I get this one?** The habitat to build, where, rarity, time and weather; legendaries have their own steps.
3. **How do I keep them happy, and who can share a home?** Ideal habitat, five favorites, a flavor.
4. **Who's left?** Number, and the "Recruited" tick.

## Fields

Specialty, Favorites (tags, several each) · Pokédex, Ideal habitat, Flavor (tags, one each) · Number · Goes underwater (yes or no) ·
Where they appear (list, "Habitat: rarity · time · weather · where") · How to recruit (long text; its name also turns on the "Recruited" tick).

Later: a Habitats Block (what each takes to build), with "Where they appear" pointing at it.

## The Block's gap

A tag holds one value and filters match it exactly, one tag at a time. 183 of these have two specialties and all but Ditto have five favorites.
Built 2026-12-26: tags that can hold several, and filters that combine (`docs/blocks/characters.md`).

## Checked, and still to check

Specialty, ideal habitat and favorites were compared with Bulbapedia for every entry; habitats, times and weather with Vandal's list, main Pokédex only.
The file follows Serebii.

**Corrected 2026-12-26**: the first two batches left Cloud Island out of "Where they appear" wherever Serebii lists it beside one or two towns.
A third batch, `pokopia-cloud-island.tsv` (33 entries, 38 lines), added it and is published. `pokopia-pokemon.tsv` has it too, and no town
differs from Serebii now.

**Settled 2026-12-26** against OP.GG, Dittobase, Pokedexia and others (they may copy each other): the 11 habitats that differed from Vandal
stand as they are, and so does Crobat (night only). Rarities missing from Serebii are Common elsewhere for Gulpin, Goomy, Corviknight and
Poliwrath, and on one site only for Grubbin and Tinkatuff; not added to the file.

Check these in the game:

- **Drednaw's specialties**: ours are Chop and Bulldoze; about half the sites say Crush and Bulldoze.
- **Rain**: Charmander and Charmeleon (ours: any weather; some say not in rain).
- **Time**: Umbreon (ours: any time; some say night only), Espeon (some say not at night), Noctowl's Gently lit bed (some say night only).
- **Peakychu**: OP.GG alone adds a Picnic Set in Palette Town.
- **Kyogre and Manaphy**: steps come from search summaries of Vandal and Nintendo Life, not the full guides.
- **No favorite flavor**: 33 entries (Serebii gives none), mostly Bubbly Basin, Event and Dazzling.

**Event dates** (2026-12-26): `pokopia-event-dates.tsv` puts each of the 15 event entries' event and dates in How to recruit. From Serebii's
[Special Events](https://www.serebii.net/pokemonpokopia/events.shtml), and the same on Nintendo Life, Pokopia Companion and PokopiaCenter, except that Nintendo
Life ends Sableye's a day sooner (May 13). Sent for review 2026-12-26 (15 changes). Published the same day; all 15 are live.

## Sources

[Serebii](https://www.serebii.net/pokemonpokopia/availablepokemon.shtml) (and its [Legendary page](https://www.serebii.net/pokemonpokopia/legendary.shtml)),
[Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/List_of_Pok%C3%A9mon_by_likes),
[Vandal](https://vandal.elespanol.com/en/pokemon-pokopia/pokemon-pokopia-pokedex-all-pokemon-and-how-to-get-them.html).
