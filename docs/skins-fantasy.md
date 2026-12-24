# Skins: the fantasy look

**Status:** built 2026-12-12 · **Code:** `src/app/skins/fantasy.css` (loaded by the game app's layout), its
drawings made by `scripts/build-fantasy-art.ts`, `wordColor()` in `src/lib/skins.ts`, the gem facets in
`src/components/Piece.tsx`, pop-ups that keep the skin in `src/components/SkinPortal.tsx`, the glints on
headings in `src/components/FantasySparks.tsx`, Cinzel in `src/app/layout.tsx`, the Look menu in
`src/components/LookMenu.tsx`. Browser tests: `e2e/skins.spec.ts`. How skins work in general: `docs/skins.md`.

An optional look for players of fantasy adventures and RPGs (Skyrim, Zelda, FFXIV, Fire Emblem): "Look" (Clean,
Pixel, Fantasy), the chevron beside the game's name in the top bar. Its world is **a mage's codex under a night sky**.

## What fantasy menus taught us (review, 2026-12-12)

- **Dark, see-through windows with thin bright edges.** Skyrim, Zelda's Sheikah Slate, FFXIV's Dark theme and Elden
  Ring all draw menus as dark panels over the world, edged in a fine light or gold line. → Blocks are enchanted glass
  with a gold-leaf edge; ornate corners (FFXIV, classic RPG windows) → a gilded bracket and diamond in each corner.
- **Engraved capitals for titles** (Trajan-like inscriptions), plain type for reading. → Cinzel for headings, names,
  initials, the main button and the game's name; reading text stays Rubik.
- **Light means magic and focus.** Selection glows. → Arcane cyan focus rings, Page colors glow from inside their
  windows, the main button glows gold, the current Page gets a little star.
- **Rarity is color and aura** (the grey-green-blue-purple-orange ladder WoW codified). → Items keep their metals;
  gold (A) and the S sheen carry an aura.

## What changes, what stays

| Changes in Fantasy | Stays |
|---|---|
| Behind everything, a night sky (indigo into violet, a moon glow, a thread of aurora) with two twinkling star fields | The logo and wordmark |
| Windows (Blocks, home cards): dark glass, gold edge, gilded corners, the Page's color glowing from the top | Yellow for "act on this", now gilded |
| A Page's field is the sky lit by its color; its title glows in that color | Layout, sizes, behaviours |
| Ink, cards, lines become moonlit parchment on night glass (text 13:1, muted 7:1) | Each Page's hue (lifted for words) |
| Pieces are gems: a lit facet, a shaded facet, a rim of light, a glow in their color; ink pieces are obsidian | Reading text in Rubik |
| Top bar: deepest night with a gold rule; sidebar and Page bar: lit slab plus a star for the current Page | Reduced motion means no motion |
| Spoilers lie under drifting mist (two seamless layers drifting against each other); tooltips are dark glass with a gold roof | |
| Motion: stars twinkle, a piece turning solid flares with light, and now and then a heading catches a glint | |

**Words in Page colors.** On the dark, Page colors are too deep for words, so the skin sets `--words-lift: 50%` and
lifts them halfway to white (`text-berry` and friends, and any inline color through `wordColor()`). In the clean
look `wordColor()` returns the color unchanged. Inline washes that used `white` now mix into `var(--card)` (white in
the clean look; parchment in Pixel).

**Pop-ups over the whole page** (the "everyone" stats table, the World map's place sheet and full-screen map) are
drawn through `SkinPortal`, which brings the skin of the screen they opened from, as tooltips do. The page's own
canvas (what a phone shows when it over-scrolls) turns night only while a game's screens are showing in this skin.

**Checked 2026-12-12:** every Page of Fortune's Weave at computer and phone width, with an in-page contrast check:
no text below 4.5:1 and no icon below 3:1, except disabled arrows and the outlined tier letters C and D (2.4 to
2.8:1 by the formula, but drawn with a thick dark outline, so they read).

**Rare magic on headings** (`src/components/FantasySparks.tsx`, Matt 2026-12-12: "subtle, almost at random, low
frequency"): every 8 to 18 seconds, at no set time, light lands on one heading on screen: a little gold star that
blooms and turns, or four motes that rise off the letters. One at a time, gone in under two seconds, drawn in a layer
of its own so the headings are never touched; never with reduced motion or in a hidden tab.

**The mist** (2026-12-12): the first version showed hard seams across a wide spoiler bar (the Classes Block), three or
four sections moving together. The noise was drawn over a region 20% bigger than its tile, so it repeated out of step
with the tile. Each mist tile now draws its noise over exactly the tile, stitched to meet itself at the edges.

**Chats** (2026-12-23): a chat is a dark bar (`bg-ink`) with glass inside, and glass only gets light words back through its class
(`bg-card`), never an inline color. Faded words on a bar (`text-paper/70`, `/60`, `/50`) are listed in the skin's file; a new
strength needs a line there. `e2e/chat-skins.spec.ts` measures every word in a chat against what's behind it, in each look.

## Open

- A game-wide default (Builders pick "Fantasy suits this game") waits for skins slice 2.
