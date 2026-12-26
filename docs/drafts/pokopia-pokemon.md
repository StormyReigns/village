# Pokopia · Pokemon: draft batch (2026-12-26)

394 entries, **not posted anywhere**, in `pokopia-pokemon.tsv`. Nobody has checked them in the game. Waiting on one change to the
Characters Block (below), then they can go in as two pasted batches (200 rows at most each).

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
The file follows Serebii. Check these in the game:

- **Drednaw's specialties**: Serebii says Chop and Bulldoze, Bulbapedia says Crush and Bulldoze.
- **Habitats differ** (Serebii / Vandal): Crobat, Mime Jr., Mr. Mime, Mosslax, Noivern, Peakychu, Politoed, Poliwag, Tangrowth, Toxtricity (Amped), Weezing.
  Some may be other names for the same habitat, or Vandal's page mixing up two forms that share a number.
- **Time or weather differ**: Charmander, Charmeleon (Vandal: not in rain), Crobat, Noctowl, Espeon and Umbreon (Vandal: day only, night only).
- **No rarity given**: Gulpin, Goomy, Grubbin, Poliwrath, Corviknight, Tinkatuff.
- **Kyogre and Manaphy**: steps come from search summaries of Vandal and Nintendo Life, not the full guides.
- **Event entries** (15): the file doesn't say when each event runs.

## Sources

[Serebii](https://www.serebii.net/pokemonpokopia/availablepokemon.shtml) (and its [Legendary page](https://www.serebii.net/pokemonpokopia/legendary.shtml)),
[Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/List_of_Pok%C3%A9mon_by_likes),
[Vandal](https://vandal.elespanol.com/en/pokemon-pokopia/pokemon-pokopia-pokedex-all-pokemon-and-how-to-get-them.html).
