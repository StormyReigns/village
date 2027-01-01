# Skins: the pixel look

**Status:** Slice 1 built 2026-12-11 (the skin, and a player's switch on this device); reworked 2026-12-12 into a
whole world after the Valley Almanac · **Chat:** `Village · Skins` ·
**Code:** the `[data-skin="pixel"]` section at the end of `src/app/globals.css`, `src/lib/skins.ts` (the list and the
device's choice), `src/components/GameShade.tsx` (puts the skin on a game's screens before they're drawn),
`src/components/app/HomeOver.tsx` (the Look, in the Home button's menu) and `useSkin.ts`, the pixel piece in `src/lib/piece-pixel.ts` (made by
`scripts/build-pixel-piece.ts`, drawn by `Piece.tsx`), tooltips in `Tip.tsx`. Pixel pieces at every size: `/lab/brand`.
Tests: `src/lib/skins.test.ts`

A skin changes how a game's app is drawn, not what it says or where things are. The first one is **Pixel**: an
optional look for players of pixel-art games, so the companion app feels like the game's own menus. The clean
look stays the default. Forums and chats take only a skin's tint and accent (docs/forums.md, "One shell"). Skins are for the game app only; the village square, the Workshop and share pictures keep
the clean look.

**Each skin is a whole world** (Matt, 2026-12-12, after the first version: "so that each skin feels more
distinctive"). A skin brings its own materials and palette for the frame (top bar, windows, navigation), not the
clean look with different corners. Pixel's world is the Valley Almanac's (https://claude.ai/artifact/8GfGJQL6MizZrEUqGhzqzU):
a wooden menu over a pixel sky. What every skin keeps: the logo, yellow for "act on this", each Page's hue (as that
Page's accent), reading text in Rubik, the layout and every behaviour.

**How a skin is made.** It re-points Village's own color tokens (`--ink`, `--muted`, `--card`, `--card-2`,
`--line`, `--paper`, the Page tints and the corner sizes) at its world, so every screen changes at once, then
styles the few shared pieces of the frame: windows (`.app-block`, `.surface`, `.pop`), buttons, the top bar
(`.top-bar`), the Page bar and sidebar, tooltips, and Items' metal tiles. A new skin is one more
`[data-skin="..."]` section (in `globals.css`, or its own file in `src/app/skins/` as Fantasy does) and one line in
`SKINS` (`src/lib/skins.ts`). The second skin, Fantasy, has its own spec: `docs/skins-fantasy.md`.

## The moment

| | Playing a pixel-art game (primary) | Trying it out |
|---|---|---|
| **Trigger** | Game paused mid-session, looking something up | Holds the Home button (on a computer: right-click "App home", or its "…") |
| **State** | Curious, wants back to the game; the app should feel like part of it | Playful |
| **Done looks like** | The answer, found as fast as in the clean look, in a screen that matches the game | Sees the whole app change at once, and can switch back in one tap |
| **Time** | 10 to 30 seconds | A few seconds |

So the skin may change shapes, edges, motion and headings, but **never how fast an answer is read**: reading text stays
in Rubik, sizes and layout stay the same, and every Page color keeps its hue (brand rules: a game may shift the shade,
never the hue).

## What pixel-art games taught us (review, 2026-12-11)

Looked at the menus of well-loved pixel-art games and the conventions they share, to borrow the genre's language
rather than any one game's look:

- **Window frames.** Classic console RPGs draw every menu as a framed window: a dark outline, a light inner line, a
  flat fill, corners stepped by one pixel. Farming and life sims do the same in warm wood and parchment; minimalist
  games use a plain white frame on black. → Blocks, home cards, menus and pop-ups become parchment windows framed
  in wood.
- **A pointer.** Menus show what's selected with a small pointer beside the choice (a hand, an arrow, a heart).
  → The Page you're on is ringed in red in the hotbar and the sidebar, like a selected inventory slot.
- **Chunky buttons with a lip.** Modern pixel games give buttons a darker band underneath that squashes when pressed.
  → The yellow main button gets a dark wood edge and a darker foot, and sinks a pixel when pressed.
- **Bevelled item slots.** Inventories are grids of slots lit from the top left and shaded at the bottom right.
  → Items' metal tiles become flat, bevelled slots with a hard glint instead of a soft sheen.
- **Limited frames of motion.** Pixel art moves in a few frames, not smooth tweens. → Every animation and transition
  steps (CSS `steps()`), and the piece's snap jumps band by band.
- **One pixel size.** The genre's best-known mistake is "mixels": pixels of different sizes side by side, or art
  scaled by uneven amounts so some pixels come out wider than others. Pixel artists keep every outline the same
  thickness. → Edges are whole pixels of one unit, `--px` (2px).
- **Pixel fonts are loved and hard to read.** Players often ask for a way to turn them off; Xbox's accessibility
  guidelines ask for a plain sans-serif option, and small pixel text is harder for dyslexic readers.
  → Pixelify Sans only for headings, names, initials and the main button. Everything you read stays in Rubik. And the
  whole skin is optional, one tap away.
- **Crisp art.** Pixel art is drawn with nearest-neighbour scaling so pixels stay square. → Pictures inside the skin
  are drawn `image-rendering: pixelated`.

Sources: [MDN, crisp pixel art](https://developer.mozilla.org/docs/Games/Techniques/Crisp_pixel_art_look),
[Game Accessibility Guidelines, clear text](https://gameaccessibilityguidelines.com/use-simple-clear-text-formatting/),
[Xbox accessibility guideline 101](https://learn.microsoft.com/gaming/accessibility/xbox-accessibility-guidelines/101),
[on mixels](https://yari-pixels.github.io/Articles/mixels.html), and the menus of the games themselves.

## What changes, what stays

| Changes in Pixel | Stays |
|---|---|
| The top bar is a wooden plank (grain lines, a dark foot, a light edge); its buttons are parchment | The logo and the "village" wordmark |
| Behind everything, a sky: pale blue into meadow green, with pixel clouds | Signal yellow for the main action, now with a dark wood edge |
| Windows (Blocks, home cards): parchment framed in wood, a light inner edge, the frame's dark foot | Layout, sizes, what's where |
| A Page's color moves from its field to its title and a band across the top of each of its Blocks | Each Page's hue; the game's genre shade |
| Ink, muted text, cards, rows and lines become browns and parchment | Reading text in Rubik |
| The Page bar is a wooden hotbar of parchment slots, the current one ringed in red, Home's edged in gold behind a wooden post; the sidebar's Pages are the same slots | Search, routes, spoilers, every behaviour |
| Small corners (2 to 6px), like a game's menus | Reduced motion still means no motion |
| The piece: the same hexagon on a pixel grid (finer when bigger) | |
| Headings, names, initials, the main button: Pixelify Sans | |
| Items: bevelled metal slots, parchment for items with no rank; four or more values sit two to a row inside the bevel | |
| Tooltips: parchment notes edged in dark wood, with a stepped roof | |
| Motion: stepped; the snap jumps band by band. Pictures: square pixels | |

Dropped from the first version (2026-12-11): square corners with stepped frames, the faint speckle on Page fields,
and the pixel arrow beside the current Page (the red slot ring does that job now).

**The pixel piece.** `scripts/build-pixel-piece.ts` lays the hexagon on a grid (a cell is filled when
more than half of it is inside), tidies lone pixels and notches, and traces the result into one outline per size.
A blank piece has a pixel "v" cut out at every size (the clean piece's "village" doesn't fit a pixel grid). The
split outline is a one-pixel ink line with its pink and violet copies exactly one pixel to each side. Rerun the
script if the piece's outline changes.

## Words in a Page's color

Words in a Page's color read at 4.5 to 1 or better on everything they sit on: a card, a box inside it, the Page's tint, and the wash behind a
tag (2026-12-31, from the experience audit). Each Page color has a word color beside it (`--berry-word`): the same hue, darkened only as far as
that takes, worked out for each shade and skin by `shadeWord()` (`src/lib/shades.ts`). Pixel's are darker, for parchment; Fantasy's are lifted
instead. `text-berry` and its siblings and `wordColor()` both give it, so never write `color: var(--berry)`. Pieces, tiles, washes and edges keep
the solid color. `src/lib/words.test.ts` measures every color in every shade and skin, and the amber "you can edit this" outline (3 to 1).

## How it's chosen

- **Slice 1 (built):** each player picks for each game, on their device, from "Look" (Clean, Pixel, Fantasy): a
  part of the Home button's menu (2026-12-30; docs/home-button.md), on phones by holding it, on computers under "App home" in the side menu. The menu stays open while you try the looks. Remembered
  as `village:<game>:skin`. A tiny script in the page puts the choice on the game's screens before they're drawn, so
  there's no flash of the clean look.
- **Slice 2, built 2026-12-28 (Build 53): the game's default.** Below.

## The game's default

- **Game settings, "Default skin"** (`SkinPicker.tsx`): small pictures of each skin, drawn by the skins themselves. Moderators save it; anyone
  else signed in sends it as a suggestion, like the rest of Game settings. Clean means none is set (`games.default_skin` empty).
- **Who sees it**: anyone who hasn't picked a look for that game on this device, from the first thing drawn: the server sends the page in it.
  A player's own pick wins, Clean included, and stays (`village:<game>:skin`). The default is never written as their pick, so if the
  builders change it, they see the new one.
- The forums take its tint and accent, as with a picked skin. Tests: `e2e/setup-defaults.spec.ts`, `skins.test.ts`.

## Open questions

- Should pictures be pixelated on purpose (shrunk and drawn big) for games whose art isn't pixel art? Fun, but it can
  make faces hard to recognise.
- More skins later, each its own world (a dark one is already waiting in CLAUDE.md)? The `data-skin` mechanism
  takes any number.
- Should Pixel follow the Almanac further: its pixel icons in place of the line icons, and a night version?
