// A small Ocarina of Time for the database on this PC (docs/local-database.md): enough people, items, foes and hearts to try every
// Block, in words written for this file. It's test content, not the live game's: nothing here was copied from there.
import type { Entry, FieldDef } from '../../src/data/pages/types.ts';

export interface LocalBlock { key: string; page: string; title?: string; type: string; look?: string; icon?: string; filters?: string[]; fields: FieldDef[]; entries: Entry[] }

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');
/** One entry: its name, its description, what goes in its tags, and its other fields. */
const entry = (name: string, description: string, categories: Record<string, string>, sections: Record<string, string> = {}, more: Partial<Entry> = {}): Entry => ({
  id: slug(name), name, description, categories, source: 'Made up for testing',
  sections: Object.entries(sections).filter(([, text]) => text).map(([label, text]) => ({ label, text })), ...more,
});

// name | met as | role | where | what they're about | what they turn out to be (a spoiler)
const PEOPLE = `
Zelda|Child and adult|Royalty|Hyrule Castle|The princess who asks you to find three stones.|She was closer than you thought all along.
Impa|Child and adult|Guide|Kakariko Village|Zelda's guardian. She teaches the lullaby.|Sage of Shadow.
Darunia|Child and adult|Leader|Goron City|Runs Goron City, and goes ahead of you into the Fire Temple.|Sage of Fire.
Ruto|Child and adult|Royalty|Zora's Domain|The Zora princess. She would like to be carried.|Sage of Water.
Saria|Child and adult|Friend|Kokiri Forest|Your oldest friend, usually found with an ocarina.|Sage of Forest.
Nabooru|Child and adult|Leader|Gerudo Valley|Second in command of the Gerudo, with ideas of her own.|Sage of Spirit.
Rauru|Child and adult|Guide|Temple of Time|The first sage you talk to, in a very blue room.|
Sheik|Adult|Guide|Temple of Time|Turns up with a harp, a song and some advice.|Someone you already know.
Malon|Child and adult|Friend|Lon Lon Ranch|Sings to the horses at the ranch.|
Talon|Child and adult|Shopkeeper|Lon Lon Ranch|Asleep somewhere he shouldn't be.|
Epona|Child and adult|Animal|Lon Lon Ranch|A horse who only listens to one song.|
Skull Kid|Child|Friend|Lost Woods|Wants to play a song together in the woods.|
Mido|Child and adult|Trouble|Kokiri Forest|Stands in the way, on principle.|
Running Man|Child and adult|Challenge|Hyrule Field|Nobody has ever beaten him in a race.|
Cucco Lady|Child and adult|Challenge|Kakariko Village|Allergic to the birds she keeps losing.|
King Zora|Child and adult|Royalty|Zora's Domain|Moves aside, one very small step at a time.|
Dampé|Child and adult|Challenge|Graveyard|Digs holes for a small fee, and races you later on.|
Biggoron|Adult|Craftsman|Death Mountain|Makes the best sword in the game, slowly.|
Owl|Child|Guide|Hyrule Field|Will repeat all of it unless you listen closely.|
Bombchu Seller|Child|Shopkeeper|Hyrule Castle Town|Runs the alley with the moving targets.|
Ganondorf|Child and adult|Trouble|Hyrule Castle|The man bowing at the wrong king.|He gets what he came for.`;

// name | type | what it does | where to get it
const ITEMS = `
Deku Stick|Item|Carries a flame from one torch to the next, and breaks if you swing it.|Drop: Deku Babas
Bombs|Item|Opens cracked walls and annoys Dodongos.|Chest: Dodongo's Cavern
Bombchu|Item|A bomb that drives itself, up walls too.|Shop: Bombchu Bowling
Fairy Bow|Item|Hits far switches, eyes and anything that flies.|Chest: Forest Temple
Boomerang|Item|Stuns foes and brings small things back.|Chest: Inside Jabu-Jabu's Belly
Hookshot|Item|Pulls you to wood and targets.|Quest: Dampé's race
Longshot|Item|The Hookshot, with twice the chain.|Chest: Water Temple
Megaton Hammer|Item|Flattens rusted switches and shields.|Chest: Fire Temple
Lens of Truth|Item|Shows what isn't there, and hides what is.|Chest: Bottom of the Well
Magic Bean|Item|Plant it as a child, ride it as an adult.|Shop: Bean Seller
Farore's Wind|Item|Marks a spot in a dungeon to come back to.|Quest: Fairy fountain in Zora's Fountain
Nayru's Love|Item|A blue shell that nothing gets through for a while.|Quest: Fairy fountain in the desert
Ice Arrow|Item|Freezes foes. The temples never ask for it.|Quest: Gerudo Training Ground
Giant's Knife|Equipment|Very long, and very easy to break.|Shop: Medigoron
Biggoron Sword|Equipment|The long sword that never breaks.|Quest: Trade in the Claim Check
Mirror Shield|Equipment|Sends light and magic back.|Chest: Spirit Temple
Goron Tunic|Equipment|Lets you stand the heat of the volcano.|Shop: Goron City
Zora Tunic|Equipment|Lets you breathe under water.|Quest: Thaw King Zora
Iron Boots|Equipment|Walk along the bottom of a lake.|Chest: Ice Cavern
Hover Boots|Equipment|A moment of walking on nothing.|Chest: Shadow Temple
Magic Meter|Upgrade|What spells and special arrows use up.|Quest: Fairy fountain on Death Mountain
Great Spin Attack|Upgrade|A wider spin, charged for longer.|Quest: Fairy fountain on Death Mountain
Song of Storms|Song|Brings rain, opens hidden grottos and drains a well.|Quest: The man in the windmill
Sun's Song|Song|Turns day to night, and stops the undead where they stand.|Quest: Royal Family's Tomb
Claim Check|Trade item|Proof that a sword is on its way.|Quest: Bring Biggoron his eye drops
Bunny Hood|Mask|Long ears, and somebody who'd pay a lot for them.|Shop: Happy Mask Shop`;

// name | kind | where | what it does | how to beat it
const FOES = `
Gohma|Boss|Inside the Deku Tree|One big eye, and a habit of hanging from the ceiling.|Stun the eye while it's red, then use the sword.
King Dodongo|Boss|Dodongo's Cavern|Rolls around a pool of lava.|Throw a bomb in as it breathes in.
Barinade|Boss|Inside Jabu-Jabu's Belly|Jellyfish around something worse.|Boomerang the jellyfish first.
Phantom Ganon|Boss|Forest Temple|Rides in and out of paintings.|Shoot the one that's getting brighter, then play tennis.
Volvagia|Boss|Fire Temple|A dragon that comes out of the floor.|Hammer the head as it comes up.
Morpha|Boss|Water Temple|The water is the monster.|Pull the core out from a corner.
Bongo Bongo|Boss|Shadow Temple|Plays the drum you're standing on.|Hit both hands, then the eye.
Dead Hand|Mini-boss|Bottom of the Well|Arms first, the rest later.|Let one arm grab you, and wait for it to come up.
Flare Dancer|Mini-boss|Fire Temple|Will not stand still.|Knock out the core and chase it.
Iron Knuckle|Mini-boss|Spirit Temple|Slow, and hits like a door.|Step aside, strike once, step away.
Like Like|Enemy|Many dungeons|Eats shields.|Bombs, from far away.
ReDead|Enemy|Graveyard|Freezes you by looking.|The right song stops them first.
Keese|Enemy|Many dungeons|Bats, some on fire.|An arrow, or a raised shield.
Skulltula|Enemy|Many dungeons|A shield with legs.|Wait until it turns around.`;

// name | kind | area | who and when | what it takes | how to get it
const FOUND = `
Hyrule Field open grotto|Piece of Heart|Hyrule Field|Either age|Bombs|Under a rock near the castle.
Hyrule Field diving spot|Piece of Heart|Hyrule Field|Child||At the bottom of the pond.
Lon Lon Ranch tower|Piece of Heart|Lon Lon Ranch|Child||Behind the crates in the last building.
Kakariko rooftop|Piece of Heart|Kakariko Village|Adult|Hookshot|Up on the roofs, then a jump.
Dampé's race in under a minute|Piece of Heart|Graveyard|Adult|Hookshot|Beat your own first time by a little.
Graveyard digging|Piece of Heart|Graveyard|Child||Keep paying until something good comes up.
Water Temple 2F cracked wall|Gold Skulltula|Water Temple|Adult|Bombs|Lower the water first.
Lakeside laboratory|Piece of Heart|Lake Hylia|Adult|Iron Boots|Touch the bottom of the tank.
Lake Hylia fishing|Piece of Heart|Lake Hylia|Either age||One good catch.
Sacred Grove east wall|Gold Skulltula|Sacred Forest Meadow|Adult, at night|Hookshot|High on the wall, after dark.
Lost Woods bridge|Gold Skulltula|Lost Woods|Child|Magic Bean|In the soft soil.
Lost Woods target|Piece of Heart|Lost Woods|Child||Hit the middle three times.
Kokiri house|Gold Skulltula|Kokiri Forest|Child, at night||On the back wall of a house.
Kokiri shop soil|Gold Skulltula|Kokiri Forest|Child|Magic Bean|In the soft soil by the shop.
Castle gate tree|Gold Skulltula|Hyrule Castle|Child||Roll into the tree.
Castle grotto|Gold Skulltula|Hyrule Castle|Child|Song of Storms|Play the song by the big tree.
Goron City maze|Gold Skulltula|Goron City|Child|Bombs|In a crate deep in the maze.
Goron City spinning pot|Piece of Heart|Goron City|Child|Bombs|Three smiles in a row.
Death Mountain ledge|Piece of Heart|Death Mountain|Either age||Drop down above the cavern's door.
Volcano wall|Gold Skulltula|Death Mountain|Adult, at night|Megaton Hammer|Behind the red boulder.
Zora's River pillar|Piece of Heart|Zora's River|Either age||Carry a bird across.
Frog choir|Piece of Heart|Zora's River|Child|Song of Storms|Play for the frogs.
Frozen waterfall|Gold Skulltula|Zora's Domain|Adult, at night||Beside the ice.
Shadow Temple blades|Gold Skulltula|Shadow Temple|Adult|Hover Boots|Past the spinning blades.
Bowling prize|Piece of Heart|Hyrule Castle Town|Child|Bombchu|The second prize.
Dog lady|Piece of Heart|Hyrule Castle Town|Child, at night||The white one.
Valley waterfall|Piece of Heart|Gerudo Valley|Either age||Float down behind the water.
Valley crate|Piece of Heart|Gerudo Valley|Adult|Longshot|On the ledge across the gap.
Archery first prize|Piece of Heart|Gerudo Valley|Adult|Fairy Bow|A thousand points.
Desert colossus arch|Piece of Heart|Desert Colossus|Adult|Magic Bean|Ride the plant to the arch.`;

const rows = (text: string) => text.trim().split('\n').map((l) => l.split('|').map((x) => x.trim()));

export const BLOCKS: LocalBlock[] = [
  {
    key: 'people', page: 'characters', title: 'People', type: 'characters', icon: 'Users', filters: ['Role or class'],
    fields: [
      { key: '@tier', label: 'Community tier', kind: 'tier', off: true },
      { key: 'Age', label: 'Met as', kind: 'text', beside: true },
      { key: 'Role or class', label: 'Role', kind: 'tag' },
      { key: 'Location', label: 'Where', kind: 'place' },
      { key: '@description', label: 'Description', kind: 'longtext' },
      { key: 'Later on', label: 'Later on', kind: 'longtext', spoiler: true },
    ],
    entries: rows(PEOPLE).map(([name, met, role, where, about, later]) => entry(name, about, { 'Role or class': role }, { Age: met, Location: where, 'Later on': later })),
  },
  {
    key: 'items', page: 'items', title: 'Items', type: 'items', icon: 'Backpack', filters: ['Type'],
    fields: [
      { key: 'Type', label: 'Type', kind: 'tag', choices: ['Item', 'Equipment', 'Upgrade', 'Song', 'Trade item', 'Mask'].map((name) => ({ name })) },
      { key: 'What it does', label: 'What it does', kind: 'longtext' },
      { key: 'Where to get it', label: 'Where to get it', kind: 'list', sources: [{ name: 'Chest', symbol: 'Package' }, { name: 'Shop', symbol: 'Store' }, { name: 'Quest', symbol: 'ScrollText' }, { name: 'Drop', symbol: 'Swords' }] },
    ],
    entries: rows(ITEMS).map(([name, type, does, from]) => ({ ...entry(name, '', { Type: type }, { 'What it does': does, 'Where to get it': from }), description: undefined })),
  },
  {
    key: 'foes', page: 'world', title: 'Foes', type: 'characters', icon: 'Swords', filters: ['Role or class'],
    fields: [
      { key: '@tier', label: 'Community tier', kind: 'tier', off: true },
      { key: 'Role or class', label: 'Kind', kind: 'tag' },
      { key: 'Location', label: 'Where', kind: 'place' },
      { key: '@description', label: 'Description', kind: 'longtext' },
      { key: 'How to recruit', label: 'How to beat it', kind: 'longtext' },
    ],
    entries: rows(FOES).map(([name, kind, where, about, how]) => entry(name, about, { 'Role or class': kind }, { Location: where, 'How to recruit': how })),
  },
  {
    key: 'collectibles', page: 'collectibles', title: 'Collectibles', type: 'checklist', icon: 'Trophy',
    fields: [
      { key: 'Before', label: 'Deadline', kind: 'when', off: true },
      { key: 'Area', label: 'Area', kind: 'tag', group: true, board: 'always' },
      { key: 'Kind', label: 'Kind', kind: 'tag', count: true, choices: [
        { name: 'Piece of Heart', every: 4, makes: 'Heart' },
        { name: 'Gold Skulltula', rewards: [{ at: 5, what: 'A bigger wallet' }, { at: 10, what: 'A stone that hums near secrets' }] },
      ] },
      { key: 'Who', label: 'Who and when', kind: 'tag', filter: true, choices: [
        { name: 'Child' }, { name: 'Adult' }, { name: 'Child, at night', also: ['Child'] }, { name: 'Adult, at night', also: ['Adult'] }, { name: 'Either age', also: ['Child', 'Adult'] },
      ] },
      { key: 'You need', label: 'You need', kind: 'links', to: 'items', back: 'Needed for' },
      { key: '@description', label: 'Description', kind: 'longtext' },
    ],
    entries: rows(FOUND).map(([name, kind, area, who, need, how]) => entry(name, how, { Area: area, Kind: kind, Who: who }, { 'You need': need })),
  },
  {
    key: 'story', page: 'story', title: 'Dungeons', type: 'timeline', icon: 'Flag',
    fields: [{ key: 'Where', label: 'Where', kind: 'place' }, { key: '@description', label: 'Description', kind: 'longtext' }],
    entries: ['Inside the Deku Tree|Kokiri Forest', "Dodongo's Cavern|Death Mountain", "Inside Jabu-Jabu's Belly|Zora's Fountain", 'Forest Temple|Sacred Forest Meadow',
      'Fire Temple|Death Mountain', 'Water Temple|Lake Hylia', 'Shadow Temple|Graveyard', 'Spirit Temple|Desert Colossus']
      .map((l) => l.split('|')).map(([name, where], i) => entry(name, 'Bring something to light the way.', {}, { Where: where }, { order: i + 1 })),
  },
  {
    key: 'places', page: 'world', title: 'Places', type: 'collection', look: 'map', icon: 'MapPin', filters: ['Region'],
    fields: [{ key: 'Region', label: 'Region', kind: 'tag' }, { key: '@description', label: 'Description', kind: 'longtext' }],
    entries: ['Kokiri Forest|Forest', 'Lost Woods|Forest', 'Hyrule Field|Plains', 'Lon Lon Ranch|Plains', 'Kakariko Village|Mountain', "Zora's Domain|Water", 'Lake Hylia|Water', 'Gerudo Valley|Desert']
      .map((l) => l.split('|')).map(([name, region]) => entry(name, 'Worth a second look at night.', { Region: region })),
  },
  {
    key: 'how-to', page: 'guides', title: 'How to', type: 'guide', icon: 'BookOpen', fields: [],
    entries: [
      entry('Get the Biggoron Sword', 'A long trade between people all over the map, against the clock.', {}, { Steps: 'Hatch the egg and wake someone up.\nCarry each thing to the next person.\nBring the last one up the mountain and wait.' }),
      entry('Cross the Lost Woods', 'Follow the music.', {}, { Steps: 'Stand in each tunnel and listen.\nGo where it is loudest.' }),
    ],
  },
];
