# Pictures in an entry's fields

**Status:** Live, first version (Build 53, 2026-12-28) · **Used by:** any Block a builder adds a Picture field to; Guides' Steps and
Write-up · **Code:** `src/components/app/Pictures.tsx` (in place, and over the screen), `src/lib/picture-zoom.ts` (the numbers behind
pinching), `src/lib/guides.ts` (the `[picture:…]` marks), `CharacterInputs.tsx` (`PictureBox`, the upload), `FieldSetup.tsx` (`PictureSetup`)
· **Tests:** `e2e/setup-defaults.spec.ts`, `picture-zoom.test.ts`, `guides.test.ts`, `changes.test.ts`

Some games need a big picture on a card (a map of where a chest is, a puzzle's answer); others don't. So a builder decides, field by field.

An entry's own picture is something else: the small one at the top of its card and in lists, whole on a pale tile (Build 72).

## What a builder sets

- **A Picture field** (Set up, "Add a field", Picture): any Block that has Set up can have them, as many as it needs.
- **Shows as: Thumbnail or Full width**, in the field's row. Guides' Steps and Write-up have the same choice for the pictures in them.
  Thumbnail is where every field starts, and what every picture was before this.
- Set up is saved by the game's moderators and sent as a suggestion by anyone else, like the rest of it.

## How it shows

- **Thumbnail**: whole, small, in its place. A Picture field's is at most 8rem tall, a step's 16rem, a write-up's 20rem.
- **Full width**: as wide as the card, in its own shape, never cut. In a guide's steps it reaches past the number, edge to edge.
- **A tap opens it over the screen**, either size, whole. Two fingers pinch it (up to 5 times), one finger moves it, a double tap goes in
  and out; the wheel and a drag do that with a mouse. A tap, Escape or the X closes it. "Report a concern" is there too.
- The picture follows the fingers through `mover.ts` (Web Animations), like the Home button: nothing written to its style, nothing through React.

## Speed

- A full width picture is never the uploaded file: the browser picks a shrunk copy (640 to 1920 wide) from `/_next/image`. Only the
  screen-filling view loads the file itself, with the copy shown until it's there. If a copy can't be had, the file stands in.
- **Its size is kept with it**: `[picture:game/person/file.webp#1600x900]`. So its place is held while it loads and nothing jumps. Marks without
  a size (everything before Build 53) still work; a full width one holds a 16:9 place until it's here.
- Small pictures with no size kept load exactly as they did.
- **Measured** (`scripts/perf-pictures.mjs`, a guide with five pictures, Pixel 7, CPU slowed 4x, 10 Mbps, 7 runs, the middle one):

| | Before (small) | Full width |
|---|---|---|
| The page's words | 1,749 ms | 1,745 ms |
| The biggest thing on the first screen | 2,852 ms | 1,556 ms |
| All five pictures | 2,824 ms | 2,058 ms |
| What they weigh | 1,335 KB | 376 KB |

  The very first visitor to a picture waits for its copy to be made; that opening isn't counted.

## Where the words of it go

Search, share cards and sheets leave Picture fields out: an address isn't something to read. "What changes" says "A picture" and "A new
picture". A Picture field that's a spoiler stays covered like any other.

## Decisions

- 2026-12-28 (Matt): any Block can add Picture fields, and Guides' pictures get the choice too.
- 2026-12-28: a picture's size rides on its mark, so nothing about how entries are stored changed.
