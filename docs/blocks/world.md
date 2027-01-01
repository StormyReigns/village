# Block: World (Places and Foes)

**Status:** Building (2026-11-09): slice 1, the real map, live (6dd6e9e); SQL applied by Matt 2026-11-09 · **Chat:** `Village · Block: World` ·
**Mockup:** none yet · **Code today:** `src/components/app/MapBlock.tsx` (the "map" look of a
Collection), the "rows" look in `Blocks.tsx`, starter data in `src/data/pages/fortunes-weave.ts`
(`places()`, `foes()`) · **Live on:** Fortune's Weave · World (Dungeons and places, 28; Foes, 6);
Ocarina of Time · World (Places and Foes, empty)

World is the teal Page, symbol MapPin. Today it holds two first-version Collections. This file
designs them properly, the way Characters and Items were: two Block types, **Places** and
**Foes**, laid out by builder-set fields (`src/lib/fields.ts`), linked to each other and to the
rest of the app.

## What it's for

The "where?" Page. A player picks it up between battles or at the door of a dungeon: to choose
where to go next, to see what a place holds before going in (or to check they didn't miss
anything on the way out), and, when something keeps beating them, to look up that foe. It's
also where a completionist keeps score: which places are cleared, which duels are won.

### The moments (from the intuitive-design steps)

| | At the door: "what's in here?" (primary) | Free time: "where should I go next?" | Losing: "how do I beat this?" | Keeping score: "what's left?" |
|---|---|---|---|---|
| **Trigger** | About to enter a dungeon, or just left one and wonders if they missed a chest | Finished a chapter; has free turns to grind, loot or recruit | Lost to a boss or a duel, or one appeared on the map | Late game, or between routes |
| **State** | Focused, wants a quick list | Relaxed, a bit unsure what's worth the time | Frustrated, wants the one trick | Relaxed, methodical |
| **What they know** | The place's name, from the map in the game | Their party's level, what they still need (an item, a recruit) | The foe's name on screen, sometimes only "the giant" | Roughly what they've done |
| **Surroundings** | Game paused on the world map | On the couch, game paused | Retry screen, controller in hand | Game paused, or not playing at all |
| **Done looks like** | Knows the chests, materials, foes and anything missable there; goes in | Picks a place that fits their level and gets them something they want | Knows its weakness and what to bring | Sees what's left and where |
| **Time** | 10 to 20 seconds | Under a minute | Under 30 seconds | A minute or two |

Real-world signal (general knowledge of how players ask, not a fresh study): players ask by
place and level ("what level for Nemea Cavern", "best place to farm Lunar Stone", "where do I
go after chapter 9"), and by the foe in front of them ("how to beat the giant", "Dread Warrior
locations"). The usual complaints about wikis: a place's page lists its lore before its
chests, the foes and items for a place are on other pages you have to cross-check, and
there's no way to tick off what you've done, so players keep their own spreadsheets.

What this means for the design:
- **A place leads with what's there**: chests, materials, foes, people, and anything you can
  miss, before any description.
- **Typed once, shown everywhere.** If an item's "Where to get it" names Nemea Cavern, or a
  foe's "Where" does, the place shows it under "Found here" by itself, the way "Used to make"
  works out on Items. Nobody types the same fact twice.
- **"Where next" is one glance.** Above the map, the next few places you haven't cleared,
  lowest level first, on your route.
- **The foe card leads with the answer**: weak to, how to beat it, what to bring, before stats.
- **Ticks are the score.** "Cleared" on places and "Beaten" on foes fill in the map and the
  list, saved like every other tick (on the device, and in the account when signed in).

## What a player sees

### Places Block

- **Map** (the default): region tiles on map paper, as today (our own rough layout, never the
  game's map art), each tile filling in as its places are cleared, with "2 of 3 cleared" and a
  level range. Tap a region for its places.
- **Next up**: a short strip above the map, "Next up for you", with the two or three lowest-level
  places that aren't cleared yet (on the player's route), each a piece with its name and level.
  Hidden once everything is cleared.
- **The places as cards** in one row under the map (Build 80; replaces the List view): "The places under the map", below.
  The Page's search looks in names and in everything that's there ("Lunar Stone" finds the places that have it).
- **One place** (the full view, the Characters card's parts): the piece (game art when there is
  some, else the region's or type's symbol, else initials), the name, "Lv 23" beside it, Region
  and Type as pills, "Opens: Part II" with a clock, the Cleared tick, then the fields in the
  builders' order: Missable first in a red box (like a guide's Watch out), Chests, Materials,
  then **Found here** (worked out): Foes, People and Items that name this place, as small
  pieces, tappable. Then About, and Videos.

### Foes Block

- **List** (the default): rows: piece, name, where, and "Weak to" as small pills. Filter chips by
  Kind (Boss, Duel, Regular...). A Beaten tick on each row.
- **One foe**: the piece, the name, "Lv 18" beside it, Kind as a pill, "Where: Dione Fort" with a
  pin (tappable to the place), the Beaten tick, then How to beat (the answer), Weak to, Bring,
  Drops (tappable to the item), Reward, and Stats (off by default). Then Videos.

## Fields

### Places (`PLACE_FIELDS`, all optional)

| Field | Key | Kind | On by default | Where it shows |
|-------|-----|------|---------------|----------------|
| Region | `Region` | tag | yes | a pill; groups the map tiles |
| Type | `Type` | tag (Dungeon, Town, Fort, Cave...) | no | a pill; filter chips |
| Suggested level | `Level` | number | yes | beside the name; the map's ranges; Next up |
| Opens | `Opens` | when ("Part II", "after Ch 8") | no | under the name with a clock |
| Missable | `Missable` | list | yes | a red box, first |
| Chests | `Chests` | list | yes | its own heading |
| Materials | `Materials` | list | yes | its own heading |
| Shops and services | `Shops` | list | no | its own heading |
| About | the entry's description | long text | yes | after the lists |
| Found here | (worked out) | foes, people, items naming this place | always | after the lists |

### Foes (`FOE_FIELDS`, all optional)

| Field | Key | Kind | On by default | Where it shows |
|-------|-----|------|---------------|----------------|
| Kind | `Kind` | tag (Boss, Duel, Regular...) | yes | a pill; filter chips |
| Level | `Level` | number | no | beside the name |
| Where | `Where` | place (names a place in the Places Block) | yes | under the name with a pin, tappable |
| How to beat | the entry's description | long text | yes | first |
| Weak to | `Weak to` | list | yes | pills on the row; its own heading |
| Resists | `Resists` | list | no | its own heading |
| Bring | `Bring` | list | no | its own heading |
| Drops | `Drops` | list (names items) | yes | its own heading; item names tappable |
| Reward | `Reward` | list | no | its own heading |
| Stats | `@stats` | chart | no | number boxes |

Builders can add their own fields of any kind, as in Characters and Items.

Fortune's Weave today maps across without moving anything in the database: a place's "What's
there" lines split into Chests and Materials (they're already "Chests: …" and "Ores: …"), its
"Lv 23" becomes Level, and a foe's `stat` (where) becomes Where and its "Weak to" stays.

## Builders

As in Characters and Items: **Set up** on a Places or Foes Block opens the field setup on the
Workbench, with a sample place ("Old Mine") or foe ("Cave Troll") as the preview. Adding or
fixing a place or foe uses the same entry form. Moderators save setups; anyone else signed in sends one as a Draft for votes (2026-11-21, docs/workshop.md).

## Framing the map (2026-12-13)

Matt: "I just tried to upload a map to Zelda and had no options." A map picture now gets a framing step, like an
entry's picture (docs/workshop.md, "Framing a picture"), shaped for a map: it opens right after an upload, and
again from **Straighten and frame** (first called "Adjust framing") in the map editor. The whole picture shows with a box over it, the rest dimmed:
drag the box's edges or corners to trim it, drag inside it to move it (arrow keys too), **Turn left** and
**Turn right** a quarter at a time, **Reset**. The pins already placed show as dots, and the view says how many
fall outside the box. Code: `src/app/g/[game]/workshop/MapFramer.tsx`; it can be tried without signing in on
`/lab/map` ("Straighten and frame"), which the smoke test uses.

- **Kept as settings, never cut.** The Block's map keeps `crop: { x, y, w, h, turn }` beside the picture (percent of
  the picture as uploaded; turn 90, 180 or 270), read through `cleanCrop` in `src/lib/world-map.ts`. The whole
  picture, not turned, is no framing.
- **Pins never move.** They stay in percent of the whole picture (unchanged, as agreed). The map draws the framed
  part (`MapCanvas` turns pins in with `toShown` and taps out with `fromShown`), so reframing never shifts a
  pin on the world; a pin outside the box just doesn't show until the box takes it in again.
- **Why no zoom or free turn**, unlike an entry's picture: a map is its own frame and players zoom it themselves;
  only trimming edges and righting a map on its side are needed.
- Moderators save it with the map; a Builder's map Draft carries it, and publishing keeps it
  (`20261213000000_map_framing.sql`, run by Matt 2026-12-13). "What changes"
  says "Map framing".
- A turned map is drawn with a CSS turn (only then). The 2026-11-14 iPhone note below is about big transformed
  pictures, so a turned map on an iPhone is still to check.

## Straightening, labels and zones (2026-12-13)

Matt: maps need two more tools, "straightening a skewed map, and adding labels and zones. No AI." Built on the framing
above, not instead of it. Try it without signing in on `/lab/map`: "On a table" is the sample map photographed at a
slant (`public/lab/table-map.jpg`, made by `scripts/build-lab-table-map.ts`), with a Clean, Pixel and Fantasy switch; the
sample keeps what you do on this device, and the smoke test uses it.

**Straighten** (the first step of the framing view, before trim and turn; `MapFramer.tsx`). Four yellow handles start
on the picture's corners; a Builder drags each onto the map's own corner, with a magnifier above the finger (four times
closer, a cross on the exact spot) so a corner lands precisely on a phone. Arrow keys nudge a corner. The shape between
them is made flat (a perspective transform: `squareToQuad`, `straightener` in `src/lib/world-map.ts`). Its
width-to-height is guessed from the corners (`guessRatio`: Zhang and He's whiteboard method, which works out the camera
from the slant; the plain side lengths when it's straight on) and a **Shape** slider adjusts it, with "Shape from the
corners" to go back to the guess. A small "Made flat" preview updates as the corners move. A straight scan leaves the
corners where they are, which is no straightening, so existing maps look exactly as before.

- **Kept as**: `map.straight = { corners, picture, w, h }`: the four corners in percent of the original upload (top left,
  top right, bottom right, bottom left), and a flat copy beside the original, which is never touched. Order: straighten,
  then trim, then turn; `map.crop` is in percent of the flat copy when there is one.
- **Why a saved flat copy, not drawn live** (Matt asked). Drawing it live means either a CSS 3D transform on the big
  picture or redrawing it on a canvas on every visit. The 3D transform is the kind of transformed picture iPhones
  sometimes don't draw at all (the 2026-11-14 blank map), goes soft when zoomed, and isn't carried into "Copy as image"
  (which redraws the page as a picture) or a share card (drawn on the server). A canvas redraw costs every player's
  phone a second or more on each visit. So the flat copy is made once, in the Builder's browser when the map is saved
  (`src/lib/straighten.ts`: each pixel read from inside the corners, smoothly between its four neighbours, up to 4096 px on
  its longer side, WebP), and uploaded to map-pictures. Everywhere else it's an ordinary picture: sharp on a phone,
  copied as is, usable by a share card. The cost is one more picture in storage per straightening.
- **Pins, labels and zones never move**: all of them stay in percent of the original upload and go through the corner
  math (`onMap`, `offMap`). Moving a corner later keeps every one on its place on the world; one outside the corners
  just doesn't show. (Straight lines stay straight under this math, so a zone's outline keeps its shape.)

**Labels** (`map.labels`, up to 200): words at a spot, like a pin: region names, landmarks, notes. Each has words (60
characters), a size (Small 11px, Medium 14px, Large 20px in capitals, growing a little as the map is zoomed in, up to
about twice), an angle (-90° to 90° in the editor, as it reads on screen, so turning the map doesn't tilt the words), and a
color: Ink, White, or a Page color (the skin's shade of it). Every label has a halo, white behind dark colors and ink behind
White and Sun, so it reads on any map. Players see them as words, not buttons.

**Zones** (`map.zones`, up to 60): named areas. "Draw a zone", tap its corners on the map, then tap the first point (it
pulses once there are three) or Finish; Undo point and Cancel while drawing. A zone has up to 300 points (Matt,
2026-12-14: 80 ran out on a winding region and taps just stopped working; 20261216000000_zone_points.sql). The count
shows while drawing ("42 of 300 points", bold in the last 20), and at 300 the editor says so and points to Finish. Each has a name, a color, and optionally an
entry it's about (any entry in the game, picked from a list grouped by Block: a region's page, a place). Zones are drawn
under the pins and labels: a light wash of their color with a dashed edge over a faint white one. A player who taps a zone
(not a pin) gets a small card over the map: its name, **Open** (the entry, in a pop-up on top, like other links) and **Only
pins here**, which filters the pins to those inside it, shown in the yellow filter banner with Show all, like groups.

**The layer switch**: a Layers button under the magnifier (only when a map has labels or zones) shows or hides Pins,
Labels and Zones. A view setting: every visit starts with all three, and while one is hidden a "Hidden: labels · Reset"
chip says so under the map.

**Editing** (the Workshop's map editor, `MapSetup.tsx`): tabs **Pins · Labels · Zones** decide what a tap on the map
does (`MapLayerEditor.tsx`). Labels: tap the map to add one (its words ready to type), pick one on the map or in the list
to change it, tap again to move it. Zones as above; pick one by tapping it. Labels and zones save with the map, like the
framing: moderators **Save map**, Builders **Submit map for votes** (a setup Draft), and publishing keeps them
(`20261214000000_map_layers.sql`, run by Matt 2026-12-13). "What changes" names each: "Straightens the
map", "Adds the label “The Ashpeaks”", "Renames the zone “Greenmere” to …", "Links the zone … to an entry", "Removes the
zone …". A new picture of the same area keeps its labels and zones (like pins); its straightening and framing start over.

**Checked** (2026-12-13): unit tests for the corner math, the shape guess, and tidying labels and zones
(`world-map.test.ts`); What changes (`setup-draft.test.ts`); ten database checks (`setup-check.mjs`); and the smoke test
"a map photographed on a table…" at computer and phone width: straighten by dragging the corners, a pin lands on its place
on the flat map (within 2%), add a label and a zone, reload, everything is where it was, tap the zone, then the Fantasy
skin. Not yet checked on a real iPhone, or with a real photo of a game's map.

### After Matt tried it (2026-12-13, same day)

- **Zones show only under the mouse** ("I don't want them to show until I mouseover them"). A zone appears, with its name
  on its top edge, while the mouse is over it, and stays once tapped (phones have no mouse: a tap shows it and its card). A
  **Show all zones** button (the shapes symbol, under the magnifier) shows every zone; it's a view setting, so each visit
  starts with zones hidden, and a chip under the map says "All zones shown · Reset" while it's on. The Layers button now
  covers pins and labels only. The editor always shows every zone.
- **A real map palette** ("a basic yellow and red aren't really there"): twelve fixed colors (red, orange, yellow, green,
  teal, blue, purple, pink, brown, gray, black, white, `MAP_PALETTE`), the same in every skin, for labels, zones and pins.
  The first names (ink, paper and the Page colors, used by Ocarina's seven zones) are read as their nearest new color.
- **Map changes are a Draft for everyone** ("it wouldn't show in my drafts or on the app"): the picture, framing, labels,
  zones and pin look go in with **Submit map** as one Draft, moderators too, who publish it from Drafts. There's no direct
  save any more (it changed the map with no Draft, and its refresh could miss).
- **Pins never take the skin's colors** (a yellow pin turned white on yellow in a skin): fixed colors, ink edge and symbol
  on light colors, white on dark. **Pin look** (Pins tab): a palette color and Small / Medium / Large for every pin on the
  map, seen at once under Players see, saved with the map (`map.pinStyle`).
- **New places from the Pins tab** ("rather than going back and forth between the 2 block editors"): **New place** asks
  for a name and, optionally, its region and group, picks it, and the next tap places it. It's kept on the device with the
  pins and sent with them (in the same batch), as a new entry for votes; its card can be filled in later. A new place not
  sent yet can be removed from the list.
- **Labels have their own look, never the skin's** ("the font in What Players See doesn't match"): a font (Classic, a
  serif; Clean, Rubik; Fantasy, Cinzel; Pixel), a size (Tiny to Huge), an effect (Outline, Shadow, Glow, Plain), Capitals,
  an angle and a palette color, with a preview in the editor. A new label starts like the last one, so a set of region
  names match. Labels from before read as Classic with an Outline.
- The migration (`20261214000000_map_layers.sql`, changed after its first run; the new version run by Matt 2026-12-13) keeps the pin look, the label options and the palette too.

## Checked (2026-11-09)

On the production build, with the sample page (`/lab/map`), at desktop and phone (375 px) sizes:
the map fits the Block with no sideways scroll; tapping a pin zooms to it and shows its card
(Cleared, Open); a group of close pins splits in one tap; zoom, Fit and full screen (Escape closes
it) sit in a row under the map, so they never cover a pin; mouse drag moves the map and the wheel
scrolls the page with a "Hold Ctrl" hint; on touch, one finger scrolls the page with a "Use two
fingers" hint and two fingers zoom (checked with made-up touches; a real phone is still to try);
spoiler places have no pin until shown. Fortune's Weave · World is unchanged (region tiles) until a
map picture is saved; the Workshop's Map button and `?pins=` open the editor. Not yet checked, as
they need a signed-in moderator and the SQL: uploading and saving a picture, sending pins as
Drafts, and the place form's "Where on the map".

## Decisions

- 2026-11-09: a real map: one picture per Places Block that Builders choose, with a pin for
  each place that opens its card (Matt). The pin is the place itself (it keeps its own spot), so
  there's no separate list of IDs to keep matched. Why: players expect a map that looks like
  the game's, and a pin that can't lose its card can't go stale.
- 2026-11-09: the build doesn't depend on what the picture is, game map or scribble (Matt).
  What matters is that it's usable inside the Block it's on.
- 2026-11-09: tools as one magnifier over the map, not a row under it (Matt): less in the way.
- 2026-11-09: full screen sits over everything, straight under the page's body (on phones the
  pin's card was hidden behind the page), and "Open" on a pin's card leaves full screen so the
  place opens in front (Matt found both).
- 2026-11-09: pins are yellow pieces with an ink edge and an ink symbol; a cleared place is ink
  with a white edge and a yellow tick; the picked one is bigger with a white glow (Matt: the white
  split outline looked choppy and cheap on a map; this reads on any picture). The group chips use
  the Profiles strip's scroller (arrows, wheel, no bar), with room so nothing is cut off.
- 2026-11-09: tapping a pin no longer zooms (Matt: "a little clunky"): the map glides only when the
  pin is near an edge (or under the tray in full screen), keeping its zoom; every move (zoom
  buttons, Fit, a count, a place opened from a link, which still zooms in) eases over a third of a
  second instead of jumping.
- 2026-11-09: the pin's card is now the place's tray (Matt): it slides up from the bottom of the
  screen showing only its top (name, group, region, level, Cleared); drag it up, tap it, or tap
  the pin again for the whole place (its details, videos, what's here), drag down to tuck it away
  or further to close. (Replaced 2026-12-25, below.)
- 2026-12-31 (Build 80, Matt: "I can see the map while I scroll"): the places are a row of cards under the map; the List view and its switch are gone.
- 2026-12-25 (Build 48, Matt: "It should just open the whole card"): a pin opens the place's full card, the one its card under the map
  opens, pencil included; the tray and its "Open the full card to fix it" are gone. The map stays put behind it,
  in the page or full screen: no glide for a pin near an edge, none when the card's arrows step to another place, and
  closing the card (X, Back, Escape) returns to the same spot and zoom, the place still lit (Build 80), still in full screen if it was. A place opened
  from a link still centers and zooms in on its pin. A fix from the map is 3 taps: pin, pencil, Post. Test:
  `e2e/map-pins.spec.ts`.
- 2026-11-14: the map picture is drawn at its size on screen (left, top, width, height), not moved
  and scaled with a CSS transform. Why: on Matt's phone the picture sometimes went blank and stayed
  blank through refreshes, a known iPhone Safari problem with big transformed pictures in rounded
  boxes. If the picture ever fails to load, the map says so with "Try again" instead of a blank box.
- 2026-11-09: placing pins in full screen (Matt: "select from list + pin efficiently"): a "Full
  screen" button over the Workshop's map; in full screen the places sit in a strip under the map,
  the picked one in yellow, those not on the map yet first. The editor starts on the first place
  not on the map, and placing a pin moves on to the next, so a whole map is a tap per place.
- 2026-11-09: Groups on places, one each, a kind of place separate from Region; the map filters by
  several at once; a filter is loud and never remembered (Matt). Why: nobody should wonder where a
  place went. Fortune's Weave's places got their Group from their names
  (`20261110120000_place_groups.sql`, reviewed by the hub); Beast's Path and Dragonbone Tangle are
  left for the community rather than guessed.
- 2026-11-09: the map is the first slice (Matt). Each pin is a Draft (Matt), so the community
  can place and fix pins like any other fact.
- 2026-11-14: placing pins on desktop (Matt: the list felt randomly sorted, a slip was hard to
  take back, and 26 pins hit "20 Drafts an hour"). The list is A to Z and doesn't reorder as you
  place, with the region under each name and a find box; Undo sits beside the instruction and
  names what it undoes (Ctrl+Z too); "Take it off" removes a pin. Submit sends two or more pins as
  one batch, which counts as one Draft, and opens it in Drafts. Each pin is still its own Draft
  inside the batch, so anyone can set a wrong one aside.
- 2026-12-13: straightening, labels and zones (Matt). Straightening saves a flat copy beside the original rather than
  drawing it live, so it's sharp on a phone and works in "Copy as image" and share cards; pins, labels and zones stay in
  percent of the original upload, so moving a corner never moves them. Labels have no outline of their own but a halo;
  zones sit under pins and labels; tapping a zone offers "Only pins here", built since it's a small filter.
- 2026-12-13: after trying straightening, labels and zones (Matt): zones show under the mouse with a Show all toggle; a fixed
  map palette for labels, zones and pins; every map change is a Draft, moderators' too; pins and labels never take the
  skin's fonts or colors; a pin look per map; new places can be added from the map editor's Pins tab.

## Open questions (for Matt)

1. Which moment comes first: "what's in this place?" (drafted as primary), "where next?", or "how
   do I beat this?"
2. Places and Foes as two proper Block types on the fields system (drafted), or one World Block?
3. The map: keep region tiles as now, or let builders arrange the tiles roughly like the game's
   geography (still our own drawing)?
4. Ticks: Cleared per place and Beaten per foe (drafted), or also a tick per chest?
5. First slice: Places first (map, Next up, the place card with Found here and Cleared), then
   Foes in slice 2?
6. **Foes as a Characters Block first?** (Matt's Ocarina early-Builder review, 2026-11-21.) Before
   building Foes as its own type, try it as a Characters Block with Set up fields: Weakness (list),
   Where (a place link), and a Boss tag. Builders can make that today without us; a separate type is
   only worth it for what Characters can't do (the Beaten tick, Found here on places, Drops linking
   to items). No World Block chat was open to ask, so it waits here. (2026-11-21: an empty Collection, like
   Ocarina's Foes, can now become a Characters Block with the Type button in the Workshop.)

## The real map (Matt's idea, 2026-11-09, being worked out)

Matt: a scrollable map matching the game, with pins Builders place, each opening the place's
card. Proposed shape:
- **One map picture per Places Block**, set by moderators, scrollable and pinch-zoomable
  (likely Leaflet, the usual tool for game maps; huge maps get cut into tiles later).
- **The pin is the place.** No separate ID list to match up: on a place's card in the Workshop,
  "Put it on the map", tap the spot. The place keeps its spot as a percentage of the picture,
  so moving a pin is an ordinary Draft and a pin can never lose its card. Short labels (A1, B2)
  can be worked out from the region and order if wanted.
- **Pins are small pieces**: the split outline until cleared, solid after (the brand's "solid
  = done"). Close pins merge into a count when zoomed out, so pieces never touch. Tap a pin for
  the place's card (the entry panel, a sheet on phones).
- Without a map picture, the region tiles stay as they are.
- **Any picture works** (Matt, 2026-11-09): the build doesn't care whether it's the game's map
  or a scribble. Builders choose it; what's allowed is a community and moderation matter, like
  any other upload.

### Usable inside the Block (Matt: "what matters is that it be usable within the block it's applied to")

The map is the Places Block's Map view, inside its white panel like any other view, not a
separate page. So it has to work in that space on a computer and on a phone:
- **Fits the panel.** It opens showing the whole picture at the panel's width, at a set
  height (about two thirds of the screen on a phone), so the rest of the Page is still there
  below it.
- **Never traps the page.** On a phone, one finger scrolls the page as usual and two fingers
  move and zoom the map ("Use two fingers to move the map" shows if someone tries one), the
  way maps embedded in pages work. On a computer, drag moves it and the wheel scrolls the page
  unless Ctrl is held (or the +/- buttons are used).
- **Full screen when wanted.** A button opens the map over the whole screen, where one finger
  moves it freely; X or back returns to the Page in the same spot.
- **The tools: one magnifier** over the top right (Matt, 2026-11-09), white with an ink edge and a
  shadow so it shows on any picture. Tapping it opens zoom in, zoom out, "Show the whole map" and
  full screen under it; dragging the map closes them. The map can be dragged a little past its
  edges, so a pin under the magnifier can always come out. Full screen keeps an X beside it.
- **Groups** (Matt, 2026-11-09): each place has one Group, a kind of place (Cave, Fort, Town,
  Shop...), kept as its `Group` category, separate from its Region. Chips over the map (All,
  then each group with its symbol and count) switch groups on and off, several at once. While a
  filter is on, the map says so in yellow over its top left ("2 of 28 · only Cave, Fort", Show
  all), and the line under it says "Showing 2 of 28: show all". The filter is never remembered:
  every visit starts with every place. A group's symbol sits inside its pins, from the group's
  name (`groupSymbol` in `src/lib/world-map.ts`; a Block's `symbols` stay for Region).
- **Tap a pin** for the place's full card (since 2026-12-25), over the map. The address holds the place, so a link opens the map
  on that pin.
- **The places are cards in a row under the map** (Build 80; there's no List view any more), and the Page's search brings a place's
  card into view and lights its pin.
- **Placing pins** (Builders, in the Workshop): the same map in the place's form, "Tap where
  it is" (tap again to move it), and the preview shows it as players will.
- **Back** closes full screen too, as Escape does.
- **Credit** under the map, small ("Map: Game8"), set with the picture (the hub, 2026-11-09:
  game art is fine, credited to its source).
- **Spoilers**: a place marked spoiler has no pin, and isn't counted, until spoilers are shown,
  as everywhere else. Off-route places are left off the same way.

### Kept where

- The picture: a Block setting (`game_blocks.map`: `{ picture, w, h }`), uploaded to its own
  bucket (`map-pictures`, 10 MB); set by moderators, as setups are for now.
- A pin: on the place itself, as `spot: { x, y }` (percent across and down the picture) in its
  content, so it travels with Drafts, votes and history unchanged, and never shows as a stray
  "+" section on cards that don't know about maps.

### Placing pins

- **Each pin is a Draft** (Matt, 2026-11-09): voted and published like any edit.
- **"Map"** (in the Workshop's "In the app", beside Add on a map Block; the app's "3 not on the
  map yet: place them" opens it too, `?pins=<block>`): moderators upload the picture (kept up to
  4096 px on its longer side) and write the credit, then "Save map". Anyone can place pins: the
  places A to Z (they stay put while you place, with "Find a place" once there are more than 8);
  tap a place, tap the map (tap again to move it). Placing moves on to the next place down the
  list that isn't on the map. Undo names the last change ("Undo Aditi's Cave", also Ctrl+Z), each
  changed row has its own Undo, and "Take it off" takes a pin off the map. "Submit 6 pins" sends
  two or more as one batch ("Map pins: 6 places", the spreadsheet batches: one Draft per place in
  a folder, voted once, counts as one Draft an hour), so a whole map fits under the limits. If
  batches are used up (3 a day) they go one by one; anything over the 20-an-hour limit stays on
  the device ("8 wait on this device: send them later").
  Places with an open Draft say so, so two Builders don't place the same one.
- **One place's form** (Fix or Add): a "Where on the map" box with the same map, tap to place.
- "What changes" says "Put on the map" or "Moved on the map".

### Code

`src/lib/world-map.ts` (checking the picture and pins, moving and zooming, grouping pins; tested),
`src/components/world/` (`MapCanvas.tsx` the frame, gestures and pins; `PictureMap.tsx` the Places
Block's map; `MapSpotInput.tsx` "Where on the map" in the form),
`src/app/g/[game]/workshop/MapSetup.tsx` (the Workshop's Map editor), and the sample page
`/lab/map` (a made-up world, not linked). Shared parts, with the hub's go-ahead (2026-11-09):
`types.ts` (`BlockMap`, `map`, `spot`), `app-data.ts`, `Blocks.tsx` (Open for a pin),
`Workshop.tsx` (the Map button and editor), `EntryForm.tsx` (the spot box; `clean()` keeps a spot
only as two numbers 0 to 100), `changes.ts` ("Put on the map", "Moved on the map"),
`useWorkshop.ts` (the bucket), `schema-check.mjs`.

## Build plan (slice 1: the map)

1. **Database** (`supabase/migrations/20261110000000_world_map.sql`, reviewed by the hub, run by Matt 2026-11-09):
   `game_blocks.map`, and the `map-pictures` bucket (moderators upload).
2. `src/lib/world-map.ts` (plain, tested): reading and writing a spot, the picture's address,
   fitting and zooming maths, grouping close pins into a count.
3. `src/components/world/PictureMap.tsx`: the map in the Block (fit, zoom buttons, two-finger
   move on phones, Ctrl+wheel on computers, full screen), pins as pieces (outline until cleared),
   the pin's small card with Cleared and Open. `MapBlock.tsx` shows it when the Block has a
   picture, else the region tiles.
4. `src/app/g/[game]/workshop/MapSetup.tsx`: "Set up map" (moderators: the picture) and "Place
   pins" (anyone signed in: pins as Drafts).
5. The place's form: "Where on the map".
6. Check on the production build at desktop and phone sizes with a sample picture (`/lab/map`),
   since Fortune's Weave has no map picture until a moderator adds one.

## The places under the map (Build 80a, 2026-12-31)

Matt picked it from pictures: "1C because I can see the map while I scroll". The places are cards in **one row that slides sideways, right under the map**, so
the map stays put while you look through them. It takes the List view's place: **the Map · List switch is gone**, on maps with a picture and without.

- **A card**: icon, name (two lines at most), a line of its description, its level, "Cleared". One size, lit or not, so the row never jumps.
- **Lighting a place**: its card turns pale yellow with "Open" on it, and its pin grows and shows its name. With a finger the first tap lights it, or swiping: the
  card the row stops on lights. A tapped card that shows whole stays under the finger; one cut off at the edge slides just into view, and so does the one a swipe stopped on, so the row never rests with the lit card cut off (2026-12-31). With a mouse it's hover, with a keyboard Tab. The map glides only when the pin is off it or near an edge, and never zooms.
- **Opening it**: a tap on the lit card, a click, or Enter. A place with no pin yet has nothing to light, so it opens at once, and its card says "Not on the map yet".
- **A pin opens its place in one tap, as before**, and its card comes to the middle of the row and stays lit. (Before, nothing stayed picked once the card closed.)
- **A long list**: the region's name and count stand over its cards and stay at the row's left edge while they pass. By region is the order it starts with (the
  List started by level); inside a region, lowest level first, then A to Z. A map with one region has no names over it. With more than 8 places the order is on the line between
  map and row, beside "2 of 40 cleared"; an order that isn't by region has no region names.
- **Finding one**: the Page's search. It brings the map to the top (its group chips go under the header), slides the row to the card and lights the pin; before, a find on a map opened the place. The map's group chips filter pins
  and cards together. The List's own region chips are gone: the row is by region already.
- **"Add my own pin" and "My pins"** (games without My map) are right under the row. In full screen it's a tool on the map, as before.
- **Full screen** has no row: the map has the whole screen, and pins open places there.
- **A map without a picture** (region tiles) has the same row under the tiles; its cards open at once, and a search brings the row to the top, not the tiles.

**Taps, on a phone, from the World Page** (counted from the code):

| | Before | Now |
|---|---|---|
| Open a place from its pin | 1 | 1 |
| See where a place in the list is | not possible: the list hid the map | a swipe, or 1 |
| Open a place from the list | 2 (List, the row) | 2 (light, open), 1 after a swipe stops on it |
| Open a second one from the list | 1 | 2, or 1 after a swipe |
| Back to the map from the list | 1 | 0 |

**Costs**: about one and a half cards show at a time on a phone, so 40 places are slower to skim than 40 rows were. The names of regions and the search are what make up for it.

**How the map is drawn is unchanged**: lighting and gliding use what it already had. Only its height gives way (`cards` on `MapCanvas`): on a computer screen under about
900 px tall the map is lower, down to 320 px, so a whole card shows under it. A wide map then has an empty band at each side. On a phone nothing changes. **Not tried on a real iPhone.**

**Code:** `PlaceCards.tsx` (the row), `place-row.ts` (which card a swipe stopped on; tested), `PictureMap.tsx`, `MapBlock.tsx`, `Blocks.tsx`, `find-entry.ts`
(`data-find-home`: what a search brings to the top instead of the card). **Tests:** `e2e/maps.spec.ts`, `map-pins.spec.ts`, `own-pins.spec.ts`. **Speed:** `scripts/perf-map-cards.mjs`.

## My map (Build 55, 2026-12-29)

Matt: "in Pokopia players build their own world, so users may need their own maps. A player should be able to lay out their own world
in a minute, using the things Village already knows about, and feel it's theirs." On for Pokopia only.

**Code:** `src/lib/my-map.ts` (plain, tested), `src/components/world/` (`MyMap`, `PinPicker`, `SharedMap`, `useMyMap`, `map-things`,
`my-map-things`), `src/lib/my-map-share.ts`, `/api/map-things/[game]`, `/g/<game>/my-map/<id>`, and `MapCanvas` (shared with the community's map).
**SQL:** `20270107000000_my_map.sql` (the setting, the table, the functions), then `20270107100000_pokopia_world.sql` (Pokopia's World Page, and
My map on for it: only once the code is live). **Tests:** `supabase/tests/my-map-check.mjs`, `e2e/my-map.spec.ts`; by hand `scripts/check-my-map.mjs`
(real accounts on the database on this PC) and `scripts/perf-my-map.mjs` (speed).

- **Game settings, "My map"** turns it on (a moderator, or anyone's suggestion). The Page's first map Block then has "Community map / My map". It opens on
  the community's, or on yours while the community's has nothing on it. On yours the Block's own Search, Download, Talk, Share and Add step aside.
- **Drawn on** a plain grid in the skin's own colors. When a map Block of the Page has a picture, "Faint map" lays it behind instead. No uploads yet: they
  need Report a concern and moderation.
- **Adding: 2 taps** (3 the first time). Tap a spot, or "Add a pin" for any free one; tap a list; tap the thing. The list is remembered. Typing narrows, in the
  picked list or in all of them. A pin is an entry or a whole Block. Spoilers are left out, and said, unless they're showing.
- **A label** is optional: up to 40 characters, in the bar of the pin just placed or in the list under the map ("9 pins").
- **Drag** moves a pin; the page and the map stay still. **Held** (0.45 s) it's removed, with Undo for 8 seconds. **A tap** opens the entry's full card, as on
  the community's map; a Block or a guide opens on its Page. Keyboard: arrows move, Delete removes. Names show where there's room; close pins become a count.
- **No pictures**: pins and chips show only Village's symbols, or initials, in the Page's color.
- **Private** until shared. Signed out it stays on the device; the first sign-in takes it along if the account has none. Each account has its own copy on a
  device, so nobody sees or saves somebody else's.
- **Share** makes a link to look at. Others see names, never labels, and can't change or copy it. "Make it private" stops the link at once: the page
  asks the database at every visit. A spoiler reads "Spoiler" to someone who has them off.
- **In a chat**: "#my map" offers your shared maps, and a pasted link is the same card. One made private reads "No longer available".
- **Limits** (in the SQL): 200 pins, 600 saves and 60 shares an hour.
- **Speed**: what can be pinned is fetched as the Page opens, so the swap asks for nothing. With 50 pins, a Pixel 7 screen and the computer slowed 4x: about
  35 ms each way, 64 ms at worst (asked for: under 100).
- **Not yet**: copying someone's map, your own picture behind it, more than one map a game.

## Several maps (Build 80b-1, 2027-01-01)

Matt (backlog 34): maps couldn't be given a second one, and the Workshop had no way to add another map Block. He picked 3A.

- **A row of map names over the map**, only when a Block has more than one (up to 8). A tap turns to that map: its pins, groups, zones and the row
  of cards are its own. One tap. Every visit starts on the first map; the underlined name says which is on, so there's no Reset chip.
- **A place is on one map.** One with no pin yet, or whose map is gone, waits on the first.
- **The Page's search** and a link to a place turn to its map by themselves (`FIND` in `find-entry.ts`).
- **Your own pins** stay on the map they were put on. A shared map shows each under its map's name. My map lays out over first maps only.
- **In the Workshop**, Map (beside the Block's name) has the same row. A place's line says which other map it's on; picking it and tapping moves it
  here. Under "More map tools": a name, "Add another map", and "Take this map out" (refused while places are on it). Each goes in as a Draft of its
  own. Places go on a new map once it's in the app. **Taps to add one**: Map, More map tools, Add another map, name, picture, Send.
- **Add Block offers Map** (`AddType` 'map': saved as a Collection with the "map" look), so a game can have several map Blocks too. It starts
  without a picture, sorted by region.
- **Kept where**: the first map stays in `game_blocks.map`, so nobody's pins moved; the rest are `game_blocks.maps`, each with a fixed `id` and a
  `name`. A pin says `map` only when it isn't on the first. A setup Draft says `mapId`.
- **Cut for now**: going from a place to its cave, My map as a name in the row, changing the maps' order. The second set of zones is 80b-2.
- **A map inside another Block** (Matt: maybe later) would store only a pointer, `{ block, map }`, and draw that map from the Block that owns it.
  The ids never change or get used again, which keeps that possible. It would need: a field kind for the pointer, a rule for when that map is taken
  out, and a look for a map inside a card.
- **Code**: `mapsOf`, `mapIdOf`, `cleanPin` (`src/lib/world-map.ts`), `MapNames.tsx`, `PictureMap.tsx`, `MapSetup.tsx`. **SQL**:
  `20270129000000_more_maps.sql`. **Tests**: `more-maps-check.mjs`, `e2e/more-maps.spec.ts`.

## Your pins (Build 57, 2026-12-29)

Matt asked why My map was only for Pokopia. In most games the world is the same for everyone, so a blank grid is no use there: your pins go **over the
community's own map** instead. No setting: it's there wherever a map Block has a picture. A game with My map on (Pokopia) has that instead, unchanged.

**Code:** `useOwnPins.tsx` (the layer, used by `PictureMap`), `pins.tsx` (what it shares with My map: drawing, bar, list, sharing), `useMyMap` (the same saved
map: a pin's `on` says which map Block it's over), `keepsPins` in `my-map.ts`. **SQL:** `20270108000000_map_overlay.sql` (`my_map_on` is the same rule in the
database). **Tests:** `e2e/own-pins.spec.ts`, `supabase/tests/my-map-check.mjs`, `scripts/check-my-map.mjs`.

- **Until you have a pin**, all it adds is "Add my own pin" under the row of places (a tool on the map in full screen).
- **Adding**: the button, the spot, then a note ("Locked door") or anything in the app, as on My map. A note is 4 taps with its words, an entry 4 (3 when its list is the last used).
- **A note** is up to 80 characters, purple with a note symbol. A tap opens its words to read or change; the bin removes it.
- **Only yours** drag, and are held to remove. They show their names where there's room; the community's pins look and work as before. A pin of yours beside
  another becomes a count with it, as pins do. The bar moves to the top when the pin is low on the map.
- **"My pins · 3"** lists them, hides them (said beside it, and back at the next visit) and shares them. The map's group filters leave them alone.
- **Sharing**: the link shows your entries and Blocks on the full map, in every map of the game. **Notes and labels are never shared** (Matt, 2026-12-29): they're a
  player's own words, and nobody can report words on a map yet. With only notes, Share is off and says why.
- **A map Builders turn into something else**: its pins stay on the device and the rest still saves.
- **Reads**: one small read of your own row when a map opens, at most once a minute, only when signed in. The names of things are asked for only with a pin on one, or while adding.
- **Speed**: 50 pins shown or hidden in about 45 ms, on a Pixel 7 screen with the computer slowed 4x.

## Later

- Builders arrange region tiles on a grid (rough geography, our own layout).
- Pins for other things: chests, foes, characters, as layers to switch on and off.
- A map per dungeon (its floors), opened from the place's card.
- A tick per chest or material.
- "Farm this": search a material and see every place and foe that gives it, best first.
- Places and foes on a guide ("You'll go through: Nemea Cavern").
