# The smart Home button (working name V-Stick)

**Status:** A wider slot, 2026-12-26; in its own slot, Build 46, 2026-12-25 (styled Build 23, working version Build 22) · **Code:** `src/components/app/HomeStick.tsx`
(the button and its menus), `src/components/app/HomeTools.tsx` (the swipe-up sheet), `src/lib/home-gesture.ts` (which
gesture a touch was, every threshold), `src/lib/home-motion.ts` (every timing and distance of its motion),
`src/lib/home-side.ts` (left or right), `src/lib/nav-tabs.ts` (the tabs' colors and widths), `src/components/app/AppNav.tsx` (the bar), `src/lib/haptic.ts` (the tick, shared with holding a chat message, as is the gesture reader: `docs/chat.md`, "Step 7"), `.hb-*` in `globals.css` and `skins/fantasy.css` (the look),
`src/components/credits/FoundIt.tsx`, `src/components/usePagePath.ts` (where you are, right from the first moment) · **Tests:** `e2e/home-button.spec.ts`, `e2e/nav.spec.ts`, `src/lib/nav-tabs.test.ts`, `e2e/nav-start.spec.ts`, `src/lib/home-gesture.test.ts`,
`src/lib/home-motion.test.ts`

## What it is

Inside a game app, the bottom bar's Home tab became one button at the bar's right (or left, the player's choice). Since
Build 46 it's a tile like the tabs', in a slot of its own ("The bar", below). It reads four gestures:

| Gesture | Opens |
| --- | --- |
| Tap | The game's home, as a step in history: Back returns to the same Page and scroll spot. |
| Swipe up | Builder tools for the Page you're on: the Page in the Workshop, its fixes waiting for votes (Build 14's data, `useWaitingTotal` in `waiting.ts`), "Add to" each Block (the Block's own "+", so the add sheet opens over the app), and Discussion (the Workshop's chat on that Page). On the game's home: the Workshop and its chat. |
| Swipe down | The game's Builders page (`/g/<game>/credits`, from Build 7: Market Day thanks, everyone who built it, creators). Meant to feel like a small secret. |
| Hold | Page tools: Back, Discussion, Share, in the chat's message-menu look (`Popover` and `MenuItem`). |

The old idea of pulling down to scroll the page is dropped. Build 23's idle hint is the only teaching.

## The bar (Build 46)

Matt, 2026-12-25: "I'm still not sold on the home button design. The elements are right but it looks awkwardly placed." Home
stood half above the bar in a raised notch and covered the last tab, and only the current tab had color. Now:

- **Two parts, one divider.** The tabs, then Home's slot, with one thin divider between them that moves with the
  Left/Right setting. Nothing overlaps: the tabs scroll in their own area and stop at the divider.
- **Home has room** (Matt, 2026-12-26: "not so close to the right edge", for an easy reach and for smarter gestures later;
  "as long as 3.5-4.5 buttons are visible"). The slot is 112 px (64 before): a tile about as wide as a tab, about 16 px
  free on each side, its middle about 56 px in from the edge (32 before). The slot's whole width can be tapped. On a very
  small phone (320 px) the slot gives way, so three and a half tabs always show (`tabsRoom`, `--tabs-room`).
- **Half a tab says there's more.** The area shows whole tabs and exactly half of the next (three and a half on phones up
  to about 425 px, four and a half on wider ones), cut hard, no fade, wherever the row comes to rest. A tab is never narrower than the row's longest label needs, so
  every label shows whole; a long one ("Last chances") is set a little smaller. Once every tab fits, there's one still row.
- **It still goes round and round** (Matt kept that on 2026-11-20), now with no line where it joins. On the game's home it
  starts at the first Page; on a Page, that Page takes the middle place.
- **A color for each tab.** One Village set for every game and skin (`NAV_COLOR`): the Page colors' hues, a bit muted, all at
  one lightness that reads on white, parchment and dark glass (3:1 or more, checked in the test). The tab you're on wears
  the Page's gem in its full color. The words stay in the skin's own ink: near-white in Fantasy, dark on Clean and Pixel's
  light tiles, where white couldn't be read.

| Tab | Color | Pages today |
| --- | --- | --- |
| berry | `#c24d63` | Units; Collect |
| slate | `#697687` | Party |
| indigo | `#5b6dcf` | Classes |
| sun | `#ad6134` | Items |
| plum | `#8162ca` | Last chances; People |
| sky | `#4176be` | Story; Dungeons |
| teal | `#218187` | World |
| leaf | `#34844e` | Guides |
| olive (the forum's own) | `#7d7728` | Forum |

- **Per skin, only the tile, the trim and the divider change** (`.nav-tile`, `--home-trim`, `--nav-post` and `--nav-edge`):
  Clean has a hairline, a soft shadow on the tabs passing under it (`--nav-cast`; Matt, 2026-12-26, after Pixel's) and a gold outline; Pixel a wooden post that casts one hard shadow, and the tabs' own parchment tile
  with a gold edge; Fantasy a gold rule, and obsidian edged in gold.

## The look (Build 23)

Matt's notes from trying Build 22 on his phone (2026-12-21): it should feel animated with his touch; and a little idle
animation could show what it does. No threshold changes. (The raised key and its bump in the bar went in Build 46.)

- **The tile:** the logo's house and yellow flag with "Home" under it, the same size, line and lettering as the tabs.
- **With a finger:** it sinks a little on press. Dragging, it follows the finger like a rubber band (40% of the way, never
  more than 14 px) and what's inside leans further, so it reads as tipping toward the swipe. No 3D (CLAUDE.md, Layers:
  no 3D on touch). Past halfway to a swipe a chip just above the bar, on the tabs' side, says which way ("↑ Builder tools",
  "↓ Builders") in quiet gray; once letting go would act it turns yellow, with a light tick. Holding, a yellow ring fills
  around it clockwise (from 110 ms, so a tap never flashes it) and the menu opens as it closes.
- **Idle hint:** after 6 seconds with no touch, scroll or key, the key quietly shows one gesture this device hasn't used
  yet: it rises with "Builder tools" above the bar, fills its ring with "Hold for page tools", or dips with "Builders". They
  take turns; one is never shown again once used. At most once a page visit and a minute apart, never with a menu or
  sheet open, and gone the moment anything happens.
- **Motion:** calm (the header animation felt too exciting): one soft ease with no overshoot, 110 ms press, 280 ms settle,
  240 ms sheet, 170 ms menu. All in `HOME_MOTION`, written once into the page as `--hm-*` CSS variables.
- **Reduced motion:** nothing moves: the key stays still under the finger, no ring, no idle hint, the sheet and menu
  appear in place. The swipe chips still show which way.

## Left or right (Build 23)

Right by default on phones. The Look menu (the chevron by the game's name) has "Home button: Left / Right" on phones,
and the button's own menu (right-click or "…") has "Move this button to the left/right". Saved on the device
(`village:home-side`) and, when signed in, on the account in the sign-in's own settings (Supabase user metadata,
`home_side`), so no database change was needed; a signed-in player's account choice wins when they open the app on
another phone. The bar carries it as `data-home-side` and CSS places the button (the tabs reflow around it); a tiny script
in the server's HTML sets it before the bar is drawn, so it never jumps.

## The secret page (Build 23)

Swipe down opens the game's Builders page, polished as a small reward for finding it: a header lit warm (a glow of the
sun color; Fantasy gilds it as a window) with "The builders' corner", the count of builders, changes live and creators;
This week's Market Day thanks; everyone who built it, each with a few of the entries they built (added first, then fixed,
linked); the creators credited; and a closing "Your name could be here" with Help build it. Real data only.
The first time a swipe down opens it on a device, a warm note says "You found it." (fades in, goes after 6 seconds or on
its ×), then never again (`village:found-builders`). Opening it any other way doesn't spend it.

## Thresholds (all in `GESTURE`, `src/lib/home-gesture.ts`)

- **Tap:** lifts within 250 ms and never strays 8 px from where it landed. Once a drag has started it's never a tap,
  even if the finger comes back.
- **Swipe:** at least 40 px up or down, mostly upright (sideways travel at most half the upright travel, about 27°).
  Decided when the finger lifts, so pulling back before lifting cancels it. Shorter drags do nothing.
- **Hold:** 450 ms within 8 px, with a light tick (Android's vibration; on an iPhone, iOS 18's switch trick, which may
  not fire outside a tap). Moving or the page scrolling cancels it. The lift after a hold does nothing more.
- **Page still gliding:** a touch that lands within 150 ms of the page's last scroll only stops the page (it's never a
  tap, swipe or hold).

## How it reads a finger

Touch events, not pointers: on an iPhone Safari cancels the pointer of a touch that lands while the page glides (the
same reason as `useTrayDrag.ts`). The touch is claimed as it lands (`preventDefault`), so the page doesn't scroll under
it, no click or long-press callout follows, and a glide stops (`stopGlide`). The button has `touch-action: none` and
sits above the iPhone's home-indicator area (the bar's `safe-area-inset-bottom` padding), so the system swipe never
fights it.

## Mouse, keyboard and screen readers

- A click (mouse, Enter, Space, a screen reader's activate) is the tap.
- Right-click, or a small "…" that shows when focused (or pointed at with a mouse), opens the whole menu: the game's
  home, Builder tools, Builders and supporters, Back, Discussion, Share. The "…" is never in a finger's way (no
  pointer events until focused).
- On computers the sidebar's "App home" carries the same menu (right-click or its "…"); it stays a link.
- The button is a real `<button>` labelled "Home", described by a hint naming the gestures and the menu.
- Under reduced motion the sheet appears without sliding (`.hb-sheet` only moves with motion allowed).

## Known gaps (for Build 23 or later)

- **Tabs inside a Page** (a sort, a view mode) are view settings and reset when you leave a Page (CLAUDE.md, "View
  settings"), so Back after a tap restores the Page and scroll but not those.
- **First visit to the game's home** from far down a Page lands partway down (369 px in a test), because the home page
  fills in above where you're looking. The game-name link in the top bar does the same; it's older than this button.
- **Discussion** opens the Workshop's chat on that Page (`?tab=chat`); a Page has no thread of its own.
- **Supporters:** the menu says "Builders and supporters", but there's no supporters data yet, so the page shows builders,
  Market Day thanks and creators only. A supporters list needs a database change (ask Matt first).
- **"You found it"** is once per device, not per account.
- Swipe-up's sheet isn't a history step: the phone's swipe-back doesn't close it.
