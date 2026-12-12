# Skins: the pixel look

**Status:** Slice 1 built 2026-12-11 (the skin, and a player's switch on this device) · **Chat:** `Village · Skins` ·
**Code:** the `[data-skin="pixel"]` section at the end of `src/app/globals.css`, `src/lib/skins.ts` (the list and the
device's choice), `src/components/GameShade.tsx` (puts the skin on a game's screens before they're drawn),
`src/components/SkinSwitch.tsx` and `useSkin.ts`, the pixel piece in `src/lib/piece-pixel.ts` (made by
`scripts/build-pixel-piece.ts`, drawn by `Piece.tsx`), tooltips in `Tip.tsx`. Pixel pieces at every size: `/lab/brand`.
Tests: `src/lib/skins.test.ts`

A skin changes how a game's app is drawn, not what it says or where things are. The first one is **Pixel**: an
optional look for players of pixel-art games, so the companion app feels like the game's own menus. The clean
look stays the default. Skins are for the game app only; the village square, the Workshop and share pictures keep
the clean look.

## The moment

| | Playing a pixel-art game (primary) | Trying it out |
|---|---|---|
| **Trigger** | Game paused mid-session, looking something up | Spots "Look: Pixel" at the end of the app home or in the sidebar |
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
  games use a plain white frame on black. → Blocks, menus and pop-ups become framed windows with stepped corners.
- **A pointer.** Menus show what's selected with a small pointer beside the choice (a hand, an arrow, a heart).
  → The current Page in the sidebar gets a pixel arrow; pointing at another Page shows it there.
- **Chunky buttons with a lip.** Modern pixel games give buttons a darker band underneath that squashes when pressed.
  → The yellow main button gets an ink frame and a darker lip, and sinks one pixel when pressed.
- **Bevelled item slots.** Inventories are grids of slots lit from the top left and shaded at the bottom right.
  → Items' metal tiles become flat, bevelled slots with a hard glint instead of a soft sheen.
- **Limited frames of motion.** Pixel art moves in a few frames, not smooth tweens. → Every animation and transition
  steps (CSS `steps()`), and the piece's snap jumps band by band.
- **One pixel size.** The genre's best-known mistake is "mixels": pixels of different sizes side by side, or art
  scaled by uneven amounts so some pixels come out wider than others. Pixel artists keep every outline the same
  thickness. → One unit, `--px` (2px), for every edge, step, lip and shadow.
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
| Corners: square, with frames stepped at the corners | Layout, sizes, what's where |
| Edges: every hairline becomes one `--px` (2px) | Page colors and their hues; the game's genre shade |
| Blocks: framed windows with a hard shadow below | Ink top bar and signal yellow ("act on this") |
| Pop-ups and menus: ink-framed windows with a hard drop shadow | The logo and the "village" wordmark |
| The piece: the same silhouette drawn on a pixel grid (16, 24 or 32 pixels wide by size) | Reading text in Rubik |
| Headings, names, initials, the main button: Pixelify Sans | Search, routes, spoilers, every behaviour |
| Motion: stepped; the snap jumps band by band | Reduced motion still means no motion |
| Page fields: a faint speckle (ground, not a grid: dots mean the Workbench) | |
| Pictures: drawn with square pixels | |

**The pixel piece.** `scripts/build-pixel-piece.ts` lays the logo's silhouette on a grid (a cell is filled when
more than half of it is inside), tidies lone pixels and notches, and traces the result into one outline per size.
A blank piece has a pixel "v" cut out at every size (the clean piece's "village" doesn't fit a pixel grid). The
split outline is a one-pixel ink line with its pink and violet copies exactly one pixel to each side. Rerun the
script if the piece's outline changes.

## How it's chosen

- **Slice 1 (built):** each player picks for each game, on their device: "Look: Clean · Pixel" at the end of the app
  home (phones) and under the sidebar (computers). Remembered as `village:<game>:skin`. A tiny script in the page
  puts the choice on the game's screens before they're drawn, so there's no flash of the clean look.
- **Slice 2 (needs SQL, not built):** a game's Builders set its default look in Game settings ("Pixel suits
  pixel-art games"), sent as a setup Draft like the rest. A `skin` column on `games` (checked against our list),
  `ship_game` taught to accept it, and the Workshop's previews drawn in it. A player's own pick still wins.

## Open questions

- Should pictures be pixelated on purpose (shrunk and drawn big) for games whose art isn't pixel art? Fun, but it can
  make faces hard to recognise.
- More skins later (a dark one is already waiting in CLAUDE.md)? The `data-skin` mechanism takes any number.
